'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { mapRolToKey } from '@/lib/utils/permissions'
import { isPasswordValid, passwordChecks, PASSWORD_RULE_LABELS } from '@/lib/utils/password'
import {
  LIMITES,
  validarCaracteresPassword,
  validarCorreo,
  validarDireccion,
  validarDocumento,
  validarIdEstudiante,
  validarInstitucion,
  validarNombre,
  validarTelefono,
} from '@/lib/utils/validacion'
import { ACCESS_MAX_AGE, REFRESH_MAX_AGE, cookieOptions } from '@/lib/auth/cookies'
import { errorMessage } from '@/services/api/client'
import { esTiempoAgotado, fetchConLimite } from '@/services/api/conLimite'
import { hoyColegio } from '@/lib/utils/fecha'

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1'

async function setAuthCookies(accessToken: string, refreshToken: string) {
  // Decode JWT payload to get user info (no crypto verification needed here)
  const part = accessToken.split('.')[1]
  const padded = part + '='.repeat((4 - (part.length % 4)) % 4)
  const payload = JSON.parse(
    Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf-8')
  ) as Record<string, unknown>

  // Perfil completo. Si la API no responde a tiempo, la sesión sigue con los datos
  // del token: el perfil solo sirve para mostrar el nombre (DEF-WEB-07).
  const meRes = await fetchConLimite(`${API}/auth/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  }).catch(() => null)
  const me = meRes?.ok ? (await meRes.json().catch(() => ({}))) : {}

  const store = await cookies()

  // eys_access y eys_refresh no se pueden leer desde JavaScript (WEB-02): las
  // llamadas del navegador pasan por /api/proxy, que agrega el token en el servidor.
  store.set('eys_access', accessToken, cookieOptions(true, ACCESS_MAX_AGE))
  store.set('eys_refresh', refreshToken, cookieOptions(true, REFRESH_MAX_AGE))
  // eys_user solo sirve para mostrar el nombre; el rol sale del token.
  store.set(
    'eys_user',
    JSON.stringify({
      idUsuario: me.id_usuario ?? payload.sub,
      idRol: me.id_rol ?? payload.id_rol,
      nombreRol: me.nombre_rol ?? payload.nombre_rol,
      primerNombre: me.primer_nombre ?? '',
      primerApellido: me.primer_apellido ?? '',
    }),
    cookieOptions(false, REFRESH_MAX_AGE)
  )
  // Hora de la última actividad: el proxy cierra la sesión tras 30 min sin ella.
  store.set('eys_last', String(Date.now()), cookieOptions(true, REFRESH_MAX_AGE))

  return me
}

// ── Login ─────────────────────────────────────────────────────────────────────

export async function login(prevState: unknown, formData: FormData) {
  const correo = (formData.get('email') as string).trim().toLowerCase()
  const password = formData.get('password') as string

  if (!correo || !password) {
    return { error: 'Por favor, ingresa el correo y la contraseña' }
  }
  // Un correo mal escrito no llega a la API (ni gasta un intento de login).
  if (validarCorreo(correo)) return { error: 'Ingresa un correo válido.' }
  if (password.length > LIMITES.passwordLogin) return { error: 'Credenciales inválidas, intenta nuevamente.' }

  // Repetir el login no tiene efectos (solo emite otro token): si la API no
  // responde a tiempo se reintenta una vez y después se avisa (DEF-WEB-07).
  let res: Response
  try {
    res = await fetchConLimite(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ correo, password }),
      cache: 'no-store',
    })
  } catch (error) {
    if (esTiempoAgotado(error)) return { error: 'El servidor no respondió a tiempo. Intenta de nuevo.' }
    return { error: 'No se pudo conectar con el servidor. Intenta de nuevo.' }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    return {
      error: (body as Record<string, unknown>).detail as string
        ?? 'Credenciales inválidas, intenta nuevamente.',
    }
  }

  const { access_token, refresh_token } = (await res.json()) as {
    access_token: string
    refresh_token: string
  }

  const me = await setAuthCookies(access_token, refresh_token)
  const role = mapRolToKey(me.nombre_rol as string, me.id_rol as number)

  if (role === 'admin') redirect('/admin')
  redirect('/general')
}

// ── Logout ────────────────────────────────────────────────────────────────────

export async function logout() {
  const store = await cookies()
  const refresh = store.get('eys_refresh')?.value
  const access = store.get('eys_access')?.value

  if (refresh && access) {
    await fetch(`${API}/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${access}`,
      },
      body: JSON.stringify({ refresh_token: refresh }),
      cache: 'no-store',
    }).catch(() => null)
  }

  store.delete('eys_access')
  store.delete('eys_refresh')
  store.delete('eys_user')
  store.delete('eys_last')
  redirect('/')
}

// ── Forgot password ───────────────────────────────────────────────────────────

export async function forgotPassword(prevState: unknown, formData: FormData) {
  const email = (formData.get('email') as string)?.trim().toLowerCase()
  if (!email) return { error: 'Por favor, ingresa tu correo electrónico.' }
  if (validarCorreo(email)) return { error: 'Ingresa un correo válido (ej. nombre@colegio.edu.co).' }

  // El backend nunca revela si el correo existe; si existe, envía el enlace por correo.
  // Ignoramos errores de red para no filtrar información ni romper el mensaje neutro.
  try {
    await fetch(`${API}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ correo: email }),
      cache: 'no-store',
    })
  } catch {
    // no-op
  }

  return { success: 'Si tu correo está registrado, recibirás un enlace para restablecer tu contraseña.' }
}

