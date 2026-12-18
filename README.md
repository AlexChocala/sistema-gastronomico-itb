# Mise — Sistema Gastronómico

Sistema web para locales gastronómicos de take away y delivery. Reúne la carta online, los pedidos, la caja, la cocina y los reportes de ventas.

> Proyecto final de la Tecnicatura Superior en Análisis de Sistemas (ITB, 2026).

## 🚀 Sistema online

| Sección | Link |
|---|---|
| 🛒 Carta para clientes | [mise-gastronomico.vercel.app](https://mise-gastronomico.vercel.app) |
| ⚙️ Panel interno | [mise-gastronomico.vercel.app/acceso](https://mise-gastronomico.vercel.app/acceso) |

## Un sistema, 3 modos

Se elige en la configuración inicial y se puede cambiar después.

| Modo | Para quién | Cómo funciona |
|---|---|---|
| **Emprendedor** | Una persona, un local | El dueño administra y cobra, sin PIN |
| **Equipo chico** | El dueño y hasta 4 personas, un local | Todos cobran con su PIN |
| **Equipo grande** | Varias sucursales | El personal cobra; el administrador controla y puede retirar efectivo |

## Funcionalidades

- **Carta online:** productos, combos, extras, carrito, retiro o delivery, sin registrarse.
- **Pedidos:** pantallas de caja, cocina y pedidos del mostrador.
- **Caja:** apertura, cierre y retiros, con PIN para saber quién hizo cada acción.
- **Reportes:** ventas, productos, horarios y demanda estimada, con exportación.
- **Administración:** productos, usuarios, sucursales, imágenes y datos del negocio.
- **Roles:** administrador, supervisor y empleado.

## Stack

| Área | Tecnologías |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Backend y datos | PostgreSQL (Supabase), Prisma 7, NextAuth |
| Otros | Nodemailer, Chart.js |
| Deploy | Vercel |

## Correrlo en tu PC

1. `npm install`
2. Copiar `.env.example` como `.env` y completar los valores.
3. `npx prisma migrate deploy` para crear las tablas.
4. `npm run db:seed` para crear los roles y el administrador inicial.
5. `npm run dev` y abrir `http://localhost:3000`.

## Equipo

- Alex Chocala
- Damian Rodriguez
- Nicolas Otero
- Erika Wereta
