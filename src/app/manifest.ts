import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'LAST LIGHT: AI BUNKER',
    short_name: 'LAST LIGHT',
    description:
      'Survival horror with live microphone noise detection, spatial proximity voice chat, and an adaptive Titan AI hunter.',
    start_url: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#050507',
    theme_color: '#050507',
    categories: ['games', 'entertainment'],
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
