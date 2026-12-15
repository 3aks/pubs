import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

const BASE = process.env.NODE_ENV === 'production' ? (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '') : '';

/** The HTML shell for every static page (web only). */
export default function Root({ children }: PropsWithChildren) {
  // SDK 58+: generated styles go in head, bundles after children.
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } = useServerDocumentContext();
  return (
    <html lang="en-GB" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"
        />
        <meta name="description" content="Tick off every proper pub in Cardiff, area by area. Free, offline, no account." />
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content="#FBF7F1" />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#141210" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Pubs" />
        <link rel="manifest" href={`${BASE}/manifest.webmanifest`} />
        <link rel="apple-touch-icon" href={`${BASE}/icon-192.png`} />
        <ScrollViewStyleReset />
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
        <style dangerouslySetInnerHTML={{ __html: bodyColors }} />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}

const bodyColors = `
body { background-color: #FBF7F1; }
@media (prefers-color-scheme: dark) { html:not([data-theme='light']) body { background-color: #141210; } }
html[data-theme='dark'] body { background-color: #141210; }
`;

// Applies a saved Light/Dark choice before the first paint, so there is no flash.
const themeBoot = `try{var t=localStorage.getItem('cardiff-pubs-theme');if(t){document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;}}catch(e){}`;
