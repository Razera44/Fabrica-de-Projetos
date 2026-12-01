import { Router } from 'express'
import { ApiError } from './database.ts'
import { generateAnswer } from './ai/orchestrator.ts'

export const assistant = Router()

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
  const answer = await generateAnswer({ instruction, prompt })
  res.json({ resposta: answer })
})
