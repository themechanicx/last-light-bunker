'use client';

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { STEAM_VENT_SPOTS } from '@/lib/bunkerLayout';
import { createSoftParticleTexture } from '@/lib/pbrTextures';
import type { Vec3 } from '@/types/game';

interface BunkerParticlesProps {
  fusesInserted: number;
  generatorProgress: number;
  isHunting: boolean;
  monsterPosRef: React.MutableRefObject<Vec3>;
}

const DUST_COUNT = 480;
const SPARK_COUNT = 140;
const STEAM_COUNT = 96;
const EMBER_COUNT = 84;

export function BunkerParticles({
  fusesInserted,
  generatorProgress,
  isHunting,
  monsterPosRef,
}: BunkerParticlesProps) {
  const spriteTex = useMemo(() => createSoftParticleTexture(), []);

  const dustGeo = useMemo(() => {
    const pos = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < DUST_COUNT; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 86;
      pos[i * 3 + 1] = 0.35 + Math.random() * 3.5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 86;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return geo;
  }, []);

  const dustBase = useMemo(
    () => Float32Array.from((dustGeo.attributes.position as THREE.BufferAttribute).array),
    [dustGeo]
  );

  const sparkData = useMemo(() => {
    const pos = new Float32Array(SPARK_COUNT * 3);
    const angle = new Float32Array(SPARK_COUNT);
    const radius = new Float32Array(SPARK_COUNT);
    const height = new Float32Array(SPARK_COUNT);
    const speed = new Float32Array(SPARK_COUNT);
    for (let i = 0; i < SPARK_COUNT; i++) {
      angle[i] = Math.random() * Math.PI * 2;
      radius[i] = 1.0 + Math.random() * 1.5;
      height[i] = Math.random() * 3.5;
      speed[i] = 0.6 + Math.random() * 1.6;
      pos[i * 3] = Math.cos(angle[i]) * radius[i];
      pos[i * 3 + 1] = height[i];
      pos[i * 3 + 2] = Math.sin(angle[i]) * radius[i];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geo, angle, radius, height, speed };
  }, []);

  const steamData = useMemo(() => {
    const pos = new Float32Array(STEAM_COUNT * 3);
    const life = new Float32Array(STEAM_COUNT);
    const ventIdx = new Uint8Array(STEAM_COUNT);
    for (let i = 0; i < STEAM_COUNT; i++) {
      const vi = i % STEAM_VENT_SPOTS.length;
      ventIdx[i] = vi;
      life[i] = Math.random();
      const vent = STEAM_VENT_SPOTS[vi];
      pos[i * 3] = vent.pos[0];
      pos[i * 3 + 1] = vent.pos[1];
      pos[i * 3 + 2] = vent.pos[2];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geo, life, ventIdx };
  }, []);

  const emberData = useMemo(() => {
    const pos = new Float32Array(EMBER_COUNT * 3);
    const vel = new Float32Array(EMBER_COUNT * 3);
    const life = new Float32Array(EMBER_COUNT);
    for (let i = 0; i < EMBER_COUNT; i++) {
      life[i] = Math.random();
      pos[i * 3 + 1] = -25;
      vel[i * 3] = (Math.random() - 0.5) * 0.9;
      vel[i * 3 + 1] = 0.6 + Math.random() * 1.6;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 0.9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geo, vel, life };
  }, []);

  const dustMatRef = useRef<THREE.PointsMaterial>(null);
  const sparkMatRef = useRef<THREE.PointsMaterial>(null);
  const emberMatRef = useRef<THREE.PointsMaterial>(null);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    const dAttr = dustGeo.attributes.position as THREE.BufferAttribute;
    const dArr = dAttr.array as Float32Array;
    for (let i = 0; i < DUST_COUNT; i++) {
      const idx = i * 3;
      dArr[idx] = dustBase[idx] + Math.sin(t * 0.22 + i * 0.7) * 0.35;
      dArr[idx + 1] = dustBase[idx + 1] + Math.cos(t * 0.32 + i * 0.5) * 0.2;
      dArr[idx + 2] = dustBase[idx + 2] + Math.sin(t * 0.2 + i * 1.1) * 0.35;
    }
    dAttr.needsUpdate = true;

    const energyMul = 0.7 + fusesInserted * 0.55 + (generatorProgress / 5) * 1.8;
    const sAttr = sparkData.geo.attributes.position as THREE.BufferAttribute;
    const sArr = sAttr.array as Float32Array;
    for (let i = 0; i < SPARK_COUNT; i++) {
      sparkData.angle[i] += dt * sparkData.speed[i] * energyMul;
      sparkData.height[i] = (sparkData.height[i] + dt * 0.65 * energyMul) % 3.6;
      const r = sparkData.radius[i] + Math.sin(t * 3 + i) * 0.14;
      sArr[i * 3] = Math.cos(sparkData.angle[i]) * r;
      sArr[i * 3 + 1] = 0.25 + sparkData.height[i];
      sArr[i * 3 + 2] = Math.sin(sparkData.angle[i]) * r;
    }
    sAttr.needsUpdate = true;

    const stAttr = steamData.geo.attributes.position as THREE.BufferAttribute;
    const stArr = stAttr.array as Float32Array;
    for (let i = 0; i < STEAM_COUNT; i++) {
      steamData.life[i] += dt * 0.42;
      if (steamData.life[i] >= 1) steamData.life[i] = 0;
      const age = steamData.life[i];
      const vent = STEAM_VENT_SPOTS[steamData.ventIdx[i]];
      stArr[i * 3] = vent.pos[0] + vent.dir[0] * age * 1.9;
      stArr[i * 3 + 1] = vent.pos[1] + vent.dir[1] * age * 1.9;
      stArr[i * 3 + 2] = vent.pos[2] + vent.dir[2] * age * 1.9;
    }
    stAttr.needsUpdate = true;

    const eAttr = emberData.geo.attributes.position as THREE.BufferAttribute;
    const eArr = eAttr.array as Float32Array;
    const mp = monsterPosRef.current;
    for (let i = 0; i < EMBER_COUNT; i++) {
      emberData.life[i] += dt * (isHunting ? 1.15 : 0.6);
      if (emberData.life[i] >= 1) {
        emberData.life[i] = 0;
        if (isHunting) {
          eArr[i * 3] = mp[0] + (Math.random() - 0.5) * 2.1;
          eArr[i * 3 + 1] = 0.4 + Math.random() * 2.8;
          eArr[i * 3 + 2] = mp[2] + (Math.random() - 0.5) * 2.1;
        } else {
          eArr[i * 3 + 1] = -25;
        }
      } else if (isHunting) {
        eArr[i * 3] += emberData.vel[i * 3] * dt;
        eArr[i * 3 + 1] += emberData.vel[i * 3 + 1] * dt;
        eArr[i * 3 + 2] += emberData.vel[i * 3 + 2] * dt;
      }
    }
    eAttr.needsUpdate = true;

    if (dustMatRef.current) dustMatRef.current.color.set(isHunting ? '#fca5a5' : '#cbd5e1');
    if (sparkMatRef.current) {
      sparkMatRef.current.color.set(
        generatorProgress > 0 ? '#facc15' : fusesInserted >= 3 ? '#34d399' : '#38bdf8'
      );
    }
    if (emberMatRef.current) emberMatRef.current.opacity = isHunting ? 0.9 : 0.0;
  });

  return (
    <group>
      <points geometry={dustGeo}>
        <pointsMaterial
          ref={dustMatRef}
          map={spriteTex}
          color="#cbd5e1"
          size={0.05}
          transparent
          opacity={0.28}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
      <points geometry={sparkData.geo}>
        <pointsMaterial
          ref={sparkMatRef}
          map={spriteTex}
          color="#38bdf8"
          size={0.14}
          transparent
          opacity={0.68}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
      <points geometry={steamData.geo}>
        <pointsMaterial
          map={spriteTex}
          color="#94a3b8"
          size={0.58}
          transparent
          opacity={0.12}
          depthWrite={false}
        />
      </points>
      <points geometry={emberData.geo}>
        <pointsMaterial
          ref={emberMatRef}
          map={spriteTex}
          color="#ef4444"
          size={0.2}
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}
