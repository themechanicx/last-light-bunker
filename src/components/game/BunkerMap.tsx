'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import type {
  ActiveDecoy,
  BulkheadDoorState,
  EmpBlastEvent,
  FuseItem,
  HazardVentState,
  KeyItem,
  SecurityTerminal,
  SonarWaveEvent,
  SupplyPickup,
} from '@/types/game';
import {
  BUNKER_EXTENT,
  CEILING_LIGHT_POSITIONS,
  CELL_SIZE,
  DOOR_SIGNS,
  EXIT_DOOR_POS,
  GLASS_PATCHES,
  PROPS,
  REACTOR_POS,
  VENT_HATCH_POS,
  WALL_HEIGHT,
  WALL_POSITIONS,
  type PropDef,
} from '@/lib/bunkerLayout';
import {
  createCeilingPBR,
  createHazardPBR,
  createMetalWallPBR,
  createPropMetalPBR,
  createRoomSignTexture,
  createWetFloorPBR,
} from '@/lib/pbrTextures';

interface BunkerMapProps {
  isMobile: boolean;
  fuses: FuseItem[];
  fusesInserted: number;
  keyItems: KeyItem[];
  terminals: SecurityTerminal[];
  supplies: SupplyPickup[];
  bulkheadDoors: BulkheadDoorState[];
  hazardVents: HazardVentState[];
  activeDecoys: ActiveDecoy[];
  empBlasts: EmpBlastEvent[];
  slammingDoorId: string | null;
  generatorProgress: number;
  generatorPowered: boolean;
  exitOpen: boolean;
  ventEscapeOpen: boolean;
  blackoutActive: boolean;
  isHunting: boolean;
  sonarWaves: SonarWaveEvent[];
}

function RoomSign({
  label,
  accent,
  pos,
  rotY,
}: {
  label: string;
  accent: string;
  pos: [number, number, number];
  rotY: number;
}) {
  const tex = useMemo(() => createRoomSignTexture(label, accent), [label, accent]);
  useEffect(() => () => tex.dispose(), [tex]);

  return (
    <mesh position={pos} rotation={[0, rotY, 0]}>
      <planeGeometry args={[2.5, 0.48]} />
      <meshStandardMaterial
        map={tex}
        emissiveMap={tex}
        emissive={accent}
        emissiveIntensity={1.25}
        roughness={0.35}
        metalness={0.5}
      />
    </mesh>
  );
}

function InstancedBulkheadWalls({ wallPBR }: { wallPBR: ReturnType<typeof createMetalWallPBR> }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < WALL_POSITIONS.length; i++) {
      const p = WALL_POSITIONS[i];
      dummy.position.set(p[0], p[1], p[2]);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, []);

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, WALL_POSITIONS.length]}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[CELL_SIZE, WALL_HEIGHT, CELL_SIZE]} />
      <meshStandardMaterial
        map={wallPBR.map}
        normalMap={wallPBR.normalMap}
        roughnessMap={wallPBR.roughnessMap}
        metalnessMap={wallPBR.metalnessMap}
        metalness={0.55}
        roughness={0.62}
      />
    </instancedMesh>
  );
}

