import type { Metadata, Viewport } from 'next'
import { DM_Sans } from 'next/font/google'
import './globals.css'
import './portal.css'

const dmSans = DM_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-portal' })

export const metadata: Metadata = {
  metadataBase: new URL('https://portal.andresmerino.com.ar'),
  title: 'Portal — Andrés Merino',
  description: 'Portal de eventos, sorteos y registros de Andrés Merino',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Portal',
    statusBarStyle: 'black-translucent',
  },
  openGraph: {
    title: 'Portal — Andrés Merino',
    description: 'Portal de eventos, sorteos y registros de Andrés Merino',
    siteName: 'Portal',
    type: 'website',
  },
}

export const viewport: Viewport = {
  themeColor: '#1F3855',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className={dmSans.variable}>{children}</body>
    </html>
  )
}
