import { useEffect } from 'react';

/** Keeps the browser tab title in step with client-side navigation (web only). */
export function useDocumentTitle(title: string | undefined) {
  useEffect(() => {
    if (title && typeof document !== 'undefined') document.title = `${title} · Cardiff Pubs`;
  }, [title]);
}
