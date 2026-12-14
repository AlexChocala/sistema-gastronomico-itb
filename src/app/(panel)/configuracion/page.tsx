// Apariencia personal para todos los roles. Los datos del negocio se consultan y
// muestran exclusivamente al administrador, usando su rol actual de la base.

import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth/auth'
import { prisma } from '@/lib/db/prisma'
import { urlLogoNegocio } from '@/lib/negocio/negocio'
import { ConfiguracionPestanas } from '@/components/configuracion/ConfiguracionPestanas'
import { EncabezadoGestion } from '@/components/ui/EncabezadoGestion'
import { ConfiguracionApariencia } from '@/components/tema/ConfiguracionApariencia'
import { esModo, MODO_POR_DEFECTO } from '@/lib/negocio/modos'

export default async function ConfiguracionPage() {
  const sesion = await getServerSession(authOptions)
  if (!sesion) redirect('/acceso/login')

  const usuario = await prisma.usuario.findUnique({
    where: { idUsuario: sesion.user.idUsuario },
    select: { rol: { select: { nombre: true } } },
  })
  if (!usuario) redirect('/acceso/login')
  // Configuración es solo del administrador (el servidor lo vuelve a comprobar aunque escriban la URL).
  const esAdmin = usuario.rol.nombre === 'admin'
  if (!esAdmin) redirect('/dashboard')

  const negocio = esAdmin ? await prisma.negocio.findUnique({
    where: { idNegocio: 1 },
    select: {
      nombre: true, descripcion: true, logoPath: true, instagram: true, tiktok: true, facebook: true,
      transferenciaAlias: true, transferenciaCuit: true, transferenciaTitular: true, modo: true,
    },
  }) : null
  // El layout del panel ya exige el sistema configurado; esto cubre una carrera improbable.
  if (esAdmin && !negocio) redirect('/configuracion-inicial')

  return (
    <main className="pagina flex flex-col gap-6" lang="es">
      <EncabezadoGestion
        titulo="Configuración"
        descripcion="Cómo trabaja tu equipo, los datos de tu restaurante y el cobro."
        acciones={<ConfiguracionApariencia />}
      />

      {esAdmin && negocio && <ConfiguracionPestanas
        modoActual={esModo(negocio.modo) ? negocio.modo : MODO_POR_DEFECTO}
        inicial={{
          nombre: negocio.nombre,
          descripcion: negocio.descripcion ?? '',
          instagram: negocio.instagram ?? '',
          tiktok: negocio.tiktok ?? '',
          facebook: negocio.facebook ?? '',
          transferenciaAlias: negocio.transferenciaAlias ?? '',
          transferenciaCuit: negocio.transferenciaCuit ?? '',
          transferenciaTitular: negocio.transferenciaTitular ?? '',
        }}
        logoUrl={urlLogoNegocio(negocio.logoPath)}
        tieneLogo={negocio.logoPath !== null}
      />}
    </main>
  )
}

export const metadata = { title: 'Configuración' }
