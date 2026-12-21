import * as React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { StructureId } from '@/data/anatomy';
import type { ChamberKey, ConductionKey, ValveKey } from '@/engine/types';
import { STRUCTURE_BY_ID } from '@/data/anatomy';
import { useSimulationStore, type FlowColorMode } from '@/store/useSimulationStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import {
  CHAMBER_IDS,
  CHAMBER_MODELS,
  CONDUCTION_LINES,
  CONDUCTION_NODES,
  CORONARY_TUBES,
  MYOCARDIUM_CENTER,
  MYOCARDIUM_ROTATION,
  VALVE_MODELS,
  VESSEL_COLORS,
  VESSEL_TUBES,
  createChamberGeometry,
  createChordaeGeometry,
  createCoronaryGeometry,
  createFlowCurves,
  createMyocardiumGeometry,
  createPapillaryGeometry,
  createPectinateGeometry,
  createTrabeculaeGeometry,
  createMyocardiumTexture,
  segmentCount,
  tubeFromPoints,
  type Vec3,
} from './heartGeometry';

const INITIAL_CAMERA: Vec3 = [0.55, 0.14, 8.3];
const CAMERA_TARGET: Vec3 = [-0.05, -0.05, 0];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const dampColor = (current: THREE.Color, target: THREE.Color, lambda: number, dt: number) => {
  current.lerp(target, 1 - Math.exp(-lambda * dt));
};

/* ─────────────────────────── Camera rig ─────────────────────────── */

function CameraRig({
  controlsRef,
  autoRotate,
  resetSignal,
  reducedMotion,
}: {
  controlsRef: React.RefObject<OrbitControls | null>;
  autoRotate: boolean;
  resetSignal: number;
  reducedMotion: boolean;
}) {
  const { camera, gl } = useThree();

  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.target.set(...CAMERA_TARGET);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.82;
    controls.minDistance = 4.6;
    controls.maxDistance = 12;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI - 0.35;
    controls.autoRotate = autoRotate && !reducedMotion;
    controls.autoRotateSpeed = 0.75;
    controls.update();
    controlsRef.current = controls;
    return () => {
      controls.dispose();
      controlsRef.current = null;
    };
    // Controls are created once for the canvas lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl, controlsRef]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.autoRotate = autoRotate && !reducedMotion;
  }, [autoRotate, reducedMotion, controlsRef]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls || resetSignal === 0) return;
    camera.position.set(...INITIAL_CAMERA);
    controls.target.set(...CAMERA_TARGET);
    controls.update();
  }, [resetSignal, camera, controlsRef]);

  useFrame(() => {
    controlsRef.current?.update();
  });
  return null;
}

/* ─────────────────────────── Myocardium shell ─────────────────────────── */

/**
 * The outer muscle mass: an opaque epicardium with surface coronary vessels
 * in exterior view, and a faint shell in cutaway so the chambers stay visible.
 * Clicks pass through to the chambers behind it.
 */
