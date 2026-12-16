/**
 * Lite mode: on a weak phone, low battery or data saver, the map skips 3D buildings and
 * draws at a lower resolution so it stays smooth and easy on the battery.
 */
type BatteryManager = { level: number; charging: boolean };
type Nav = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
  getBattery?: () => Promise<BatteryManager>;
};

export async function shouldUseLite(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Nav;
  if (nav.connection?.saveData) return true;
  if ((nav.deviceMemory ?? 8) <= 3) return true;
  if ((nav.hardwareConcurrency ?? 8) <= 4) return true;
  try {
    const b = await nav.getBattery?.();
    if (b && !b.charging && b.level <= 0.2) return true;
  } catch {
    // Battery info is optional; Safari and Firefox do not offer it.
  }
  return false;
}
