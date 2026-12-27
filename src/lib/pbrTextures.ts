'use client';

import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap?: THREE.CanvasTexture;
}

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const xx = (x + w) % w;
    const yy = (y + h) % h;
    return src[(yy * w + xx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gritty, realistic cold-war concrete & weathered steel bunker wall
 * (Removed cartoonish yellow stripe for terrifying, clear industrial realism)
 */
export function createMetalWallPBR(): PBRTextureSet {
  const size = 256;
  const rng = mulberry32(101);
  const [albedoC, a] = makeCanvas(size);
  const [heightC, h] = makeCanvas(size);
  const [roughC, r] = makeCanvas(size);
  const [metalC, m] = makeCanvas(size);

  // Clean dark architectural concrete/gunmetal base (bright enough to read clearly in corridors!)
  a.fillStyle = '#383f4a';
  a.fillRect(0, 0, size, size);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, size, size);
  r.fillStyle = '#b4b4b4';
  r.fillRect(0, 0, size, size);
  m.fillStyle = '#606060';
  m.fillRect(0, 0, size, size);

  // Subtle concrete/steel pitting & weathering
  for (let i = 0; i < 800; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 8 + rng() * 42;
    const shade = rng() > 0.5 ? 255 : 0;
    const alpha = 0.025 + rng() * 0.045;
    a.fillStyle = `rgba(${shade},${shade},${shade},${alpha})`;
    a.fillRect(x, y, w, 1 + rng() * 2);
    r.fillStyle = `rgba(${shade},${shade},${shade},${alpha * 2.0})`;
    r.fillRect(x, y, w, 2);
  }

  // Architectural recessed panel joints
  for (const x of [0, 128]) {
    a.fillStyle = '#181c22';
    a.fillRect(x, 0, 5, size);
    h.fillStyle = '#181818';
    h.fillRect(x, 0, 5, size);
    r.fillStyle = '#f0f0f0';
    r.fillRect(x, 0, 5, size);
  }
  for (const y of [0, 168]) {
    a.fillStyle = '#181c22';
    a.fillRect(0, y, size, 5);
    h.fillStyle = '#181818';
    h.fillRect(0, y, size, 5);
  }

  // Lower reinforced steel wainscoting panel (higher metalness, darker gunmetal)
  a.fillStyle = '#252b34';
  a.fillRect(0, 173, size, size - 173);
  h.fillStyle = '#a0a0a0';
  h.fillRect(0, 173, size, size - 173);
  m.fillStyle = '#c8c8c8';
  m.fillRect(0, 173, size, size - 173);
  r.fillStyle = '#858585';
  r.fillRect(0, 173, size, size - 173);

  // Fine moisture drip streaks from ceiling seams
  for (let i = 0; i < 14; i++) {
    const sx = rng() * size;
    const len = 45 + rng() * 110;
    const grad = a.createLinearGradient(sx, 0, sx, len);
    grad.addColorStop(0, 'rgba(12,15,18,0.42)');
    grad.addColorStop(1, 'rgba(12,15,18,0)');
    a.fillStyle = grad;
    a.fillRect(sx, 0, 2 + rng() * 4, len);
  }

  // Subtle recessed baseboard grime
  const baseGrad = a.createLinearGradient(0, 210, 0, size);
  baseGrad.addColorStop(0, 'rgba(8,10,12,0)');
  baseGrad.addColorStop(1, 'rgba(8,10,12,0.58)');
  a.fillStyle = baseGrad;
  a.fillRect(0, 210, size, size - 210);

  // Crisp subtle rivets along steel wainscoting top edge
  for (let rx = 14; rx < size; rx += 26) {
    a.fillStyle = '#525b68';
    a.beginPath();
    a.arc(rx, 182, 1.8, 0, Math.PI * 2);
    a.fill();
    h.fillStyle = '#ececec';
    h.beginPath();
    h.arc(rx, 182, 2.0, 0, Math.PI * 2);
    h.fill();
  }

  return {
    map: finalizeTexture(albedoC, 1, 1, true),
    normalMap: finalizeTexture(heightToNormalCanvas(heightC, 2.2), 1, 1, false),
    roughnessMap: finalizeTexture(roughC, 1, 1, false),
    metalnessMap: finalizeTexture(metalC, 1, 1, false),
  };
}

/**
 * Clean dark poured industrial bunker concrete with subtle wet sheen puddles
 */
export function createWetFloorPBR(): PBRTextureSet {
  const size = 256;
  const rng = mulberry32(202);
  const [albedoC, a] = makeCanvas(size);
  const [heightC, h] = makeCanvas(size);
  const [roughC, r] = makeCanvas(size);

  a.fillStyle = '#1d222a';
  a.fillRect(0, 0, size, size);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, size, size);
  r.fillStyle = '#bdbdbd';
  r.fillRect(0, 0, size, size);

  // Large clean concrete slab grid (2x2)
  for (const tx of [0, 128]) {
    for (const ty of [0, 128]) {
      a.fillStyle = (tx + ty) % 256 === 0 ? '#212730' : '#1c2129';
      a.fillRect(tx + 2, ty + 2, 124, 124);
      a.strokeStyle = '#0e1116';
      a.lineWidth = 3;
      a.strokeRect(tx + 1.5, ty + 1.5, 125, 125);
      h.strokeStyle = '#282828';
      h.lineWidth = 4;
      h.strokeRect(tx + 1.5, ty + 1.5, 125, 125);
    }
  }

  // Subtle organic moisture variation (smooth puddles, zero noisy dots)
  for (let i = 0; i < 4; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const pr = 36 + rng() * 52;
    const rGrad = r.createRadialGradient(px, py, pr * 0.1, px, py, pr);
    rGrad.addColorStop(0, 'rgba(30,30,30,0.9)');
    rGrad.addColorStop(0.65, 'rgba(70,70,70,0.45)');
    rGrad.addColorStop(1, 'rgba(189,189,189,0)');
    r.fillStyle = rGrad;
    r.beginPath();
    r.arc(px, py, pr, 0, Math.PI * 2);
    r.fill();

    const aGrad = a.createRadialGradient(px, py, pr * 0.1, px, py, pr);
    aGrad.addColorStop(0, 'rgba(8,10,14,0.42)');
    aGrad.addColorStop(1, 'rgba(8,10,14,0)');
    a.fillStyle = aGrad;
    a.beginPath();
    a.arc(px, py, pr, 0, Math.PI * 2);
    a.fill();
  }

  // Fine subtle scuffs
  for (let i = 0; i < 260; i++) {
    a.fillStyle = `rgba(210,220,235,${rng() * 0.032})`;
    a.fillRect(rng() * size, rng() * size, 3 + rng() * 10, 1);
  }

  return {
    map: finalizeTexture(albedoC, 13, 13, true),
    normalMap: finalizeTexture(heightToNormalCanvas(heightC, 1.4), 13, 13, false),
    roughnessMap: finalizeTexture(roughC, 13, 13, false),
  };
}

