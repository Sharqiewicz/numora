import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { TorphPluginsPage } from '@/components/torph-plugins/TorphPluginsPage';

const TITLE = 'Numora x Torph plugins | Numora';
const DESCRIPTION =
  'A Numora number field drawn by Torph: type a number and watch every Torph plugin animate it, and see how the input and the drawing work as two layers.';
const URL = 'https://numeric-input.com/torph-plugins';

export const Route = createFileRoute('/torph-plugins')({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: DESCRIPTION },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESCRIPTION },
      { property: 'og:url', content: URL },
      { name: 'twitter:title', content: TITLE },
      { name: 'twitter:description', content: DESCRIPTION },
    ],
    links: [{ rel: 'canonical', href: URL }],
  }),
  component: TorphPlugins,
});

function TorphPlugins() {
  // Client-only: the page measures, springs and listens from its first frame.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return <div className="min-h-dvh bg-[#111]">{mounted && <TorphPluginsPage />}</div>;
}
