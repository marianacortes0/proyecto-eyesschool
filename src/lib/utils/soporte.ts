// Solicitud de soporte de la página pública: lo comparten el formulario y la
// ruta /api/send-email, que valida de nuevo antes de enviar el correo.

import { validarCorreo, validarDocumento, validarNombre, validarTexto } from './validacion'

export const TIPOS_AYUDA = [
  'Problemas técnicos de la página',
  'Asesoría para convenio',
  'Problemas al ingresar a su cuenta',
  'Otro',
] as const

export type SolicitudSoporte = {
  name: string
  lastName: string
  id: string
  email: string
  type: string
  message: string
}

/** Primer motivo de rechazo, o null si la solicitud se puede enviar. */
export function validarSolicitudSoporte(s: Partial<Record<keyof SolicitudSoporte, unknown>>): string | null {
  const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const name = texto(s.name)
  const lastName = texto(s.lastName)
  const id = texto(s.id)
  const email = texto(s.email)
  const type = texto(s.type)
  const message = texto(s.message)

  if (!name || !lastName || !id || !email || !type || !message) return 'Todos los campos son obligatorios'
  return (
    validarNombre(name, 'El nombre') ??
    validarNombre(lastName, 'Los apellidos') ??
    validarDocumento('CC', id) ??
    validarCorreo(email) ??
    (TIPOS_AYUDA.includes(type as (typeof TIPOS_AYUDA)[number]) ? null : 'Selecciona un tipo de ayuda válido.') ??
    validarTexto(message, 'El mensaje', { obligatorio: true })
  )
}
