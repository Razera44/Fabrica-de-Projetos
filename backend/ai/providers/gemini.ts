import type { Credentials, Prompt } from '../config.ts'
import { ProviderError, readResponse } from '../errors.ts'

export async function gemini({ key, model }: Credentials, { instruction, prompt }: Prompt, signal: AbortSignal) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST', redirect: 'error', signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instruction }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          maxOutputTokens: 2048,
          ...(model === 'gemini-3-flash-preview' && { thinkingConfig: { thinkingLevel: 'LOW' } })
        }
      })
    }
  )
  const data = await readResponse(response)
  const candidate = data?.candidates?.[0]
  if (data?.promptFeedback?.blockReason || candidate?.safetyRatings?.some((r: { blocked?: boolean }) => r?.blocked)) {
    throw new ProviderError('safety')
  }
  if (candidate?.finishReason === 'MAX_TOKENS') throw new ProviderError('tokens')
  if (candidate?.finishReason && candidate.finishReason !== 'STOP') throw new ProviderError('safety')
  const parts = candidate?.content?.parts
  if (!Array.isArray(parts)) throw new ProviderError('invalid')
  const answer = parts.filter(p => !p?.thought && typeof p?.text === 'string').map(p => p.text.trim()).filter(Boolean).join('\n')
  if (!answer) throw new ProviderError('invalid')
  return answer
}
