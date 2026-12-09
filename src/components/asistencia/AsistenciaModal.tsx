'use client'

import { useState, useEffect, useMemo } from 'react'
import { type RegistroAsistencia, type EstudianteSelector, type EstadoAsistencia, type TipoAsistencia, normalizeTipo } from '@/services/asistencia/asistenciaService'
import { type ModalMode, type CreateManyData } from '@/hooks/useAsistencia'
import { type CreateRegistroData, type UpdateRegistroData } from '@/services/asistencia/asistenciaService'
import { getErrorMessage } from '@/lib/errors'

import { hoyColegio } from '@/lib/utils/fecha'
import { porTexto } from '@/lib/utils/orden'
import { LIMITES, aplicarFiltro, limpiarTexto, validarTexto } from '@/lib/utils/validacion'
type Props = {
  mode: ModalMode
  registro: RegistroAsistencia | null
  estudiantes: EstudianteSelector[]
  saving: boolean
  onClose: () => void
  onCreate: (data: Omit<CreateRegistroData, 'registradoPor'>) => Promise<void>
  /** Registro de varios estudiantes a la vez (mismo estado). Si no se provee,
   *  se hace un onCreate por cada estudiante seleccionado. */
  onCreateMany?: (ids: number[], data: CreateManyData) => Promise<void>
  onUpdate: (data: UpdateRegistroData) => Promise<void>
}

const ESTADOS: EstadoAsistencia[] = ['Presente', 'Tarde', 'Ausente', 'Excusa', 'Suspensión']

const ESTADO_COLOR: Record<EstadoAsistencia, string> = {
  Presente:   'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
  Tarde:      'border-amber-500 bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300',
  Ausente:    'border-red-500 bg-red-50 dark:bg-red-500/20 text-red-700 dark:text-red-300',
  Excusa:     'border-primary bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300',
  Suspensión: 'border-slate-500 bg-slate-100 dark:bg-slate-500/20 text-slate-700 dark:text-slate-300',
}

