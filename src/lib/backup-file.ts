import type { Backup } from '@/lib/backup';

// Native builds use expo-sharing / expo-document-picker in the store phase.
export async function saveBackupFile(_backup: Backup): Promise<void> {
  throw new Error('Backups are not available in this build yet.');
}

export async function pickBackupFile(): Promise<string> {
  throw new Error('Backups are not available in this build yet.');
}
