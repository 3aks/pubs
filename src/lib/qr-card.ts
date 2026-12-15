// The backup picture is web-only for now; the native app keeps the backup file.
export async function makeQrCard(_code: string, _saved: number, _date: string): Promise<Blob> {
  throw new Error('Backup pictures are not available here yet.');
}
export async function saveQrCard(_blob: Blob, _date: string) {}
export function pickQrImage(): Promise<string> {
  return Promise.reject(new Error('Backup pictures are not available here yet.'));
}
