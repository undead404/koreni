import type { Metadata } from 'next';
import { Suspense } from 'react';

import { sourceLocations } from '../services/known-locations';

import StructuredSearch from './structured-search';

export const metadata: Metadata = {
  title: 'Пошук згадок',
  robots: { index: false, follow: false },
};

export default function MentionsPreviewPage() {
  return (
    <Suspense fallback={<p role="status">Завантажуємо пошук згадок…</p>}>
      <StructuredSearch knownLocations={sourceLocations} />
    </Suspense>
  );
}
