// Variación y extras de un producto del pedido, uno por línea: en Cocina y Entregas un
// extra pasado por alto es un pedido mal armado, y en una sola frase separada por comas
// es fácil de saltear. La variación ("Chica") va sin "+" porque no es un extra.

export function OpcionesItem({
  variacion,
  extras,
  aclaracion,
  componentes = [],
  className = '',
}: {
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
        <ul className={`mt-0.5 flex flex-col text-sm break-words text-muted ${className}`}>
          {variacion && <li>{variacion}</li>}
          {componentes.map((componente, indice) => (
            <li key={`parte-${indice}`}>• {componente}</li>
          ))}
          {extras.map((extra, indice) => (
            <li key={indice}>+ {extra}</li>
          ))}
        </ul>
      )}
      {aclaracion && (
        <p className="mt-1 w-fit max-w-full rounded-xl bg-warning-surface px-2.5 py-1 text-sm font-semibold break-words">
          <span className="sr-only">Aclaración: </span>
          {aclaracion}
        </p>
      )}
    </>
  )
}
