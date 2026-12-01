import { Router } from 'express'
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { ApiError, database, transaction } from './database.ts'

export const assessments = Router()

const categories = ['Backup', 'Antivirus', 'Senha', 'Lgpd'] as const
const options = ['Bom', 'Media', 'Ruim']
const classifications = ['Bom', 'Mediano', 'Critico']

interface Assessment extends RowDataPacket {
  avaliacaoId: number
  nomeEmpresa: string
  nomeResponsavel: string
  dataInicio: Date
  dataFinalizacao: Date | null
  finalizada: number
  notaBackup: number | null
  notaAntivirus: number | null
  notaSenha: number | null
  notaLgpd: number | null
  notaGeral: number | null
  classificacao: number | null
}

const assessmentQuery = `
  SELECT a.Id AS avaliacaoId, e.Nome AS nomeEmpresa, a.NomeResponsavel AS nomeResponsavel,
    a.DataInicio AS dataInicio, a.DataFinalizacao AS dataFinalizacao, a.Finalizada AS finalizada,
    a.NotaBackup AS notaBackup, a.NotaAntivirus AS notaAntivirus, a.NotaSenha AS notaSenha,
    a.NotaLgpd AS notaLgpd, a.NotaGeral AS notaGeral, a.Classificacao AS classificacao
  FROM Avaliacao a JOIN Empresa e ON e.Id = a.EmpresaId WHERE a.Id = ?
`

function positiveId(value: unknown, message: string) {
  const id = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  if (typeof id !== 'number' || !Number.isInteger(id) || id < 1 || id > 2147483647) {
    throw new ApiError(400, message)
  }
  return id
}

function name(value: unknown, label: string) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text) throw new ApiError(400, `O nome ${label} é obrigatório.`)
  if ([...text].length > 100) throw new ApiError(400, `O nome ${label} deve ter até 100 caracteres.`)
  return text
}

function found<T>(row: T | undefined, message: string): T {
  if (!row) throw new ApiError(400, message)
  return row
}

function editable(assessment: Assessment) {
  if (assessment.finalizada) throw new ApiError(400, 'Esta avaliação já foi finalizada.')
}

function result(assessment: Assessment) {
  const { finalizada, classificacao, ...fields } = assessment
  if (!finalizada || classificacao === null) throw new ApiError(400, 'Esta avaliação ainda não foi finalizada.')
  return { ...fields, classificacao: classifications[classificacao - 1] }
}

async function lockAssessment(db: PoolConnection, id: number) {
  await db.execute('SELECT Id FROM Avaliacao WHERE Id = ? FOR UPDATE', [id])
  const [rows] = await db.execute<Assessment[]>(assessmentQuery, [id])
  return found(rows[0], 'Não existe nenhuma avaliação com este Id.')
}

assessments.get('/empresa/Listar', async (_req, res) => {
  const [rows] = await (await database()).query('SELECT Id AS id, Nome AS nome FROM Empresa ORDER BY Nome')
  res.json(rows)
})

assessments.post('/empresa/Cadastrar', async (req, res) => {
  const nome = name(req.body?.nome, 'da empresa')
  const db = await database()
  try {
    await db.execute('INSERT INTO Empresa (Nome) VALUES (?)', [nome])
  } catch (error) {
    if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
      throw new ApiError(400, 'Já existe uma empresa com este nome.')
    }
    throw error
  }
  res.status(201).end()
})

interface QuestionRow extends RowDataPacket {
  id: number
  texto: string
  categoria: number
  respostaId: number
  respostaTexto: string
  opcao: number
}

function groupQuestions(rows: QuestionRow[]) {
  const questions = new Map<number, {
    id: number
    texto: string
    categoria: typeof categories[number]
    respostas: { id: number; texto: string; opcao: string }[]
  }>()
  for (const row of rows) {
    let question = questions.get(row.id)
    if (!question) {
      question = { id: row.id, texto: row.texto, categoria: categories[row.categoria - 1], respostas: [] }
      questions.set(row.id, question)
    }
    question.respostas.push({ id: row.respostaId, texto: row.respostaTexto, opcao: options[row.opcao - 1] })
  }
  return [...questions.values()]
}

