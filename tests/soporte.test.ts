import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { validarSolicitudSoporte } from '@/lib/utils/soporte'

// Formulario de soporte (página pública) y su ruta /api/send-email: los datos se
// validan en los dos lados y lo escrito va escapado en el HTML del correo.

const send = vi.fn()
vi.mock('resend', () => ({
  Resend: class {
    emails = { send }
  },
}))

const VALIDA = {
  name: 'Luz',
  lastName: 'Pérez Gómez',
  id: '1001234',
  email: 'luz@colegio.edu',
  type: 'Otro',
  message: 'No puedo entrar\na mi cuenta.',
}

describe('validarSolicitudSoporte', () => {
  it('acepta una solicitud correcta', () => {
    expect(validarSolicitudSoporte(VALIDA)).toBeNull()
  })

  it.each([
    [{ name: '' }, /obligatorios/],
    [{ name: 'Luz2' }, /letras/],
    [{ lastName: 'P<b>' }, /letras/],
    [{ id: '12.345' }, /dígitos/],
    [{ email: 'luz@colegio' }, /correo válido/],
    [{ type: 'Hackeo' }, /tipo de ayuda/],
    [{ message: '<script>alert(1)</script>' }, /< >/],
    [{ name: 42 }, /obligatorios/],
  ])('%j se rechaza', (cambio, motivo) => {
    expect(validarSolicitudSoporte({ ...VALIDA, ...cambio })).toMatch(motivo)
  })
})

describe('POST /api/send-email', () => {
  beforeEach(() => {
    send.mockReset().mockResolvedValue({ id: 'correo-1' })
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  const enviar = async (body: unknown) => {
    const { POST } = await import('@/app/api/send-email/route')
    return POST(new Request('http://localhost/api/send-email', { method: 'POST', body: JSON.stringify(body) }))
  }

  it('con datos no válidos responde 400 y no envía el correo', async () => {
    const res = await enviar({ ...VALIDA, message: '<img src=x onerror=alert(1)>' })

    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ success: false })
    expect(send).not.toHaveBeenCalled()
  })

  it('con datos válidos envía el correo con el texto escapado', async () => {
    const res = await enviar({ ...VALIDA, message: `Mi clave tiene "comillas" & 'apóstrofes'` })

    expect(res.status).toBe(200)
    const { html, subject } = send.mock.calls[0][0] as { html: string; subject: string }
    expect(subject).toBe('Nuevo soporte - Otro')
    expect(html).toContain('Mi clave tiene &quot;comillas&quot; &amp; &#39;apóstrofes&#39;')
    expect(html).toContain('Luz Pérez Gómez')
  })
})
