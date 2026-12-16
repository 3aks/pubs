
/**
 * The backup picture: "Saved X pubs" over a QR code. People keep it in their photos and
 * restore by picking it (or a photo of it) in the app.
 */
export async function makeQrCard(
  code: string,
  saved: number,
  date: string,
  card: { heading?: string; footer?: string } = {},
): Promise<Blob> {
  const W = 720;
  const H = 960;
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = c.getContext('2d')!;
  g.fillStyle = '#FBF7F1';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#7C2D12';
  g.fillRect(0, 0, W, 16);

  g.textAlign = 'center';
  g.fillStyle = '#7C2D12';
  g.font = '700 34px system-ui, sans-serif';
  g.fillText('Cardiff Pubs', W / 2, 92);
  g.fillStyle = '#1C1917';
  g.font = '800 64px system-ui, sans-serif';
  g.fillText(card.heading ?? `Saved ${saved} ${saved === 1 ? 'pub' : 'pubs'}`, W / 2, 180);
  g.fillStyle = '#57534E';
  g.font = '400 28px system-ui, sans-serif';
  g.fillText(date, W / 2, 226);

  const { default: QRCode } = await import('qrcode');
  const qr = document.createElement('canvas');
  await QRCode.toCanvas(qr, code, { errorCorrectionLevel: 'L', margin: 4, scale: 4, color: { dark: '#1C1917', light: '#FFFFFF' } });
  // Whole pixels per module keep the code crisp enough to read back from a saved picture.
  const size = Math.floor(560 / qr.width) * qr.width || qr.width;
  g.imageSmoothingEnabled = false;
  g.drawImage(qr, (W - size) / 2, 270 + (560 - size) / 2, size, size);

  g.fillStyle = '#57534E';
  g.font = '400 26px system-ui, sans-serif';
  g.fillText(card.footer ?? 'To restore: You → Restore from picture', W / 2, 890);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not draw the picture.'))), 'image/png'));
}

/** Saves the picture: share sheet on phones (straight to Photos), download elsewhere. */
export async function saveQrCard(blob: Blob, date: string, name = `cardiff-pubs-${date}.png`) {
  const file = new File([blob], name, { type: 'image/png' });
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

/** Lets people pick the saved picture, or take a photo of a backup on another phone's screen. */
export function pickQrImage(): Promise<string> {
  return new Promise((resolve, reject) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return reject(new Error('No picture chosen.'));
      try {
        resolve(await readQr(f));
      } catch (e) {
        reject(e);
      }
    };
    input.click();
  });
}

async function readQr(file: Blob): Promise<string> {
  const { default: jsQR } = await import('jsqr');
  const bitmap = await createImageBitmap(file);
  // Try the full picture, then smaller copies: jsQR copes better with modest sizes.
  for (const max of [1600, 1000, 700]) {
    const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * k);
    const h = Math.round(bitmap.height * k);
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(bitmap, 0, 0, w, h);
    const hit = jsQR(g.getImageData(0, 0, w, h).data, w, h);
    if (hit?.data) return hit.data;
  }
  throw new Error('No QR code found in that picture. Try a clearer photo.');
}