function BunkerProp({
  prop,
  propPBR,
}: {
  prop: PropDef;
  propPBR: ReturnType<typeof createPropMetalPBR>;
}) {
  const [w, h, d] = prop.size;
  const ledRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame((state) => {
    if (ledRef.current) {
      ledRef.current.emissiveIntensity =
        1.2 + Math.sin(state.clock.elapsedTime * 4.5 + prop.position[0] * 0.7) * 0.8;
    }
  });

  if (prop.kind === 'server_rack') {
    return (
      <group position={prop.position} rotation={[0, prop.rotationY, 0]}>
        <mesh castShadow receiveShadow position={[0, h / 2, 0]}>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial
            map={propPBR.map}
            normalMap={propPBR.normalMap}
            roughnessMap={propPBR.roughnessMap}
            metalnessMap={propPBR.metalnessMap}
            color="#202732"
            metalness={0.78}
            roughness={0.44}
          />
        </mesh>
        {[0.25, 0.5, 0.75].map((frac, idx) => (
          <mesh key={idx} position={[w / 2 + 0.015, h * frac, 0]}>
            <boxGeometry args={[0.02, 0.05, d * 0.72]} />
            <meshStandardMaterial
              ref={idx === 0 ? ledRef : undefined}
              color={idx === 1 ? '#ef4444' : '#38bdf8'}
              emissive={idx === 1 ? '#ef4444' : '#0284c7'}
              emissiveIntensity={1.65}
            />
          </mesh>
        ))}
      </group>
    );
  }

  if (prop.kind === 'cryo_pod' || prop.kind === 'bio_tube') {
    const accent = prop.kind === 'bio_tube' ? '#10b981' : '#22d3ee';
    return (
      <group position={prop.position} rotation={[0, prop.rotationY, 0]}>
        <mesh castShadow receiveShadow position={[0, 0.22, 0]}>
          <cylinderGeometry args={[w * 0.48, w * 0.52, 0.44, 14]} />
          <meshStandardMaterial color="#1f252e" metalness={0.85} roughness={0.34} />
        </mesh>
        <mesh castShadow position={[0, h - 0.18, 0]}>
          <cylinderGeometry args={[w * 0.5, w * 0.48, 0.36, 14]} />
          <meshStandardMaterial color="#1f252e" metalness={0.85} roughness={0.34} />
        </mesh>
        <group position={[0, h * 0.48, 0]}>
          <mesh position={[0, 0.05, 0]}>
            <capsuleGeometry args={[0.17, 0.65, 5, 8]} />
            <meshStandardMaterial color="#090c10" roughness={0.9} metalness={0.1} />
          </mesh>
          <mesh position={[0, 0.58, 0]}>
            <sphereGeometry args={[0.14, 10, 10]} />
            <meshStandardMaterial color="#090c10" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.59, 0.11]}>
            <boxGeometry args={[0.12, 0.025, 0.04]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={2.0} />
          </mesh>
        </group>
        <mesh position={[0, h / 2, 0]}>
          <cylinderGeometry args={[w * 0.4, w * 0.4, h - 0.75, 16]} />
          <meshPhysicalMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={0.28}
            transparent
            opacity={0.38}
            roughness={0.08}
            metalness={0.1}
            clearcoat={1.0}
          />
        </mesh>
      </group>
    );
  }

  if (prop.kind === 'table') {
    return (
      <group position={prop.position} rotation={[0, prop.rotationY, 0]}>
        <mesh castShadow receiveShadow position={[0, h - 0.05, 0]}>
          <boxGeometry args={[w, 0.1, d]} />
          <meshStandardMaterial
            map={propPBR.map}
            normalMap={propPBR.normalMap}
            roughnessMap={propPBR.roughnessMap}
            color="#3b4454"
            metalness={0.65}
            roughness={0.48}
          />
        </mesh>
        {[
          [-w / 2 + 0.12, -d / 2 + 0.12],
          [w / 2 - 0.12, -d / 2 + 0.12],
          [-w / 2 + 0.12, d / 2 - 0.12],
          [w / 2 - 0.12, d / 2 - 0.12],
        ].map(([lx, lz], idx) => (
          <mesh key={idx} castShadow position={[lx, h / 2 - 0.05, lz]}>
            <boxGeometry args={[0.12, h - 0.1, 0.12]} />
            <meshStandardMaterial color="#1f2937" metalness={0.75} roughness={0.5} />
          </mesh>
        ))}
      </group>
    );
  }

  if (prop.kind === 'console') {
    return (
      <group position={prop.position} rotation={[0, prop.rotationY, 0]}>
        <mesh castShadow receiveShadow position={[0, h / 2, 0]}>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial
            map={propPBR.map}
            normalMap={propPBR.normalMap}
            roughnessMap={propPBR.roughnessMap}
            color="#2a323f"
            metalness={0.75}
            roughness={0.42}
          />
        </mesh>
        <mesh position={[0, h + 0.04, 0]} rotation={[-0.35, 0, 0]}>
          <boxGeometry args={[w * 0.78, 0.05, d * 0.52]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.6} />
        </mesh>
      </group>
    );
  }

  if (prop.kind === 'locker') {
    return (
      <group position={prop.position} rotation={[0, prop.rotationY, 0]}>
        <mesh castShadow receiveShadow position={[0, h / 2, 0]}>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial
            map={propPBR.map}
            normalMap={propPBR.normalMap}
            roughnessMap={propPBR.roughnessMap}
            metalnessMap={propPBR.metalnessMap}
            color="#3f4a59"
            metalness={0.75}
            roughness={0.48}
          />
        </mesh>
        <mesh position={[w / 2 + 0.015, h * 0.55, 0]}>
          <boxGeometry args={[0.02, 0.35, d * 0.7]} />
          <meshStandardMaterial color="#0b0f16" roughness={0.9} />
        </mesh>
      </group>
    );
  }

  return (
    <group position={prop.position} rotation={[0, prop.rotationY, 0]}>
      <mesh castShadow receiveShadow position={[0, h * 0.35, 0]}>
        <boxGeometry args={[w, h * 0.7, d]} />
        <meshStandardMaterial
          map={propPBR.map}
          normalMap={propPBR.normalMap}
          roughnessMap={propPBR.roughnessMap}
          color="#4b5563"
          metalness={0.35}
          roughness={0.78}
        />
      </mesh>
      <mesh castShadow receiveShadow position={[0.1, h * 0.85, -0.05]} rotation={[0, 0.3, 0]}>
        <boxGeometry args={[w * 0.65, h * 0.38, d * 0.65]} />
        <meshStandardMaterial color="#52525b" metalness={0.4} roughness={0.72} />
      </mesh>
    </group>
  );
}

