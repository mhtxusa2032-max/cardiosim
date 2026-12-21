import * as THREE from 'three';
import type { ChamberKey } from '@/engine/types';
import type { StructureId } from '@/data/anatomy';
import type { RenderQuality } from '@/store/useSettingsStore';

export type Vec3 = [number, number, number];

export interface ChamberModel {
  position: Vec3;
  scale: Vec3;
  rotation: Vec3;
  color: string;
  emissive: string;
  nominalVolume: number;
  roughness: number;
}

// ... (kept existing chamber models for compatibility)
export const CHAMBER_MODELS: Record<ChamberKey, ChamberModel> = {
  ra: {
    position: [-0.98, 0.86, 0.28],
    scale: [0.62, 0.7, 0.58],
    rotation: [0.05, 0.1, 0.12],
    color: '#3e71aa',
    emissive: '#0f2238',
    nominalVolume: 70,
    roughness: 0.36,
  },
  rv: {
    position: [-0.36, -0.42, 0.5],
    scale: [0.8, 1.04, 0.5],
    rotation: [0.1, -0.25, 0.14],
    color: '#497fb8',
    emissive: '#112844',
    nominalVolume: 108,
    roughness: 0.34,
  },
  la: {
    position: [0.92, 0.84, -0.26],
    scale: [0.68, 0.6, 0.58],
    rotation: [-0.08, 0.15, -0.12],
    color: '#ce555f',
    emissive: '#4a1218',
    nominalVolume: 78,
    roughness: 0.36,
  },
  lv: {
    position: [0.62, -0.5, 0.3],
    scale: [0.92, 1.3, 0.9],
    rotation: [0.05, -0.12, -0.16],
    color: '#d5535d',
    emissive: '#531219',
    nominalVolume: 116,
    roughness: 0.32,
  },
};

export const CHAMBER_IDS: ChamberKey[] = ['ra', 'rv', 'la', 'lv'];

export const VALVE_MODELS: Record<'tricuspid' | 'pulmonary' | 'mitral' | 'aortic', { position: Vec3; direction: Vec3; radius: number }> = {
  tricuspid: {
    position: [-0.78, 0.28, 0.72],
    direction: [0.55, -1.2, 0.42],
    radius: 0.25,
  },
  pulmonary: {
    position: [-0.36, 0.62, 0.44],
    direction: [-0.08, 1.75, -0.55],
    radius: 0.2,
  },
  mitral: {
    position: [0.82, 0.3, 0.54],
    direction: [-0.25, -1.3, 0.55],
    radius: 0.25,
  },
  aortic: {
    position: [0.43, 0.38, 0.36],
    direction: [-0.2, 1.9, -0.32],
    radius: 0.2,
  },
};

export const VESSEL_COLORS: Record<string, { color: string; emissive: string }> = {
  aorta: { color: '#e75a62', emissive: '#5c1418' },
  'pulmonary-arteries': { color: '#4f8edb', emissive: '#102b4a' },
  svc: { color: '#3e74b4', emissive: '#0e2138' },
  ivc: { color: '#3e74b4', emissive: '#0e2138' },
  'pulmonary-veins': { color: '#e3676d', emissive: '#55151a' },
};

export interface VesselTubeDef {
  id: StructureId;
  points: Vec3[];
  radius: number;
  tubularSegments?: number;
  radialSegments?: number;
}