function MyocardiumShell({
  cutaway,
  quality,
}: {
  cutaway: boolean;
  quality: 'high' | 'medium' | 'low';
}) {
  const groupRef = useRef<THREE.Group>(null);
  const geometry = useMemo(() => createMyocardiumGeometry(quality), [quality]);
  const texture = useMemo(() => createMyocardiumTexture(quality), [quality]);
  const coronaries = useMemo(
    () => CORONARY_TUBES.map((def) => ({ def, geometry: createCoronaryGeometry(def, quality) })),
    [quality],
  );

  useEffect(
    () => () => {
      geometry.dispose();
      texture.dispose();
    },
    [geometry, texture],
  );
  useEffect(
    () => () => {
      for (const c of coronaries) c.geometry.dispose();
    },
    [coronaries],
  );

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const snap = useSimulationStore.getState().snapshot;
    // Gentle whole-heart systolic thickening, driven by the engine activations.
    const act = clamp(
      0.4 * snap.activations.lv +
        0.28 * snap.activations.rv +
        0.16 * (snap.activations.la + snap.activations.ra),
      0,
      1,
    );
    const target = 1 + 0.013 * act;
    const next = THREE.MathUtils.damp(group.scale.x, target, 8, delta);
    group.scale.setScalar(next);
  });

  return (
    <group ref={groupRef} position={MYOCARDIUM_CENTER} rotation={MYOCARDIUM_ROTATION}>
      <mesh geometry={geometry} renderOrder={cutaway ? 26 : 0}>
        <meshPhysicalMaterial
          map={texture}
          bumpMap={texture}
          bumpScale={0.9}
          color="#ffffff"
          roughness={cutaway ? 0.6 : 0.56}
          metalness={0.02}
          clearcoat={cutaway ? 0.08 : 0.3}
          clearcoatRoughness={0.46}
          transparent={cutaway}
          opacity={cutaway ? 0.12 : 1}
          depthWrite={!cutaway}
          side={cutaway ? THREE.DoubleSide : THREE.FrontSide}
        />
      </mesh>
      {coronaries.map(({ def, geometry: geo }, i) => (
        <mesh key={i} geometry={geo} renderOrder={cutaway ? 27 : 1}>
          <meshPhysicalMaterial
            color={def.color}
            emissive={def.emissive}
            emissiveIntensity={0.25}
            roughness={0.36}
            metalness={0.04}
            clearcoat={0.55}
            clearcoatRoughness={0.3}
            transparent={cutaway}
            opacity={cutaway ? 0.35 : 1}
            depthWrite={!cutaway}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ─────────────────────────── Micro-anatomy ─────────────────────────── */

/**
 * Inner-wall detail shown in cutaway view: papillary muscles, chordae
 * tendineae, trabeculae carneae, and pectinate muscles.
 */
function MicroAnatomy({ quality }: { quality: 'high' | 'medium' | 'low' }) {
  const groups = useMemo(() => {
    const papillary = [
      ...createPapillaryGeometry('rv', quality),
      ...createPapillaryGeometry('lv', quality),
    ];
    const chordae = [
      ...createChordaeGeometry('tricuspid', quality),
      ...createChordaeGeometry('mitral', quality),
    ];
    const ridges = [
      ...createTrabeculaeGeometry('rv', quality),
      ...createPectinateGeometry('ra', quality),
      ...createPectinateGeometry('la', quality),
    ];
    return { papillary, chordae, ridges };
  }, [quality]);

  useEffect(
    () => () => {
      for (const geo of [...groups.papillary, ...groups.chordae, ...groups.ridges]) {
        geo.dispose();
      }
    },
    [groups],
  );

  return (
    <group>
      {groups.papillary.map((geo, i) => (
        <mesh key={`papillary-${i}`} geometry={geo} renderOrder={24}>
          <meshPhysicalMaterial
            color="#b85e66"
            roughness={0.46}
            metalness={0.02}
            clearcoat={0.25}
          />
        </mesh>
      ))}
      {groups.chordae.map((geo, i) => (
        <mesh key={`chordae-${i}`} geometry={geo} renderOrder={25}>
          <meshPhysicalMaterial
            color="#e8d8cf"
            roughness={0.5}
            metalness={0.02}
            transparent
            opacity={0.85}
          />
        </mesh>
      ))}
      {groups.ridges.map((geo, i) => (
        <mesh key={`ridge-${i}`} geometry={geo} renderOrder={23}>
          <meshPhysicalMaterial color="#a9525a" roughness={0.52} metalness={0.02} />
        </mesh>
      ))}
    </group>
  );
}

/* ─────────────────────────── Chamber mesh ─────────────────────────── */

interface HoverProps {
  onSelect: (id: StructureId) => void;
  onHover: (id: StructureId | null) => void;
}

function ChamberMesh({
  id,
  selected,
  hovered,
  cutaway,
  quality,
  onSelect,
  onHover,
}: HoverProps & {
  id: ChamberKey;
  selected: boolean;
  hovered: boolean;
  cutaway: boolean;
  quality: 'high' | 'medium' | 'low';
}) {
  const model = CHAMBER_MODELS[id];
  const meshRef = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    const geo = createChamberGeometry(id, quality);
    geo.scale(model.scale[0], model.scale[1], model.scale[2]);
    return geo;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, quality]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const oxygenated = id === 'la' || id === 'lv';
  // Exterior view: atria blend into the muscle mass like real epicardial tissue.
  // The colour-coded chamber colours return in cutaway view.
  const atrialTone = !cutaway && (id === 'ra' || id === 'la');
  const baseColor = atrialTone ? (id === 'ra' ? '#87424a' : '#93454b') : model.color;
  const baseEmissive = atrialTone ? '#240c0f' : model.emissive;
  const highlight = selected
    ? oxygenated
      ? '#ff9b9c'
      : '#8dc2ff'
    : hovered
      ? oxygenated
        ? '#ed7c82'
        : '#6fa6e4'
      : baseEmissive;

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const snap = useSimulationStore.getState().snapshot;
    const volume = snap.volumes[id];
    const activation = snap.activations[id];
    const vf = (volume - model.nominalVolume) / Math.max(1, model.nominalVolume);
    // Filling expands the chamber; active contraction thickens the wall
    // radially while shortening it along the long axis.
    const radialTarget = clamp(1 + 0.15 * vf + 0.055 * activation, 0.68, 1.32);
    const longTarget = clamp(1 + 0.1 * vf - 0.105 * activation, 0.72, 1.28);
    const lambda = 9;
    mesh.scale.x = THREE.MathUtils.damp(mesh.scale.x, radialTarget, lambda, delta);
    mesh.scale.z = THREE.MathUtils.damp(mesh.scale.z, radialTarget, lambda, delta);
    mesh.scale.y = THREE.MathUtils.damp(mesh.scale.y, longTarget, lambda, delta);
  });

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      position={model.position}
      rotation={model.rotation}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onSelect(id);
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        onHover(id);
      }}
      onPointerOut={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        onHover(null);
      }}
    >
      <meshPhysicalMaterial
        color={baseColor}
        emissive={highlight}
        emissiveIntensity={selected ? 0.62 : hovered ? 0.3 : 0.15}
        roughness={atrialTone ? 0.52 : model.roughness}
        metalness={0.06}
        clearcoat={cutaway ? 0.1 : 0.38}
        clearcoatRoughness={0.4}
        transparent={cutaway}
        opacity={cutaway ? (selected ? 0.48 : hovered ? 0.38 : 0.26) : 1}
        depthWrite={!cutaway}
        side={cutaway ? THREE.DoubleSide : THREE.FrontSide}
      />
    </mesh>
  );
}

