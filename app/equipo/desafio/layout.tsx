import type { Metadata } from 'next'
import './desafio.css'

export const metadata: Metadata = { title: 'Acceso interno · Andrés Merino', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default function LayoutDesafio({ children }: { children: React.ReactNode }) {
  return <div className="reto"><main className="reto-contenido">{children}</main></div>
}
