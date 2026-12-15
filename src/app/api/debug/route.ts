import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { getDb, getDbInfo } from '@/lib/db'

// Diagnóstico de la conexión. No devuelve datos de ningún usuario.
// Solo responde si DEBUG_TOKEN está definido en el servidor y la petición
// envía la cabecera `Authorization: Bearer <DEBUG_TOKEN>`. En cualquier otro
// caso devuelve 404, como si no existiera.
function isAuthorized(request: NextRequest): boolean {
  const expected = process.env.DEBUG_TOKEN
  if (!expected) return false

  const header = request.headers.get('authorization') ?? ''
  const provided = header.startsWith('Bearer ') ? header.slice(7) : ''

  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const info: Record<string, string> = {
    tursoUrl: process.env.TURSO_DATABASE_URL ? '✅ Configurada' : '❌ NO configurada',
    tursoToken: process.env.TURSO_AUTH_TOKEN ? '✅ Configurado' : '❌ NO configurado',
    nextAuthSecret: process.env.NEXTAUTH_SECRET ? '✅ Configurado' : '❌ NO configurado',
    nodeEnv: process.env.NODE_ENV || 'unknown',
    vercel: process.env.VERCEL ? 'yes' : 'no',
  }

  const dbInfo = getDbInfo()
  info.storage = dbInfo.usingTurso
    ? '✅ Turso (PERMANENTE)'
    : dbInfo.storage === 'sqlite-local'
      ? 'ℹ️ SQLite local (desarrollo)'
      : '❌ Sin base de datos configurada'

  try {
    const db = await getDb()
    await db.user.count()
    info.dbStatus = '✅ Conectada y migraciones aplicadas'
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error)
    info.dbStatus = /no such table/i.test(msg)
      ? '❌ Faltan migraciones: ejecuta "npm run db:migrate:deploy"'
      : `❌ ${msg}`
  }

  return NextResponse.json(info, { headers: { 'Cache-Control': 'no-store' } })
}