function SecurityTerminalMesh({ term }: { term: SecurityTerminal }) {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (ringRef.current) {
      ringRef.current.rotation.z = state.clock.elapsedTime * 1.4;
    }
  });
  const col = term.hacked ? '#10b981' : '#f59e0b';
  return (
    <group position={term.position}>
      <mesh castShadow position={[0, 0.75, 0]}>
        <boxGeometry args={[1.2, 1.5, 0.8]} />
        <meshStandardMaterial color="#1e2430" metalness={0.85} roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.68, 0]}>
        <boxGeometry args={[1.05, 0.62, 0.08]} />
        <meshStandardMaterial color={col} emissive={col} emissiveIntensity={2.6} />
      </mesh>
      <mesh ref={ringRef} position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.15, 1.32, 24]} />
        <meshBasicMaterial color={col} transparent opacity={0.65} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function KeyPickupMesh({ item }: { item: KeyItem }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    ref.current.position.y = item.position[1] + Math.sin(state.clock.elapsedTime * 3.1) * 0.14;
    ref.current.rotation.y = state.clock.elapsedTime * 1.9;
  });
  if (item.collected) return null;
  const col =
    item.kind === 'red'
      ? '#ef4444'
      : item.kind === 'blue'
      ? '#3b82f6'
      : item.kind === 'gold'
      ? '#facc15'
      : '#fb923c';
  return (
    <group ref={ref} position={item.position}>
      {item.kind === 'crowbar' ? (
        <group rotation={[0, 0, 0.55]}>
          <mesh>
            <boxGeometry args={[0.1, 0.95, 0.1]} />
            <meshStandardMaterial color={col} emissive={col} emissiveIntensity={2.2} metalness={0.8} />
          </mesh>
          <mesh position={[0.14, 0.44, 0]} rotation={[0, 0, 1.2]}>
            <boxGeometry args={[0.09, 0.32, 0.09]} />
            <meshStandardMaterial color={col} emissive={col} emissiveIntensity={2.2} />
          </mesh>
        </group>
      ) : (
        <mesh>
          <boxGeometry args={[0.52, 0.32, 0.06]} />
          <meshStandardMaterial color={col} emissive={col} emissiveIntensity={2.8} roughness={0.18} />
        </mesh>
      )}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.42, 0.5, 20]} />
        <meshBasicMaterial color={col} transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function SupplyPickupMesh({ item }: { item: SupplyPickup }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    ref.current.position.y = item.position[1] + Math.sin(state.clock.elapsedTime * 2.6 + item.position[0]) * 0.1;
    ref.current.rotation.y = state.clock.elapsedTime * 1.4;
  });
  if (item.collected) return null;
  const col = item.kind === 'oxygen' ? '#34d399' : item.kind === 'battery' ? '#60a5fa' : '#f43f5e';
  return (
    <group ref={ref} position={item.position}>
      <mesh>
        <cylinderGeometry args={[0.16, 0.16, 0.48, 10]} />
        <meshStandardMaterial color={col} emissive={col} emissiveIntensity={2.2} roughness={0.25} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.35, 0]}>
        <ringGeometry args={[0.26, 0.34, 16]} />
        <meshBasicMaterial color={col} transparent opacity={0.45} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function SectorBulkheadDoor({
  door,
  isSlammed,
}: {
  door: BulkheadDoorState;
  isSlammed: boolean;
}) {
  const shutterRef = useRef<THREE.Mesh>(null);
  useFrame((state, delta) => {
    if (!shutterRef.current) return;
    const targetY = door.locked ? 1.85 : 4.9;
    const shake = isSlammed ? Math.sin(state.clock.elapsedTime * 42) * 0.09 : 0;
    shutterRef.current.position.y += (targetY - shutterRef.current.position.y) * Math.min(1, delta * 7);
    shutterRef.current.position.z = shake;
  });

  const accent =
    door.requiresKey === 'red' && !door.unlockedPermanently
      ? '#ef4444'
      : door.requiresKey === 'blue' && !door.unlockedPermanently
      ? '#3b82f6'
      : door.locked
      ? '#f59e0b'
      : '#10b981';

  return (
    <group position={door.position} rotation={[0, door.axis === 'z' ? Math.PI / 2 : 0, 0]}>
      <mesh ref={shutterRef} castShadow receiveShadow position={[0, 1.85, 0]}>
        <boxGeometry args={[3.95, 3.7, 0.34]} />
        <meshStandardMaterial color="#1f252e" metalness={0.86} roughness={0.38} />
      </mesh>
      <mesh position={[0, 3.75, 0.25]}>
        <boxGeometry args={[3.2, 0.14, 0.1]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={2.8} />
      </mesh>
      <mesh position={[0, 3.75, -0.25]}>
        <boxGeometry args={[3.2, 0.14, 0.1]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={2.8} />
      </mesh>
    </group>
  );
}

function ActiveDecoyMesh({ decoy }: { decoy: ActiveDecoy }) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  useFrame((state) => {
    if (matRef.current) {
      matRef.current.emissiveIntensity = Math.sin(state.clock.elapsedTime * 18) > 0 ? 4.5 : 0.4;
    }
  });
  return (
    <group position={[decoy.position[0], 0.18, decoy.position[2]]}>
      <mesh>
        <cylinderGeometry args={[0.14, 0.14, 0.32, 10]} />
        <meshStandardMaterial ref={matRef} color="#ef4444" emissive="#ef4444" emissiveIntensity={3.5} />
      </mesh>
    </group>
  );
}

function EmpShockwaveMesh({ blast }: { blast: EmpBlastEvent }) {
  const ringRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => {
    const p = Math.min(1, (Date.now() - blast.createdAt) / 750);
    if (ringRef.current) {
      const s = 0.5 + p * 12;
      ringRef.current.scale.set(s, s, 1);
    }
    if (matRef.current) matRef.current.opacity = (1 - p) * 0.9;
  });
  return (
    <mesh ref={ringRef} position={[blast.origin[0], 0.6, blast.origin[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.78, 1.0, 48]} />
      <meshBasicMaterial
        ref={matRef}
        color="#38bdf8"
        transparent
        opacity={0.9}
        side={THREE.DoubleSide}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}

function HazardVentMesh({ vent }: { vent: HazardVentState }) {
  return (
    <group position={vent.position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <planeGeometry args={[2.1, 2.1]} />
        <meshStandardMaterial
          color={vent.active ? '#f59e0b' : '#27272a'}
          emissive={vent.active ? '#f59e0b' : '#000000'}
          emissiveIntensity={vent.active ? 1.8 : 0}
        />
      </mesh>
      {vent.active && (
        <mesh position={[0, 1.35, 0]}>
          <cylinderGeometry args={[0.7, 0.35, 2.7, 10, 1, true]} />
          <meshBasicMaterial
            color="#e2e8f0"
            transparent
            opacity={0.22}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
}

function ReactorCore({
  fusesInserted,
  generatorProgress,
  generatorPowered,
}: {
  fusesInserted: number;
  generatorProgress: number;
  generatorPowered: boolean;
}) {
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const coreLightRef = useRef<THREE.PointLight>(null);
  const charge01 = Math.min(1, generatorProgress / 5);
  const coreColor = generatorPowered
    ? '#22c55e'
    : fusesInserted >= 3
    ? '#facc15'
    : fusesInserted > 0
    ? '#38bdf8'
    : '#0284c7';

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const spin = 0.6 + fusesInserted * 0.7 + charge01 * 4.2;
    if (ring1Ref.current) ring1Ref.current.rotation.y += dt * spin;
    if (ring2Ref.current) {
      ring2Ref.current.rotation.x += dt * spin * 0.7;
      ring2Ref.current.rotation.z += dt * spin * 0.5;
    }
    if (coreLightRef.current) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * (2.5 + charge01 * 10)) * 0.18;
      coreLightRef.current.intensity = (26 + fusesInserted * 6 + charge01 * 20) * pulse;
    }
  });

  return (
    <group position={REACTOR_POS}>
      <pointLight
        ref={coreLightRef}
        position={[0, 2.35, 0]}
        color={coreColor}
        intensity={28}
        distance={30}
        decay={1.6}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <mesh castShadow receiveShadow position={[0, 0.35, 0]}>
        <cylinderGeometry args={[1.55, 1.75, 0.7, 20]} />
        <meshStandardMaterial color="#1f2937" metalness={0.85} roughness={0.35} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 3.6, 0]}>
        <cylinderGeometry args={[1.75, 1.4, 0.65, 20]} />
        <meshStandardMaterial color="#1f2937" metalness={0.85} roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.98, 0]}>
        <cylinderGeometry args={[0.98, 0.98, 2.65, 20]} />
        <meshPhysicalMaterial
          color="#bae6fd"
          transparent
          opacity={0.26}
          roughness={0.08}
          metalness={0.1}
          clearcoat={1.0}
        />
      </mesh>
      <mesh position={[0, 1.98, 0]}>
        <cylinderGeometry args={[0.54, 0.54, 2.4, 16]} />
        <meshStandardMaterial
          color={coreColor}
          emissive={coreColor}
          emissiveIntensity={2.0 + fusesInserted * 0.6 + charge01 * 2.5}
        />
      </mesh>
      <mesh ref={ring1Ref} position={[0, 1.98, 0]}>
        <torusGeometry args={[1.22, 0.06, 10, 32]} />
        <meshStandardMaterial color={coreColor} emissive={coreColor} emissiveIntensity={2.0} />
      </mesh>
      <mesh ref={ring2Ref} position={[0, 1.98, 0]}>
        <torusGeometry args={[1.38, 0.04, 10, 32]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>
      {[0, 1, 2].map((idx) => {
        const ang = (idx / 3) * Math.PI * 2 + Math.PI / 6;
        const inserted = idx < fusesInserted;
        return (
          <group
            key={idx}
            position={[Math.sin(ang) * 1.32, 1.15, Math.cos(ang) * 1.32]}
            rotation={[0, ang, 0]}
          >
            <mesh castShadow>
              <boxGeometry args={[0.34, 0.58, 0.24]} />
              <meshStandardMaterial color="#111827" metalness={0.85} roughness={0.35} />
            </mesh>
            <mesh position={[0, 0, 0.13]}>
              <boxGeometry args={[0.16, 0.36, 0.06]} />
              <meshStandardMaterial
                color={inserted ? '#22d3ee' : '#27272a'}
                emissive={inserted ? '#22d3ee' : '#000000'}
                emissiveIntensity={inserted ? 3.2 : 0}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function FloatingFuse({ fuse }: { fuse: FuseItem }) {
  const groupRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!groupRef.current) return;
    groupRef.current.position.y = fuse.position[1] + Math.sin(state.clock.elapsedTime * 2.8) * 0.14;
    groupRef.current.rotation.y = state.clock.elapsedTime * 1.6;
  });
  if (fuse.collected) return null;
  return (
    <group ref={groupRef} position={fuse.position}>
      <mesh castShadow>
        <cylinderGeometry args={[0.18, 0.18, 0.68, 14]} />
        <meshStandardMaterial color="#67e8f9" emissive="#22d3ee" emissiveIntensity={3.6} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.38, 0.48, 24]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.65} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function ExitBlastDoor({
  exitOpen,
  hazardPBR,
}: {
  exitOpen: boolean;
  hazardPBR: ReturnType<typeof createHazardPBR>;
}) {
  const leftDoorRef = useRef<THREE.Mesh>(null);
  const rightDoorRef = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetOffset = exitOpen ? 2.65 : 0.98;
    if (leftDoorRef.current) {
      leftDoorRef.current.position.x += (-targetOffset - leftDoorRef.current.position.x) * Math.min(1, dt * 2.4);
    }
    if (rightDoorRef.current) {
      rightDoorRef.current.position.x += (targetOffset - rightDoorRef.current.position.x) * Math.min(1, dt * 2.4);
    }
  });
  const statusColor = exitOpen ? '#22c55e' : '#ef4444';
  return (
    <group position={EXIT_DOOR_POS}>
      <mesh ref={leftDoorRef} castShadow receiveShadow position={[-0.98, 1.95, 0]}>
        <boxGeometry args={[1.95, 3.9, 0.42]} />
        <meshStandardMaterial color="#272c35" metalness={0.85} roughness={0.38} />
      </mesh>
      <mesh ref={rightDoorRef} castShadow receiveShadow position={[0.98, 1.95, 0]}>
        <boxGeometry args={[1.95, 3.9, 0.42]} />
        <meshStandardMaterial color="#272c35" metalness={0.85} roughness={0.38} />
      </mesh>
      <mesh receiveShadow position={[0, 0.03, 0.65]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.9, 0.52]} />
        <meshStandardMaterial map={hazardPBR.map} roughnessMap={hazardPBR.roughnessMap} />
      </mesh>
      <mesh position={[0, 3.75, 0.35]}>
        <boxGeometry args={[2.8, 0.16, 0.12]} />
        <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={3.2} />
      </mesh>
      <pointLight position={[0, 3.2, 1.4]} color={statusColor} intensity={exitOpen ? 22 : 12} distance={15} decay={1.8} />
      {exitOpen && (
        <mesh position={[0, 1.8, -1.8]}>
          <planeGeometry args={[3.6, 3.6]} />
          <meshBasicMaterial color="#10b981" transparent opacity={0.36} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

function VentEscapeHatch({ open }: { open: boolean }) {
  const col = open ? '#22c55e' : '#facc15';
  return (
    <group position={VENT_HATCH_POS} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 1.15, 0]}>
        <boxGeometry args={[2.2, 2.2, 0.28]} />
        <meshStandardMaterial color={open ? '#052e16' : '#3f2e17'} metalness={0.7} roughness={0.5} />
      </mesh>
      <mesh position={[0, 2.4, 0.2]}>
        <boxGeometry args={[1.9, 0.14, 0.1]} />
        <meshStandardMaterial color={col} emissive={col} emissiveIntensity={2.8} />
      </mesh>
    </group>
  );
}

function SonarWaveRing({ wave }: { wave: SonarWaveEvent }) {
  const ringRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => {
    const progress = Math.min(1, Math.max(0, (Date.now() - wave.createdAt) / 1550));
    if (ringRef.current) {
      const s = 0.5 + progress * 14.5;
      ringRef.current.scale.set(s, s, 1);
    }
    if (matRef.current) matRef.current.opacity = (1 - progress) * 0.9;
  });
  return (
    <mesh ref={ringRef} position={[wave.origin[0], 0.18, wave.origin[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.84, 1.0, 48]} />
      <meshBasicMaterial
        ref={matRef}
        color="#ef4444"
        transparent
        opacity={0.9}
        side={THREE.DoubleSide}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}

export function BunkerMap({
  isMobile,
  fuses,
  fusesInserted,
  keyItems,
  terminals,
  supplies,
  bulkheadDoors,
  hazardVents,
  activeDecoys,
  empBlasts,
  slammingDoorId,
  generatorProgress,
  generatorPowered,
  exitOpen,
  ventEscapeOpen,
  blackoutActive,
  isHunting,
  sonarWaves,
}: BunkerMapProps) {
  const wallPBR = useMemo(() => createMetalWallPBR(), []);
  const floorPBR = useMemo(() => {
    const f = createWetFloorPBR();
    f.map.repeat.set(23, 23);
    f.normalMap.repeat.set(23, 23);
    f.roughnessMap.repeat.set(23, 23);
    return f;
  }, []);
  const ceilingPBR = useMemo(() => {
    const c = createCeilingPBR();
    c.map.repeat.set(23, 23);
    c.normalMap.repeat.set(23, 23);
    c.roughnessMap.repeat.set(23, 23);
    return c;
  }, []);
  const hazardPBR = useMemo(() => createHazardPBR(), []);
  const propPBR = useMemo(() => createPropMetalPBR(), []);

  const lightMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    CEILING_LIGHT_POSITIONS.forEach((cfg, idx) => {
      const mat = lightMatsRef.current[idx];
      if (!mat) return;
      if (blackoutActive) {
        const spark = Math.sin(t * 23 + idx * 7) > 0.96 ? 1.4 : 0.04;
        mat.emissiveIntensity = spark;
        mat.color.set('#1e293b');
        mat.emissive.set('#ef4444');
        return;
      }
      const flicker = Math.sin(t * (3.1 + idx * 1.3)) > 0.94 && Math.sin(t * 27 + idx) > 0.25 ? 0.3 : 1.0;
      if (isHunting && cfg.isStrobe) {
        const strobe = 0.2 + 0.8 * Math.max(0, Math.sin(t * 14 + idx));
        mat.color.set('#ef4444');
        mat.emissive.set('#ef4444');
        mat.emissiveIntensity = strobe * 4.0;
      } else {
        mat.color.set(cfg.color);
        mat.emissive.set(cfg.color);
        mat.emissiveIntensity = 1.9 * flicker;
      }
    });
  });

  return (
    <group>
      {/* 92m x 92m Bunker Floor (Reflector on Desktop, fast wet-sheen PBR on Mobile!) */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[BUNKER_EXTENT, BUNKER_EXTENT]} />
        {isMobile ? (
          <meshStandardMaterial
            color="#28303b"
            map={floorPBR.map}
            normalMap={floorPBR.normalMap}
            roughnessMap={floorPBR.roughnessMap}
            roughness={0.55}
            metalness={0.5}
          />
        ) : (
          <MeshReflectorMaterial
            resolution={256}
            blur={[160, 60]}
            mixBlur={0.9}
            mixStrength={1.05}
            roughness={0.68}
            metalness={0.48}
            mirror={0.32}
            color="#242b35"
            map={floorPBR.map}
            normalMap={floorPBR.normalMap}
            roughnessMap={floorPBR.roughnessMap}
            depthScale={0.2}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.4}
          />
        )}
      </mesh>

      {/* Broken Glass Floor Noise Traps (*Granny* / *Alien* style!) */}
      {GLASS_PATCHES.map((g) => (
        <mesh key={g.id} position={g.position} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[g.radius, 9]} />
          <meshStandardMaterial
            color="#cbd5e1"
            emissive="#94a3b8"
            emissiveIntensity={0.25}
            transparent
            opacity={0.42}
            roughness={0.1}
            metalness={0.9}
          />
        </mesh>
      ))}

      {/* Floor Guide Strips (spawn -> reactor -> north exit) */}
      <mesh position={[0, 0.015, 20]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.16, 30]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.1} />
      </mesh>
      <mesh position={[0, 0.015, -20]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.16, 30]} />
        <meshStandardMaterial
          color={exitOpen ? '#22c55e' : '#ef4444'}
          emissive={exitOpen ? '#22c55e' : '#dc2626'}
          emissiveIntensity={exitOpen ? 2.2 : 1.15}
        />
      </mesh>

      {/* 92m x 92m Ceiling */}
      <mesh receiveShadow rotation={[Math.PI / 2, 0, 0]} position={[0, WALL_HEIGHT, 0]}>
        <planeGeometry args={[BUNKER_EXTENT, BUNKER_EXTENT]} />
        <meshStandardMaterial
          map={ceilingPBR.map}
          normalMap={ceilingPBR.normalMap}
          roughnessMap={ceilingPBR.roughnessMap}
          roughness={0.85}
          metalness={0.35}
        />
      </mesh>

      {/* Overhead Pipe Conduits */}
      {[-1.5, 1.5].map((xOff, i) => (
        <mesh key={`pipe-${i}`} position={[xOff, WALL_HEIGHT - 0.25, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 76, 8]} />
          <meshStandardMaterial color="#272e3a" metalness={0.85} roughness={0.4} />
        </mesh>
      ))}

      {/* Single Draw-Call Instanced PBR Bulkhead Walls */}
      <InstancedBulkheadWalls wallPBR={wallPBR} />

      {/* Diegetic Doorway Signs */}
      {DOOR_SIGNS.map((sign) => (
        <RoomSign key={sign.label + sign.pos[2]} {...sign} />
      ))}

      {/* Ceiling Light Fixtures (Emissive + Bloom) */}
      {CEILING_LIGHT_POSITIONS.map((cfg, idx) => (
        <group key={`light-${idx}`} position={cfg.pos}>
          <mesh>
            <boxGeometry args={[1.65, 0.1, 0.34]} />
            <meshStandardMaterial
              ref={(el) => {
                lightMatsRef.current[idx] = el;
              }}
              color={cfg.color}
              emissive={cfg.color}
              emissiveIntensity={1.9}
            />
          </mesh>
        </group>
      ))}

      {/* Tactical Props across 8 Sectors */}
      {PROPS.map((prop) => (
        <BunkerProp key={prop.id} prop={prop} propPBR={propPBR} />
      ))}

      {/* Interactive Security Override Terminals */}
      {terminals.map((term) => (
        <SecurityTerminalMesh key={term.id} term={term} />
      ))}

      {/* Granny-Style Keycards & Crowbar */}
      {keyItems.map((item) => (
        <KeyPickupMesh key={item.id} item={item} />
      ))}

      {/* Supply Pickups (O2 / Battery+EMP / Decoy) */}
      {supplies.map((item) => (
        <SupplyPickupMesh key={item.id} item={item} />
      ))}

      {/* Slam-Shut & Keycard Bulkhead Doors */}
      {bulkheadDoors.map((door) => (
        <SectorBulkheadDoor key={door.id} door={door} isSlammed={slammingDoorId === door.id} />
      ))}

      {/* Periodic Steam/Plasma Hazard Vents */}
      {hazardVents.map((vent) => (
        <HazardVentMesh key={vent.id} vent={vent} />
      ))}

      {/* Thrown Sonic Decoys */}
      {activeDecoys.map((d) => (
        <ActiveDecoyMesh key={d.id} decoy={d} />
      ))}

      {/* EMP Shockwave Rings */}
      {empBlasts.map((b) => (
        <EmpShockwaveMesh key={b.id} blast={b} />
      ))}

      {/* Central Reactor Core */}
      <ReactorCore
        fusesInserted={fusesInserted}
        generatorProgress={generatorProgress}
        generatorPowered={generatorPowered}
      />

      {/* 3 Randomized Energy Fuses */}
      {fuses.map((fuse) => (
        <FloatingFuse key={fuse.id} fuse={fuse} />
      ))}

      {/* North Main Exit Blast Door */}
      <ExitBlastDoor exitOpen={exitOpen} hazardPBR={hazardPBR} />

      {/* Alternate West Service Vent Escape Hatch */}
      <VentEscapeHatch open={ventEscapeOpen} />

      {/* Expanding 3D Red Sonar Waves */}
      {sonarWaves.map((wave) => (
        <SonarWaveRing key={wave.id} wave={wave} />
      ))}
    </group>
  );
}