assessments.post('/avaliacao/Iniciar', async (req, res) => {
  const empresaId = positiveId(req.body?.empresaId, 'Id da empresa inválido.')
  const nomeResponsavel = name(req.body?.nomeResponsavel, 'do responsável')
  const started = await transaction(async db => {
    const [companies] = await db.execute<(RowDataPacket & { nome: string })[]>(
      'SELECT Nome AS nome FROM Empresa WHERE Id = ?', [empresaId]
    )
    const company = found(companies[0], 'Não existe nenhuma empresa com este Id.')
    const [rows] = await db.query<QuestionRow[]>(`
      SELECT p.Id AS id, p.Texto AS texto, p.Categoria AS categoria,
        r.Id AS respostaId, r.Texto AS respostaTexto, r.Opcao AS opcao
      FROM Pergunta p JOIN Resposta r ON r.PerguntaId = p.Id ORDER BY p.Id, r.Opcao
    `)
    const [created] = await db.execute<ResultSetHeader>(
      'INSERT INTO Avaliacao (EmpresaId, NomeResponsavel, DataInicio, Finalizada) VALUES (?, ?, NOW(6), 0)',
      [empresaId, nomeResponsavel]
    )
    return {
      avaliacaoId: created.insertId, empresaId, nomeEmpresa: company.nome,
      nomeResponsavel, perguntas: groupQuestions(rows)
    }
  })
  res.json(started)
})

assessments.post('/avaliacao/Responder', async (req, res) => {
  const id = positiveId(req.body?.avaliacaoId, 'Id inválido.')
  const perguntaId = positiveId(req.body?.perguntaId, 'Id da pergunta inválido.')
  const respostaId = positiveId(req.body?.respostaId, 'Id da resposta inválido.')
  await transaction(async db => {
    editable(await lockAssessment(db, id))
    const [questions] = await db.execute<RowDataPacket[]>('SELECT Id FROM Pergunta WHERE Id = ?', [perguntaId])
    found(questions[0], 'Não existe nenhuma pergunta com este Id.')
    const [answers] = await db.execute<RowDataPacket[]>(
      'SELECT Id FROM Resposta WHERE Id = ? AND PerguntaId = ?', [respostaId, perguntaId]
    )
    found(answers[0], 'A resposta informada não pertence a esta pergunta.')
    await db.execute(`
      INSERT INTO RespostaAvaliacao (AvaliacaoId, PerguntaId, RespostaId) VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE RespostaId = ?
    `, [id, perguntaId, respostaId, respostaId])
  })
  res.json('Resposta registrada com sucesso.')
})

function roundToEven(numerator: number, denominator: number) {
  const quotient = Math.floor(numerator / denominator)
  const remainder = numerator % denominator
  return quotient + Number(remainder * 2 > denominator || (remainder * 2 === denominator && quotient % 2 === 1))
}

interface ScoreRow extends RowDataPacket {
  categoria: number
  total: number
  respondidas: number
  pontos: number
}

assessments.post('/avaliacao/Finalizar', async (req, res) => {
  const id = positiveId(req.query.id, 'Id inválido.')
  const completed = await transaction(async db => {
    editable(await lockAssessment(db, id))
    const [rows] = await db.execute<ScoreRow[]>(`
      SELECT p.Categoria AS categoria, COUNT(*) AS total, COUNT(r.Id) AS respondidas, SUM(r.Peso) AS pontos
      FROM Pergunta p LEFT JOIN RespostaAvaliacao ra ON ra.PerguntaId = p.Id AND ra.AvaliacaoId = ?
      LEFT JOIN Resposta r ON r.Id = ra.RespostaId AND r.PerguntaId = p.Id GROUP BY p.Categoria
    `, [id])
    if (rows.some(row => row.respondidas !== row.total)) {
      throw new ApiError(400, 'Responda todas as perguntas antes de finalizar a avaliação.')
    }
    const [backup, antivirus, senha, lgpd] = categories.map((category, index) => {
      const row = found(rows.find(item => item.categoria === index + 1), `Não há respostas para a categoria ${category}.`)
      return roundToEven(row.pontos * 100, row.total)
    })
    const geral = roundToEven(backup * 30 + senha * 25 + antivirus * 20 + lgpd * 25, 10000)
    const classificacao = geral >= 75 ? 1 : geral >= 50 ? 2 : 3
    await db.execute(`
      UPDATE Avaliacao SET NotaBackup = ?, NotaAntivirus = ?, NotaSenha = ?, NotaLgpd = ?,
        NotaGeral = ?, Classificacao = ?, DataFinalizacao = NOW(6), Finalizada = 1 WHERE Id = ?
    `, [backup / 100, antivirus / 100, senha / 100, lgpd / 100, geral, classificacao, id])
    const [updated] = await db.execute<Assessment[]>(assessmentQuery, [id])
    return result(updated[0])
  })
  res.json(completed)
})

assessments.get('/avaliacao/Resultado/:id', async (req, res) => {
  const id = positiveId(req.params.id, 'Id inválido.')
  const [rows] = await (await database()).execute<Assessment[]>(assessmentQuery, [id])
  res.json(result(found(rows[0], 'Não existe nenhuma avaliação com este Id.')))
})
