import { PrismaClient } from '@prisma/client'

/**
 * Conexión a la base de datos.
 *
 * - Producción (Vercel): SIEMPRE Turso. Si faltan TURSO_DATABASE_URL / TURSO_AUTH_TOKEN
 *   se lanza un error claro en vez de guardar en /tmp (donde los datos se pierden).
 * - Desarrollo local: SQLite en DATABASE_URL (por defecto prisma/dev.db).
 *
 * Las tablas ya no se crean al arrancar: las crean las migraciones de prisma/migrations
 * (scripts/migrate.mjs, que se ejecuta en cada build).
 */

const TURSO_URL = process.env.TURSO_DATABASE_URL
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN
const usingTurso = !!(TURSO_URL && TURSO_TOKEN)
const isDeployed = !!process.env.VERCEL || process.env.NODE_ENV === 'production'

// Prisma necesita DATABASE_URL aunque se use el adaptador de Turso
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'file:./dev.db'
}

export class DatabaseConfigError extends Error {}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

async function createPrismaClient(): Promise<PrismaClient> {
  if (usingTurso) {
    const { PrismaLibSQL } = await import('@prisma/adapter-libsql')
    const adapter = new PrismaLibSQL({ url: TURSO_URL!, authToken: TURSO_TOKEN! })
    console.log('[DB] PrismaClient → Turso')
    return new PrismaClient({ adapter })
  }

  if (isDeployed && !process.env.ALLOW_LOCAL_SQLITE) {
    throw new DatabaseConfigError(
      'Base de datos no configurada: faltan TURSO_DATABASE_URL y TURSO_AUTH_TOKEN. ' +
        'Sin ellas los datos no se guardarían de forma permanente.'
    )
  }

  console.log(`[DB] PrismaClient → SQLite local (${process.env.DATABASE_URL})`)
  return new PrismaClient()
}

export async function getDb(): Promise<PrismaClient> {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = await createPrismaClient()
  }
  return globalForPrisma.prisma
}

export function getDbInfo() {
  return {
    tursoUrl: TURSO_URL ? 'SET' : 'NOT SET',
    tursoToken: TURSO_TOKEN ? 'SET' : 'NOT SET',
    usingTurso,
    storage: usingTurso ? 'turso' : isDeployed ? 'sin configurar' : 'sqlite-local',
  }
}
