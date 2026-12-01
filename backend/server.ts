import app from './app.ts'

const port = Number(process.env.API_PORT ?? 5000)
app.listen(port, process.env.API_HOST ?? '127.0.0.1', () => {
  console.log(`API TypeScript disponível na porta ${port}.`)
})
