import { describe, expect, it } from 'vitest'

import {
  aplicarFiltro,
  limpiarCorreo,
  limpiarDireccion,
  limpiarDocumento,
  limpiarIdEstudiante,
  limpiarInstitucion,
  limpiarNombre,
  limpiarPassword,
  limpiarPasswordLogin,
  limpiarTelefono,
  validarCaracteresPassword,
  validarCorreo,
  validarDireccion,
  validarDocumento,
  validarIdEstudiante,
  validarInstitucion,
  validarNombre,
  validarTelefono,
} from '@/lib/utils/validacion'

// Registro y login · cada campo solo acepta sus caracteres: el formulario los
// filtra mientras se escribe y la Server Action los vuelve a validar.

describe('limpieza mientras se escribe', () => {
  it.each([
    ['Ana123', 'Ana'],
    ['José María', 'José María'],
    ['Ñoño Güiza', 'Ñoño Güiza'],
    ["D'Angelo", "D'Angelo"],
    ['Gómez--Ruiz', 'Gómez-Ruiz'],
    ['  Ana', 'Ana'],
    ['Ana   Luz', 'Ana Luz'],
    ['Ana<script>', 'Anascript'],
    ['Ana@#$%×÷', 'Ana'],
  ])('nombre %j → %j', (entrada, salida) => {
    expect(limpiarNombre(entrada)).toBe(salida)
  })

  it('el nombre se corta en 50 caracteres', () => {
    expect(limpiarNombre('a'.repeat(80))).toHaveLength(50)
  })

  it.each([
    ['1.234.567', 'CC', '1234567'],
    ['12a34-56', 'TI', '123456'],
    ['12345678901234', 'CC', '1234567890'],
    ['ab-123 45', 'PP', 'AB12345'],
    ['ce.987*x', 'CE', 'CE987X'],
  ])('documento %j (%s) → %j', (entrada, tipo, salida) => {
    expect(limpiarDocumento(entrada, tipo)).toBe(salida)
  })

  it.each([
    ['300 123 4567', '3001234567'],
    ['+57 (300) 123-4567', '+573001234567'],
    ['30+0abc', '300'],
  ])('teléfono %j → %j', (entrada, salida) => {
    expect(limpiarTelefono(entrada)).toBe(salida)
  })

  it('dirección conserva # - . , ° / y quita el resto', () => {
    expect(limpiarDireccion('Calle 10 # 5-23, Apto 301 <b>!')).toBe('Calle 10 # 5-23, Apto 301 b')
    expect(limpiarDireccion('Cra 7 N° 12/40')).toBe('Cra 7 N° 12/40')
  })

  it('institución admite letras, números, punto, guion y &', () => {
    expect(limpiarInstitucion('Colegio San José & Cía. #1!')).toBe('Colegio San José & Cía. 1')
  })

  it.each([
    ['luz @colegio.edu', 'luz@colegio.edu'],
    ['luz@@colegio.edu', 'luz@colegio.edu'],
    ['lu<z>@cole;gio.edu', 'luz@colegio.edu'],
    ['ñandú@colegio.edu', 'and@colegio.edu'],
    ['nombre.apellido+tag@colegio.edu.co', 'nombre.apellido+tag@colegio.edu.co'],
  ])('correo %j → %j', (entrada, salida) => {
    expect(limpiarCorreo(entrada)).toBe(salida)
  })

  it('la contraseña nueva quita espacios, tildes y ñ, y conserva los símbolos', () => {
    expect(limpiarPassword('Mi Clave#2026 ñá')).toBe('MiClave#2026')
    expect(limpiarPassword('!@#$%^&*()_+-=[]{}')).toBe('!@#$%^&*()_+-=[]{}')
    expect(limpiarPassword('A'.repeat(100))).toHaveLength(64)
  })

  it('la contraseña del login solo quita caracteres de control (no bloquea cuentas antiguas)', () => {
    expect(limpiarPasswordLogin('Mi Clave ñ\t#1\n')).toBe('Mi Clave ñ#1')
  })

  it('el ID del estudiante es un entero sin ceros a la izquierda', () => {
    expect(limpiarIdEstudiante('00-12e3.5')).toBe('1235')
  })
})

