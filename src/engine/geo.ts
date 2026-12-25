import type { LonLat } from "../bodies/types";

const DEG = Math.PI / 180;

export function wrapLon(lon: number): number {
  let wrapped = lon;
  while (wrapped > 180) wrapped -= 360;
  while (wrapped < -180) wrapped += 360;
  return wrapped;
}

export function clampLat(lat: number): number {
  return Math.max(-90, Math.min(90, lat));
}

export function toRadians(deg: number): number {
  return deg * DEG;
}

/** Great-circle distance on a sphere, kilometres. */
export function haversineKm(a: LonLat, b: LonLat, radiusKm: number): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLat = lat2 - lat1;
  const dLon = toRadians(wrapLon(b.lon - a.lon));
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * radiusKm * Math.asin(Math.min(1, Math.sqrt(h)));
}

function toVector(p: LonLat): [number, number, number] {
  const lat = toRadians(p.lat);
  const lon = toRadians(p.lon);
  const cl = Math.cos(lat);
  return [cl * Math.cos(lon), cl * Math.sin(lon), Math.sin(lat)];
}

function fromVector(v: [number, number, number]): LonLat {
  const [x, y, z] = v;
  const hyp = Math.hypot(x, y);
  return {
    lat: Math.atan2(z, hyp) / DEG,
    lon: wrapLon(Math.atan2(y, x) / DEG),
  };
}

function slerp(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  if (omega < 1e-9) return a;
  const so = Math.sin(omega);
  const s0 = Math.sin((1 - t) * omega) / so;
  const s1 = Math.sin(t * omega) / so;
  return [a[0] * s0 + b[0] * s1, a[1] * s0 + b[1] * s1, a[2] * s0 + b[2] * s1];
}

/** Sample a great-circle path, splitting where the track crosses the antimeridian. */
export function greatCircleSegments(
  a: LonLat,
  b: LonLat,
  samples = 64,
): LonLat[][] {
  const va = toVector(a);
  const vb = toVector(b);
  const points: LonLat[] = [];
  for (let i = 0; i <= samples; i++) {
    points.push(fromVector(slerp(va, vb, i / samples)));
  }

  const segments: LonLat[][] = [];
  let current: LonLat[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = current[current.length - 1];
    const next = points[i];
    if (Math.abs(next.lon - prev.lon) > 180) {
      segments.push(current);
      current = [next];
    } else {
      current.push(next);
    }
  }
  if (current.length) segments.push(current);
  return segments;
}

export function formatKm(km: number): string {
  if (km < 10) return `${km.toFixed(2)} km`;
  if (km < 100) return `${km.toFixed(1)} km`;
  return `${Math.round(km).toLocaleString("en-US")} km`;
}

export function formatScore(score: number): string {
  return Math.round(score).toLocaleString("en-US");
}
