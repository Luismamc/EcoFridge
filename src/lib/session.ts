import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import type { PrismaClient } from '@prisma/client'
import { authOptions } from '@/lib/auth'
import { getDb, DatabaseConfigError } from '@/lib/db'

type AuthOk = { ok: true; db: PrismaClient; userId: string }
type AuthFail = { ok: false; response: NextResponse }

/**
 * Para usar al principio de cada ruta de la API:
 *   const auth = await requireUser()
 *   if (!auth.ok) return auth.response
 *   const { db, userId } = auth
 */
export async function requireUser(): Promise<AuthOk | AuthFail> {
  const session = await getServerSession(authOptions)
  const userId = session?.user?.id
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Inicia sesión para continuar' }, { status: 401 }),
    }
  }
  try {
    const db = await getDb()
    return { ok: true, db, userId }
  } catch (error) {
    const msg = error instanceof DatabaseConfigError ? error.message : 'Base de datos no disponible'
    console.error('[DB]', error)
    return { ok: false, response: NextResponse.json({ error: msg }, { status: 503 }) }
  }
}
