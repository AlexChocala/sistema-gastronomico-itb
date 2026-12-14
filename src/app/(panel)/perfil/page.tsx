import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { Mail, ShieldCheck, Store, User } from '@/components/icons'
import { authOptions } from '@/lib/auth/auth'
import { CampoFotoPerfil } from '@/components/perfil/CampoFotoPerfil'
import { CampoPin } from '@/components/perfil/CampoPin'
import { Dato } from '@/components/perfil/Dato'
import { CambiarMiContrasena } from '@/components/perfil/CambiarMiContrasena'
import { obtenerReglas } from '@/lib/negocio/modo'
import { prisma } from '@/lib/db/prisma'
import { urlImagenPublica } from '@/lib/storage/imagenes'

function iniciales(nombre: string, apellido: string) {
  return `${nombre[0] ?? ''}${apellido[0] ?? ''}`.toUpperCase()
}

export default async function PerfilPage({ searchParams }: { searchParams: Promise<{ cambiarContrasena?: string }> }) {
  const sesion = await getServerSession(authOptions)

  if (!sesion) {
    redirect('/acceso/login')
  }

  // Los datos se leen de la base con el id de la sesión: nunca de algo que mande el cliente.
  const usuario = await prisma.usuario.findUnique({
    where: { idUsuario: sesion.user.idUsuario },
    select: {
      nombre: true, apellido: true, email: true, fotoPerfilPath: true, pinClave: true,
      rol: { select: { nombre: true } },
      sucursal: { select: { nombre: true } },
    },
  })

  if (!usuario) {
    redirect('/acceso/login')
  }

  const reglas = await obtenerReglas(prisma)
  const { cambiarContrasena } = await searchParams
  // El PIN identifica a quien cobra: lo usan empleados y supervisores, y el administrador
  // solo en equipo chico (en emprendedor cobra sin PIN; en equipo grande no cobra).
  const conPin = usuario.rol.nombre !== 'admin' || reglas.adminUsaPin

  return (
    <main className="pagina flex flex-col gap-6" lang="es">
      <header>
        <h1 className="page-title">Perfil</h1>
        <p className="mt-1 text-sm text-muted">Tus datos de acceso al sistema.</p>
      </header>

      <section className="flex max-w-3xl flex-col gap-6 rounded-3xl bg-surface p-6 shadow-sm sm:gap-8 sm:p-8">
        <CampoFotoPerfil
          idUsuario={sesion.user.idUsuario}
          iniciales={iniciales(usuario.nombre, usuario.apellido)}
          fotoUrl={urlImagenPublica(usuario.fotoPerfilPath)}
        />

        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          <Dato icono={User} label="Nombre">{usuario.nombre}</Dato>
          <Dato icono={User} label="Apellido">{usuario.apellido}</Dato>
          {/* El email va en una fila entera para que se lea completo. */}
          <Dato icono={Mail} label="Email" className="sm:col-span-2">{usuario.email}</Dato>
          <Dato icono={ShieldCheck} label="Rol"><span className="capitalize">{usuario.rol.nombre}</span></Dato>
          <Dato icono={Store} label="Sucursal">
            {usuario.sucursal
              ? usuario.sucursal.nombre.replace('Prueba - ', '')
              : usuario.rol.nombre === 'admin' ? 'Todas las sucursales' : 'Sin sucursal asignada'}
          </Dato>
          {conPin && <CampoPin tienePin={usuario.pinClave !== null} />}
          <CambiarMiContrasena abrirInicial={cambiarContrasena === '1'} className={conPin ? '' : 'sm:col-span-2'} />
        </div>
      </section>
    </main>
  )
}

export const metadata = { title: 'Perfil' }
