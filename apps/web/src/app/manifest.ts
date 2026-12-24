import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Krikbuzz Live',
    short_name: 'Krikbuzz',
    description: 'Live cricket, ball by ball.',
    start_url: '/',
    display: 'standalone',
    background_color: '#e6ece8',
    theme_color: '#e6ece8',
    categories: ['sports'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Scorecard', url: '/scorecard' },
      { name: 'Ask the match', url: '/ask' },
      { name: 'Fan chat', url: '/chat' },
    ],
  };
}