// ── Reset password ────────────────────────────────────────────────────────────

export async function resetPassword(prevState: unknown, formData: FormData) {
  const token = (formData.get('token') as string) ?? ''
  const password = formData.get('password') as string
  const confirmPassword = formData.get('confirmPassword') as string

  if (!token) return { error: 'Enlace inválido o incompleto. Solicita uno nuevo.' }
  if (!password || !confirmPassword) return { error: 'Por favor completa todos los campos.' }
  if (!isPasswordValid(password)) {
    const faltan = PASSWORD_RULE_LABELS.filter(({ key }) => !passwordChecks(password)[key]).map(({ label }) => label.toLowerCase())
    return { error: `La contraseña no cumple la política: falta ${faltan.join(', ')}.` }
  }
  const caracteresInvalidos = validarCaracteresPassword(password)
  if (caracteresInvalidos) return { error: caracteresInvalidos }
  if (password !== confirmPassword) return { error: 'Las contraseñas no coinciden.' }

  const res = await fetch(`${API}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, new_password: password }),
    cache: 'no-store',
  })

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    return {
      error: (body as Record<string, unknown>).detail as string
        ?? 'No se pudo restablecer la contraseña. El enlace pudo expirar.',
    }
  }

  return { success: 'Tu contraseña fue actualizada. Ya puedes iniciar sesión.' }
}

// ── Register ──────────────────────────────────────────────────────────────────

const ROL_LABEL: Record<number, string> = {
  1: 'Profesor', 2: 'Estudiante', 3: 'Administrador', 4: 'Padre / Acudiente',
}

// Campo de la API (`loc` del 422) → `name` del campo en el formulario de registro.
const CAMPO_FORMULARIO: Record<string, string> = {
  correo: 'email',
  password: 'password',
  primer_nombre: 'firstName',
  segundo_nombre: 'secondName',
  primer_apellido: 'lastName',
  segundo_apellido: 'secondLastName',
  tipo_documento: 'docType',
  numero_documento: 'docNumber',
  genero: 'genero',
  direccion: 'direccion',
  telefono: 'telefono',
  id_rol: 'roleId',
  id_curso_actual: 'courseId',
  id_estudiante_vinculado: 'idEstudianteVinculado',
  parentesco: 'parentesco',
  id_especializacion: 'especializacionId',
  institucion: 'institucion',
  cargo: 'cargo',
}

/** Campo del formulario del primer error de un 422 de FastAPI, si se puede saber. */
function campoDelFormulario(detail: unknown): string | undefined {
  if (!Array.isArray(detail)) return undefined
  const loc = (detail[0] as { loc?: unknown } | null)?.loc
  if (!Array.isArray(loc)) return undefined
  return CAMPO_FORMULARIO[String(loc.at(-1))]
}

/** El primer campo con un valor no permitido, con su motivo junto al campo (como un 422). */
function primerRechazo(campos: [string, string | null][]) {
  const hallado = campos.find(([, motivo]) => motivo)
  if (!hallado) return null
  const [campo, motivo] = hallado as [string, string]
  return { error: motivo, campo, motivo }
}

export async function register(prevState: unknown, formData: FormData) {
  const email = (formData.get('email') as string)?.trim().toLowerCase() ?? ''
  const password = formData.get('password') as string
  const firstName = (formData.get('firstName') as string)?.trim() ?? ''
  const secondName = (formData.get('secondName') as string)?.trim() ?? ''
  const lastName = (formData.get('lastName') as string)?.trim() ?? ''
  const secondLastName = (formData.get('secondLastName') as string)?.trim() ?? ''
  const docType = formData.get('docType') as string
  const docNumber = (formData.get('docNumber') as string)?.trim().toUpperCase() ?? ''
  const genero = (formData.get('genero') as string) || null
  const direccion = (formData.get('direccion') as string)?.trim() || null
  const telefono = (formData.get('telefono') as string)?.trim() || null
  const roleId = Number.parseInt(formData.get('roleId') as string, 10)
  const courseId = formData.get('courseId') as string | null
  const especializacionId = formData.get('especializacionId') as string | null
  const institucion = (formData.get('institucion') as string)?.trim() || null
  const parentesco = (formData.get('parentesco') as string) || null
  const idEstudianteVinculado = formData.get('idEstudianteVinculado') as string | null
  const cargo = (formData.get('cargo') as string) || null

  // Validaciones comunes
  if (!email || !password || !firstName || !lastName || !docType || !docNumber || Number.isNaN(roleId)) {
    return { error: 'Por favor, completa todos los campos' }
  }
  if (!isPasswordValid(password)) {
    return { error: 'La contraseña debe tener mínimo 8 caracteres, mayúscula, minúscula, número y carácter especial.' }
  }

  // Caracteres permitidos por campo: el formulario ya los filtra al escribir,
  // pero la acción se puede llamar sin pasar por él.
  const rechazo = primerRechazo([
    ['firstName', validarNombre(firstName, 'El nombre')],
    ['secondName', validarNombre(secondName, 'El segundo nombre', false)],
    ['lastName', validarNombre(lastName, 'El apellido')],
    ['secondLastName', validarNombre(secondLastName, 'El segundo apellido', false)],
    ['docNumber', validarDocumento(docType, docNumber)],
    ['telefono', validarTelefono(telefono)],
    ['direccion', validarDireccion(direccion)],
    ['email', validarCorreo(email)],
    ['password', validarCaracteresPassword(password)],
  ])
  if (rechazo) return rechazo

  // Validaciones por rol + campos específicos
  const especifico: Record<string, unknown> = {}
  if (roleId === 2) {
    if (!courseId) return { error: 'Selecciona el curso al que perteneces' }
    especifico.id_curso_actual = Number.parseInt(courseId, 10)
  } else if (roleId === 4) {
    const idInvalido = validarIdEstudiante(idEstudianteVinculado)
    if (idInvalido) return { error: idInvalido, campo: 'idEstudianteVinculado', motivo: idInvalido }
    if (!parentesco) return { error: 'Selecciona el parentesco' }
    especifico.id_estudiante_vinculado = Number.parseInt(idEstudianteVinculado as string, 10)
    especifico.parentesco = parentesco
  } else if (roleId === 1) {
    if (!especializacionId) return { error: 'Selecciona tu especialización' }
    especifico.id_especializacion = Number.parseInt(especializacionId, 10)
    const institucionInvalida = validarInstitucion(institucion)
    if (institucionInvalida) return { error: institucionInvalida, campo: 'institucion', motivo: institucionInvalida }
    if (institucion) especifico.institucion = institucion
  } else if (roleId === 3) {
    if (!cargo) return { error: 'Selecciona tu cargo' }
    especifico.cargo = cargo
  } else {
    return { error: 'Rol inválido.' }
  }

  const res = await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      correo: email,
      password,
      primer_nombre: firstName,
      segundo_nombre: secondName || null,
      primer_apellido: lastName,
      segundo_apellido: secondLastName || null,
      tipo_documento: docType,
      numero_documento: docNumber,
      genero,
      direccion,
      telefono,
      id_rol: roleId,
      ...especifico,
    }),
    cache: 'no-store',
  })

  if (!res.ok) {
    // Misma regla que apiFetch: `detail` puede ser texto o, en un 422, la lista de
    // errores de validación de FastAPI (DEF-WEB-05: antes se escondía el motivo).
    const body = await res.json().catch(() => ({}))
    const detail = (body as Record<string, unknown>).detail
    const motivo = errorMessage(detail, res.status)
    const error = `Error al registrar el usuario: ${motivo}`
    // En un 422, `loc` dice qué campo falló: el formulario muestra el motivo a su lado.
    const campo = campoDelFormulario(detail)
    return campo ? { error, campo, motivo } : { error }
  }

  // Admin (3) y Profesor (1) requieren aprobación; Estudiante (2) y Padre (4) no.
  const requiereAprobacion = roleId === 1 || roleId === 3
  const rolLabel = ROL_LABEL[roleId] ?? 'usuario'
  if (requiereAprobacion) {
    redirect(`/?login=1&registered=pending&rol=${encodeURIComponent(rolLabel)}`)
  }
  redirect(`/?login=1&registered=true&rol=${encodeURIComponent(rolLabel)}`)
}

// ── Lookup tables ─────────────────────────────────────────────────────────────

export async function getCursos(): Promise<{ idCurso: number; nombreCurso: string; grado: string; jornada: string }[]> {
  const res = await fetch(`${API}/cursos?activo=true&limit=200`, { cache: 'no-store' })
  if (!res.ok) return []
  const data = await res.json() as Array<Record<string, unknown>>
  return data.map(c => ({
    idCurso: c.id_curso as number,
    nombreCurso: c.nombre_curso as string,
    grado: c.grado as string,
    jornada: c.jornada as string,
  }))
}

export async function getEspecializaciones(): Promise<{ idEspecializacion: number; nombreEspecializacion: string }[]> {
  const res = await fetch(`${API}/especializaciones?activo=true&limit=200`, { cache: 'no-store' })
  if (!res.ok) return []
  const data = await res.json() as Array<Record<string, unknown>>
  return data.map(e => ({
    idEspecializacion: e.id_especializacion as number,
    nombreEspecializacion: e.nombre_especializacion as string,
  }))
}

// ── Assign QR (legacy compat) ─────────────────────────────────────────────────

export async function asignarQR(
  idUsuario: number,
  idCursoActual: number | null
): Promise<{ codigo: string } | { error: string }> {
  const store = await cookies()
  const token = store.get('eys_access')?.value

  // Check if student already exists
  const chkRes = await fetch(`${API}/estudiantes?id_usuario=${idUsuario}&limit=1`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  })
  if (chkRes.ok) {
    const existing = await chkRes.json() as unknown[]
    if (existing.length > 0) return { error: 'Este usuario ya tiene un código QR asignado.' }
  }

  const hoy = hoyColegio()
  const codigo = `EST${String(idUsuario).padStart(3, '0')}`

  const res = await fetch(`${API}/estudiantes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      id_usuario: idUsuario,
      codigo_estudiante: codigo,
      fecha_ingreso: hoy,
      estado: 'Activo',
      id_curso_actual: idCursoActual ?? null,
    }),
    cache: 'no-store',
  })

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    return { error: (body as Record<string, unknown>).detail as string ?? 'Error al asignar QR.' }
  }

  return { codigo }
}
