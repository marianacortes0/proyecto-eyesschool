import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

// DEF-WEB-05 / WC-03 · cuando la API rechaza el registro con un 422, el motivo se
// muestra junto al campo que lo causó (y el campo queda marcado como inválido),
// no solo como un mensaje general al final del formulario.

const register = vi.fn()
vi.mock('@/auth/actions', () => ({
  register: (...args: unknown[]) => register(...args),
  getCursos: vi.fn(async () => []),
  getEspecializaciones: vi.fn(async () => []),
}))

import SignupModal from '@/components/home/SignupModal'

function enviar() {
  const form = screen.getByRole('dialog', { name: 'Crear cuenta' }).querySelector('form')!
  // Sin validación nativa: lo que se prueba es la respuesta de la acción.
  form.noValidate = true
  form.requestSubmit()
}

describe('SignupModal · motivo del rechazo (DEF-WEB-05)', () => {
  it('un 422 del correo se muestra bajo el campo Correo y lo marca inválido', async () => {
    const motivo = 'The part after the @-sign is a special-use or reserved name'
    register.mockResolvedValue({ error: `Error al registrar el usuario: ${motivo}`, campo: 'email', motivo })
    render(<SignupModal open onClose={vi.fn()} onSwitchToLogin={vi.fn()} />)

    enviar()

    const correo = screen.getByLabelText('Correo')
    await waitFor(() => expect(correo.getAttribute('aria-invalid')).toBe('true'))
    const ayuda = document.getElementById(correo.getAttribute('aria-describedby')!)
    expect(ayuda?.textContent).toBe(motivo)
    // El mensaje general se mantiene (el campo puede quedar fuera de la vista).
    expect(screen.getByText(`Error al registrar el usuario: ${motivo}`)).toBeTruthy()
    expect(screen.getByLabelText('Contraseña').getAttribute('aria-invalid')).toBeNull()
  })

  it('un error sin campo (409) solo muestra el mensaje general', async () => {
    register.mockResolvedValue({ error: 'Error al registrar el usuario: El correo ya está registrado' })
    render(<SignupModal open onClose={vi.fn()} onSwitchToLogin={vi.fn()} />)

    enviar()

    await screen.findByText('Error al registrar el usuario: El correo ya está registrado')
    expect(screen.getByLabelText('Correo').getAttribute('aria-invalid')).toBeNull()
  })
})

describe('SignupModal · cada campo solo acepta sus caracteres', () => {
  const escribir = (etiqueta: string, valor: string) => {
    const el = screen.getByLabelText(etiqueta) as HTMLInputElement
    fireEvent.change(el, { target: { value: valor } })
    return el.value
  }

  it.each([
    ['Nombre', 'Ana3$', 'Ana'],
    ['Apellido', 'Pérez<b>', 'Pérezb'],
    ['Segundo nombre', 'Luz 9', 'Luz '],
    ['Número de documento', '1.234.567', '1234567'],
    ['Teléfono', '+57 300-123', '+57300123'],
    ['Dirección', 'Calle 10 # 5-23 !', 'Calle 10 # 5-23 '],
    ['Correo', 'luz @colegio.edu', 'luz@colegio.edu'],
    ['Contraseña', 'Clave #2026 ñ', 'Clave#2026'],
  ])('%s: %j queda %j', (etiqueta, entrada, salida) => {
    render(<SignupModal open onClose={vi.fn()} onSwitchToLogin={vi.fn()} />)
    expect(escribir(etiqueta, entrada)).toBe(salida)
  })

  it('al pasar de pasaporte a cédula, el número pierde las letras', () => {
    render(<SignupModal open onClose={vi.fn()} onSwitchToLogin={vi.fn()} />)
    const tipo = screen.getByLabelText('Tipo de documento') as HTMLSelectElement

    fireEvent.change(tipo, { target: { value: 'PAS' } })
    expect(escribir('Número de documento', 'ab12345')).toBe('AB12345')

    fireEvent.change(tipo, { target: { value: 'CC' } })
    expect((screen.getByLabelText('Número de documento') as HTMLInputElement).value).toBe('12345')
  })

  it('los campos tienen largo máximo', () => {
    render(<SignupModal open onClose={vi.fn()} onSwitchToLogin={vi.fn()} />)
    expect((screen.getByLabelText('Nombre') as HTMLInputElement).maxLength).toBe(50)
    expect((screen.getByLabelText('Correo') as HTMLInputElement).maxLength).toBe(100)
    expect((screen.getByLabelText('Contraseña') as HTMLInputElement).maxLength).toBe(64)
  })
})
