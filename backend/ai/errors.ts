export type Failure = 'temporary' | 'quota' | 'credentials' | 'request' | 'safety' | 'tokens' | 'timeout' | 'invalid'

export class ProviderError extends Error {
  readonly kind: Failure
  readonly retryAfter: number
  readonly status?: number
  constructor(kind: Failure, retryAfter = 0, status?: number) {
    super(kind)
    this.status = status
    this.kind = kind
    this.retryAfter = retryAfter
  }
}

function delay(value: string | null) {
  if (!value) return 0
  const ms = /^\d+(\.\d+)?$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now()
  return Number.isFinite(ms) ? Math.max(0, ms) : 0
}

export async function readResponse(response: Response) {
  if (response.ok) return response.json()
  const failure = (kind: Failure, retryAfter = 0) => new ProviderError(kind, retryAfter, response.status)
  let data
  try {
    data = await response.json()
  } catch {
    // Gateways may return HTML. The HTTP status still identifies transient failures.
  }
  const error = data?.error
  const reason = [error?.code, error?.type, error?.status, error?.message].filter(v => typeof v === 'string').join(' ')
  if (data?.promptFeedback?.blockReason || /safety|content[_ -]?(filter|policy)|moderat|blocked|prohibited/i.test(reason)) {
    throw failure('safety')
  }
  if (response.status === 413 || /context_length_exceeded|maximum context length|too many input tokens/i.test(reason)) {
    throw failure('tokens')
  }
  const retry = delay(response.headers.get('retry-after'))
  if (response.status === 429) {
    const hints: number[] = [retry]
    for (const resource of ['requests', 'tokens']) {
      if (response.headers.get('x-ratelimit-remaining-' + resource) !== '0') continue
      const reset = response.headers.get('x-ratelimit-reset-' + resource) ?? ''
      const duration = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?(?:(\d+)ms)?$/.exec(reset)
      if (duration) {
        const [, days, hours, minutes, seconds, ms] = duration
        hints.push(Number(days || 0) * 86400000 + Number(hours || 0) * 3600000 +
          Number(minutes || 0) * 60000 + Number(seconds || 0) * 1000 + Number(ms || 0))
      }
    }
    if (Array.isArray(error?.details)) {
      for (const detail of error.details) {
        if (typeof detail?.retryDelay === 'string' && /^\d+(\.\d+)?s$/.test(detail.retryDelay)) {
          hints.push(Number(detail.retryDelay.slice(0, -1)) * 1000)
        }
      }
    }
    throw failure('quota', Math.max(...hints))
  }
  if ([401, 403, 404].includes(response.status) || /API_KEY_INVALID|API key not valid/i.test(reason)) throw failure('credentials')
  if ([500, 502, 503, 504, 408].includes(response.status)) throw failure('temporary', retry)
  throw failure('request')
}