export const VESSEL_TUBES: VesselTubeDef[] = [
  // ... (kept existing vessel tubes for compatibility)
  {
    id: 'aorta',
    radius: 0.185,
    tubularSegments: 72,
    radialSegments: 18,
    points: [
      [0.43, 0.2, 0.32],
      [0.5, 0.82, 0.14],
      [0.34, 1.48, -0.02],
      [-0.04, 1.86, -0.2],
      [-0.48, 1.54, -0.46],
      [-0.56, 0.55, -0.8],
      [-0.5, -0.35, -0.92],
    ],
  },
  {
    id: 'aorta',
    radius: 0.055,
    points: [
      [-0.02, 1.82, -0.18],
      [-0.06, 2.06, -0.24],
      [-0.1, 2.32, -0.32],
    ],
  },
  {
    id: 'aorta',
    radius: 0.05,
    points: [
      [0.22, 1.72, -0.1],
      [0.22, 1.94, -0.18],
      [0.2, 2.18, -0.27],
    ],
  },
  {
    id: 'aorta',
    radius: 0.05,
    points: [
      [-0.26, 1.72, -0.28],
      [-0.31, 1.9, -0.35],
      [-0.36, 2.1, -0.43],
    ],
  },
  {
    id: 'pulmonary-arteries',
    radius: 0.155,
    tubularSegments: 56,
    radialSegments: 16,
    points: [
      [-0.34, 0.5, 0.46],
      [-0.4, 0.94, 0.32],
      [-0.34, 1.28, 0.08],
    ],
  },
  {
    id: 'pulmonary-arteries',
    radius: 0.1,
    points: [
      [-0.34, 1.28, 0.08],
      [0.1, 1.42, -0.06],
      [0.56, 1.42, -0.2],
      [0.95, 1.3, -0.34],
    ],
  },
  {
    id: 'pulmonary-arteries',
    radius: 0.105,
    points: [
      [-0.34, 1.28, 0.08],
      [-0.74, 1.36, 0.02],
      [-1.14, 1.28, -0.12],
      [-1.4, 1.12, -0.22],
    ],
  },
  {
    id: 'svc',
    radius: 0.13,
    tubularSegments: 48,
    radialSegments: 14,
    points: [
      [-0.98, 2.16, 0.0],
      [-1.04, 1.74, 0.08],
      [-1.08, 1.34, 0.18],
      [-1.04, 1.02, 0.28],
    ],
  },
  {
    id: 'ivc',
    radius: 0.145,
    tubularSegments: 48,
    radialSegments: 14,
    points: [
      [-0.72, -1.95, -0.32],
      [-0.8, -1.3, -0.22],
      [-0.92, -0.52, -0.06],
      [-1.0, 0.12, 0.12],
      [-1.02, 0.48, 0.22],
    ],
  },
  {
    id: 'pulmonary-veins',
    radius: 0.068,
    points: [
      [1.78, 1.14, -0.46],
      [1.36, 1.06, -0.32],
      [1.06, 0.92, -0.22],
    ],
  },
  {
    id: 'pulmonary-veins',
    radius: 0.068,
    points: [
      [1.68, 0.72, -0.48],
      [1.3, 0.78, -0.34],
      [1.04, 0.82, -0.24],
    ],
  },
  {
    id: 'pulmonary-veins',
    radius: 0.06,
    points: [
      [0.52, 1.18, -0.66],
      [0.72, 1.02, -0.48],
      [0.94, 0.92, -0.3],
    ],
  },
  {
    id: 'pulmonary-veins',
    radius: 0.06,
    points: [
      [0.42, 0.68, -0.64],
      [0.68, 0.76, -0.46],
      [0.92, 0.82, -0.3],
    ],
  },
];

export const FLOW_PATH_RAW: { venous: Vec3[]; arterial: Vec3[] } = {
  venous: [
    [-1.02, 2.08, 0.02],
    [-1.04, 1.14, 0.26],
    [-0.85, 0.42, 0.62],
    [-0.44, -0.36, 0.86],
    [-0.34, 0.44, 0.5],
    [-0.34, 1.24, 0.1],
    [-0.86, 1.34, 0.0],
    [-1.3, 1.16, -0.18],
  ],
  arterial: [
    [1.68, 1.06, -0.44],
    [1.02, 0.88, -0.22],
    [0.82, 0.32, 0.48],
    [0.6, -0.44, 0.86],
    [0.44, 0.36, 0.38],
    [0.46, 0.9, 0.12],
    [0.3, 1.52, -0.04],
    [-0.08, 1.84, -0.22],
    [-0.5, 1.42, -0.5],
  ],
};


