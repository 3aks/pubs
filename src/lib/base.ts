/** The site's path prefix in production ("/pubs"), empty in development. */
export const BASE_URL =
  process.env.NODE_ENV === 'production' ? (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '') : '';
