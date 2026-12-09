import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RedirectError } from './setup/nextMocks'
import { register } from '@/auth/actions'

// WEB-05/WEB-06 · `register` valida antes de llamar a la API: campos comunes,
// política de contraseña y los campos propios de cada rol (id_rol 1 docente,
// 2 estudiante, 3 admin, 4 padre).

function form(campos: Record<string, string>) {
  const f = new FormData()
  for (const [k, v] of Object.entries(campos)) f.set(k, v)
  return f
}

const COMUNES = {
  email: 'Nuevo.Usuario@Eyes.Edu.Co',
  password: 'Colegio#2026',
  firstName: 'Ana',
  lastName: 'Pérez',
  docType: 'CC',
  docNumber: '1001234',
}

let fetchMock: ReturnType<typeof vi.fn>
const cuerpoEnviado = () => JSON.parse(String(fetchMock.mock.calls[0][1].body)) as Record<string, unknown>

/** Un registro correcto termina en `redirect()`, que en las pruebas lanza. */
async function registrar(campos: Record<string, string>): Promise<string> {
  try {
    const r = await register(null, form(campos))
    throw new Error(`se esperaba una redirección, pero devolvió ${JSON.stringify(r)}`)
  } catch (e) {
    if (e instanceof RedirectError) return e.destino
    throw e
  }
}

