import Anthropic from '@anthropic-ai/sdk'

/**
 * Cliente de Claude (API de Anthropic) compartido por las rutas de IA.
 *
 * Variables de entorno:
 * - ANTHROPIC_API_KEY (obligatoria): clave de https://platform.claude.com
 * - ANTHROPIC_MODEL (opcional): modelo a usar. Por defecto, claude-opus-5-5.
 */
export const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5'

// Modelos que admiten el reintento automático en servidor si Claude rechaza la petición
const MODELS_WITH_FALLBACK = new Set([
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5',
  'claude-fable-5-1',
  'claude-fable-5-2',
])

export class ClaudeNotConfiguredError extends Error {
  constructor() {
    super('Falta la variable de entorno ANTHROPIC_API_KEY')
    this.name = 'ClaudeNotConfiguredError'
  }
}

export class ClaudeRefusalError extends Error {
  constructor() {
    super('Claude no ha podido procesar esta petición')
    this.name = 'ClaudeRefusalError'
  }
}

let client: Anthropic | null = null

function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new ClaudeNotConfiguredError()
  }
  if (!client) {
    client = new Anthropic()
  }
  return client
}

type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp'

/**
 * Convierte un data URL (o base64 suelto) en un bloque de imagen para Claude.
 */
export function imageBlockFromBase64(imageBase64: string): Anthropic.Beta.BetaImageBlockParam {
  const match = imageBase64.match(/^data:(image\/[a-zA-Z+.-]+);base64,([\s\S]*)$/)
  const rawType = match?.[1]?.toLowerCase() ?? 'image/jpeg'
  const data = (match?.[2] ?? imageBase64).replace(/\s/g, '')
  const allowed: ImageMediaType[] = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
  const mediaType: ImageMediaType = rawType === 'image/jpg'
    ? 'image/jpeg'
    : (allowed.includes(rawType as ImageMediaType) ? (rawType as ImageMediaType) : 'image/jpeg')

  return {
    type: 'image',
    source: { type: 'base64', media_type: mediaType, data },
  }
}

interface AskClaudeOptions {
  system: string
  content: string | Anthropic.Beta.BetaContentBlockParam[]
  maxTokens?: number
  effort?: 'low' | 'medium' | 'high'
}

/**
 * Envía una petición a Claude y devuelve el texto de la respuesta.
 */
export async function askClaude({
  system,
  content,
  maxTokens = 16000,
  effort = 'medium',
}: AskClaudeOptions): Promise<string> {
  const anthropic = getClient()
  const useFallback = MODELS_WITH_FALLBACK.has(CLAUDE_MODEL)

  const response = await anthropic.beta.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content }],
    output_config: { effort },
    ...(useFallback
      ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
      : {}),
  })

  if (response.stop_reason === 'refusal') {
    throw new ClaudeRefusalError()
  }

  return response.content
    .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text')
    .map((block) => block.text)
    .join('')
    .trim()
}

/**
 * Extrae y parsea el JSON de una respuesta (tolera bloques ```json y texto alrededor).
 */
export function parseJsonResponse<T>(text: string): T {
  let cleaned = text.trim()
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '').trim()
  }
  try {
    return JSON.parse(cleaned) as T
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T
    }
    throw new Error('La respuesta de la IA no es JSON válido')
  }
}

/**
 * Traduce errores de Claude a una respuesta HTTP con mensaje en español.
 */
export function claudeErrorToResponse(error: unknown): { status: number; error: string } | null {
  if (error instanceof ClaudeNotConfiguredError) {
    return { status: 503, error: 'La IA no está configurada en el servidor (falta ANTHROPIC_API_KEY).' }
  }
  if (error instanceof ClaudeRefusalError) {
    return { status: 422, error: 'La IA no ha podido procesar esta petición. Prueba con otra imagen o datos.' }
  }
  if (error instanceof Anthropic.AuthenticationError) {
    return { status: 503, error: 'La clave de la API de Claude no es válida.' }
  }
  if (error instanceof Anthropic.RateLimitError) {
    return { status: 429, error: 'Demasiadas peticiones a la IA. Espera un momento y vuelve a intentarlo.' }
  }
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return { status: 504, error: 'La IA tardó demasiado en responder. Inténtalo de nuevo.' }
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return { status: 503, error: 'Error de conexión con el servicio de IA.' }
  }
  if (error instanceof Anthropic.APIError) {
    return { status: 502, error: 'El servicio de IA devolvió un error. Inténtalo de nuevo.' }
  }
  return null
}
