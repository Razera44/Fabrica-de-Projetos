import { readFileSync } from 'node:fs'
import { ApiError } from '../database.ts'

function localConfiguration(): { ApiKey?: string; Model?: string } {
  try {
    const local = JSON.parse(readFileSync('backend/ai.local.json', 'utf8'))?.AI ?? {}
    if ((local.ApiKey !== undefined && typeof local.ApiKey !== 'string') ||
        (local.Model !== undefined && typeof local.Model !== 'string')) invalid()
    return local
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
    invalid()
  }
}

export type Provider = 'gemini' | 'groq'
export interface Credentials { key: string; model: string }
export interface Prompt { instruction: string; prompt: string }

function invalid(): never {
  throw new ApiError(503, 'Verifique a configuração do assistente no servidor.')
}

function integer(name: string, fallback: number, max: number) {
  const value = process.env[name]?.trim()
  if (!value) return fallback
  const number = Number(value)
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < 1 || number > max) invalid()
  return number
}

function enabled(name: string) {
  const value = process.env[name]?.trim().toLowerCase()
  if (value && value !== 'true' && value !== 'false') invalid()
  return value !== 'false'
}

export function configuration() {
  const priority = (process.env.AI_PROVIDER_PRIORITY?.trim() || 'gemini,groq').split(',').map(s => s.trim())
  const providers = new Map<Provider, Credentials>()
  for (const name of new Set(priority)) {
    if (name !== 'gemini' && name !== 'groq') invalid()
    if (!enabled(name.toUpperCase() + '_ENABLED')) continue
    let key = process.env[name.toUpperCase() + '_API_KEY']?.trim()
    let model = process.env[name.toUpperCase() + '_MODEL']?.trim()
    if (name === 'gemini') {
      key ||= process.env.AI_API_KEY?.trim()
      model ||= process.env.AI_MODEL?.trim()
      if (!key || !model) {
        const local = localConfiguration()
        key ||= local.ApiKey?.trim()
        model ||= local.Model?.trim()
      }
    }
    if (key && model && key !== 'COLE_SUA_API_KEY_AQUI') providers.set(name, { key, model })
  }
  return {
    providers,
    requestTimeout: integer('AI_REQUEST_TIMEOUT_MS', 45000, 50000),
    providerTimeout: integer('AI_PROVIDER_TIMEOUT_MS', 20000, 50000),
    attempts: integer('AI_MAX_ATTEMPTS', 2, 2),
    cooldown: integer('AI_COOLDOWN_MS', 60000, 86400000)
  }
}
