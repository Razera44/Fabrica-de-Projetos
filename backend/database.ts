import { readFileSync } from 'node:fs'
import { createPool, type Pool, type PoolConnection } from 'mysql2/promise'
import { questions } from '../src/data/questions.js'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const themeIds = new Map([
  ['Backup', 1], ['Antivírus', 2], ['Senhas', 3], ['LGPD', 4]
])

function databaseOptions() {
  if (process.env.DATABASE_URL) return { uri: process.env.DATABASE_URL }
  const legacy = process.env.ConnectionStrings__Local
  if (!legacy) return
  const settings = new Map([...legacy.matchAll(/([^=;]+)\s*=\s*(?:"((?:[^"]|"")*)"|'((?:[^']|'')*)'|([^;]*))/g)]
    .map(([, key, doubleQuoted, singleQuoted, value]) => [
      key.trim().toLowerCase(),
      doubleQuoted?.replaceAll('""', '"') ?? singleQuoted?.replaceAll("''", "'") ?? value?.trim()
    ]))
  return {
    host: settings.get('server') ?? settings.get('host'),
    port: Number(settings.get('port') ?? 3306),
    database: settings.get('database'),
    user: settings.get('user') ?? settings.get('user id') ?? settings.get('uid'),
    password: settings.get('password') ?? settings.get('pwd')
  }
}

const options = databaseOptions()
const serverKeyPath = process.env.MYSQL_SERVER_PUBLIC_KEY_FILE
const pool = options && createPool({
  ...options,
  ...(serverKeyPath && { serverPublicKey: readFileSync(serverKeyPath, 'utf8') }),
  connectionLimit: 10,
  queueLimit: 50,
  decimalNumbers: true
})

const schema = [
  `CREATE TABLE IF NOT EXISTS Empresa (
    Id INT PRIMARY KEY AUTO_INCREMENT,
    Nome VARCHAR(100) NOT NULL UNIQUE
  )`,
  `CREATE TABLE IF NOT EXISTS Pergunta (
    Id INT PRIMARY KEY,
    Texto VARCHAR(300) NOT NULL,
    Categoria INT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS Resposta (
    Id INT PRIMARY KEY,
    PerguntaId INT NOT NULL,
    Texto VARCHAR(300) NOT NULL,
    Opcao INT NOT NULL,
    Peso INT NOT NULL,
    FOREIGN KEY (PerguntaId) REFERENCES Pergunta(Id)
  )`,
  `CREATE TABLE IF NOT EXISTS Avaliacao (
    Id INT PRIMARY KEY AUTO_INCREMENT,
    EmpresaId INT NOT NULL,
    NomeResponsavel VARCHAR(100) NOT NULL,
    DataInicio DATETIME(6) NOT NULL,
    DataFinalizacao DATETIME(6),
    Finalizada TINYINT(1) NOT NULL,
    NotaBackup DECIMAL(5,2),
    NotaAntivirus DECIMAL(5,2),
    NotaSenha DECIMAL(5,2),
    NotaLgpd DECIMAL(5,2),
    NotaGeral DECIMAL(5,2),
    Classificacao INT,
    FOREIGN KEY (EmpresaId) REFERENCES Empresa(Id)
  )`,
  `CREATE TABLE IF NOT EXISTS RespostaAvaliacao (
    Id INT PRIMARY KEY AUTO_INCREMENT,
    AvaliacaoId INT NOT NULL,
    PerguntaId INT NOT NULL,
    RespostaId INT NOT NULL,
    UNIQUE (AvaliacaoId, PerguntaId),
    FOREIGN KEY (AvaliacaoId) REFERENCES Avaliacao(Id),
    FOREIGN KEY (PerguntaId) REFERENCES Pergunta(Id),
    FOREIGN KEY (RespostaId) REFERENCES Resposta(Id)
  )`
]

async function initialize(db: Pool) {
  for (const statement of schema) {
    await db.query(`${statement} ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
  }
  const questionRows = questions.map(({ text, theme }, index) => [index + 1, text, themeIds.get(theme)])
  const answerRows = questions.flatMap(({ options }, index) =>
    options.map((text, option) => [index * 3 + option + 1, index + 1, text, option + 1, 100 - 50 * option])
  )
  await db.query('INSERT IGNORE INTO Pergunta (Id, Texto, Categoria) VALUES ?', [questionRows])
  await db.query('INSERT IGNORE INTO Resposta (Id, PerguntaId, Texto, Opcao, Peso) VALUES ?', [answerRows])
}

let initialization: Promise<void> | undefined

export async function database() {
  if (!pool) throw new ApiError(503, 'Configure DATABASE_URL para habilitar a sincronização de avaliações.')
  initialization ??= initialize(pool).catch((error: unknown) => {
    initialization = undefined
    throw error
  })
  await initialization
  return pool
}

export async function transaction<T>(work: (connection: PoolConnection) => Promise<T>) {
  const connection = await (await database()).getConnection()
  try {
    await connection.beginTransaction()
    const result = await work(connection)
    await connection.commit()
    return result
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}
