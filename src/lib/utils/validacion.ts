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
  textoCorto: 100,
  texto: 1000,
  busqueda: 100,
  codigo: 20,
} as const

// El registro usa «PP» y la gestión de usuarios «PAS» para el pasaporte.
export type TipoDocumento = 'CC' | 'TI' | 'CE' | 'PP' | 'PAS'
export const TIPOS_DOCUMENTO: readonly TipoDocumento[] = ['CC', 'TI', 'CE', 'PP', 'PAS']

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
 * Textos cortos de catálogo (asignatura, especialización, curso, grado, salón,
 * nombre de un reporte): letras, números, espacio y . , - & ( ) # / ° º :
 */
export function limpiarTextoCorto(v: string, max: number = LIMITES.textoCorto): string {
  return v
    .replace(new RegExp(`[^${LETRAS}0-9 .,&()#/°º:-]`, 'g'), '')
    .replace(/^ +/, '')
    .replace(/ {2,}/g, ' ')
    .slice(0, max)
}

/** Código en mayúsculas con guion o guion bajo (MAT-01). */
export function limpiarCodigo(v: string): string {
  return v.replace(/[^A-Za-z0-9_-]/g, '').toUpperCase().slice(0, LIMITES.codigo)
}

/**
 * Texto libre (observaciones, descripciones, mensajes): se admite casi todo,
 * menos caracteres de control (salvo el salto de línea) y los signos < > que
 * solo sirven para meter etiquetas HTML.
 */
export function limpiarTexto(v: string, max: number = LIMITES.texto): string {
  return v
    .replace(/\r\n?/g, '\n')
    .replace(/[\x00-\x09\x0B-\x1F\x7F<>]/g, '')
    .slice(0, max)
}

/** Buscadores: letras, números, espacio y los signos de un correo o un código. */
export function limpiarBusqueda(v: string): string {
  return v
    .replace(new RegExp(`[^${LETRAS}0-9 @._-]`, 'g'), '')
    .replace(/^ +/, '')
    .replace(/ {2,}/g, ' ')
    .slice(0, LIMITES.busqueda)
}

/** Nota de 0 a 5 con un decimal; la coma se convierte en punto. */
export function limpiarNota(v: string): string {
  const soloNumero = v.replace(',', '.').replace(/[^0-9.]/g, '')
  const [entero = '', ...resto] = soloNumero.split('.')
  const decimal = resto.join('').slice(0, 1)
  const ent = entero.slice(0, 1)
  if (ent === '5' && decimal && decimal !== '0') return '5.0'
  if (ent && Number(ent) > 5) return ''
  return resto.length ? `${ent || '0'}.${decimal}` : ent
}

export function limpiarAnio(v: string): string {
  return v.replace(/\D/g, '').slice(0, 4)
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

export function validarTextoCorto(
  v: string | null,
  etiqueta: string,
  { obligatorio = true, max = LIMITES.textoCorto as number } = {},
): string | null {
  if (!v) return obligatorio ? `${etiqueta} es obligatorio.` : null
  if (v.length > max) return `${etiqueta} no puede pasar de ${max} caracteres.`
  return new RegExp(`^[${LETRAS}0-9 .,&()#/°º:-]+$`).test(v)
    ? null
    : `${etiqueta} solo puede tener letras, números, espacios y . , - & ( ) # / ° :`
}

export function validarCodigo(v: string, etiqueta = 'El código'): string | null {
  if (!v) return `${etiqueta} es obligatorio.`
  return /^[A-Z0-9_-]{1,20}$/.test(v) ? null : `${etiqueta} solo puede tener letras mayúsculas, números, - y _ (máx. 20).`
}

export function validarTexto(
  v: string | null,
  etiqueta: string,
  { obligatorio = false, max = LIMITES.texto as number } = {},
): string | null {
  if (!v || !v.trim()) return obligatorio ? `${etiqueta} es obligatorio.` : null
  if (v.length > max) return `${etiqueta} no puede pasar de ${max} caracteres.`
  return /[\x00-\x09\x0B-\x1F\x7F<>]/.test(v) ? `${etiqueta} no puede tener los signos < >.` : null
}

/** Nota de 0.0 a 5.0, con máximo un decimal. */
export function validarNota(v: string): string | null {
  if (!/^\d(?:\.\d)?$/.test(v)) return 'La nota debe ser un número de 0.0 a 5.0 con un decimal.'
  return Number(v) <= 5 ? null : 'La nota debe ser un número de 0.0 a 5.0 con un decimal.'
}

/** Escapa un texto para incluirlo en HTML (p. ej. el cuerpo de un correo). */
export function escaparHtml(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function validarIdEstudiante(v: string | null): string | null {
  if (!v) return 'Ingresa el ID del estudiante vinculado'
  return /^[1-9]\d{0,8}$/.test(v) ? null : 'El ID del estudiante debe ser un número entero positivo.'
}

/** Datos personales de un usuario. Los campos que no vienen (undefined) no se revisan. */
export type DatosPersona = {
  primerNombre?: string
  segundoNombre?: string | null
  primerApellido?: string
  segundoApellido?: string | null
  tipoDocumento?: string
  numeroDocumento?: string
  correo?: string
  password?: string
  telefono?: string | null
  direccion?: string | null
  institucion?: string | null
}

/** Primer dato no válido, con el campo que lo causó; null si todo está bien. */
export function validarDatosPersona(d: DatosPersona): { campo: keyof DatosPersona; motivo: string } | null {
  const reglas: [keyof DatosPersona, () => string | null][] = [
    ['primerNombre', () => validarNombre(d.primerNombre ?? '', 'El primer nombre')],
    ['segundoNombre', () => validarNombre(d.segundoNombre ?? '', 'El segundo nombre', false)],
    ['primerApellido', () => validarNombre(d.primerApellido ?? '', 'El primer apellido')],
    ['segundoApellido', () => validarNombre(d.segundoApellido ?? '', 'El segundo apellido', false)],
    ['numeroDocumento', () => validarDocumento(d.tipoDocumento ?? '', d.numeroDocumento ?? '')],
    ['correo', () => validarCorreo(d.correo ?? '')],
    ['password', () => validarCaracteresPassword(d.password ?? '')],
    ['telefono', () => validarTelefono(d.telefono ?? null)],
    ['direccion', () => validarDireccion(d.direccion ?? null)],
    ['institucion', () => validarInstitucion(d.institucion ?? null)],
  ]
  for (const [campo, regla] of reglas) {
    if (d[campo] === undefined) continue
    const motivo = regla()
    if (motivo) return { campo, motivo }
  }
  return null
}
