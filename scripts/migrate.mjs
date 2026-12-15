#!/usr/bin/env node
/**
 * Aplica las migraciones de prisma/migrations a la base de datos.
 *
 * - Con TURSO_DATABASE_URL + TURSO_AUTH_TOKEN: las aplica a Turso (Prisma Migrate
 *   no habla con Turso directamente). Lleva el registro en la tabla "_ecofridge_migrations".
 * - Sin Turso en Vercel: falla, para no desplegar una app que guardaría datos en /tmp.
 * - Sin Turso en local: ejecuta `prisma migrate deploy` sobre DATABASE_URL (SQLite local).
 *
 * Se ejecuta solo en cada `npm run build` (y por tanto en cada despliegue de Vercel).
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const migrationsDir = join(root, 'prisma', 'migrations')
const BASELINE = '20261208000000_baseline'

const url = process.env.TURSO_DATABASE_URL
const authToken = process.env.TURSO_AUTH_TOKEN

if (!url || !authToken) {
  if (process.env.VERCEL) {
    console.error(
      '\n[migrate] ❌ Faltan TURSO_DATABASE_URL y/o TURSO_AUTH_TOKEN en Vercel.\n' +
        '          Sin ellas los datos se perderían. Añádelas en Settings → Environment Variables.\n'
    )
    process.exit(1)
  }
  if (!process.env.DATABASE_URL) process.env.DATABASE_URL = 'file:./dev.db'
  console.log(`[migrate] Sin Turso: aplicando migraciones a la base local (${process.env.DATABASE_URL})`)
  const r = spawnSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'inherit', cwd: root, env: process.env })
  process.exit(r.status ?? 1)
}

const { createClient } = await import('@libsql/client')
const client = createClient({ url, authToken })

function splitStatements(sql) {
  return sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean)
}

await client.execute(
  'CREATE TABLE IF NOT EXISTS "_ecofridge_migrations" ("name" TEXT NOT NULL PRIMARY KEY, "appliedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)'
)
const applied = new Set(
  (await client.execute('SELECT "name" FROM "_ecofridge_migrations"')).rows.map((r) => String(r.name))
)

// Bases creadas por la versión anterior de la app (tablas creadas a mano al arrancar):
// ya tienen el esquema de la migración inicial, así que se marca como aplicada sin ejecutarla.
if (!applied.has(BASELINE)) {
  const existing = await client.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'Product'"
  )
  if (existing.rows.length > 0) {
    await client.execute({ sql: 'INSERT INTO "_ecofridge_migrations" ("name") VALUES (?)', args: [BASELINE] })
    applied.add(BASELINE)
    console.log(`[migrate] Base existente detectada: ${BASELINE} marcada como aplicada`)
  }
}

const migrations = readdirSync(migrationsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(migrationsDir, d.name, 'migration.sql')))
  .map((d) => d.name)
  .sort()

let count = 0
for (const name of migrations) {
  if (applied.has(name)) continue
  const sql = readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8')
  const statements = splitStatements(sql).map((s) => ({ sql: s, args: [] }))
  statements.push({ sql: 'INSERT INTO "_ecofridge_migrations" ("name") VALUES (?)', args: [name] })
  await client.batch(statements, 'write') // transacción: o se aplica entera o nada
  console.log(`[migrate] ✅ ${name}`)
  count++
}

console.log(count ? `[migrate] ${count} migración(es) aplicada(s) en Turso` : '[migrate] Turso ya está al día')
client.close()
