import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Portal — Andrés Merino',
    short_name: 'Portal',
    description: 'Portal de eventos, sorteos y registros de Andrés Merino',
    start_url: '/',
    display: 'standalone',
    background_color: '#1F3855',
    theme_color: '#1F3855',
    icons: [
      { src: '/portal-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/portal-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  }
}
