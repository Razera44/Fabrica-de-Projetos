import { createHash } from 'node:crypto'
import { ApiError } from '../database.ts'
import { configuration, type Prompt, type Provider } from './config.ts'
import { ProviderError } from './errors.ts'
import { gemini } from './providers/gemini.ts'
import { groq } from './providers/groq.ts'

const adapters = { gemini, groq }
interface Health { identity: string; until: number; failures: number; probing: boolean }
// At most two entries per warm process. No prompts or credentials are retained.
const health = new Map<Provider, Health>()

function stateFor(name: Provider, model: string, key: string) {
  const identity = createHash('sha256').update(JSON.stringify([model, key])).digest('hex')
  let state = health.get(name)
  if (state?.identity !== identity) {
    state = { identity, until: 0, failures: 0, probing: false }
    health.set(name, state)
  }
  return state
}

const timeout = () => new ApiError(504, 'O assistente demorou demais para responder. Tente novamente.')

export async function generateAnswer(prompt: Prompt) {
  const config = configuration()
  if (!config.providers.size) throw new ApiError(503, 'Configure um provedor de IA no servidor para usar o assistente.')
  const deadline = performance.now() + config.requestTimeout
  let attempts = 0
  let last: ProviderError | undefined
  for (const [name, { model, key }] of config.providers) {
    if (attempts >= config.attempts) break
    const state = stateFor(name, model, key)
    if (state.until > Date.now() || state.probing) {
      const reason = state.probing ? 'recovery_check' : state.until === Infinity ? 'configuration' : 'cooldown'
      console.warn('assistente.ignorado', { provider: name, reason })
      continue
    }
    const remaining = Math.ceil(deadline - performance.now())
    if (remaining <= 0) throw timeout()
    const signal = AbortSignal.timeout(Math.min(config.providerTimeout, remaining))
    const failuresAtStart = state.failures
    const probe = failuresAtStart > 0
    if (probe) state.probing = true
    attempts++
    try {
      const answer = await adapters[name]({ model, key }, prompt, signal)
      if (signal.aborted || performance.now() >= deadline) throw new ProviderError('timeout')
      if (state.failures === failuresAtStart) {
        state.until = 0
        state.failures = 0
      }
      return answer
    } catch (error) {
      last = error instanceof ProviderError ? error :
        signal.aborted ? new ProviderError('timeout') :
        new ProviderError(error instanceof SyntaxError ? 'invalid' : 'temporary')
      console.warn('assistente.falha', { provider: name, status: last.status ?? null, reason: last.kind })
      if (last.kind === 'safety') throw new ApiError(502, 'O assistente recusou esta solicitação. Tente reformular a pergunta.')
      if (last.kind === 'tokens') throw new ApiError(502, 'O limite de tokens foi atingido. Tente perguntar sobre um tema de cada vez.')
      if (last.kind === 'request') throw new ApiError(502, 'O provedor recusou a solicitação.')
      state.failures++
      const backoff = Math.min(86400000, config.cooldown * 2 ** Math.min(state.failures - 1, 16) * (1 + Math.random() / 4))
      const until = last.kind === 'credentials' ? Infinity : Date.now() + Math.max(backoff, last.retryAfter)
      state.until = Math.max(state.until, until)
      if (signal.aborted && remaining <= config.providerTimeout) throw timeout()
    } finally {
      if (probe) state.probing = false
    }
  }
  if (performance.now() >= deadline || last?.kind === 'timeout') throw timeout()
  throw new ApiError(502, 'O assistente está indisponível. Tente novamente em alguns instantes.')
}