export function createChamberGeometry(kind: ChamberKey, quality: RenderQuality): THREE.BufferGeometry {
  const { w, h } = segmentCount(quality);
  const geo = new THREE.SphereGeometry(1, w, h);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let { x, y, z } = v;

    const organic =
      1 +
      0.034 * Math.sin(3.1 * x + 1.7) * Math.cos(2.3 * y - 0.4) +
      0.022 * Math.sin(3.8 * z + 0.8) * Math.cos(2.6 * x);
    x *= organic;
    z *= organic;

    if (kind === 'lv') {
      const apex = Math.pow(Math.max(0, -y), 1.45);
      const taper = 1 - 0.36 * apex;
      x *= taper;
      z *= taper;
      if (y > 0.58) y = 0.58 + (y - 0.58) * 0.72;
      z += 0.06 * Math.sin(Math.PI * Math.min(1, Math.abs(y)));
    } else if (kind === 'rv') {
      const apex = Math.pow(Math.max(0, -y), 1.35);
      const taper = 1 - 0.3 * apex;
      x *= taper;
      z *= taper;
      if (y > 0.6) y = 0.6 + (y - 0.6) * 0.78;
      x += 0.12 * (1 - y * y) * Math.max(0, z);
      z -= 0.05 * Math.max(0, x);
    } else {
      if (y < -0.55) y = -0.55 + (y + 0.55) * 0.7;
      if (y > 0.6) y = 0.6 + (y - 0.6) * 0.8;
      const lobe = 1 + 0.05 * Math.cos(3 * x + 0.5) * Math.sin(2.2 * y);
      x *= lobe;
      z *= lobe;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export function createFlowCurves(): { venous: THREE.CatmullRomCurve3; arterial: THREE.CatmullRomCurve3 } {
  const make = (pts: Vec3[]) =>
    new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(...p)),
      false,
      'centripetal',
      0.5,
    );
  return {
    venous: make(FLOW_PATH_RAW.venous),
    arterial: make(FLOW_PATH_RAW.arterial),
  };
}

export function segmentCount(quality: RenderQuality): { w: number; h: number; flowMax: number } {
  if (quality === 'low') return { w: 22, h: 16, flowMax: 240 };
  if (quality === 'medium') return { w: 36, h: 26, flowMax: 400 };
  return { w: 52, h: 36, flowMax: 600 };
}

/*
 * Myocardium geometry with detailed organic surface.
 * Local space is centered on the heart mass.
 */

/** World placement of the myocardial shell. */
export const MYOCARDIUM_CENTER: Vec3 = [0.2, -0.48, 0.32];
export const MYOCARDIUM_ROTATION: Vec3 = [0.03, -0.06, 0.02];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Anatomical groove mapping: anterior interventricular (LAD) groove and
 * coronary sulcus. Directions are approximate, not patient-specific.
 */
const GROOVE_A = new THREE.Vector3(0.3, 0.62, 0.72).normalize();
const GROOVE_B = new THREE.Vector3(0.42, -0.88, 0.28).normalize();

function grooveDistance(v: THREE.Vector3): number {
  const ab = GROOVE_B.clone().sub(GROOVE_A);
  const t = clamp01(v.clone().sub(GROOVE_A).dot(ab) / ab.lengthSq());
  return v.distanceTo(GROOVE_A.clone().addScaledVector(ab, t));
}

/*
 * Maps a unit-sphere direction onto the myocardial surface with detailed
 * anatomical shaping: base taper, apex down-left-forward, coronary sulcus
 * press-in, interventricular groove. The coronary vessel paths reuse this
 * mapping so they sit on the muscle surface.
 */
