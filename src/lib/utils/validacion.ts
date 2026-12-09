// Reglas de los campos de registro e inicio de sesión. Cada campo tiene dos
// funciones:
//   · `limpiar*`  → se aplica mientras se escribe: quita los caracteres que no
//                   van en el campo y recorta al largo máximo.
//   · `validar*`  → la usa la Server Action: devuelve el motivo del rechazo o
//                   null. El navegador se puede saltar, el servidor no.
//
// Letras: A-Z más el bloque latino con tildes, diéresis y ñ (À-ÖØ-öø-ÿ deja
// fuera × y ÷). Sin `\p{L}`: el proyecto compila a ES2017.

const LETRAS = 'A-Za-zÀ-ÖØ-öø-ÿ'

export const LIMITES = {
  nombre: 50,
  correo: 100,
  password: 64,
  passwordLogin: 128,
  documento: 15,
  telefono: 16, // «+» y hasta 15 dígitos (E.164)
  direccion: 100,
  institucion: 100,
  idEstudiante: 9,
} as const

export type TipoDocumento = 'CC' | 'TI' | 'CE' | 'PP'
export const TIPOS_DOCUMENTO: readonly TipoDocumento[] = ['CC', 'TI', 'CE', 'PP']

/** Cédula y tarjeta de identidad son solo números; extranjería y pasaporte, alfanuméricos. */
const esNumerico = (tipo: string) => tipo === 'CC' || tipo === 'TI'

// ── Limpieza mientras se escribe ─────────────────────────────────────────────

