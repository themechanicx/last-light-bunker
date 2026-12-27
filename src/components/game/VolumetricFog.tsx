'use client';

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BUNKER_EXTENT, VOLUMETRIC_LIGHT_SPOTS } from '@/lib/bunkerLayout';

interface VolumetricFogProps {
  isHunting: boolean;
  exitOpen: boolean;
  blackoutActive?: boolean;
}

const SHAFT_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SHAFT_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vec3 viewDir = normalize(vViewPos);
    float edge = pow(abs(dot(vNormalView, viewDir)), 1.9);
    float vertical = smoothstep(0.0, 0.88, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
    float wave = 0.88 + 0.12 * sin(vUv.y * 12.0 - uTime * 1.3 + vUv.x * 6.2831);
    gl_FragColor = vec4(uColor, edge * vertical * uIntensity * wave);
  }
`;

const MIST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MIST_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0; float a = 0.5;
    for (int i = 0; i < 3; i++) { v += a * noise(p); p *= 2.05; a *= 0.5; }
    return v;
  }
  void main() {
    vec2 uv = vUv * 6.0;
    float mist = smoothstep(0.38, 0.88, fbm(uv + vec2(uTime * 0.03, -uTime * 0.02)) * 0.7 + fbm(uv * 1.35) * 0.3);
    float radial = 1.0 - smoothstep(0.38, 0.5, length(vUv - 0.5));
    gl_FragColor = vec4(uColor, mist * radial * uOpacity);
  }
`;

export function VolumetricFog({ isHunting, exitOpen, blackoutActive = false }: VolumetricFogProps) {
  const shaftMaterialsRef = useRef<THREE.ShaderMaterial[]>([]);
  const mistMatRef = useRef<THREE.ShaderMaterial | null>(null);

  const shaftMaterials = useMemo(
    () =>
      VOLUMETRIC_LIGHT_SPOTS.map(
        (spot) =>
          new THREE.ShaderMaterial({
            vertexShader: SHAFT_VERT,
            fragmentShader: SHAFT_FRAG,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            uniforms: {
              uColor: { value: new THREE.Color(spot.color) },
              uIntensity: { value: 0.1 },
              uTime: { value: 0 },
            },
          })
      ),
    []
  );
  shaftMaterialsRef.current = shaftMaterials;

  const mistMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MIST_VERT,
        fragmentShader: MIST_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color('#1e293b') },
          uTime: { value: 0 },
          uOpacity: { value: 0.12 },
        },
      }),
    []
  );
  mistMatRef.current = mistMat;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const huntPulse = 0.5 + 0.5 * Math.sin(t * 9.0);
    VOLUMETRIC_LIGHT_SPOTS.forEach((spot, i) => {
      const mat = shaftMaterialsRef.current[i];
      if (!mat) return;
      mat.uniforms.uTime.value = t;
      if (blackoutActive && i > 1) {
        mat.uniforms.uIntensity.value = 0.01;
      } else if (i === 1 && exitOpen) {
        mat.uniforms.uColor.value.set('#22c55e');
        mat.uniforms.uIntensity.value = 0.18;
      } else if (isHunting && spot.isHuntSensitive) {
        mat.uniforms.uColor.value.set('#ef4444');
        mat.uniforms.uIntensity.value = 0.06 + huntPulse * 0.2;
      } else {
        mat.uniforms.uColor.value.set(spot.color);
        mat.uniforms.uIntensity.value = spot.isHuntSensitive ? 0.11 : 0.075;
      }
    });
    if (mistMatRef.current) {
      mistMatRef.current.uniforms.uTime.value = t;
      mistMatRef.current.uniforms.uColor.value.set(isHunting ? '#3f1116' : '#1e293b');
      mistMatRef.current.uniforms.uOpacity.value = isHunting ? 0.18 : 0.12;
    }
  });

  return (
    <group>
      {VOLUMETRIC_LIGHT_SPOTS.map((spot, idx) => (
        <mesh key={`shaft-${idx}`} position={[spot.pos[0], 1.95, spot.pos[2]]} material={shaftMaterials[idx]}>
          <cylinderGeometry args={[0.3, spot.radius, 3.8, 16, 1, true]} />
        </mesh>
      ))}
      <mesh position={[0, 0.28, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mistMat}>
        <planeGeometry args={[BUNKER_EXTENT, BUNKER_EXTENT]} />
      </mesh>
    </group>
  );
}
