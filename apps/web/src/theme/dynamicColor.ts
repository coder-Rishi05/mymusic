import type { ThemeColors } from '@my-spotify/shared';

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function luminance(r: number, g: number, b: number): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export async function extractDominantColors(imageUrl: string): Promise<Partial<ThemeColors> | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const size = 32;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let count = 0;

        let bestSat = -1;
        let vibR = 30;
        let vibG = 215;
        let vibB = 96;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 128) continue;

          rSum += r;
          gSum += g;
          bSum += b;
          count += 1;

          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          const lum = luminance(r, g, b);

          if (lum > 0.2 && lum < 0.85 && sat > bestSat) {
            bestSat = sat;
            vibR = r;
            vibG = g;
            vibB = b;
          }
        }

        if (count === 0) {
          resolve(null);
          return;
        }

        const avgR = rSum / count;
        const avgG = gSum / count;
        const avgB = bSum / count;

        // Darken average for comfortable dark-mode surfaces
        const bg = rgbToHex(avgR * 0.12, avgG * 0.12, avgB * 0.12);
        const bgElevated = rgbToHex(avgR * 0.18 + 10, avgG * 0.18 + 10, avgB * 0.18 + 10);
        const bgSurface = rgbToHex(avgR * 0.25 + 18, avgG * 0.25 + 18, avgB * 0.25 + 18);
        const border = rgbToHex(avgR * 0.35 + 28, avgG * 0.35 + 28, avgB * 0.35 + 28);

        const accent = rgbToHex(vibR, vibG, vibB);
        const accentFg = luminance(vibR, vibG, vibB) > 0.55 ? '#000000' : '#ffffff';

        resolve({
          bg,
          bgElevated,
          bgSurface,
          border,
          accent,
          accent2: accent,
          accentFg,
          selection: `rgba(${Math.round(vibR)}, ${Math.round(vibG)}, ${Math.round(vibB)}, 0.28)`,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
}
