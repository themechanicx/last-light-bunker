'use client';

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Bloom,
  BrightnessContrast,
  ChromaticAberration,
  EffectComposer,
  HueSaturation,
  Noise,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import {
  BlendFunction,
  BloomEffect,
  ChromaticAberrationEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import * as THREE from 'three';

interface PostProcessingFXProps {
  monsterDistRef: React.MutableRefObject<number>;
  isHuntingRef: React.MutableRefObject<boolean>;
  oxygenRef: React.MutableRefObject<number>;
}

/**
 * Stable zero-churn PostProcessing stack updated imperatively inside useFrame.
 * Prevents EffectComposer re-mounts or React state stalls.
 */
export function PostProcessingFX({
  monsterDistRef,
  isHuntingRef,
  oxygenRef,
}: PostProcessingFXProps) {
  const bloomRef = useRef<BloomEffect | null>(null);
  const chromaticRef = useRef<ChromaticAberrationEffect | null>(null);
  const vignetteRef = useRef<VignetteEffect | null>(null);
  const initialOffset = useMemo(() => new THREE.Vector2(0.0005, 0.0003), []);

  useFrame(() => {
    const dist = monsterDistRef.current;
    const hunting = isHuntingRef.current;
    const oxy = oxygenRef.current;

    const threat = Math.max(0, Math.min(1, (9 - dist) / 7));
    const oxyStress = oxy < 35 ? (35 - oxy) / 35 : 0;

    if (chromaticRef.current) {
      const amt = (hunting ? 0.0042 : 0.0004) + threat * 0.0055;
      chromaticRef.current.offset.set(amt, amt * 0.6);
    }
    if (vignetteRef.current) {
      vignetteRef.current.darkness = Math.min(0.92, 0.48 + threat * 0.28 + oxyStress * 0.16);
    }
    if (bloomRef.current) {
      bloomRef.current.intensity = hunting ? 1.15 : 0.85;
    }
  });

  return (
    <EffectComposer multisampling={0}>
      <Bloom
        ref={bloomRef}
        mipmapBlur
        luminanceThreshold={0.8}
        intensity={0.85}
        radius={0.6}
      />
      <HueSaturation hue={-0.02} saturation={0.08} />
      <BrightnessContrast brightness={0.01} contrast={0.14} />
      <ChromaticAberration
        ref={chromaticRef}
        offset={initialOffset}
        radialModulation={false}
        modulationOffset={0.15}
      />
      <Noise opacity={0.032} blendFunction={BlendFunction.OVERLAY} />
      <Vignette ref={vignetteRef} eskil={false} offset={0.3} darkness={0.48} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
