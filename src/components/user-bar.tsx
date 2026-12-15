'use client'

import React from 'react'
import { signOut, useSession } from 'next-auth/react'
import { LogOut, UserRound } from 'lucide-react'

export function UserBar() {
  const { data: session } = useSession()
  const label = session?.user?.name || session?.user?.email || ''

  return (
    <div className="max-w-lg mx-auto w-full px-4 pt-3 flex items-center justify-between text-sm text-gray-600">
      <span className="flex items-center gap-1.5 truncate">
        <UserRound className="w-4 h-4 shrink-0" />
        <span className="truncate">{label}</span>
      </span>
      <button
        type="button"
        onClick={() => signOut({ redirect: false })}
        className="flex items-center gap-1 text-gray-500 hover:text-red-600 shrink-0"
      >
        <LogOut className="w-4 h-4" />
        Cerrar sesión
      </button>
    </div>
  )
}
