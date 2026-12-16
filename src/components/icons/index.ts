// src/components/icons/index.ts
// Single entry point for icons: the app imports from '@/components/icons', never from
// 'lucide-react' directly. Export only icons that are actually used.

export type { LucideIcon } from 'lucide-react'

// Sidebar navigation
export {
  LayoutDashboard, ClipboardList, MonitorPlay, Wallet, ChefHat, Monitor,
  Package, PackageCheck, BookOpen, ChartColumn, Users, Settings, User, LogOut, UtensilsCrossed,
} from 'lucide-react'

// Pantallas (cocina / mostrador)
export { Bike, ShoppingBag, CircleUserRound, Check, Camera } from 'lucide-react'

// Caja — categorías y carrito
export { Hamburger, Pizza, Sandwich, CupSoda, IceCreamCone, Salad, Croissant, Popcorn, Search, Plus, Minus, Trash2 } from 'lucide-react'

// Caja — cobro
export { Banknote, Landmark, ArrowLeft, Printer, CircleCheck } from 'lucide-react'

// Productos — gestión
export { Pencil, Power, Store, X, ChevronLeft, ChevronRight } from 'lucide-react'
// Menú lateral: Productos → Lista de productos, Categorías y Extras
export { List, Tags, Layers } from 'lucide-react'

// Dashboard
export { Receipt, Flame, Globe, CalendarDays, Clock, CheckCheck, Truck } from 'lucide-react'

// Acceso (login y contraseñas)
export { Mail, MailCheck, LockKeyhole, Eye, EyeOff, ArrowRight, ShieldCheck, TriangleAlert } from 'lucide-react'

// Landing pública y menú digital
export { MapPin, House, ShoppingCart, Info } from 'lucide-react'

// Pedidos — datos de entrega del delivery
export { Phone, MessageCircle } from 'lucide-react'
// Logos de redes (lucide no trae marcas): dibujados en ./Redes.tsx
export { IconoInstagram, IconoTikTok, IconoFacebook, IconoWhatsapp } from './Redes'

// Usuarios — gestión
export { KeyRound, Copy, ArrowUpDown } from 'lucide-react'

// Importar y exportar (productos, usuarios y reportes)
export { FileUp, Download } from 'lucide-react'

// Configuración — logo del negocio
export { ImagePlus, Link } from 'lucide-react'

// UI
export { GripVertical } from 'lucide-react'
export { ChevronDown, ExternalLink, RotateCcw, Menu } from 'lucide-react'

// Avisos (Aviso / AvisoFlotante)
export { CircleX } from 'lucide-react'

// Barra superior — notificaciones
export { Bell, Volume2, VolumeOff } from 'lucide-react'

// Apariencia
export { Moon, Sun } from 'lucide-react'