/* ─────────────────────────── Valves ─────────────────────────── */

function ValveMesh({
  id,
  selected,
  hovered,
  onSelect,
  onHover,
}: HoverProps & {
  id: ValveKey;
  selected: boolean;
  hovered: boolean;
}) {
  const model = VALVE_MODELS[id];
  const radius = model.radius;
  const ringMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const leafMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const leaflets = useRef<(THREE.Mesh | null)[]>([]);
  const openRef = useRef(0);

  const quaternion = useMemo(() => {
    const dir = new THREE.Vector3(...model.direction).normalize();
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  }, [model.direction]);

  const leafGeo = useMemo(() => new THREE.CircleGeometry(radius * 0.52, 24), [radius]);
  const discGeo = useMemo(() => new THREE.CircleGeometry(radius * 0.8, 36), [radius]);
  useEffect(
    () => () => {
      leafGeo.dispose();
      discGeo.dispose();
    },
    [leafGeo, discGeo],
  );

  useFrame((_, delta) => {
    const snap = useSimulationStore.getState().snapshot;
    const valve = snap.valves[id];
    openRef.current = THREE.MathUtils.damp(openRef.current, valve.opening, 13, delta);
    const open = clamp(openRef.current, 0, 1);

    leaflets.current.forEach((mesh, k) => {
      if (!mesh) return;
      const angle = (k * Math.PI * 2) / 3 + Math.PI / 6;
      const radial = radius * (0.1 + 0.36 * open);
      mesh.position.set(Math.cos(angle) * radial, Math.sin(angle) * radial, open * 0.018);
      mesh.scale.set(1 - 0.48 * open, 1 - 0.48 * open, 1);
      mesh.rotation.set(open * 0.95, 0, angle + Math.PI / 2);
    });

    const ringMat = ringMatRef.current;
    const leafMat = leafMatRef.current;
    if (ringMat) {
      const target =
        valve.state === 'regurgitant'
          ? new THREE.Color('#e8b45b')
          : valve.state === 'open'
            ? new THREE.Color('#f1ded6')
            : new THREE.Color('#b99b9e');
      dampColor(ringMat.color, target, 10, delta);
      ringMat.emissiveIntensity = selected ? 0.85 : hovered ? 0.45 : valve.state === 'open' ? 0.25 : 0.1;
    }
    if (leafMat) {
      leafMat.emissiveIntensity = selected ? 0.7 : hovered ? 0.35 : 0.12;
    }
  });

  return (
    <group
      position={model.position}
      quaternion={quaternion}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onSelect(id);
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        onHover(id);
      }}
      onPointerOut={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        onHover(null);
      }}
    >
      {/* Orifice seen when the leaflets open */}
      <mesh geometry={discGeo} position={[0, 0, -0.012]} renderOrder={18}>
        <meshBasicMaterial
          color="#170c10"
          transparent
          opacity={0.72}
          depthTest={false}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Fibrous annulus */}
      <mesh renderOrder={20}>
        <torusGeometry args={[radius, Math.max(0.028, radius * 0.115), 14, 48]} />
        <meshStandardMaterial
          ref={ringMatRef}
          color={selected ? '#ffd5d2' : '#d9beb7'}
          emissive={selected ? '#ff9b9a' : hovered ? '#f06469' : '#e8b45b'}
          emissiveIntensity={0.2}
          roughness={0.34}
          metalness={0.22}
          transparent
          opacity={0.97}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Three leaflets that retract outward when the valve opens */}
      {[0, 1, 2].map((k) => (
        <mesh
          key={k}
          ref={(node) => {
            leaflets.current[k] = node;
          }}
          geometry={leafGeo}
          renderOrder={21}
        >
          <meshStandardMaterial
            ref={k === 0 ? leafMatRef : undefined}
            color="#ecd4cc"
            emissive={selected ? '#ffaaa8' : hovered ? '#f58f93' : '#e8b45b'}
            emissiveIntensity={0.15}
            roughness={0.42}
            metalness={0.06}
            transparent
            opacity={0.95}
            side={THREE.DoubleSide}
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ─────────────────────────── Great vessels ─────────────────────────── */

function GreatVessels({
  selected,
  hovered,
  quality,
  onSelect,
  onHover,
}: HoverProps & {
  selected: StructureId | null;
  hovered: StructureId | null;
  quality: 'high' | 'medium' | 'low';
}) {
  const meshes = useMemo(() => {
    const factor = quality === 'low' ? 0.45 : quality === 'medium' ? 0.7 : 1;
    return VESSEL_TUBES.map((def) => ({
      def,
      geometry: tubeFromPoints(
        def.points,
        def.radius,
        Math.max(20, Math.round((def.tubularSegments ?? 40) * factor)),
        Math.max(8, Math.round((def.radialSegments ?? 12) * (quality === 'high' ? 1 : 0.75))),
      ),
    }));
  }, [quality]);

  useEffect(
    () => () => {
      for (const m of meshes) m.geometry.dispose();
    },
    [meshes],
  );

  return (
    <group>
      {meshes.map(({ def, geometry }, index) => {
        const isSelected = selected === def.id;
        const isHovered = hovered === def.id;
        const palette = VESSEL_COLORS[def.id] ?? { color: '#c8ccd4', emissive: '#222' };
        return (
          <mesh
            key={`${def.id}-${index}`}
            geometry={geometry}
            renderOrder={5}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              onSelect(def.id);
            }}
            onPointerOver={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              onHover(def.id);
            }}
            onPointerOut={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              onHover(null);
            }}
          >
            <meshPhysicalMaterial
              color={palette.color}
              emissive={isSelected ? '#ffe0dd' : isHovered ? palette.color : palette.emissive}
              emissiveIntensity={isSelected ? 0.65 : isHovered ? 0.4 : 0.18}
              roughness={0.34}
              metalness={0.08}
              clearcoat={0.5}
              clearcoatRoughness={0.3}
            />
          </mesh>
        );
      })}
    </group>
  );
}