export function createCeilingPBR(): PBRTextureSet {
  const size = 256;
  const [albedoC, a] = makeCanvas(size);
  const [heightC, h] = makeCanvas(size);
  const [roughC, r] = makeCanvas(size);

  a.fillStyle = '#1b2028';
  a.fillRect(0, 0, size, size);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, size, size);
  r.fillStyle = '#d4d4d4';
  r.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 64) {
    a.fillStyle = '#0e1116';
    a.fillRect(0, y, size, 10);
    h.fillStyle = '#383838';
    h.fillRect(0, y, size, 10);
    h.fillStyle = '#a8a8a8';
    h.fillRect(0, y + 10, size, 8);
  }

  return {
    map: finalizeTexture(albedoC, 13, 13, true),
    normalMap: finalizeTexture(heightToNormalCanvas(heightC, 1.8), 13, 13, false),
    roughnessMap: finalizeTexture(roughC, 13, 13, false),
  };
}

export function createHazardPBR(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 128;
  const [albedoC, a] = makeCanvas(size);
  const [roughC, r] = makeCanvas(size);

  a.fillStyle = '#991b1b';
  a.fillRect(0, 0, size, size);
  r.fillStyle = '#a8a8a8';
  r.fillRect(0, 0, size, size);

  a.fillStyle = '#09090b';
  for (let x = -size; x < size * 2; x += 32) {
    a.beginPath();
    a.moveTo(x, size);
    a.lineTo(x + 16, size);
    a.lineTo(x + size + 16, 0);
    a.lineTo(x + size, 0);
    a.closePath();
    a.fill();
  }

  return {
    map: finalizeTexture(albedoC, 1, 1, true),
    roughnessMap: finalizeTexture(roughC, 1, 1, false),
  };
}

export function createPropMetalPBR(): PBRTextureSet {
  const size = 128;
  const rng = mulberry32(505);
  const [albedoC, a] = makeCanvas(size);
  const [heightC, h] = makeCanvas(size);
  const [roughC, r] = makeCanvas(size);
  const [metalC, m] = makeCanvas(size);

  a.fillStyle = '#3b4350';
  a.fillRect(0, 0, size, size);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, size, size);
  r.fillStyle = '#808080';
  r.fillRect(0, 0, size, size);
  m.fillStyle = '#dcdcdc';
  m.fillRect(0, 0, size, size);

  a.strokeStyle = '#191e26';
  a.lineWidth = 3;
  a.strokeRect(4, 4, size - 8, size - 8);
  h.strokeStyle = '#353535';
  h.lineWidth = 3;
  h.strokeRect(4, 4, size - 8, size - 8);

  for (let i = 0; i < 140; i++) {
    const shade = rng() > 0.5 ? 255 : 0;
    a.fillStyle = `rgba(${shade},${shade},${shade},${rng() * 0.05})`;
    a.fillRect(rng() * size, rng() * size, 12 + rng() * 28, 1);
  }

  return {
    map: finalizeTexture(albedoC, 1, 1, true),
    normalMap: finalizeTexture(heightToNormalCanvas(heightC, 1.5), 1, 1, false),
    roughnessMap: finalizeTexture(roughC, 1, 1, false),
    metalnessMap: finalizeTexture(metalC, 1, 1, false),
  };
}

export function createRoomSignTexture(label: string, accent = '#e4e4e7'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 96);
  ctx.fillStyle = '#0c0e13';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 84);
  ctx.fillStyle = accent;
  ctx.font = 'bold 42px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const [c, ctx] = makeCanvas(size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
