// Estado de un local: un punto y la palabra, en el color que corresponde. La usan el panel
// de Sucursales, la portada y la carta pública, para que se lean igual.

// Lo que ve el cliente. Sin horario cargado y sin pausa no se anuncia nada, como en el panel.
export function EstadoApertura({ horario, abierto }: { horario: string | null; abierto: boolean }) {
  if (!horario && abierto) return null
  return <EstadoPunto texto={abierto ? 'Abierto' : 'Cerrado'} color={abierto ? 'text-success' : 'text-muted'} />
}

export function EstadoPunto({ texto, color }: { texto: string; color: string }) {
  return (
    <span className={`flex items-center gap-1.5 text-xs font-medium ${color}`}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {texto}
    </span>
  )
}
