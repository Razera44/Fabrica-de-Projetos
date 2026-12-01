import { once } from 'node:events'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import app from '../api/assistente.ts'

// Keep test outcomes independent of developer credentials on disk.
vi.mock('node:fs', async importOriginal => {
  const fs = await importOriginal()
  return { ...fs, readFileSync: (path, ...args) => path === 'backend/ai.local.json'
    ? '{"AI":{}}' : fs.readFileSync(path, ...args) }
})

const localFetch = globalThis.fetch
let server, endpoint, upstream
let sequence = 0
const question = { pergunta: 'Como melhorar?', empresa: 'Oficina', notas: { Backup: 20 } }
const result = {
  gemini: { candidates: [{ finishReason: 'STOP', content: { parts: [{ thought: true, text: 'privado' }, { text: 'Resposta Gemini' }] } }] },
  groq: { choices: [{ finish_reason: 'stop', message: { content: 'Resposta Groq' } }] }
}
const ok = provider => Response.json(result[provider])
const failure = (status, headers) => Response.json({ error: { message: 'detalhe confidencial' } }, { status, headers })
function post(body = question) {
  return localFetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
}
function order() {
  return upstream.mock.calls.map(([url]) => new URL(url).hostname)
}
const hosts = { gemini: 'generativelanguage.googleapis.com', groq: 'api.groq.com' }

beforeAll(async () => {
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  endpoint = `http://127.0.0.1:${server.address().port}/api/assistente`
})
afterAll(() => new Promise(resolve => server.close(resolve)))
beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  sequence++
  for (const name of ['AI_API_KEY', 'AI_MODEL', 'AI_PROVIDER_PRIORITY', 'AI_REQUEST_TIMEOUT_MS',
    'AI_PROVIDER_TIMEOUT_MS', 'AI_MAX_ATTEMPTS', 'AI_COOLDOWN_MS']) vi.stubEnv(name, '')
  for (const provider of ['GEMINI', 'GROQ']) {
    vi.stubEnv(provider + '_ENABLED', 'true')
    vi.stubEnv(provider + '_API_KEY', 'chave-ficticia-' + sequence)
    vi.stubEnv(provider + '_MODEL', 'modelo-de-teste')
  }
  upstream = vi.fn()
  vi.stubGlobal('fetch', upstream)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it.each(['gemini', 'groq'])('preserva o contrato HTTP usando %s', async provider => {
  vi.stubEnv('AI_PROVIDER_PRIORITY', provider)
  upstream.mockResolvedValueOnce(ok(provider))
  const res = await post()
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ resposta: provider === 'gemini' ? 'Resposta Gemini' : 'Resposta Groq' })
  expect(order()).toEqual([hosts[provider]])
})

it.each([['gemini', 'groq'], ['groq', 'gemini']])('alterna de %s para %s após 429 em sequência', async (first, second) => {
  vi.stubEnv('AI_PROVIDER_PRIORITY', [first, second].join(','))
  let release
  upstream.mockImplementationOnce(() => new Promise(resolve => { release = resolve })).mockResolvedValueOnce(ok(second))
  const pending = post()
  await vi.waitFor(() => expect(release).toBeTypeOf('function'))
  expect(order()).toEqual([hosts[first]])
  release(failure(429))
  expect((await pending).status).toBe(200)
  expect(order()).toEqual([hosts[first], hosts[second]])
})

it.each([{}, { contexto: { tema: 'Backup', nota: 20, acao: 'Teste a restauração.', resposta: 'Sem cópia' } }])(
  'envia instruções e contexto idênticos durante o fallback', async extra => {
    upstream.mockResolvedValueOnce(failure(503)).mockResolvedValueOnce(ok('groq'))
    expect((await post({ ...question, ...extra, responsavel: 'DADO PRIVADO' })).status).toBe(200)
    const [google, groq] = upstream.mock.calls.map(([, init]) => JSON.parse(init.body))
    const instruction = google.systemInstruction.parts[0].text
    const prompt = google.contents[0].parts[0].text
    expect(groq.messages).toEqual([{ role: 'system', content: instruction }, { role: 'user', content: prompt }])
    for (const text of ['português brasileiro', 'sem Markdown', '120 palavras', 'LGPD']) expect(instruction).toContain(text)
    expect(prompt).toContain(question.pergunta)
    expect(prompt).toContain(extra.contexto ? JSON.stringify(extra.contexto) : 'Empresa: Oficina. Notas: {"Backup":20}')
    expect(prompt).not.toContain('DADO PRIVADO')
    if (extra.contexto) expect(prompt).not.toContain('Oficina')
  })

it('respeita Retry-After e volta ao Gemini após o cooldown', async () => {
  let now = Date.now()
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  vi.stubEnv('AI_COOLDOWN_MS', '1')
  upstream.mockResolvedValueOnce(failure(429, { 'Retry-After': '120' }))
    .mockResolvedValueOnce(ok('groq')).mockResolvedValueOnce(ok('groq')).mockResolvedValueOnce(ok('gemini'))
  await post()
  now += 119999
  await post()
  now += 1
  await post()
  expect(order()).toEqual([hosts.gemini, hosts.groq, hosts.groq, hosts.gemini])
})

it.each([401, 403, 404])('suspende a configuração inválida após HTTP %i', async status => {
  upstream.mockResolvedValueOnce(failure(status)).mockResolvedValueOnce(ok('groq')).mockResolvedValueOnce(ok('groq'))
  await post()
  await post()
  expect(order()).toEqual([hosts.gemini, hosts.groq, hosts.groq])
})