export default function AsistenciaModal({
  mode, registro, estudiantes, saving, onClose, onCreate, onCreateMany, onUpdate,
}: Props) {
  const [jornadaSeleccionada, setJornadaSeleccionada] = useState<string>('')
  const [cursoSeleccionado,   setCursoSeleccionado]   = useState<string>('')
  const [selectedIds,         setSelectedIds]         = useState<number[]>([])
  const [tipo,                setTipo]                = useState<TipoAsistencia>('entrada')
  const [estado,              setEstado]              = useState<EstadoAsistencia>('Presente')
  const [fecha,               setFecha]               = useState('')
  const [observacion,         setObservacion]         = useState('')
  const [formError,           setFormError]           = useState<string | null>(null)

  const jornadas = useMemo(() => {
    const seen = new Set<string>()
    // Forzar opciones estándar
    seen.add('mañana')
    seen.add('tarde')
    
    for (const e of estudiantes) {
      if (e.jornada) {
        const j = e.jornada.toLowerCase()
        seen.add(j)
      }
    }
    return [...seen].sort(porTexto)
  }, [estudiantes])

  const cursosDeJornada = useMemo(() => {
    const seen = new Set<string>()
    const result: string[] = []
    // Comparación sin distinguir mayúsculas: la jornada del curso viene como
    // 'Mañana'/'Tarde' pero las opciones del desplegable se fuerzan en minúscula.
    const jornadaSel = jornadaSeleccionada.toLowerCase()
    for (const e of estudiantes) {
      if (jornadaSel && e.jornada?.toLowerCase() === jornadaSel && e.curso && !seen.has(e.curso)) {
        seen.add(e.curso)
        result.push(e.curso)
      }
    }
    return result.sort(porTexto)
  }, [estudiantes, jornadaSeleccionada])

  const estudiantesFiltrados = useMemo(
    () => cursoSeleccionado ? estudiantes.filter(e => e.curso === cursoSeleccionado) : [],
    [estudiantes, cursoSeleccionado]
  )

  // ¿Están todos los del curso seleccionados? (para el botón "Seleccionar todos")
  const todosSeleccionados = estudiantesFiltrados.length > 0 &&
    estudiantesFiltrados.every(e => selectedIds.includes(e.idEstudiante))

  const toggleEstudiante = (id: number) =>
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])

  const toggleTodos = () =>
    setSelectedIds(todosSeleccionados ? [] : estudiantesFiltrados.map(e => e.idEstudiante))

  useEffect(() => {
    if (mode === 'edit' && registro) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza el formulario con el registro que se abre en el modal
      setSelectedIds([registro.idEstudiante])
      setTipo(normalizeTipo(registro.tipo) ?? 'entrada')
      setEstado(registro.estado)
      setFecha(registro.fecha)
      setObservacion(registro.observacion ?? '')
    } else {
      setJornadaSeleccionada('')
      setCursoSeleccionado('')
      setSelectedIds([])
      setTipo('entrada')
      setEstado('Presente')
      setFecha(hoyColegio())
      setObservacion('')
    }
    setFormError(null)
  }, [mode, registro])

  if (!mode) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (mode === 'create' && selectedIds.length === 0) {
      setFormError('Selecciona al menos un estudiante')
      return
    }
    if (!fecha) {
      setFormError('La fecha es obligatoria')
      return
    }
    const obsInvalida = validarTexto(observacion, 'La observación')
    if (obsInvalida) {
      setFormError(obsInvalida)
      return
    }

    try {
      if (mode === 'create') {
        if (onCreateMany) {
          await onCreateMany(selectedIds, { tipo, estado, fecha, observacion: observacion || null })
        } else {
          // Respaldo: un registro por estudiante seleccionado.
          for (const id of selectedIds) {
            await onCreate({ idEstudiante: id, tipo, estado, fecha, observacion: observacion || null })
          }
        }
      } else {
        await onUpdate({
          tipo,
          estado,
          fecha,
          observacion: observacion || null,
        })
      }
    } catch (err) {
      setFormError(getErrorMessage(err, 'Error al guardar'))
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-white dark:bg-[#1a1a2e] rounded-2xl shadow-2xl border border-white/20 dark:border-white/10">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/10">
          <h2 className="text-lg font-bold text-slate-800 dark:text-white">
            {mode === 'create' ? 'Registrar Asistencia' : 'Editar Registro'}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-white leading-none inline-flex"><span className="material-symbols-outlined !text-xl">close</span></button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Jornada → Curso → Estudiante — solo al crear */}
          {mode === 'create' && (
            <>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700 dark:text-gray-300">
                  Jornada <span className="text-red-500">*</span>
                </label>
                <select
                  value={jornadaSeleccionada}
                  onChange={(e) => { setJornadaSeleccionada(e.target.value); setCursoSeleccionado(''); setSelectedIds([]) }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-800 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">Seleccionar jornada...</option>
                  {jornadas.map((j) => (
                    <option key={j} value={j}>{j}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700 dark:text-gray-300">
                  Curso <span className="text-red-500">*</span>
                </label>
                <select
                  value={cursoSeleccionado}
                  onChange={(e) => { setCursoSeleccionado(e.target.value); setSelectedIds([]) }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-800 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
                  required
                  disabled={!jornadaSeleccionada}
                >
                  <option value="">
                    {jornadaSeleccionada ? 'Seleccionar curso...' : 'Primero selecciona una jornada'}
                  </option>
                  {cursosDeJornada.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-700 dark:text-gray-300">
                    Estudiantes <span className="text-red-500">*</span>
                    {selectedIds.length > 0 && (
                      <span className="ml-2 font-normal text-xs text-primary dark:text-blue-400">
                        {selectedIds.length} seleccionado{selectedIds.length !== 1 ? 's' : ''}
                      </span>
                    )}
                  </label>
                  {cursoSeleccionado && estudiantesFiltrados.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleTodos}
                      className="text-xs font-semibold text-primary dark:text-blue-400 hover:underline"
                    >
                      {todosSeleccionados ? 'Quitar todos' : 'Seleccionar todos'}
                    </button>
                  )}
                </div>

                {!cursoSeleccionado ? (
                  <p className="px-3 py-2.5 rounded-xl border border-dashed border-slate-200 dark:border-white/10 text-sm text-slate-400 dark:text-slate-500">
                    Primero selecciona un curso
                  </p>
                ) : estudiantesFiltrados.length === 0 ? (
                  <p className="px-3 py-2.5 rounded-xl border border-dashed border-slate-200 dark:border-white/10 text-sm text-slate-400 dark:text-slate-500">
                    Este curso no tiene estudiantes activos
                  </p>
                ) : (
                  <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5">
                    {estudiantesFiltrados.map((e) => {
                      const checked = selectedIds.includes(e.idEstudiante)
                      return (
                        <label
                          key={e.idEstudiante}
                          className={`flex items-center gap-3 px-3 py-2 cursor-pointer transition-colors ${
                            checked ? 'bg-blue-50 dark:bg-blue-500/10' : 'hover:bg-slate-50 dark:hover:bg-white/5'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEstudiante(e.idEstudiante)}
                            className="w-4 h-4 rounded accent-primary"
                          />
                          <span className="text-sm text-slate-800 dark:text-white">
                            {e.nombreCompleto}
                            <span className="text-slate-400 font-mono text-xs ml-1.5">{e.codigoEstudiante}</span>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Tipo: Entrada / Salida */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-gray-300">
              Tipo <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTipo('entrada')}
                className={`py-2.5 rounded-xl text-sm font-semibold border-2 transition-all ${
                  tipo === 'entrada'
                    ? 'border-primary bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-white/10 text-slate-500 hover:border-slate-300'
                }`}
              >
                Entrada
              </button>
              <button
                type="button"
                onClick={() => setTipo('salida')}
                className={`py-2.5 rounded-xl text-sm font-semibold border-2 transition-all ${
                  tipo === 'salida'
                    ? 'border-violet-500 bg-violet-50 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300'
                    : 'border-slate-200 dark:border-white/10 text-slate-500 hover:border-slate-300'
                }`}
              >
                Salida
              </button>
            </div>
          </div>

          {/* Fecha */}
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-700 dark:text-gray-300">
              Fecha <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-800 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              required
            />
          </div>

          {/* Estado */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-gray-300">
              Estado <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ESTADOS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEstado(e)}
                  className={`py-2.5 rounded-xl text-xs font-semibold border-2 transition-all ${
                    estado === e
                      ? ESTADO_COLOR[e]
                      : 'border-slate-200 dark:border-white/10 text-slate-500 hover:border-slate-300'
                  }`}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>

          {/* Observación */}
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-700 dark:text-gray-300">
              Observaciones <span className="text-slate-400 font-normal">(opcional)</span>
            </label>
            <textarea
              rows={3}
              aria-label="Observaciones"
              maxLength={LIMITES.texto}
              value={observacion}
              onChange={(e) => setObservacion(aplicarFiltro(e.currentTarget, limpiarTexto))}
              placeholder="Ej: llegó sin uniforme, presentó excusa médica..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-800 dark:text-white text-sm placeholder-slate-400 resize-none focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {/* Error */}
          {formError && (
            <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 px-3 py-2 rounded-lg">
              {formError}
            </p>
          )}

          {/* Acciones */}
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-gray-300 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              {saving
                ? 'Guardando...'
                : mode === 'create'
                  ? `Registrar${selectedIds.length > 1 ? ` (${selectedIds.length})` : ''}`
                  : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
