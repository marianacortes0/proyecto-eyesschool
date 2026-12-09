import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import UsuarioModal from '@/components/usuarios/UsuarioModal'

// Gestión de usuarios · el formulario del administrador filtra los caracteres
// igual que el registro y no crea el usuario si un dato no es válido.

function abrir() {
  const onCreate = vi.fn(async () => {})
  render(
    <UsuarioModal
      mode="create" usuario={null} saving={false}
      cursos={[]} estudiantes={[]} especializaciones={[]}
      onClose={vi.fn()} onCreate={onCreate} onUpdate={vi.fn(async () => {})}
    />,
  )
  return { onCreate }
}

const escribir = (etiqueta: string, valor: string) => {
  const el = screen.getByLabelText(etiqueta) as HTMLInputElement
  fireEvent.change(el, { target: { value: valor } })
  return el.value
}

describe('UsuarioModal · caracteres permitidos', () => {
  it.each([
    ['Teléfono', '300-123 abc', '300123'],
    ['Dirección', 'Calle 1 <b>', 'Calle 1 b'],
    ['Correo electrónico', 'ana @x.co', 'ana@x.co'],
    ['Contraseña', 'Clave 2026 ñ#', 'Clave2026#'],
  ])('%s: %j queda %j', (etiqueta, entrada, salida) => {
    abrir()
    expect(escribir(etiqueta, entrada)).toBe(salida)
  })

  it('una contraseña que no cumple la política no crea el usuario', () => {
    const { onCreate } = abrir()
    const [nombre, , apellido] = screen.getAllByPlaceholderText(/Juan|Carlos|García/)
    fireEvent.change(nombre, { target: { value: 'Ana' } })
    fireEvent.change(apellido, { target: { value: 'Mora' } })
    fireEvent.change(screen.getByPlaceholderText('1234567890'), { target: { value: '1001234' } })
    escribir('Correo electrónico', 'ana@colegio.edu')
    escribir('Contraseña', 'corta')

    const form = screen.getByText('Nuevo Usuario').closest('form')!
    form.noValidate = true
    fireEvent.submit(form)

    expect(onCreate).not.toHaveBeenCalled()
    expect(screen.getAllByText(/mínimo 8 caracteres/).length).toBeGreaterThan(0)
  })
})
