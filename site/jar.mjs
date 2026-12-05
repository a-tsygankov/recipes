// Jar geometry: inner profile in cm, y = depth below the rim.
// Neck cylinder, sine shoulder, cylindrical body, rounded bottom corner.
const SLICES = 4000;

export function radiusAt(p, y) {
  if (y <= p.neckH) return p.neckR;
  if (y <= p.neckH + p.shoulderH) {
    const t = (y - p.neckH) / p.shoulderH;
    return p.neckR + (p.bodyR - p.neckR) * Math.sin(t * Math.PI / 2);
  }
  if (y >= p.depth - p.corner) {
    const d = y - (p.depth - p.corner);
    return p.bodyR - p.corner + Math.sqrt(Math.max(p.corner ** 2 - d ** 2, 0));
  }
  return p.bodyR;
}

export function profileVolume(p) {
  const dy = p.depth / SLICES;
  let v = 0;
  for (let i = 0; i < SLICES; i++) v += Math.PI * radiusAt(p, (i + 0.5) * dy) ** 2 * dy;
  return v;
}

// Depth (cm below the rim) at which the volume above the line is `fraction` of brimful.
export function depthForHeadspace(p, fraction) {
  const dy = p.depth / SLICES;
  const target = profileVolume(p) * fraction;
  if (!(target > 0)) return 0;
  let v = 0;
  for (let i = 0; i < SLICES; i++) {
    const s = Math.PI * radiusAt(p, (i + 0.5) * dy) ** 2 * dy;
    if (v + s >= target) return (i + (target - v) / s) * dy;
    v += s;
  }
  return p.depth;
}

const GENERIC = { neckR: 3.8, neckH: 2.0, shoulderH: 3.0, bodyR: 5.5, depth: 22.3, corner: 0.9 };

// Generic jar scaled uniformly (volume ~ scale^3) to the given brimful volume.
export function customJar(ml) {
  const k = Math.cbrt(ml / profileVolume(GENERIC));
  const profile = Object.fromEntries(Object.entries(GENERIC).map(([key, x]) => [key, x * k]));
  return {
    id: "custom",
    name: { ru: "Своя банка", en: "Custom jar" },
    nominalMl: ml,
    brimMl: ml,
    profile,
    custom: true,
  };
}
