import { NextRequest, NextResponse } from 'next/server'
import { getDb, DatabaseConfigError } from '@/lib/db'
import { hashPassword } from '@/lib/password'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const email = String(body.email ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')
    const name = body.name ? String(body.name).trim().slice(0, 80) : null

    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Introduce un email válido' }, { status: 400 })
    }
    if (password.length < 8) {
      return NextResponse.json({ error: 'La contraseña debe tener al menos 8 caracteres' }, { status: 400 })
    }

    const db = await getDb()

    const existing = await db.user.findUnique({ where: { email } })
    if (existing) {
      return NextResponse.json({ error: 'Ya existe una cuenta con ese email' }, { status: 409 })
    }

    const isFirstUser = (await db.user.count()) === 0

    const user = await db.user.create({
      data: { email, name, passwordHash: await hashPassword(password) },
      select: { id: true, email: true, name: true },
    })

    // Datos de antes de que existieran las cuentas: pasan a la primera cuenta creada
    if (isFirstUser) {
      const where = { userId: null }
      const data = { userId: user.id }
      const [inv, cons, waste] = await Promise.all([
        db.inventoryItem.updateMany({ where, data }),
        db.consumptionLog.updateMany({ where, data }),
        db.wasteLog.updateMany({ where, data }),
      ])
      if (inv.count + cons.count + waste.count > 0) {
        console.log(`[auth] Datos anteriores asignados a ${email}: ${inv.count} inventario, ${cons.count} consumos, ${waste.count} desperdicios`)
      }
    }

    return NextResponse.json(user, { status: 201 })
  } catch (error) {
    if (error instanceof DatabaseConfigError) {
      return NextResponse.json({ error: error.message }, { status: 503 })
    }
    console.error('Error al registrar usuario:', error)
    return NextResponse.json({ error: 'No se pudo crear la cuenta' }, { status: 500 })
  }
}
