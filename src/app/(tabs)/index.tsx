import type { Metadata } from 'expo-router/server';

import { PubMap } from '@/components/pub-map';
import { useDocumentTitle } from '@/hooks/use-document-title';

export function generateMetadata(): Metadata {
  return {
    title: 'Cardiff Pubs · tick off every pub in Cardiff',
    description: 'Tick off every proper pub in Cardiff, area by area. Free, offline, no account.',
  };
}

export default function MapScreen() {
  useDocumentTitle('Map');
  return <PubMap />;
}
