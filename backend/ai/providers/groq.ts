import type { Credentials, Prompt } from '../config.ts'
import { ProviderError, readResponse } from '../errors.ts'

export async function groq({ key, model }: Credentials, { instruction, prompt }: Prompt, signal: AbortSignal) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST', redirect: 'error', signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model, max_completion_tokens: 2048,
      messages: [{ role: 'system', content: instruction }, { role: 'user', content: prompt }]
    })
  })
  const data = await readResponse(response)
  const choice = data?.choices?.[0]
  if (choice?.message?.refusal || choice?.finish_reason === 'content_filter') throw new ProviderError('safety')
  if (choice?.finish_reason === 'length') throw new ProviderError('tokens')
  if (choice?.finish_reason && choice.finish_reason !== 'stop') throw new ProviderError('request')
  const answer = choice?.message?.content
  if (typeof answer !== 'string' || !answer.trim()) throw new ProviderError('invalid')
  return answer.trim()
}
