'use client'

// Formulario de login: email + password. Usa `signIn` de NextAuth en modo `redirect:
// false` para poder mostrar el error nosotros mismos y decidir a dónde redirigir según
// `debeCambiarContrasena`.

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { signIn, getSession } from 'next-auth/react'
import { CampoAcceso } from '@/components/acceso/CampoAcceso'
import { AvisoError, claseBotonAcento, TarjetaAcceso } from '@/components/acceso/ElementosAcceso'
import { ArrowRight, LockKeyhole, Mail, UtensilsCrossed } from '@/components/icons'
import { destinoDeMiSesion } from '@/lib/auth/acciones-cuenta'

export function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  async function manejarSubmit(evento: FormEvent) {
    evento.preventDefault()
    setError('')
    setCargando(true)

    try {
      const resultado = await signIn('credentials', {
        email,
        password,
        redirect: false,
      })

      if (!resultado || resultado.error || !resultado.ok) {
        // Un fallo del servidor no significa que la contraseña sea incorrecta.
        // 'DEMASIADOS_INTENTOS' = ERROR_DEMASIADOS_INTENTOS (lib/auth/auth.ts, que es solo de servidor).
        setError(resultado?.error === 'CredentialsSignin'
          ? 'Email o contraseña incorrectos'
          : resultado?.error === 'DEMASIADOS_INTENTOS'
            ? 'Demasiados intentos. Probá de nuevo en 15 minutos.'
            : 'No se pudo iniciar sesión por un problema del sistema. Intentá nuevamente más tarde.')
        return
      }

      const sesion = await getSession()
      if (!sesion?.user) {
        setError('No se pudo confirmar la sesión. Intentá ingresar nuevamente.')
        return
      }

      const destino = await destinoDeMiSesion()
      if (!destino) {
        setError('La cuenta ya no está habilitada. Intentá ingresar nuevamente.')
        return
      }
      // NextAuth actualiza la cookie fuera del enrutador de Next. Una navegación
      // completa descarta sus páginas guardadas y los datos de la cuenta anterior.
      // No se interceptan Atrás/Adelante ni se redirige al montar el formulario.
      setPassword('')
      window.location.assign(destino)
    } catch {
      setError('No se pudo conectar con el sistema. Intentá nuevamente más tarde.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <TarjetaAcceso
      icono={UtensilsCrossed}
      titulo="Ingresá a tu cuenta"
      descripcion="Usá tu email y tu contraseña."
    >
      <form onSubmit={manejarSubmit} className="flex flex-col gap-5">
        <CampoAcceso
          id="email"
          label="Email"
          type="email"
          icono={Mail}
          placeholder="tu@email.com"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <CampoAcceso
          id="password"
          label="Contraseña"
          type="password"
          icono={LockKeyhole}
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        {error && <AvisoError>{error}</AvisoError>}

        <button type="submit" disabled={cargando} className={claseBotonAcento}>
          {cargando ? 'Ingresando...' : 'Ingresar'}
          {!cargando && <ArrowRight className="size-4" />}
        </button>

        <Link
          href="/acceso/recuperar-contrasena"
          className="self-center text-sm text-muted transition-colors hover:text-accent"
        >
          ¿Olvidaste tu contraseña?
        </Link>
      </form>
    </TarjetaAcceso>
  )
}
