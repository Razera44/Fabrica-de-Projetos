import { readFileSync } from 'node:fs'
import { Router } from 'express'
import { ApiError } from './database.ts'

export const assistant = Router()

function localConfiguration(): { ApiKey?: string; Model?: string } {
  try {
    return JSON.parse(readFileSync('backend/ai.local.json', 'utf8')).AI ?? {}
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw error
  }
}

const messages: Record<number, string> = {
  400: 'O Gemini recusou a solicitação. Confira o modelo e a chave.',
  401: 'A chave do Gemini foi recusada.',
  403: 'Esta chave não tem acesso ao modelo configurado.',
  404: 'O modelo configurado não está disponível para esta chave.',
  429: 'A cota do Gemini foi atingida. Aguarde um momento e tente novamente.',
  503: 'O Gemini está temporariamente indisponível. Tente novamente em alguns segundos.'
}

interface GeminiResponse {
  candidates?: {
    finishReason?: string
    content?: { parts?: { text?: string; thought?: boolean }[] }
  }[]
}

function assessmentContext(input: unknown) {
  if (input === undefined) return null
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ApiError(400, 'Contexto da avaliação inválido.')
  }

  const context = input as Record<string, unknown>
  const { tema, nota, acao, pergunta, resposta } = context
  if (typeof tema !== 'string' || !['Backup', 'Senhas', 'Antivírus', 'LGPD'].includes(tema) ||
      typeof nota !== 'number' || !Number.isFinite(nota) || nota < 0 || nota > 100 ||
      typeof acao !== 'string' || !acao.trim() || acao.length > 600 ||
      (pergunta !== undefined && (typeof pergunta !== 'string' || pergunta.length > 300)) ||
      (resposta !== undefined && (typeof resposta !== 'string' || resposta.length > 300))) {
    throw new ApiError(400, 'Contexto da avaliação inválido.')
  }

  return { tema, nota, acao, pergunta, resposta }
}

assistant.post('/assistente', async (req, res) => {
  const question = typeof req.body?.pergunta === 'string' ? req.body.pergunta.trim() : ''
  if (!question || question.length > 1000) {
    throw new ApiError(400, 'Escreva uma pergunta de até 1000 caracteres.')
  }

  const context = assessmentContext(req.body.contexto)
  const config = localConfiguration()
  const key = (process.env.AI_API_KEY ?? config.ApiKey)?.trim()
  const model = (process.env.AI_MODEL ?? config.Model)?.trim()
  if (!key || key === 'COLE_SUA_API_KEY_AQUI' || !model) {
    throw new ApiError(503, 'Configure AI_API_KEY e AI_MODEL no servidor para usar o assistente.')
  }

  const company = typeof req.body.empresa === 'string' ? req.body.empresa : ''
  const notes: unknown = req.body.notas ?? {}
  const prompt = context
    ? `Contexto da ação selecionada no relatório: ${JSON.stringify(context)}. Pergunta do usuário: ${question}`
    : `Empresa: ${company}. Notas: ${JSON.stringify(notes)}. Pergunta: ${question}`
  const instruction = 'Você é um assistente de segurança digital para pequenas empresas. ' +
    'Responda à pergunta em português brasileiro, em texto simples, sem Markdown, com até 120 palavras e frases completas. ' +
    'As notas de 0 a 100 são de uma autoavaliação. Trate-as como indícios e use apenas os dados fornecidos. ' +
    'Uma nota alta em LGPD não comprova conformidade legal. ' +
    (context
      ? 'A nota e a ação recomendada já foram calculadas pelo relatório. Explique como executar a ação selecionada em até três passos concretos, usando a resposta fornecida como contexto quando houver. '
      : 'Quando a pergunta for sobre o que melhorar, indique o tema com a nota mais baixa e sugira até três ações concretas, em ordem de prioridade. ') +
    'Se faltarem dados para orientar a empresa, faça uma pergunta curta. Para decisões críticas, recomende um profissional.'
  const controller = AbortSignal.timeout(60_000)
  let response: Response
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: instruction }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            maxOutputTokens: 2048,
            ...(model === 'gemini-3-flash-preview' && { thinkingConfig: { thinkingLevel: 'LOW' } })
          }
        }),
        signal: controller
      }
    )
  } catch {
    if (controller.aborted) throw new ApiError(504, 'O Gemini demorou demais para responder.')
    throw new ApiError(502, 'Não foi possível acessar o provedor de IA.')
  }
  if (!response.ok) {
    await response.body?.cancel()
    throw new ApiError(502, messages[response.status] ?? 'O provedor de IA está indisponível. Tente novamente.')
  }

  let answer: string | undefined
  let finishReason: string | undefined
  try {
    const data = await response.json() as GeminiResponse
    const candidate = data.candidates?.[0]
    finishReason = candidate?.finishReason
    answer = candidate?.content?.parts
      ?.filter(part => !part.thought && typeof part.text === 'string')
      .map(part => part.text?.trim())
      .filter(Boolean)
      .join('\n')
  } catch {
    if (controller.aborted) throw new ApiError(504, 'O Gemini demorou demais para responder.')
    throw new ApiError(502, 'O provedor de IA retornou uma resposta inválida.')
  }
  if (finishReason === 'MAX_TOKENS') {
    throw new ApiError(502, 'O Gemini atingiu o limite antes de concluir. Tente perguntar sobre um tema de cada vez.')
  }
  if (!answer) throw new ApiError(502, 'O Gemini não retornou uma resposta. Tente reformular a pergunta.')
  res.json({ resposta: answer })
})
