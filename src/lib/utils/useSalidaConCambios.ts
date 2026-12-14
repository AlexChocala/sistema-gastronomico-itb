// Frena la salida de la página mientras haya cambios sin guardar:
//   enlaces del sistema → se avisa a `onSalir` con el destino, para preguntar antes.
//   recargar o cerrar la pestaña → aviso propio del navegador (no se puede personalizar).
// El botón "atrás" del navegador no se intercepta.

import { useEffect } from 'react'

export function useSalidaConCambios(pendiente: boolean, onSalir: (destino: string) => void) {
  useEffect(() => {
    if (!pendiente) return

    function antesDeCerrar(evento: BeforeUnloadEvent) {
      evento.preventDefault()
    }

    // En captura: corre antes que el <Link> de Next, que no navega si ya se canceló.
    function alHacerClic(evento: MouseEvent) {
      if (evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return
      const enlace = (evento.target as Element).closest('a[href]')
      if (!(enlace instanceof HTMLAnchorElement) || enlace.target === '_blank') return
      const url = new URL(enlace.href)
      if (url.origin !== location.origin || url.pathname === location.pathname) return
      evento.preventDefault()
      onSalir(url.pathname + url.search + url.hash)
    }

    window.addEventListener('beforeunload', antesDeCerrar)
    document.addEventListener('click', alHacerClic, true)
    return () => {
      window.removeEventListener('beforeunload', antesDeCerrar)
      document.removeEventListener('click', alHacerClic, true)
    }
  }, [pendiente, onSalir])
}