export function myocardiumPoint(dir: Vec3): THREE.Vector3 {
  const v = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
  const down = Math.max(0, -v.y);
  const up = Math.max(0, v.y);

  const organic =
    1 +
    0.028 * Math.sin(3.1 * v.x + 1.7) * Math.cos(2.3 * v.y - 0.4) +
    0.02 * Math.sin(3.8 * v.z + 0.8) * Math.cos(2.6 * v.x);

  const groove = 0.085 * Math.exp(-Math.pow(grooveDistance(v) / 0.17, 2));
  const sulcusU = v.y - 0.1 * v.x + 0.06 * v.z;
  const sulcus = 0.05 * Math.exp(-Math.pow((sulcusU - 0.34) / 0.13, 2));

  const r =
    1.12 *
    (1 - 0.46 * Math.pow(down, 1.7)) *
    (1 + 0.05 * up) *
    organic *
    (1 - groove - sulcus);

  const p = new THREE.Vector3(v.x * r * 1.24, v.y * r * 1.9, v.z * r * 0.98);
  const drift = Math.pow(down, 2.0);
  p.x += 0.56 * drift;
  p.z += 0.2 * drift;
  if (p.y > 0.95) p.y = 0.95 + (p.y - 0.95) * 0.35; // flatten the base
  return p;
}

