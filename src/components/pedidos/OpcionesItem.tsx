// Lo que lleva un producto del pedido, uno por línea: en Cocina y Entregas un extra pasado
// por alto es un pedido mal armado. Las partes de un combo van con la cantidad siempre
// adelante (también 1×) y los extras con "+", en la misma columna. La variación ("Chica")
// va sola porque no es un extra.

// De "2 × Empanada de Humita" a cantidad y nombre. Si todas las partes empiezan igual
// ("Empanada de …"), eso no se repite: ya lo dice el nombre del producto.
function separarPartes(componentes: string[]) {
  const partes = componentes.map((texto) => {
    const [, cantidad = '1', nombre = texto] = /^(\d+) × (.+)$/.exec(texto) ?? []
    return { cantidad, nombre }
  })
  const comienzo = /^.+? de /.exec(partes[0]?.nombre ?? '')?.[0]
  if (!comienzo || partes.length < 2 || !partes.every((parte) => parte.nombre.startsWith(comienzo))) return partes
  return partes.map(({ cantidad, nombre }) => ({ cantidad, nombre: nombre.slice(comienzo.length) }))
}

function Fila({ marca, children }: { marca: string; children: string }) {
  return (
    // La misma sangría para "1×" y "+", con el nombre pegado a su marca.
    <li className="flex gap-1.5 pl-3">
      <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">{marca}</span>
      <span className="min-w-0">{children}</span>
    </li>
  )
}

export function OpcionesItem({
  variacion,
  extras,
  aclaracion,
  componentes = [],
  className = '',
  compacto = false,
}: {
  // Letra chica, para la confirmación del cliente. La grande es la de Cocina y Entregas.
  compacto?: boolean
  variacion: string | null
  extras: string[]
  // Lo que lleva un combo.
  componentes?: string[]
  // Aclaración de este producto: resaltada, para que no se pase por alto al cocinar.
  aclaracion?: string | null
  className?: string
}) {
  const conOpciones = Boolean(variacion) || extras.length > 0 || componentes.length > 0
  if (!conOpciones && !aclaracion) return null
  return (
    <>
      {conOpciones && (
        <ul className={`mt-1 flex flex-col break-words ${compacto ? 'gap-0.5 text-sm font-normal text-muted' : 'gap-1 text-xl'} ${className}`}>
          {variacion && <li className="pl-4 text-muted">{variacion}</li>}
          {separarPartes(componentes).map((parte, indice) => (
            <Fila key={`parte-${indice}`} marca={`${parte.cantidad}×`}>{parte.nombre}</Fila>
          ))}
          {extras.map((extra, indice) => (
            <Fila key={indice} marca="+">{extra}</Fila>
          ))}
        </ul>
      )}
      {aclaracion && (
        <p className={`mt-1 w-fit max-w-full rounded-xl bg-warning-surface px-3 py-1.5 break-words ${compacto ? 'text-sm' : 'text-lg font-semibold'}`}>
          <span className="sr-only">Aclaración: </span>
          {aclaracion}
        </p>
      )}
    </>
  )
}