/** Nombres y apellidos: letras, un espacio entre palabras, guion y apóstrofe (D'Angelo, Gómez-Ruiz). */
export function limpiarNombre(v: string): string {
  return v
    .replace(new RegExp(`[^${LETRAS} '-]`, 'g'), '')
    .replace(/^[ '-]+/, '')
    .replace(/ {2,}/g, ' ')
    .replace(/(['-]){2,}/g, '$1')
    .slice(0, LIMITES.nombre)
}

export function limpiarDocumento(v: string, tipo: string): string {
  if (esNumerico(tipo)) return v.replace(/\D/g, '').slice(0, 10)
  return v.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, LIMITES.documento)
}

/** Dígitos, con un «+» opcional solo al inicio (indicativo del país). */
export function limpiarTelefono(v: string): string {
  const signo = v.trimStart().startsWith('+') ? '+' : ''
  return signo + v.replace(/\D/g, '').slice(0, 15)
}

/** Dirección colombiana: letras, números y # - . , ° º / (Calle 10 # 5-23, Apto 301). */
export function limpiarDireccion(v: string): string {
  return v
    .replace(new RegExp(`[^${LETRAS}0-9 #.,°º/-]`, 'g'), '')
    .replace(/^ +/, '')
    .replace(/ {2,}/g, ' ')
    .slice(0, LIMITES.direccion)
}

export function limpiarInstitucion(v: string): string {
  return v
    .replace(new RegExp(`[^${LETRAS}0-9 .&-]`, 'g'), '')
    .replace(/^ +/, '')
    .replace(/ {2,}/g, ' ')
    .slice(0, LIMITES.institucion)
}

/** Correo: sin espacios ni caracteres raros, y una sola «@». */
export function limpiarCorreo(v: string): string {
  const permitido = v.replace(/[^A-Za-z0-9._%+@-]/g, '')
  const arroba = permitido.indexOf('@')
  const unaArroba = arroba === -1
    ? permitido
    : permitido.slice(0, arroba + 1) + permitido.slice(arroba + 1).replace(/@/g, '')
  return unaArroba.slice(0, LIMITES.correo)
}

/** Contraseña nueva: ASCII imprimible sin espacios (lo que se puede teclear en cualquier equipo). */
export function limpiarPassword(v: string): string {
  return v.replace(/[^\x21-\x7E]/g, '').slice(0, LIMITES.password)
}

/**
 * Contraseña al iniciar sesión: solo se quitan caracteres de control. No se
 * aplica la regla de la contraseña nueva para no bloquear a quien se registró
 * antes de que existiera (p. ej. con un espacio o una tilde).
 */
export function limpiarPasswordLogin(v: string): string {
  return v.replace(/[\x00-\x1F\x7F]/g, '').slice(0, LIMITES.passwordLogin)
}

export function limpiarIdEstudiante(v: string): string {
  return v.replace(/\D/g, '').replace(/^0+/, '').slice(0, LIMITES.idEstudiante)
}

/**
 * Aplica un filtro a un input sin mover el cursor al final: si se quita un
 * carácter en medio del texto, el cursor queda donde estaba.
 */
export function aplicarFiltro(
  el: Pick<HTMLInputElement, 'value' | 'selectionStart' | 'setSelectionRange'>,
  limpiar: (v: string) => string,
): string {
  const antes = el.value
  const limpio = limpiar(antes)
  if (limpio === antes) return limpio

  let cursor: number | null = null
  try {
    cursor = el.selectionStart
  } catch {
    cursor = null
  }
  el.value = limpio
  if (cursor !== null) {
    const nuevo = Math.min(limpiar(antes.slice(0, cursor)).length, limpio.length)
    try {
      el.setSelectionRange(nuevo, nuevo)
    } catch {
      // type="email" no admite selección: el navegador deja el cursor al final.
    }
  }
  return limpio
}

// ── Validación en el servidor ────────────────────────────────────────────────

const RE_NOMBRE = new RegExp(`^[${LETRAS}]+(?:[ '-][${LETRAS}]+)*$`)
const RE_CORREO = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/
const RE_DIRECCION = new RegExp(`^[${LETRAS}0-9 #.,°º/-]+$`)
const RE_INSTITUCION = new RegExp(`^[${LETRAS}0-9 .&-]+$`)

export function validarNombre(v: string, etiqueta: string, obligatorio = true): string | null {
  if (!v) return obligatorio ? `${etiqueta} es obligatorio.` : null
  if (v.length < 2 || v.length > LIMITES.nombre) return `${etiqueta} debe tener entre 2 y ${LIMITES.nombre} caracteres.`
  if (!RE_NOMBRE.test(v)) return `${etiqueta} solo puede tener letras, espacios, guiones o apóstrofes.`
  return null
}

export function validarCorreo(v: string): string | null {
  if (!v) return 'El correo es obligatorio.'
  if (v.length > LIMITES.correo || !RE_CORREO.test(v) || v.includes('..')) return 'Ingresa un correo válido (ej. nombre@colegio.edu.co).'
  return null
}

export function validarDocumento(tipo: string, numero: string): string | null {
  if (!TIPOS_DOCUMENTO.includes(tipo as TipoDocumento)) return 'Tipo de documento inválido.'
  if (esNumerico(tipo)) {
    return /^\d{5,10}$/.test(numero) ? null : 'El documento debe tener entre 5 y 10 dígitos, sin puntos ni espacios.'
  }
  return /^[A-Z0-9]{5,15}$/.test(numero) ? null : 'El documento debe tener entre 5 y 15 letras o números.'
}

export function validarTelefono(v: string | null): string | null {
  if (!v) return null
  return /^\+?\d{7,15}$/.test(v) ? null : 'El teléfono debe tener entre 7 y 15 dígitos (puede empezar con +).'
}

export function validarDireccion(v: string | null): string | null {
  if (!v) return null
  if (v.length < 5 || v.length > LIMITES.direccion) return `La dirección debe tener entre 5 y ${LIMITES.direccion} caracteres.`
  return RE_DIRECCION.test(v) ? null : 'La dirección solo puede tener letras, números y # - . , ° /'
}

export function validarInstitucion(v: string | null): string | null {
  if (!v) return null
  if (v.length > LIMITES.institucion) return `La institución no puede pasar de ${LIMITES.institucion} caracteres.`
  return RE_INSTITUCION.test(v) ? null : 'La institución solo puede tener letras, números, espacios y . - &'
}

/** Caracteres de la contraseña nueva (la política de mayúscula, número… va en password.ts). */
export function validarCaracteresPassword(v: string): string | null {
  if (v.length > LIMITES.password) return `La contraseña no puede pasar de ${LIMITES.password} caracteres.`
  return /^[\x21-\x7E]*$/.test(v) ? null : 'La contraseña no puede tener espacios, tildes ni ñ.'
}

export function validarIdEstudiante(v: string | null): string | null {
  if (!v) return 'Ingresa el ID del estudiante vinculado'
  return /^[1-9]\d{0,8}$/.test(v) ? null : 'El ID del estudiante debe ser un número entero positivo.'
}