it('sanitiza erros dos dois provedores e mantém as chaves nos cabeçalhos', async () => {
  upstream.mockResolvedValueOnce(failure(500)).mockResolvedValueOnce(failure(504))
  const log = vi.spyOn(console, 'error')
  const res = await post()
  expect(res.status).toBe(502)
  const detail = await res.text()
  expect(detail).toMatch(/indisponível/)
  expect(detail).not.toMatch(/detalhe confidencial|chave-ficticia/)
  for (const [url, init] of upstream.mock.calls) {
    expect(JSON.stringify(init.headers)).toContain('chave-ficticia')
    expect(url + init.body).not.toContain('chave-ficticia')
  }
  expect(log).not.toHaveBeenCalled()
  expect(console.warn.mock.calls).toEqual([
    ['assistente.falha', { provider: 'gemini', status: 500, reason: 'temporary' }],
    ['assistente.falha', { provider: 'groq', status: 504, reason: 'temporary' }]
  ])
})
it.each([['GEMINI_ENABLED', 'false'], ['GEMINI_API_KEY', '']])('ignora provedor com %s=%s', async (key, value) => {
  vi.stubEnv(key, value)
  upstream.mockResolvedValueOnce(ok('groq'))
  expect((await post()).status).toBe(200)
  expect(order()).toEqual([hosts.groq])
})
it('aceita chave e modelo legados', async () => {
  vi.stubEnv('GEMINI_API_KEY', '')
  vi.stubEnv('GEMINI_MODEL', '')
  vi.stubEnv('AI_API_KEY', 'teste-legado')
  vi.stubEnv('AI_MODEL', 'modelo-legado')
  upstream.mockResolvedValueOnce(ok('gemini'))
  expect((await post()).status).toBe(200)
  const [url, init] = upstream.mock.calls[0]
  expect(url).toContain('modelo-legado:')
  expect(init.headers['x-goog-api-key']).toBe('teste-legado')
})
function stalled(_url, { signal }) {
  return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
}
it('aborta a tentativa individual e consulta o segundo provedor', async () => {
  vi.stubEnv('AI_PROVIDER_TIMEOUT_MS', '20')
  upstream.mockImplementationOnce(stalled).mockResolvedValueOnce(ok('groq'))
  expect((await post()).status).toBe(200)
  expect(order()).toEqual([hosts.gemini, hosts.groq])
})
it('encerra no prazo global', async () => {
  vi.stubEnv('AI_REQUEST_TIMEOUT_MS', '25')
  upstream.mockImplementation(stalled)
  expect((await post()).status).toBe(504)
  expect(upstream).toHaveBeenCalledTimes(1)
})
it.each([new Response('{'), Response.json({}), Response.json({ candidates: [{ content: { parts: [] } }] })])(
  'recupera de resposta inválida', async invalid => {
    upstream.mockResolvedValueOnce(invalid).mockResolvedValueOnce(ok('groq'))
    expect((await post()).status).toBe(200)
    expect(order()).toEqual([hosts.gemini, hosts.groq])
  })
it.each([
  ['gemini', { promptFeedback: { blockReason: 'SAFETY' } }, 200],
  ['gemini', { candidates: [{ finishReason: 'SAFETY' }] }, 200],
  ['groq', { choices: [{ finish_reason: 'content_filter' }] }, 200],
  ['groq', { choices: [{ message: { refusal: 'Recusado' } }] }, 200],
  ['groq', { error: { code: 'content_policy_violation' } }, 403]
])('respeita a recusa de segurança de %s', async (provider, body, status) => {
  vi.stubEnv('AI_PROVIDER_PRIORITY', provider === 'groq' ? 'groq,gemini' : 'gemini,groq')
  upstream.mockResolvedValueOnce(Response.json(body, { status }))
  expect(await (await post()).text()).toContain('recusou')
  expect(upstream).toHaveBeenCalledTimes(1)
})
it('respeita o limite de tentativas', async () => {
  vi.stubEnv('AI_MAX_ATTEMPTS', '1')
  upstream.mockRejectedValueOnce(new TypeError('conexão'))
  expect((await post()).status).toBe(502)
  expect(upstream).toHaveBeenCalledTimes(1)
})
it.each([{ pergunta: ' ' }, { pergunta: 'Ajuda', contexto: { nota: -1 } }])('valida entrada antes de qualquer chamada', async body => {
  expect((await post(body)).status).toBe(400)
  expect(upstream).not.toHaveBeenCalled()
})
it('envia apenas uma sondagem durante a recuperação concorrente', async () => {
  let now = Date.now()
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  vi.stubEnv('AI_COOLDOWN_MS', '10')
  let recover
  upstream.mockResolvedValueOnce(failure(502)).mockResolvedValueOnce(ok('groq'))
    .mockImplementationOnce(() => new Promise(resolve => { recover = resolve }))
    .mockResolvedValueOnce(ok('groq'))
  await post()
  now += 20
  const probe = post()
  await vi.waitFor(() => expect(recover).toBeTypeOf('function'))
  expect((await post()).status).toBe(200)
  recover(ok('gemini'))
  expect((await probe).status).toBe(200)
  expect(order()).toEqual([hosts.gemini, hosts.groq, hosts.gemini, hosts.groq])
})
it.each([
  ['gemini', { candidates: [{ finishReason: 'MAX_TOKENS' }] }],
  ['groq', { choices: [{ finish_reason: 'length' }] }]
])('descarta uma resposta parcial de %s por limite de tokens', async (provider, body) => {
  vi.stubEnv('AI_PROVIDER_PRIORITY', provider === 'gemini' ? 'gemini,groq' : 'groq,gemini')
  upstream.mockResolvedValueOnce(Response.json(body))
  expect(await (await post()).text()).toContain('limite de tokens')
  expect(upstream).toHaveBeenCalledTimes(1)
})