beforeEach(() => {
  fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('register (WEB-05 · validación antes de llamar a la API)', () => {
  it.each([
    ['sin correo', { ...COMUNES, email: '' }],
    ['sin contraseña', { ...COMUNES, password: '' }],
    ['sin nombre', { ...COMUNES, firstName: '' }],
    ['sin apellido', { ...COMUNES, lastName: '' }],
    ['sin tipo de documento', { ...COMUNES, docType: '' }],
    ['sin número de documento', { ...COMUNES, docNumber: '' }],
    ['sin rol', { ...COMUNES }],
  ])('%s pide completar los campos y no llama a la API', async (_caso, campos) => {
    const r = await register(null, form({ ...campos, roleId: 'roleId' in campos ? String(campos.roleId) : '' }))

    expect(r).toMatchObject({ error: 'Por favor, completa todos los campos' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('un rol que no es un número tampoco pasa (Number.isNaN)', async () => {
    const r = await register(null, form({ ...COMUNES, roleId: 'docente' }))

    expect(r).toMatchObject({ error: 'Por favor, completa todos los campos' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('una contraseña sin carácter especial se rechaza con el motivo', async () => {
    const r = await register(null, form({ ...COMUNES, password: 'Colegio2026', roleId: '3', cargo: 'Rectoría' }))

    expect((r as { error: string }).error).toMatch(/carácter especial/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // Caracteres no permitidos: la acción los rechaza aunque se salte el formulario,
  // y dice qué campo falló para mostrarlo junto a él.
  it.each([
    ['firstName', { firstName: 'Ana3' }, /letras/],
    ['lastName', { lastName: '<script>' }, /letras/],
    ['secondName', { secondName: 'L@ura' }, /letras/],
    ['docNumber', { docNumber: '12.345.678' }, /dígitos/],
    ['docNumber', { docType: 'PAS', docNumber: 'AB-123' }, /letras o números/],
    ['telefono', { telefono: '300-abc' }, /teléfono/],
    ['direccion', { direccion: 'Calle 1 <b>' }, /dirección/],
    ['email', { email: 'luz@colegio' }, /correo válido/],
    ['password', { password: 'Colegio #2026' }, /espacios/],
  ])('un valor con caracteres no permitidos en %s se rechaza y señala el campo', async (campo, extra, mensaje) => {
    const r = await register(null, form({ ...COMUNES, roleId: '3', cargo: 'Rectoría', ...extra }))

    expect(r).toMatchObject({ campo })
    expect((r as { error: string }).error).toMatch(mensaje)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('el ID del estudiante vinculado debe ser un entero positivo', async () => {
    const r = await register(null, form({ ...COMUNES, roleId: '4', idEstudianteVinculado: '1e3', parentesco: 'Madre' }))

    expect(r).toMatchObject({ campo: 'idEstudianteVinculado' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('la institución del docente no admite símbolos raros', async () => {
    const r = await register(null, form({ ...COMUNES, roleId: '1', especializacionId: '3', institucion: 'Uni <x>' }))

    expect(r).toMatchObject({ campo: 'institucion' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('pasaporte en minúsculas se envía en mayúsculas', async () => {
    await registrar({ ...COMUNES, docType: 'PAS', docNumber: 'ab12345', roleId: '2', courseId: '5' })

    expect(cuerpoEnviado()).toMatchObject({ tipo_documento: 'PAS', numero_documento: 'AB12345' })
  })

  it('un rol desconocido se rechaza', async () => {
    const r = await register(null, form({ ...COMUNES, roleId: '9' }))

    expect(r).toMatchObject({ error: 'Rol inválido.' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['estudiante sin curso', { roleId: '2' }, /curso/i],
    ['padre sin id del estudiante', { roleId: '4' }, /ID del estudiante/i],
    ['padre sin parentesco', { roleId: '4', idEstudianteVinculado: '10' }, /parentesco/i],
    ['docente sin especialización', { roleId: '1' }, /especializaci/i],
    ['admin sin cargo', { roleId: '3' }, /cargo/i],
  ])('%s se rechaza con su motivo', async (_caso, extra, mensaje) => {
    const r = await register(null, form({ ...COMUNES, ...extra }))

    expect((r as { error: string }).error).toMatch(mensaje)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('estudiante válido manda id_curso_actual como número y el correo en minúsculas', async () => {
    const destino = await registrar({ ...COMUNES, roleId: '2', courseId: '5' })

    expect(destino).toContain('registered=true')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const cuerpo = cuerpoEnviado()
    expect(cuerpo.correo).toBe('nuevo.usuario@eyes.edu.co')
    expect(cuerpo.id_rol).toBe(2)
    expect(cuerpo).toMatchObject({ id_curso_actual: 5 })
  })

  it('padre válido manda id_estudiante_vinculado y parentesco', async () => {
    await registrar({ ...COMUNES, roleId: '4', idEstudianteVinculado: '10', parentesco: 'Madre' })

    expect(cuerpoEnviado()).toMatchObject({ id_estudiante_vinculado: 10, parentesco: 'Madre' })
  })

  it('docente válido manda id_especializacion y la institución si viene', async () => {
    await registrar({ ...COMUNES, roleId: '1', especializacionId: '3', institucion: 'Universidad X' })

    expect(cuerpoEnviado()).toMatchObject({ id_especializacion: 3, institucion: 'Universidad X' })
  })

  it('si la API responde con error, el detail llega al formulario', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ detail: 'El correo ya está registrado' }), { status: 409 }))

    const r = await register(null, form({ ...COMUNES, roleId: '3', cargo: 'Rectoría' }))

    expect((r as { error: string }).error).toContain('El correo ya está registrado')
  })

  // DEF-WEB-05: FastAPI responde un 422 con `detail` como lista de errores; antes
  // el formulario mostraba «No se pudo completar el registro» y escondía el motivo.
  it('DEF-WEB-05: un 422 de validación muestra el primer mensaje de la API', async () => {
    const detail = [{ type: 'value_error', loc: ['body', 'correo'], msg: 'value is not a valid email address: reserved name' }]
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ detail }), { status: 422 }))

    const r = await register(null, form({ ...COMUNES, roleId: '3', cargo: 'Rectoría' }))

    expect((r as { error: string }).error).toContain('value is not a valid email address: reserved name')
  })

  // WC-03: además del mensaje, el formulario necesita saber qué campo lo causó
  // para mostrarlo junto a ese campo (nombres del formulario, no de la API).
  it.each([
    ['correo', 'email', 'value is not a valid email address: reserved name'],
    ['password', 'password', 'String should have at least 8 characters'],
    ['numero_documento', 'docNumber', 'String should match pattern'],
    ['id_estudiante_vinculado', 'idEstudianteVinculado', 'Input should be greater than 0'],
  ])('DEF-WEB-05: un 422 en %s señala el campo %s del formulario', async (loc, campo, msg) => {
    const detail = [{ type: 'value_error', loc: ['body', loc], msg }]
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ detail }), { status: 422 }))

    const r = await register(null, form({ ...COMUNES, roleId: '3', cargo: 'Rectoría' }))

    expect(r).toEqual({ error: `Error al registrar el usuario: ${msg}`, campo, motivo: msg })
  })

  it('DEF-WEB-05: un error sin loc (409 en texto) no señala ningún campo', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ detail: 'El correo ya está registrado' }), { status: 409 }))

    const r = await register(null, form({ ...COMUNES, roleId: '3', cargo: 'Rectoría' }))

    expect(r).not.toHaveProperty('campo')
  })

  it('DEF-WEB-05: sin cuerpo legible, indica el código HTTP en vez de un texto vacío', async () => {
    fetchMock.mockResolvedValue(new Response('Internal Server Error', { status: 500 }))

    const r = await register(null, form({ ...COMUNES, roleId: '3', cargo: 'Rectoría' }))

    expect((r as { error: string }).error).toBe('Error al registrar el usuario: HTTP 500')
  })
})
