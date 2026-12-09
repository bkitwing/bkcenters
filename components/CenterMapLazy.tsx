'use client';

import dynamic from 'next/dynamic';

/**
 * The center page's map, loaded only in the browser (Google Maps needs
 * `window`). Since Next.js 15 `dynamic(..., { ssr: false })` must live in a
 * Client Component, so the center page (a Server Component) uses this wrapper.
 */
const CenterMapLazy = dynamic(() => import('@/components/CenterMap'), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-neutral-100 rounded-lg animate-pulse" />,
});

export default CenterMapLazy;
