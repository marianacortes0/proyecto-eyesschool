import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { cookieJar } from './setup/nextMocks'
import { serverUpdatePassword } from '@/app/(dashboard)/perfil/actions'
import { forgotPassword } from '@/auth/actions'

// Perfil y recuperación de contraseña · la Server Action aplica las mismas
// reglas que el formulario antes de llamar a la API.

function form(campos: Record<string, string>) {
  const f = new FormData()
  for (const [k, v] of Object.entries(campos)) f.set(k, v)
  return f
}

let fetchMock: ReturnType<typeof vi.fn>
beforeEach(() => {
  cookieJar.seed({ eys_access: 'tok' })
  fetchMock = vi.fn(async () => new Response('{}', { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('serverUpdatePassword', () => {
  it.each([
    ['Corta#1', /mínimo 8 caracteres/],
    ['Colegio 2026#', /espacios/],
    ['Colegió#2026', /tildes/],
  ])('%j se rechaza sin llamar a la API', async (password, motivo) => {
    await expect(serverUpdatePassword(5, password)).rejects.toThrow(motivo)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('una contraseña válida se envía', async () => {
    await serverUpdatePassword(5, 'Colegio#2026')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('forgotPassword', () => {
  it('un correo mal escrito se rechaza sin llamar a la API', async () => {
    expect(await forgotPassword(null, form({ email: 'luz@colegio' }))).toMatchObject({ error: expect.stringMatching(/correo válido/) })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('un correo válido llama a la API y responde el mensaje neutro', async () => {
    expect(await forgotPassword(null, form({ email: 'luz@colegio.edu' }))).toHaveProperty('success')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
