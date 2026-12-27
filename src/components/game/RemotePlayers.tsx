'use client';

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { PlayerState } from '@/types/game';

interface RemotePlayersProps {
  players: PlayerState[];
}

function OperativeAvatar({ player }: { player: PlayerState }) {
  const groupRef = useRef<THREE.Group>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    if (groupRef.current) {
      groupRef.current.position.x += (player.position[0] - groupRef.current.position.x) * Math.min(1, dt * 14);
      groupRef.current.position.z += (player.position[2] - groupRef.current.position.z) * Math.min(1, dt * 14);
      groupRef.current.rotation.y = player.rotationY;
    }

    const freq = player.pose === 'sprint' ? 12 : player.pose === 'walk' ? 7 : 0;
    if (leftLegRef.current && rightLegRef.current) {
      const swing = freq > 0 ? Math.sin(t * freq) * 0.45 : 0;
      leftLegRef.current.rotation.x = swing;
      rightLegRef.current.rotation.x = -swing;
    }

    if (ring1Ref.current) {
      ring1Ref.current.rotation.y = t * 2.1;
      ring1Ref.current.rotation.x = Math.sin(t * 1.4) * 0.35;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y = -t * 1.7;
      ring2Ref.current.rotation.z = Math.cos(t * 1.2) * 0.4;
    }
  });

  if (player.status === 'escaped' || player.status === 'dead') {
    return null;
  }

  const isDowned = player.status === 'downed';
  const isCrouch = player.pose === 'crouch' || isDowned;
  const bodyY = isCrouch ? 0.68 : 0.96;
  const headY = isCrouch ? 1.15 : 1.56;
  const isLoud = player.dbLevel >= 75;

  return (
    <group ref={groupRef} position={[player.position[0], 0, player.position[2]]}>
      {/* Torso */}
      <mesh castShadow receiveShadow position={[0, bodyY, 0]}>
        <capsuleGeometry args={[0.25, isCrouch ? 0.34 : 0.56, 6, 12]} />
        <meshStandardMaterial
          color={isDowned ? '#7f1d1d' : '#1e293b'}
          metalness={0.55}
          roughness={0.42}
        />
      </mesh>

      {/* Helmet */}
      <mesh castShadow position={[0, headY, 0]}>
        <sphereGeometry args={[0.21, 14, 14]} />
        <meshPhysicalMaterial
          color={isDowned ? '#450a0a' : '#334155'}
          metalness={0.75}
          roughness={0.25}
          clearcoat={0.85}
        />
      </mesh>

      {/* Glowing Visor Strip */}
      <mesh position={[0, headY + 0.02, -0.17]}>
        <boxGeometry args={[0.26, 0.075, 0.08]} />
        <meshStandardMaterial
          color={isDowned ? '#ef4444' : isLoud ? '#facc15' : '#22d3ee'}
          emissive={isDowned ? '#ef4444' : isLoud ? '#facc15' : '#06b6d4'}
          emissiveIntensity={2.4}
        />
      </mesh>

      {/* Legs */}
      <mesh ref={leftLegRef} castShadow position={[-0.12, isCrouch ? 0.28 : 0.38, 0]}>
        <boxGeometry args={[0.14, isCrouch ? 0.44 : 0.68, 0.16]} />
        <meshStandardMaterial color="#0f172a" roughness={0.65} metalness={0.35} />
      </mesh>
      <mesh ref={rightLegRef} castShadow position={[0.12, isCrouch ? 0.28 : 0.38, 0]}>
        <boxGeometry args={[0.14, isCrouch ? 0.44 : 0.68, 0.16]} />
        <meshStandardMaterial color="#0f172a" roughness={0.65} metalness={0.35} />
      </mesh>

      {/* Synced Volumetric Flashlight Beam */}
      {player.flashlightOn && !isDowned && (
        <group position={[0.18, headY - 0.12, -0.25]}>
          <pointLight color="#e0f2fe" intensity={5.5} distance={9} decay={2} />
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -2.1]}>
            <coneGeometry args={[0.95, 4.2, 14, 1, true]} />
            <meshBasicMaterial
              color="#bae6fd"
              transparent
              opacity={0.08}
              depthWrite={false}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </group>
      )}

      {/* Stasis Containment Rings when Downed */}
      {isDowned && (
        <group position={[0, 0.9, 0]}>
          <mesh ref={ring1Ref}>
            <torusGeometry args={[0.92, 0.03, 10, 32]} />
            <meshStandardMaterial
              color="#ef4444"
              emissive="#ef4444"
              emissiveIntensity={3.0}
            />
          </mesh>
          <mesh ref={ring2Ref}>
            <torusGeometry args={[1.08, 0.02, 10, 32]} />
            <meshStandardMaterial
              color="#f97316"
              emissive="#f97316"
              emissiveIntensity={2.5}
            />
          </mesh>
          <pointLight color="#ef4444" intensity={8} distance={6} decay={2} />
        </group>
      )}

      {/* Diegetic Floating Callsign + Voice Indicator */}
      <Html position={[0, headY + 0.55, 0]} center distanceFactor={10} zIndexRange={[10, 0]}>
        <div className="pointer-events-none select-none flex flex-col items-center gap-1 whitespace-nowrap">
          {isDowned ? (
            <div className="px-2 py-0.5 rounded border border-red-500/80 bg-red-950/90 text-red-200 font-mono text-[10px] font-bold tracking-wider animate-pulse">
              STASIS {Math.ceil(player.stasisRemaining)}s · HOLD [E] TO REVIVE
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-zinc-950/75 border border-cyan-400/40 backdrop-blur-sm">
              <span
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  isLoud
                    ? 'bg-red-500 animate-ping'
                    : player.isSpeaking
                    ? 'bg-emerald-400 animate-pulse'
                    : 'bg-zinc-500'
                }`}
              />
              <span className="font-mono text-[10px] text-zinc-100 tracking-wider">
                {player.name}
              </span>
              {player.isSpeaking && (
                <span className="flex items-end gap-[2px] h-2.5">
                  <span className={`w-[2px] h-1.5 ${isLoud ? 'bg-red-400' : 'bg-emerald-400'}`} />
                  <span className={`w-[2px] h-2.5 ${isLoud ? 'bg-red-400' : 'bg-emerald-400'}`} />
                  <span className={`w-[2px] h-1 ${isLoud ? 'bg-red-400' : 'bg-emerald-400'}`} />
                </span>
              )}
            </div>
          )}
        </div>
      </Html>
    </group>
  );
}

export function RemotePlayers({ players }: RemotePlayersProps) {
  return (
    <group>
      {players.map((p) => (
        <OperativeAvatar key={p.id} player={p} />
      ))}
    </group>
  );
}
