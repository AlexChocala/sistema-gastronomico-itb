'use client'

// Campo de hora (24 hs) que se puede escribir ("1130" queda "11:30") o elegir de una lista
// cada 30 minutos. Entrega siempre "HH:MM" o vacío; si lo escrito no es una hora, entrega
// HORA_INVALIDA para que la validación del formulario lo rechace al guardar.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Clock } from '@/components/icons'
import { horaAMinutos, interpretarHora, minutosAHora } from '@/lib/sucursales/horario-online'

const HORA_INVALIDA = 'invalida'
const PASO_MIN = 30
const OPCIONES = Array.from({ length: 1440 / PASO_MIN }, (_, indice) => minutosAHora(indice * PASO_MIN))

const valorDe = (texto: string) => (texto.trim() === '' ? '' : interpretarHora(texto) ?? HORA_INVALIDA)

function indiceCercano(hora: string) {
  const minutos = horaAMinutos(hora) ?? 0
  return Math.min(Math.round(minutos / PASO_MIN), OPCIONES.length - 1)
}

export function CampoHora({ valor, onCambiar, etiqueta, sugerida }: {
  valor: string
  onCambiar: (hora: string) => void
  etiqueta: string
  // Dónde arranca la lista cuando el campo está vacío.
  sugerida: string
}) {
  // Lo que se está escribiendo; null muestra el valor ya acomodado.
  const [borrador, setBorrador] = useState<string | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [resaltada, setResaltada] = useState(0)
  // Solo después de moverse con las flechas, Enter toma la opción resaltada.
  const [navegando, setNavegando] = useState(false)
  const lista = useRef<HTMLUListElement>(null)
  const campo = useRef<HTMLInputElement>(null)
  const idLista = useId()

  // Si el valor cambió desde afuera (se cargó otra sucursal), el borrador ya no corresponde.
  const escrito = borrador !== null && valorDe(borrador) === valor ? borrador : null
  const invalido = valor === HORA_INVALIDA

  // Deja la opción resaltada en el medio de la lista, sin mover la página.
  useEffect(() => {
    const contenedor = lista.current
    const opcion = contenedor?.children[resaltada] as HTMLElement | undefined
    if (contenedor && opcion) {
      contenedor.scrollTop = opcion.offsetTop - (contenedor.clientHeight - opcion.offsetHeight) / 2
    }
  }, [abierto, resaltada])

  function abrir() {
    if (abierto) return
    setResaltada(indiceCercano(interpretarHora(valor) ?? sugerida))
    setNavegando(false)
    setAbierto(true)
  }

  // El reloj abre y cierra la lista.
  function alternar() {
    if (abierto) return setAbierto(false)
    campo.current?.focus()
    abrir()
  }

  function escribir(texto: string) {
    setBorrador(texto)
    onCambiar(valorDe(texto))
    const hora = interpretarHora(texto)
    if (hora) setResaltada(indiceCercano(hora))
    setNavegando(false)
    setAbierto(true)
  }

  function elegir(hora: string) {
    setBorrador(null)
    setAbierto(false)
    onCambiar(hora)
  }

  // Al terminar, lo válido se muestra acomodado; lo inválido queda para poder corregirlo.
  function terminar() {
    setAbierto(false)
    if (!invalido) setBorrador(null)
  }

  function alPresionarTecla(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault()
      if (!abierto) return abrir()
      const paso = evento.key === 'ArrowDown' ? 1 : -1
      setResaltada((actual) => (actual + paso + OPCIONES.length) % OPCIONES.length)
      setNavegando(true)
    } else if (evento.key === 'Enter' && abierto) {
      // Con la lista abierta, Enter confirma la hora en vez de enviar el formulario.
      evento.preventDefault()
      if (navegando) elegir(OPCIONES[resaltada])
      else terminar()
    } else if (evento.key === 'Escape' && abierto) {
      evento.preventDefault()
      setAbierto(false)
    }
  }

  return (
    <div className="relative w-28">
      <input
        ref={campo}
        value={escrito ?? (invalido ? '' : valor)}
        onChange={(evento) => escribir(evento.target.value)}
        onFocus={(evento) => { evento.target.select(); abrir() }}
        onClick={abrir}
        onBlur={terminar}
        onKeyDown={alPresionarTecla}
        role="combobox"
        aria-label={etiqueta}
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-autocomplete="none"
        aria-activedescendant={abierto ? `${idLista}-${resaltada}` : undefined}
        aria-invalid={invalido || undefined}
        inputMode="numeric"
        autoComplete="off"
        maxLength={7}
        placeholder="--:--"
        className="w-full rounded-full border border-border bg-surface py-1.5 pr-8 pl-3 text-sm tabular-nums outline-none focus:border-accent aria-invalid:border-danger"
      />
      {/* Fuera del orden de Tab: con teclado la lista ya se abre desde el campo. */}
      <button
        type="button"
        tabIndex={-1}
        aria-label={`Ver horarios para ${etiqueta.toLowerCase()}`}
        // Sin esto el campo pierde el foco al apretar el botón.
        onMouseDown={(evento) => evento.preventDefault()}
        onClick={alternar}
        className="absolute top-1/2 right-1 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted transition-colors hover:bg-accent-soft hover:text-accent"
      >
        <Clock className="size-4" aria-hidden="true" />
      </button>
      <ul
        ref={lista}
        id={idLista}
        role="listbox"
        aria-label={`Horarios para ${etiqueta.toLowerCase()}`}
        hidden={!abierto}
        // mousedown en vez de click: el input pierde el foco (y cierra la lista) antes del click.
        onMouseDown={(evento) => evento.preventDefault()}
        className="absolute top-full left-0 z-40 mt-2 max-h-56 w-full overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface p-1 shadow-xl"
      >
        {OPCIONES.map((opcion, indice) => (
          <li
            key={opcion}
            id={`${idLista}-${indice}`}
            role="option"
            aria-selected={opcion === valor}
            onClick={() => elegir(opcion)}
            className={`cursor-pointer rounded-xl px-3 py-1.5 text-center text-sm tabular-nums transition-colors ${
              opcion === valor
                ? 'bg-brand text-on-brand'
                : indice === resaltada ? 'bg-surface-muted' : 'hover:bg-accent-soft'
            }`}
          >
            {opcion}
          </li>
        ))}
      </ul>
    </div>
  )
}
