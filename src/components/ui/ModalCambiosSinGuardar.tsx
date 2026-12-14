// Aviso antes de dejar un formulario con cambios sin guardar. Usa el Modal del sistema:
// la X y Escape vuelven a la edición.

import { Modal } from '@/components/ui/Modal'
import { claseBotonAcento, claseBotonSecundario, clasePieVentana, claseBotonPie } from '@/components/ui/estilos-formulario'

export function ModalCambiosSinGuardar({ ocupado, onGuardar, onDescartar, onSeguir }: {
  ocupado: boolean
  onGuardar: () => void
  onDescartar: () => void
  onSeguir: () => void
}) {
  return (
    <Modal
      titulo="¿Guardar los cambios?"
      subtitulo="Tenés cambios sin guardar."
      onCerrar={onSeguir}
      ocupado={ocupado}
      pie={
        <div className={clasePieVentana}>
          <button type="button" onClick={onDescartar} disabled={ocupado} className={`${claseBotonSecundario} ${claseBotonPie}`}>
            Descartar
          </button>
          <button type="button" onClick={onGuardar} disabled={ocupado} className={`${claseBotonAcento} ${claseBotonPie}`}>
            {ocupado ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      }
    >
      <p className="text-sm text-muted">Si descartás, se vuelve a lo último que guardaste.</p>
    </Modal>
  )
}
