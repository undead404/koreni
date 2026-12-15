import type { Metadata } from 'next';

import StructuredSearch from './structured-search';

export const metadata: Metadata = {
  title: 'Пошук згадок',
  robots: { index: false, follow: false },
};

export default function MentionsPreviewPage() {
  return <StructuredSearch />;
}