/* ─────────────────────────── Blood flow particles ─────────────────────────── */

const VENOUS_BLUE = new THREE.Color('#5799e8');
const ARTERIAL_RED = new THREE.Color('#f06469');
const PRESSURE_STOPS = [
  new THREE.Color('#3f6fb5'),
  new THREE.Color('#43c6a1'),
  new THREE.Color('#e8b45b'),
  new THREE.Color('#f06469'),
  new THREE.Color('#ffd7d7'),
];
const VELOCITY_STOPS = [
  new THREE.Color('#395a83'),
  new THREE.Color('#43c6a1'),
  new THREE.Color('#e8b45b'),
  new THREE.Color('#f06469'),
];
const SEGMENT_COLORS_VENOUS = [
  new THREE.Color('#4f8edb'),
  new THREE.Color('#6fa5e8'),
  new THREE.Color('#3e74b4'),
  new THREE.Color('#8fc0f5'),
];
const SEGMENT_COLORS_ARTERIAL = [
  new THREE.Color('#f06469'),
  new THREE.Color('#f58f93'),
  new THREE.Color('#e8b45b'),
  new THREE.Color('#e75a62'),
];

function pressureToColor(pressure: number, out: THREE.Color): THREE.Color {
  const p = clamp(pressure, 0, 160);
  if (p <= 15) return out.copy(PRESSURE_STOPS[0]).lerp(PRESSURE_STOPS[1], p / 15);
  if (p <= 45) return out.copy(PRESSURE_STOPS[1]).lerp(PRESSURE_STOPS[2], (p - 15) / 30);
  if (p <= 105) return out.copy(PRESSURE_STOPS[2]).lerp(PRESSURE_STOPS[3], (p - 45) / 60);
  return out.copy(PRESSURE_STOPS[3]).lerp(PRESSURE_STOPS[4], (p - 105) / 55);
}