describe('aplicarFiltro', () => {
  function input(value: string, cursor: number | null) {
    const el = {
      value,
      selectionStart: cursor,
      rango: null as [number, number] | null,
      setSelectionRange(a: number, b: number) {
        this.rango = [a, b]
      },
    }
    return el
  }

  it('deja el cursor donde estaba al quitar un carácter en medio', () => {
    const el = input('An3a', 3) // se escribió «3» entre «An» y «a»
    expect(aplicarFiltro(el, limpiarNombre)).toBe('Ana')
    expect(el.value).toBe('Ana')
    expect(el.rango).toEqual([2, 2])
  })

  it('si el valor ya es válido no lo toca', () => {
    const el = input('Ana', 3)
    aplicarFiltro(el, limpiarNombre)
    expect(el.rango).toBeNull()
  })

  it('en un input sin selección (type="email") solo cambia el valor', () => {
    const el = {
      value: 'a b@c.co',
      get selectionStart(): number | null {
        throw new Error('InvalidStateError')
      },
      setSelectionRange() {
        throw new Error('InvalidStateError')
      },
    }
    expect(aplicarFiltro(el, limpiarCorreo)).toBe('ab@c.co')
    expect(el.value).toBe('ab@c.co')
  })

  it('si setSelectionRange falla, el valor queda limpio igual', () => {
    const el = {
      value: 'a b@c.co',
      selectionStart: 2,
      setSelectionRange() {
        throw new Error('InvalidStateError')
      },
    }
    expect(aplicarFiltro(el, limpiarCorreo)).toBe('ab@c.co')
  })
})

describe('validación en el servidor', () => {
  it('nombres', () => {
    expect(validarNombre('María José', 'El nombre')).toBeNull()
    expect(validarNombre('', 'El nombre')).toMatch(/obligatorio/)
    expect(validarNombre('', 'El segundo nombre', false)).toBeNull()
    expect(validarNombre('A', 'El nombre')).toMatch(/entre 2 y 50/)
    expect(validarNombre('Ana2', 'El nombre')).toMatch(/solo puede tener letras/)
    expect(validarNombre("Ana '", 'El nombre')).toMatch(/solo puede tener letras/)
  })

  it.each([
    ['luz@colegio.edu', true],
    ['nombre.apellido+tag@colegio.edu.co', true],
    ['luz@colegio', false],
    ['luz@@colegio.edu', false],
    ['luz colegio@x.co', false],
    ['luz..a@colegio.edu', false],
    ['<script>@x.co', false],
    ['', false],
    [`${'a'.repeat(96)}@x.co`, false],
  ])('correo %j válido: %s', (correo, valido) => {
    expect(validarCorreo(correo) === null).toBe(valido)
  })

  it.each([
    ['CC', '1001234', true],
    ['TI', '1234567890', true],
    ['CC', '1234', false],
    ['CC', '12345678901', false],
    ['CC', '12.345.678', false],
    ['CE', 'AB12345', true],
    ['PP', 'ab12345', false],
    ['PP', 'AB-12345', false],
    ['XX', '1234567', false],
  ])('documento %s %j válido: %s', (tipo, numero, valido) => {
    expect(validarDocumento(tipo, numero) === null).toBe(valido)
  })

  it('teléfono, dirección e institución son opcionales pero, si vienen, se validan', () => {
    expect(validarTelefono(null)).toBeNull()
    expect(validarTelefono('3001234567')).toBeNull()
    expect(validarTelefono('+573001234567')).toBeNull()
    expect(validarTelefono('300-123')).not.toBeNull()
    expect(validarTelefono('123')).not.toBeNull()

    expect(validarDireccion(null)).toBeNull()
    expect(validarDireccion('Calle 10 # 5-23')).toBeNull()
    expect(validarDireccion('Cl 1')).toMatch(/entre 5/)
    expect(validarDireccion('Calle 10 <b>')).toMatch(/solo puede tener/)

    expect(validarInstitucion(null)).toBeNull()
    expect(validarInstitucion('Universidad Nacional')).toBeNull()
    expect(validarInstitucion('x'.repeat(101))).toMatch(/no puede pasar/)
    expect(validarInstitucion('Uni <script>')).toMatch(/solo puede tener/)
  })

  it('caracteres de la contraseña nueva', () => {
    expect(validarCaracteresPassword('Colegio#2026')).toBeNull()
    expect(validarCaracteresPassword('Colegio #2026')).toMatch(/espacios/)
    expect(validarCaracteresPassword('Colegió#2026')).toMatch(/tildes/)
    expect(validarCaracteresPassword(`Aa1#${'x'.repeat(61)}`)).toMatch(/no puede pasar de 64/)
  })

  it('ID del estudiante vinculado', () => {
    expect(validarIdEstudiante('10')).toBeNull()
    expect(validarIdEstudiante(null)).toMatch(/Ingresa el ID/)
    expect(validarIdEstudiante('0')).toMatch(/entero positivo/)
    expect(validarIdEstudiante('1e3')).toMatch(/entero positivo/)
    expect(validarIdEstudiante('-5')).toMatch(/entero positivo/)
  })
})
