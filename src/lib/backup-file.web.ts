import type { Backup } from '@/lib/backup';

/** Saves the backup as a small JSON file the user keeps in Files, iCloud Drive or Drive. */
export async function saveBackupFile(backup: Backup) {
  const blob = new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' });
  const name = `cardiff-pubs-backup-${backup.savedAt.slice(0, 10)}.json`;
  const file = new File([blob], name, { type: 'application/json' });
  // Phones: the share sheet lets people save straight to Files or Drive.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Cardiff Pubs backup' });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function pickBackupFile(): Promise<string> {
  return new Promise((resolve, reject) => {
    const input = Object.assign(document.createElement('input'), {
      type: 'file',
      accept: 'application/json,.json',
    });
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return reject(new Error('No file chosen.'));
      f.text().then(resolve, reject);
    };
    input.click();
  });
}