function velocityToColor(speed: number, out: THREE.Color): THREE.Color {
  const s = clamp(speed / 2.6, 0, 1);
  if (s < 0.33) return out.copy(VELOCITY_STOPS[0]).lerp(VELOCITY_STOPS[1], s / 0.33);
  if (s < 0.66) return out.copy(VELOCITY_STOPS[1]).lerp(VELOCITY_STOPS[2], (s - 0.33) / 0.33);
  return out.copy(VELOCITY_STOPS[2]).lerp(VELOCITY_STOPS[3], (s - 0.66) / 0.34);
}

function FlowParticles({
  colorMode,
  density,
  reducedMotion,
  quality,
}: {
  colorMode: FlowColorMode;
  density: number;
  reducedMotion: boolean;
  quality: 'high' | 'medium' | 'low';
}) {
  const curves = useMemo(() => createFlowCurves(), []);
  const maxCount = segmentCount(quality).flowMax;
  const count = Math.max(48, Math.round(maxCount * density));

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    return geo;
  }, [count]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  // Particle records: path index, progress, speed variation and wobble seed.
  const particles = useMemo(() => {
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    return {
      path: Uint8Array.from({ length: count }, (_, i) => (i % 2 === 0 ? 0 : 1)),
      progress: Float32Array.from({ length: count }, () => rand()),
      speedOffset: Float32Array.from({ length: count }, () => 0.78 + rand() * 0.44),
      wobble: Float32Array.from({ length: count }, () => rand() * Math.PI * 2),
    };
  }, [count]);

  const tmpVec = useMemo(() => new THREE.Vector3(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const speedRef = useRef({ venous: 1, arterial: 1 });

  useFrame((state, delta) => {
    const snap = useSimulationStore.getState().snapshot;
    const f = snap.flows;
    const targetVenous = clamp((0.35 * f.venousReturn + 0.35 * f.tricuspid + 0.3 * f.pulmonary) / 80, 0.08, 2.6);
    const targetArterial = clamp((0.3 * f.pulmonaryVenousReturn + 0.3 * f.mitral + 0.4 * f.aortic) / 80, 0.08, 2.6);
    speedRef.current.venous = THREE.MathUtils.damp(speedRef.current.venous, targetVenous, 7, delta);
    speedRef.current.arterial = THREE.MathUtils.damp(speedRef.current.arterial, targetArterial, 7, delta);

    const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = geometry.getAttribute('color') as THREE.BufferAttribute;
    const time = state.clock.elapsedTime;
    const motionScale = reducedMotion ? 0.42 : 1;

    for (let i = 0; i < count; i++) {
      const pathIndex = particles.path[i];
      const speed = (pathIndex === 0 ? speedRef.current.venous : speedRef.current.arterial) * particles.speedOffset[i];
      let p = particles.progress[i] + delta * 0.2 * speed * motionScale;
      if (p >= 1) p -= Math.floor(p);
      if (p < 0) p += 1;
      particles.progress[i] = p;

      const curve = pathIndex === 0 ? curves.venous : curves.arterial;
      curve.getPointAt(clamp(p, 0.0001, 0.9999), tmpVec);
      const wob = particles.wobble[i];
      tmpVec.x += Math.sin(time * 2.6 + wob) * 0.026;
      tmpVec.y += Math.cos(time * 2.1 + wob * 1.7) * 0.024;
      tmpVec.z += Math.sin(time * 1.8 + wob * 2.3) * 0.02;
      pos.setXYZ(i, tmpVec.x, tmpVec.y, tmpVec.z);

      switch (colorMode) {
        case 'oxygenation': {
          tmpColor.copy(pathIndex === 0 ? VENOUS_BLUE : ARTERIAL_RED);
          const brightness = 0.82 + clamp(speed / 2.6, 0, 1) * 0.3;
          tmpColor.multiplyScalar(brightness);
          break;
        }
        case 'pressure': {
          let pressure: number;
          if (pathIndex === 0) {
            pressure =
              p < 0.26
                ? snap.pressures.sv
                : p < 0.45
                  ? snap.pressures.ra
                  : p < 0.68
                    ? snap.pressures.rv
                    : snap.pressures.pa;
          } else {
            pressure =
              p < 0.22
                ? snap.pressures.pv
                : p < 0.42
                  ? snap.pressures.la
                  : p < 0.64
                    ? snap.pressures.lv
                    : snap.pressures.sa;
          }
          pressureToColor(pressure, tmpColor);
          break;
        }
        case 'velocity': {
          velocityToColor(speed, tmpColor);
          break;
        }
        case 'segment': {
          const idx = Math.min(3, Math.floor(p * 4));
          tmpColor.copy(
            pathIndex === 0 ? SEGMENT_COLORS_VENOUS[idx] : SEGMENT_COLORS_ARTERIAL[idx],
          );
          break;
        }
      }
      const bright = 0.82 + clamp(speed / 2.6, 0, 1) * 0.25;
      col.setXYZ(i, tmpColor.r * bright, tmpColor.g * bright, tmpColor.b * bright);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  });

  return (
    <points geometry={geometry} frustumCulled={false} renderOrder={30}>
      <pointsMaterial
        vertexColors
        size={quality === 'low' ? 0.06 : 0.068}
        sizeAttenuation
        transparent
        opacity={0.94}
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
      />
    </points>
  );
}

/* ─────────────────────────── Conduction overlay ─────────────────────────── */

function ConductionOverlay({ quality }: { quality: 'high' | 'medium' | 'low' }) {
  const nodeRefs = useRef<(THREE.Mesh | null)[]>([]);
  const lineRefs = useRef<(THREE.Mesh | null)[]>([]);
  const lineGeos = useMemo(
    () =>
      CONDUCTION_LINES.map((line) =>
        tubeFromPoints(line.points, line.radius, quality === 'low' ? 14 : 28, 6),
      ),
    [quality],
  );
  useEffect(() => () => lineGeos.forEach((g) => g.dispose()), [lineGeos]);

  useFrame((_, delta) => {
    const conduction = useSimulationStore.getState().snapshot.conduction;
    nodeRefs.current.forEach((mesh, i) => {
      if (!mesh) return;
      const key = CONDUCTION_NODES[i].key as ConductionKey;
      const value = conduction[key] ?? 0;
      const targetScale = 0.75 + 0.7 * value;
      mesh.scale.setScalar(THREE.MathUtils.damp(mesh.scale.x, targetScale, 16, delta));
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.45 + 0.55 * value;
    });
    lineRefs.current.forEach((mesh, i) => {
      if (!mesh) return;
      const key = CONDUCTION_LINES[i].key as ConductionKey;
      const value = conduction[key] ?? 0;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.16 + 0.72 * value;
    });
  });

  return (
    <group>
      {CONDUCTION_NODES.map((node, i) => (
        <mesh
          key={`node-${i}`}
          ref={(el) => {
            nodeRefs.current[i] = el;
          }}
          position={node.position}
          renderOrder={35}
        >
          <sphereGeometry args={[node.radius, 20, 14]} />
          <meshBasicMaterial
            color="#ffe6a3"
            transparent
            opacity={0.7}
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
      {CONDUCTION_LINES.map((line, i) => (
        <mesh
          key={`line-${i}`}
          ref={(el) => {
            lineRefs.current[i] = el;
          }}
          geometry={lineGeos[i]}
          renderOrder={34}
        >
          <meshBasicMaterial
            color="#ffd166"
            transparent
            opacity={0.25}
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ─────────────────────────── Label projection ─────────────────────────── */

function LabelProjector({
  labelEls,
  enabled,
}: {
  labelEls: React.RefObject<Map<StructureId, HTMLElement>>;
  enabled: boolean;
}) {
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    if (!enabled) return;
    const width = size.width;
    const height = size.height;
    labelEls.current.forEach((el, id) => {
      const structure = STRUCTURE_BY_ID[id];
      if (!structure) return;
      v.set(...structure.anchor);
      v.project(camera);
      const x = (v.x * 0.5 + 0.5) * width;
      const y = (-v.y * 0.5 + 0.5) * height;
      const inside = x > 14 && x < width - 14 && y > 16 && y < height - 16 && v.z < 1;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = inside ? '1' : '0';
      el.style.pointerEvents = inside ? 'auto' : 'none';
    });
  });
  return null;
}

/* ─────────────────────────── Scene root ─────────────────────────── */

export interface HeartSceneProps {
  labelEls: React.RefObject<Map<StructureId, HTMLElement>>;
  compact: boolean;
  autoRotate: boolean;
  resetSignal: number;
  controlsRef: React.RefObject<OrbitControls | null>;
  forceConduction?: boolean;
}

export function HeartScene({
  labelEls,
  compact,
  autoRotate,
  resetSignal,
  controlsRef,
  forceConduction = false,
}: HeartSceneProps) {
  const selected = useSimulationStore((s) => s.selectedStructure);
  const selectStructure = useSimulationStore((s) => s.selectStructure);
  const layers = useSimulationStore((s) => s.layers);
  const viewMode = useSimulationStore((s) => s.viewMode);
  const flowColorMode = useSimulationStore((s) => s.flowColorMode);
  const particleDensity = useSimulationStore((s) => s.particleDensity);
  const quality = useSettingsStore((s) => s.renderQuality);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const [hovered, setHovered] = useState<StructureId | null>(null);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : '';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hovered]);

  const handleHover = (id: StructureId | null) => setHovered(id);
  const handleSelect = (id: StructureId) => selectStructure(id);
  const cutaway = viewMode === 'cutaway';

  return (
    <>
      <ambientLight intensity={0.72} color="#b9c9de" />
      <hemisphereLight args={['#dfeaff', '#211018', 0.55]} />
      <directionalLight position={[3.6, 4.8, 6.2]} intensity={2.4} color="#fff1e8" />
      <directionalLight position={[-4.2, 1.2, -3.5]} intensity={1.15} color="#5b95dc" />
      <pointLight position={[0, -2.4, 3.2]} intensity={10} distance={8} color="#ff6f75" />

      {layers.chambers ? (
        <MyocardiumShell cutaway={cutaway} quality={quality} />
      ) : null}

      {layers.chambers ? (
        <group>
          {CHAMBER_IDS.map((id) => (
            <ChamberMesh
              key={id}
              id={id}
              selected={selected === id}
              hovered={hovered === id}
              cutaway={cutaway}
              quality={quality}
              onSelect={handleSelect}
              onHover={handleHover}
            />
          ))}
          {cutaway ? (
            <>
              <MicroAnatomy quality={quality} />
              <mesh position={[0.02, 0.72, 0.02]} rotation={[0.1, 0.2, -0.35]}>
                <boxGeometry args={[0.72, 0.34, 0.08]} />
                <meshPhysicalMaterial color="#c47a7f" roughness={0.5} transparent opacity={0.8} />
              </mesh>
            </>
          ) : null}
        </group>
      ) : null}

      {layers.vessels ? (
        <GreatVessels
          selected={selected}
          hovered={hovered}
          quality={quality}
          onSelect={handleSelect}
          onHover={handleHover}
        />
      ) : null}

      {/* Valves sit inside the heart, so they are shown in cutaway view only. */}
      {/* Valves are hidden in exterior view; they only appear in cutaway. */}
      {layers.valves && cutaway ? (
        <group>
          {(Object.keys(VALVE_MODELS) as ValveKey[]).map((id) => (
            <ValveMesh
              key={id}
              id={id}
              selected={selected === id}
              hovered={hovered === id}
              onSelect={handleSelect}
              onHover={handleHover}
            />
          ))}
        </group>
      ) : null}

      {layers.flow ? (
        <FlowParticles
          colorMode={flowColorMode}
          density={particleDensity}
          reducedMotion={reducedMotion}
          quality={quality}
        />
      ) : null}

      {layers.conduction || forceConduction ? <ConductionOverlay quality={quality} /> : null}

      <LabelProjector labelEls={labelEls} enabled={layers.labels} />
      <CameraRig
        controlsRef={controlsRef}
        autoRotate={autoRotate}
        resetSignal={resetSignal}
        reducedMotion={reducedMotion}
      />
      {compact ? <></> : null}
    </>
  );
}

export { INITIAL_CAMERA, CAMERA_TARGET };
