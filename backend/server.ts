import express, { type ErrorRequestHandler } from 'express'
import { assessments } from './assessments.ts'
import { assistant } from './assistant.ts'
import { ApiError } from './database.ts'

const app = express()
app.disable('x-powered-by')

const origins = (process.env.API_CORS_ORIGINS ?? '').split(',').map(origin => origin.trim())
app.use('/api', (req, res, next) => {
  const origin = req.get('origin')
  res.vary('Origin')
  if (origin && (origins.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) {
    res.set('Access-Control-Allow-Origin', origin)
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.set('Access-Control-Allow-Headers', 'Content-Type')
    if (req.method === 'OPTIONS') return res.status(204).end()
  }
  next()
})

app.use('/api', express.json({ limit: '32kb' }), assessments, assistant)

const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ApiError) {
    res.status(error.status).type('text').send(error.message)
    return
  }
  if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
    res.status(error.status).type('text').send('Corpo da solicitação inválido ou acima do limite permitido.')
    return
  }
  console.error('Erro na API:', error.code ?? error.name)
  res.status(500).type('text').send('Não foi possível concluir a solicitação. Verifique a conexão com o banco.')
}
app.use(handleError)

const port = Number(process.env.API_PORT ?? 5000)
app.listen(port, process.env.API_HOST ?? '127.0.0.1', () => {
  console.log(`API TypeScript disponível na porta ${port}.`)
})
