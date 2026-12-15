/**
 * Draws the map's pub marker: a pin with a pint glass, at 2x for sharp screens.
 * Visited pubs get a tick badge so the state never relies on colour alone.
 * With a brand logo, the logo sits on a white disc inside the pin instead of the glass.
 */
export function pubIcon(
  fill: string,
  paper: string,
  visited: boolean,
  logo?: HTMLImageElement,
): ImageData {
  const w = 64;
  const h = 76;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;

  // Pin: circle with a point at the bottom.
  g.beginPath();
  g.arc(32, 30, 26, Math.PI * 0.8, Math.PI * 2.2);
  g.lineTo(32, 72);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = paper;
  g.stroke();

  if (logo) drawLogo(g, logo);
  else drawGlass(g, fill, paper);

  if (visited) {
    g.beginPath();
    g.arc(50, 46, 11, 0, Math.PI * 2);
    g.fillStyle = paper;
    g.fill();
    g.strokeStyle = fill;
    g.lineWidth = 3.5;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(45, 46);
    g.lineTo(49, 50);
    g.lineTo(56, 42);
    g.stroke();
  }
  return g.getImageData(0, 0, w, h);
}

function drawLogo(g: CanvasRenderingContext2D, logo: HTMLImageElement) {
  g.save();
  g.beginPath();
  g.arc(32, 30, 21, 0, Math.PI * 2);
  g.fillStyle = '#ffffff';
  g.fill();
  g.clip();
  const scale = Math.min(36 / logo.naturalWidth, 36 / logo.naturalHeight);
  const lw = logo.naturalWidth * scale;
  const lh = logo.naturalHeight * scale;
  g.drawImage(logo, 32 - lw / 2, 30 - lh / 2, lw, lh);
  g.restore();
}

function drawGlass(g: CanvasRenderingContext2D, fill: string, paper: string) {
  // Pint glass: tapered body with a foam head.
  g.fillStyle = paper;
  g.beginPath();
  g.moveTo(21, 18);
  g.lineTo(43, 18);
  g.lineTo(40, 44);
  g.lineTo(24, 44);
  g.closePath();
  g.fill();
  g.fillStyle = fill;
  g.globalAlpha = 0.45;
  g.fillRect(24, 25, 16, 16);
  g.globalAlpha = 1;
  g.fillStyle = paper;
  for (const [x, r] of [[24, 5], [30, 6], [37, 5]] as const) {
    g.beginPath();
    g.arc(x, 18, r, 0, Math.PI * 2);
    g.fill();
  }
}

/**
 * A chain pub's marker: its logo on a white signboard on a post, like the sign outside.
 * Drawn at 3x so the lettering stays sharp; the post takes the pin colour (green once visited).
 */
export function pubSignIcon(fill: string, logo: HTMLImageElement, visited: boolean): ImageData {
  const k = 3;
  const w = 96 * k;
  const h = 46 * k;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.scale(k, k);

  // Post and board frame in the pin colour.
  g.fillStyle = fill;
  g.fillRect(46, 26, 4, 20);
  g.beginPath();
  g.roundRect(2, 2, 92, 28, 6);
  g.fill();
  // White board with the logo fitted inside.
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(5, 5, 86, 22, 4);
  g.fill();
  const scale = Math.min(78 / logo.naturalWidth, 16 / logo.naturalHeight);
  const lw = logo.naturalWidth * scale;
  const lh = logo.naturalHeight * scale;
  g.imageSmoothingQuality = 'high';
  g.drawImage(logo, 48 - lw / 2, 16 - lh / 2, lw, lh);

  if (visited) {
    g.beginPath();
    g.arc(86, 8, 7, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(83, 8);
    g.lineTo(85.5, 10.5);
    g.lineTo(89.5, 5.5);
    g.stroke();
  }
  return g.getImageData(0, 0, w, h);
}