export function createMyocardiumGeometry(quality: RenderQuality): THREE.BufferGeometry {
  const base = segmentCount(quality);
  const geo = new THREE.SphereGeometry(
    1,
    Math.round(base.w * 1.5),
    Math.round(base.h * 1.6),
  );
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const p = myocardiumPoint([v.x, v.y, v.z]);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/*
 * High-resolution procedural epicardium texture with subsurface scattering
 * cues, muscle fiber directionality, and epicardial fat depots.
 */
export function createMyocardiumTexture(quality: RenderQuality): THREE.CanvasTexture {
  const size = quality === 'low' ? 256 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  if (!ctx) return tex;
  const s = size / 512;

  // Base gradient: deep reddish-brown myocardium
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#94393e');
  grad.addColorStop(0.45, '#7e2c32');
  grad.addColorStop(1, '#6f2429');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Epicardial fat bands (yellowish-white)
  const fatTones = ['#caa24e', '#d9b662', '#b98f3f', '#e0c073'];

  let seed = 20261220;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const blob = (x: number, y: number, r: number, color: string, alpha: number) => {
    for (const dx of [-size, 0, size]) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x + dx, y, r, r * (0.6 + rand() * 0.8), rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  // Muscle mottling (deep red-brown tones)
  const muscleTones = ['#6e2429', '#964044', '#833036', '#a04a4a', '#75282d', '#8a3a38'];
  for (let i = 0; i < 720; i++) {
    blob(
      rand() * size,
      rand() * size,
      (3 + rand() * 19) * s,
      muscleTones[Math.floor(rand() * muscleTones.length)],
      0.05 + rand() * 0.08,
    );
  }

  // Fat band around coronary sulcus (canvas y ≈ 0.32-0.45 of height)
  for (let i = 0; i < 90; i++) {
    blob(
      rand() * size,
      (0.32 + rand() * 0.13) * size,
      (5 + rand() * 20) * s,
      fatTones[Math.floor(rand() * fatTones.length)],
      0.07 + rand() * 0.11,
    );
  }
  // Sparse fat near base and interventricular groove
  for (let i = 0; i < 30; i++) {
    blob(
      rand() * size,
      rand() * 0.14 * size,
      (4 + rand() * 12) * s,
      fatTones[Math.floor(rand() * fatTones.length)],
      0.05 + rand() * 0.08,
    );
  }
  for (let i = 0; i < 28; i++) {
    blob(
      rand() * size,
      (0.46 + rand() * 0.34) * size,
      (3 + rand() * 8) * s,
      fatTones[Math.floor(rand() * fatTones.length)],
      0.04 + rand() * 0.06,
    );
  }

  // Fine speckle for muscle grain
  ctx.globalAlpha = 1;
  for (let i = 0; i < 3200; i++) {
    ctx.globalAlpha = 0.04 + rand() * 0.04;
    ctx.fillStyle = rand() > 0.5 ? '#4d1a1e' : '#b56a68';
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 1.6, 1 + rand() * 1.6);
  }
  ctx.globalAlpha = 1;

  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/*
 * Surface coronary vessels with anatomically plausible branching.
 * The LAD follows the interventricular groove; the RCA and circumflex follow
 * the coronary sulcus; the great cardiac vein runs beside the LAD.
 * Directions are approximate, not patient-specific.
 */
export const CORONARY_TUBES: {
  color: string;
  emissive: string;
  radius: number;
  dirs: Vec3[];
}[] = [
  // Left anterior descending artery, down the interventricular groove
  {
    color: '#a8433f',
    emissive: '#3c1214',
    radius: 0.03,
    dirs: [
      [0.301, 0.622, 0.723],
      [0.323, 0.337, 0.664],
      [0.346, 0.053, 0.605],
      [0.368, -0.232, 0.546],
      [0.391, -0.517, 0.487],
      [0.414, -0.867, 0.276],
    ],
  },
  // Diagonal branch toward the anterolateral wall
  {
    color: '#a8433f',
    emissive: '#3c1214',
    radius: 0.017,
    dirs: [
      [0.346, 0.053, 0.605],
      [0.16, -0.06, 0.985],
      [-0.04, -0.26, 0.965],
      [-0.24, -0.48, 0.84],
    ],
  },
  // Right coronary artery around the right margin
  {
    color: '#a8433f',
    emissive: '#3c1214',
    radius: 0.026,
    dirs: [
      [0.46, 0.58, 0.67],
      [0.74, 0.42, 0.52],
      [0.93, 0.16, 0.33],
      [0.99, -0.16, 0.06],
      [0.88, -0.5, -0.02],
      [0.66, -0.76, 0.02],
    ],
  },
  // Right marginal branch
  {
    color: '#a8433f',
    emissive: '#3c1214',
    radius: 0.014,
    dirs: [
      [0.97, -0.1, 0.16],
      [0.99, -0.38, 0.02],
      [0.9, -0.62, -0.02],
    ],
  },
  // Left circumflex around the left margin
  {
    color: '#a8433f',
    emissive: '#3c1214',
    radius: 0.021,
    dirs: [
      [0.2, 0.66, 0.72],
      [-0.14, 0.6, 0.79],
      [-0.5, 0.46, 0.73],
      [-0.8, 0.2, 0.56],
      [-0.96, -0.12, 0.26],
      [-0.93, -0.46, 0.0],
    ],
  },
  // Great cardiac vein beside the LAD
  {
    color: '#5f7fb4',
    emissive: '#16233c',
    radius: 0.019,
    dirs: [
      [0.4, 0.56, 0.73],
      [0.28, 0.28, 0.92],
      [0.1, -0.06, 0.99],
      [-0.08, -0.42, 0.9],
      [-0.22, -0.72, 0.66],
    ],
  },
];

/** Builds a coronary tube that hugs the myocardial surface. */
export function createCoronaryGeometry(
  def: {
    color: string;
    emissive: string;
    radius: number;
    dirs: Vec3[];
  },
  quality: RenderQuality,
): THREE.BufferGeometry {
  const factor = quality === 'low' ? 0.5 : quality === 'medium' ? 0.75 : 1;
  const pts = def.dirs.map((d) => {
    const p = myocardiumPoint(d);
    return p.add(p.clone().normalize().multiplyScalar(def.radius * 0.9 + 0.012));
  });
  return tubeFromPoints(
    pts.map((p) => [p.x, p.y, p.z] as Vec3),
    def.radius,
    Math.max(16, Math.round(36 * factor)),
    quality === 'low' ? 6 : 9,
  );
}

export function tubeFromPoints(
  points: Vec3[],
  radius: number,
  tubularSegments = 40,
  radialSegments = 12,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    false,
    'centripetal',
    0.5,
  );
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

export const CONDUCTION_NODES: {
  key: string;
  position: Vec3;
  radius: number;
}[] = [
  { key: 'saNode', position: [-0.98, 1.02, 0.56], radius: 0.052 },
  { key: 'avNode', position: [-0.36, 0.3, 0.62], radius: 0.04 },
  { key: 'his', position: [0.04, 0.2, 0.46], radius: 0.032 },
  { key: 'purkinje', position: [0.14, -0.96, 0.52], radius: 0.03 },
  { key: 'purkinje', position: [-0.3, -0.84, 0.8], radius: 0.026 },
];

export const CONDUCTION_LINES: { key: string; points: Vec3[]; radius: number }[] = [
  {
    key: 'his',
    radius: 0.022,
    points: [
      [0.04, 0.2, 0.46],
      [0.06, -0.08, 0.5],
      [0.08, -0.42, 0.56],
    ],
  },
  {
    key: 'bundleBranches',
    radius: 0.018,
    points: [
      [0.08, -0.42, 0.56],
      [0.22, -0.78, 0.64],
      [0.28, -1.06, 0.62],
    ],
  },
  {
    key: 'bundleBranches',
    radius: 0.018,
    points: [
      [0.08, -0.42, 0.56],
      [-0.08, -0.74, 0.76],
      [-0.26, -0.96, 0.82],
    ],
  },
  {
    key: 'purkinje',
    radius: 0.012,
    points: [
      [0.28, -1.06, 0.62],
      [0.58, -1.12, 0.72],
      [0.9, -0.72, 0.86],
      [1.02, -0.2, 0.86],
    ],
  },
  {
    key: 'purkinje',
    radius: 0.012,
    points: [
      [-0.26, -0.96, 0.82],
      [-0.62, -0.94, 1.02],
      [-0.92, -0.52, 1.0],
      [-0.94, -0.08, 0.88],
    ],
  },
  {
    key: 'purkinje',
    radius: 0.01,
    points: [
      [0.58, -1.12, 0.72],
      [0.86, -0.98, 0.7],
      [1.22, -0.58, 0.58],
    ],
  },
];

/*
 * Micro-anatomical geometry generators for papillary muscles, chordae,
 * trabeculae carneae, and pectinate muscles.
 */

/** Papillary muscle positions in the RV and LV */
export const PAPILLARY_MUSCLES = {
  // RV papillary muscles (anterolateral and posterior)
  rv: [
    { position: [0.12, -0.6, 0.7], direction: [0.4, -0.8, 0.4], radius: 0.08 },
    { position: [-0.18, -0.7, 0.3], direction: [-0.5, -0.7, 0.3], radius: 0.07 },
  ],
  // LV papillary muscles (anterolateral and posterior)
  lv: [
    { position: [0.55, -0.3, 0.6], direction: [0.6, -0.5, 0.3], radius: 0.1 },
    { position: [0.25, -0.85, 0.3], direction: [0.3, -0.9, 0.2], radius: 0.09 },
  ],
};

/** Chordae tendineae routing (simplified paths from papillary muscles to valves) */
export const CHORDAE_PATHS = {
  tricuspid: {
    rvPapillary1: [[0.12, -0.6, 0.7], [-0.78, 0.28, 0.72]],
    rvPapillary2: [[-0.18, -0.7, 0.3], [-0.78, 0.28, 0.72]],
  },
  mitral: {
    lvPapillary1: [[0.55, -0.3, 0.6], [0.82, 0.3, 0.54]],
    lvPapillary2: [[0.25, -0.85, 0.3], [0.82, 0.3, 0.54]],
  },
};

/** Trabeculae carneae in the RV (anatomical ridges) */
export const TRABECULAE_CARNAE_RV: Vec3[] = [
  [0.25, -0.5, 0.8],
  [0.35, -0.4, 0.6],
  [0.45, -0.3, 0.7],
  [0.3, -0.6, 0.5],
  [0.2, -0.7, 0.4],
];

/** Pectinate muscles in the RA (inner muscular ridges) */
export const PECTINATE_MUSCLES_RA: Vec3[] = [
  [-1.0, 0.7, 0.3],
  [-0.8, 0.5, 0.4],
  [-0.6, 0.6, 0.5],
  [-0.5, 0.7, 0.3],
];

/** Pectinate muscles in the LA (inner muscular ridges) */
export const PECTINATE_MUSCLES_LA: Vec3[] = [
  [0.8, 0.7, -0.4],
  [0.9, 0.6, -0.5],
  [1.0, 0.5, -0.4],
  [0.9, 0.7, -0.3],
];

/** Build papillary muscle geometry */
export function createPapillaryGeometry(
  kind: 'rv' | 'lv',
  quality: RenderQuality,
): THREE.BufferGeometry[] {
  const factor = quality === 'low' ? 0.5 : quality === 'medium' ? 0.75 : 1;
  const results: THREE.BufferGeometry[] = [];
  const muscles = PAPILLARY_MUSCLES[kind];
  for (const muscle of muscles) {
    const geometry = new THREE.SphereGeometry(
      muscle.radius * factor,
      Math.round(16 * factor),
      Math.round(16 * factor),
    );
    // Elongate along the muscle fiber direction, then move to its position.
    geometry.scale(1, 2.1, 1);
    const dir = new THREE.Vector3(...muscle.direction).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    geometry.applyQuaternion(quat);
    const pos = new THREE.Vector3(...muscle.position);
    geometry.translate(pos.x, pos.y, pos.z);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    results.push(geometry);
  }
  return results;
}

/** Build chordae tendineae geometry */
export function createChordaeGeometry(
  valve: 'tricuspid' | 'mitral',
  quality: RenderQuality,
): THREE.BufferGeometry[] {
  const factor = quality === 'low' ? 0.5 : quality === 'medium' ? 0.75 : 1;
  const paths = CHORDAE_PATHS[valve];
  const results: THREE.BufferGeometry[] = [];
  for (const [from, to] of Object.values(paths)) {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    // Add a curved midpoint so the chorda is a smooth strand, not a straight line.
    const mid = start.clone().lerp(end, 0.5);
    mid.z += 0.08;
    mid.x += 0.04;
    const points = [start, mid, end];
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
    const geo = new THREE.TubeGeometry(curve, Math.max(8, Math.round(20 * factor)), 0.008 * factor, 6, false);
    results.push(geo);
  }
  return results;
}

/** Build trabeculae carneae geometry */
export function createTrabeculaeGeometry(
  kind: 'rv' | 'ra',
  quality: RenderQuality,
): THREE.BufferGeometry[] {
  const factor = quality === 'low' ? 0.5 : quality === 'medium' ? 0.75 : 1;
  const points = kind === 'rv' ? TRABECULAE_CARNAE_RV : PECTINATE_MUSCLES_RA;
  const results: THREE.BufferGeometry[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const curve = new THREE.CatmullRomCurve3(
      [points[i], points[i + 1]].map((p) => new THREE.Vector3(...p)),
      false,
      'centripetal',
      0.5,
    );
    // Points are already in model space, so the tube needs no extra offset.
    const geo = new THREE.TubeGeometry(curve, 8, 0.015 * factor, 6, false);
    results.push(geo);
  }
  return results;
}

/** Build pectinate muscles geometry */
export function createPectinateGeometry(
  kind: 'ra' | 'la',
  quality: RenderQuality,
): THREE.BufferGeometry[] {
  const factor = quality === 'low' ? 0.5 : quality === 'medium' ? 0.75 : 1;
  const points = kind === 'ra' ? PECTINATE_MUSCLES_RA : PECTINATE_MUSCLES_LA;
  const results: THREE.BufferGeometry[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const curve = new THREE.CatmullRomCurve3(
      [points[i], points[i + 1]].map((p) => new THREE.Vector3(...p)),
      false,
      'centripetal',
      0.5,
    );
    // Points are already in model space, so the tube needs no extra offset.
    const geo = new THREE.TubeGeometry(curve, 8, 0.012 * factor, 4, false);
    results.push(geo);
  }
  return results;
}

export interface ConductionKey {
  key: string;
  position: Vec3;
  radius: number;
}

export interface ConductionLine {
  key: string;
  points: Vec3[];
  radius: number;
}