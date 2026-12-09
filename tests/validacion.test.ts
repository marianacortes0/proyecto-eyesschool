import { describe, expect, it } from 'vitest'

import {
  aplicarFiltro,
  escaparHtml,
  limpiarAnio,
  limpiarBusqueda,
  limpiarCodigo,
  limpiarCorreo,
  limpiarDireccion,
  limpiarDocumento,
  limpiarIdEstudiante,
  limpiarInstitucion,
  limpiarNombre,
  limpiarPassword,
  limpiarPasswordLogin,
  limpiarNota,
  limpiarTelefono,
  limpiarTexto,
  limpiarTextoCorto,
  validarCaracteresPassword,
  validarCodigo,
  validarCorreo,
  validarDatosPersona,
  validarDireccion,
  validarDocumento,
  validarIdEstudiante,
  validarInstitucion,
  validarNombre,
  validarNota,
  validarTelefono,
  validarTexto,
  validarTextoCorto,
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
    ['ab-123 45', 'PAS', 'AB12345'],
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
    ['PAS', 'ab12345', false],
    ['PAS', 'AB-12345', false],
    // La API rechaza «PP» (DEF: el registro lo enviaba y fallaba con 422).
    ['PP', 'AB12345', false],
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

describe('resto de formularios · limpieza', () => {
  it('texto corto de catálogo (asignatura, salón, curso, reporte)', () => {
    expect(limpiarTextoCorto('Lab. Informática #2 (A)!$')).toBe('Lab. Informática #2 (A)')
    expect(limpiarTextoCorto('  Matemáticas   y Física')).toBe('Matemáticas y Física')
    expect(limpiarTextoCorto('x'.repeat(80), 30)).toHaveLength(30)
  })

  it('código de materia en mayúsculas', () => {
    expect(limpiarCodigo('mat 01*')).toBe('MAT01')
    expect(limpiarCodigo('mat-01_b')).toBe('MAT-01_B')
  })

  it('texto libre conserva saltos de línea y quita < > y caracteres de control', () => {
    expect(limpiarTexto('Llegó tarde\r\n<b>sin</b> uniforme\u0007')).toBe('Llegó tarde\nbsin/b uniforme')
    expect(limpiarTexto('Nota: 4,5 ¡bien! (revisar) @mamá')).toBe('Nota: 4,5 ¡bien! (revisar) @mamá')
    expect(limpiarTexto('a'.repeat(1200))).toHaveLength(1000)
  })

  it('buscador', () => {
    expect(limpiarBusqueda('  luz@colegio.edu <script>')).toBe('luz@colegio.edu script')
    expect(limpiarBusqueda('EST-001 Pérez')).toBe('EST-001 Pérez')
  })

  it.each([
    ['4.5', '4.5'],
    ['4,5', '4.5'],
    ['4.57', '4.5'],
    ['45', '4'],
    ['5.5', '5.0'],
    ['5.0', '5.0'],
    ['7', ''],
    ['.5', '0.5'],
    ['4.', '4.'],
    ['abc', ''],
  ])('nota %j → %j', (entrada, salida) => {
    expect(limpiarNota(entrada)).toBe(salida)
  })

  it('año', () => {
    expect(limpiarAnio('20a26x7')).toBe('2026')
  })
})

describe('resto de formularios · validación', () => {
  it('texto corto', () => {
    expect(validarTextoCorto('Matemáticas', 'El nombre')).toBeNull()
    expect(validarTextoCorto('', 'El nombre')).toMatch(/obligatorio/)
    expect(validarTextoCorto('', 'El cargo', { obligatorio: false })).toBeNull()
    expect(validarTextoCorto('x'.repeat(31), 'El curso', { max: 30 })).toMatch(/no puede pasar de 30/)
    expect(validarTextoCorto('Mate<script>', 'El nombre')).toMatch(/solo puede tener/)
  })

  it('código', () => {
    expect(validarCodigo('MAT-01')).toBeNull()
    expect(validarCodigo('')).toMatch(/obligatorio/)
    expect(validarCodigo('mat 01')).toMatch(/mayúsculas/)
  })

  it('texto libre', () => {
    expect(validarTexto('', 'La observación')).toBeNull()
    expect(validarTexto('   ', 'La descripción', { obligatorio: true })).toMatch(/obligatorio/)
    expect(validarTexto('Todo bien', 'La descripción', { obligatorio: true })).toBeNull()
    expect(validarTexto('<img src=x>', 'La descripción')).toMatch(/< >/)
    expect(validarTexto('x'.repeat(1001), 'La descripción')).toMatch(/no puede pasar de 1000/)
  })

  it.each([
    ['4.5', true],
    ['0', true],
    ['5.0', true],
    ['5.1', false],
    ['4.55', false],
    ['10', false],
    ['', false],
  ])('nota %j válida: %s', (nota, valida) => {
    expect(validarNota(nota) === null).toBe(valida)
  })

  it('escaparHtml neutraliza etiquetas y comillas', () => {
    expect(escaparHtml(`<script>alert("x")</script> & 'y'`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;',
    )
  })

  it('el pasaporte (PAS, el código que acepta la API) es alfanumérico', () => {
    expect(validarDocumento('PAS', 'AB12345')).toBeNull()
    expect(limpiarDocumento('ab-123.45', 'PAS')).toBe('AB12345')
  })

  describe('validarDatosPersona', () => {
    it('sin errores devuelve null y no revisa lo que no viene', () => {
      expect(validarDatosPersona({ primerNombre: 'Ana', telefono: undefined })).toBeNull()
      expect(validarDatosPersona({})).toBeNull()
    })

    it.each([
      [{ primerNombre: 'Ana1' }, 'primerNombre'],
      [{ segundoApellido: 'Ló<pez' }, 'segundoApellido'],
      [{ tipoDocumento: 'CC', numeroDocumento: '12a' }, 'numeroDocumento'],
      [{ correo: 'ana@' }, 'correo'],
      [{ password: 'Clave 2026#' }, 'password'],
      [{ telefono: '300 123' }, 'telefono'],
      [{ direccion: 'Calle <1>' }, 'direccion'],
      [{ institucion: 'U<b>' }, 'institucion'],
    ])('%j señala %s', (datos, campo) => {
      expect(validarDatosPersona(datos)?.campo).toBe(campo)
    })
  })
})
