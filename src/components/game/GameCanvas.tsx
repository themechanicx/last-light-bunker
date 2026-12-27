'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import type {
  ActiveDecoy,
  BulkheadDoorState,
  EmpBlastEvent,
  FuseItem,
  GameMode,
  HazardVentState,
  KeycardColor,
  MatchSummary,
  MatchWorldState,
  MonsterAIState,
  MonsterSyncState,
  PlayerPose,
  PlayerState,
  SonarWaveEvent,
  Vec3,
} from '@/types/game';
import {
  createInitialBulkheadDoors,
  createInitialKeyItems,
  createInitialSupplies,
  createInitialTerminals,
  distance2D,
  EXTRACT_Z_THRESHOLD,
  findNearestHidingSpot,
  GLASS_PATCHES,
  hasLineOfSight,
  HAZARD_VENTS,
  INTERACTIVE_LOCKERS,
  REACTOR_INTERACT_DIST,
  REACTOR_POS,
  resolveCircleCollision,
  SPAWN_POSITIONS,
  VENT_EXTRACT_X_THRESHOLD,
  VENT_HATCH_POS,
} from '@/lib/bunkerLayout';
import { BunkerMap } from './BunkerMap';
import { VolumetricFog } from './VolumetricFog';
import { BunkerParticles } from './BunkerParticles';
import { MonsterAI } from './MonsterAI';
import { RemotePlayers } from './RemotePlayers';
import { PostProcessingFX } from './PostProcessingFX';
import { HUD, type HudSnapshot } from './HUD';
import { TouchControls, type TouchInputState } from './TouchControls';
import type { MicTelemetry } from '@/hooks/useMicDetector';

interface GameCanvasProps {
  mode: GameMode;
  isHostOrSolo: boolean;
  localId: string;
  localName: string;
  roomCode?: string;
  initialFuses: FuseItem[];
  spawnPosition: Vec3;
  micTelemetry: MicTelemetry;
  currentDbRef: React.MutableRefObject<number>;
  isSpeakingRef: React.MutableRefObject<boolean>;
  peakDbRef: React.MutableRefObject<number>;
  noiseSpikeCountRef: React.MutableRefObject<number>;
  coughingRef: React.MutableRefObject<boolean>;
  externalNoiseEvent: { event: SonarWaveEvent; senderName: string } | null;
  remoteWorldRef: React.MutableRefObject<MatchWorldState | null>;
  remotePlayersRef: React.MutableRefObject<Record<string, PlayerState>>;
  onSendPlayerUpdate: (player: PlayerState) => void;
  onBroadcastWorld: (world: MatchWorldState, players: Record<string, PlayerState>) => void;
  onEmitNoise: (event: SonarWaveEvent) => void;
  onMatchEnd: (summary: MatchSummary) => void;
  onAbort: () => void;
  updateSpatialAudio: (
    listenerPos: Vec3,
    forward: Vec3,
    up: Vec3,
    remotePlayers: Record<string, PlayerState>,
    hasWallOcclusion: (from: Vec3, to: Vec3) => boolean
  ) => void;
  audio: {
    startAmbience: () => void;
    stopAmbience: () => void;
    updateProximity: (monsterDist: number, isHunting: boolean, oxygenPct: number) => void;
    playHuntHornSting: () => void;
    playMonsterFootstep: (distance: number, pan?: number) => void;
    playPlayerFootstep: (pose: PlayerPose) => void;
    playSonarPing: (distance?: number) => void;
    playDecoyThrow: () => void;
    playDecoyBeep: (distance?: number) => void;
    playEmpBlast: () => void;
    playBulkheadSlam: () => void;
    playTitanDoorBang: (distance?: number, pan?: number) => void;
    playGlassCrunch: () => void;
    playLockerToggle: () => void;
    playTerminalHackTick: (progress01: number) => void;
    playTerminalUnlocked: () => void;
    playSupplyPickup: (kind: 'oxygen' | 'battery' | 'decoy') => void;
    playBlackoutPowerDown: () => void;
    playRadarBlip: (distance?: number) => void;
    playFusePickup: () => void;
    playFuseInsert: () => void;
    playGeneratorHum: (progress01: number) => void;
    playBlastDoorOpen: () => void;
    playRadioStaticBurst: () => void;
    playFlashlightClick: () => void;
    playCoughFallback: () => void;
    playScreamJumpscare: () => void;
  };
}

interface SceneInnerProps {
  mode: GameMode;
  isHostOrSolo: boolean;
  isMobile: boolean;
  localId: string;
  localName: string;
  roomCode?: string;
  spawnPosition: Vec3;
  currentDbRef: React.MutableRefObject<number>;
  isSpeakingRef: React.MutableRefObject<boolean>;
  peakDbRef: React.MutableRefObject<number>;
  noiseSpikeCountRef: React.MutableRefObject<number>;
  coughingRef: React.MutableRefObject<boolean>;
  remoteWorldRef: React.MutableRefObject<MatchWorldState | null>;
  remotePlayersRef: React.MutableRefObject<Record<string, PlayerState>>;
  onSendPlayerUpdate: (player: PlayerState) => void;
  onBroadcastWorld: (world: MatchWorldState, players: Record<string, PlayerState>) => void;
  onEmitNoise: (event: SonarWaveEvent) => void;
  onMatchEnd: (summary: MatchSummary) => void;
  updateSpatialAudio: GameCanvasProps['updateSpatialAudio'];
  audio: GameCanvasProps['audio'];
  touchInputRef: React.MutableRefObject<TouchInputState>;
  actionRef: React.MutableRefObject<{
    toggleLight: () => void;
    toggleNightVision: () => void;
    toggleCrouch: () => void;
    throwDecoy: () => void;
    fireEmp: () => void;
  }>;
  onHudFrameRef: React.MutableRefObject<(snap: HudSnapshot) => void>;
  triggerLocalSonar: (origin: Vec3, db: number, playerId: string) => void;
  sonarWaves: SonarWaveEvent[];
  activeDecoys: ActiveDecoy[];
  setActiveDecoys: React.Dispatch<React.SetStateAction<ActiveDecoy[]>>;
  empBlasts: EmpBlastEvent[];
  setEmpBlasts: React.Dispatch<React.SetStateAction<EmpBlastEvent[]>>;
  worldState: MatchWorldState;
  setWorldState: React.Dispatch<React.SetStateAction<MatchWorldState>>;
  teammatesList: PlayerState[];
  setTeammatesList: React.Dispatch<React.SetStateAction<PlayerState[]>>;
  localPosRef: React.MutableRefObject<Vec3>;
}

const SceneInner = React.memo(function SceneInner({
  mode,
  isHostOrSolo,
  isMobile,
  localId,
  localName,
  roomCode,
  spawnPosition,
  currentDbRef,
  isSpeakingRef,
  peakDbRef,
  noiseSpikeCountRef,
  coughingRef,
  remoteWorldRef,
  remotePlayersRef,
  onSendPlayerUpdate,
  onBroadcastWorld,
  onEmitNoise,
  onMatchEnd,
  updateSpatialAudio,
  audio,
  touchInputRef,
  actionRef,
  onHudFrameRef,
  triggerLocalSonar,
  sonarWaves,
  activeDecoys,
  setActiveDecoys,
  empBlasts,
  setEmpBlasts,
  worldState,
  setWorldState,
  teammatesList,
  setTeammatesList,
  localPosRef,
}: SceneInnerProps) {
  const { camera, scene, gl } = useThree();
  const flashLightRef = useRef<THREE.SpotLight>(null);
  const flashTargetRef = useRef<THREE.Object3D>(new THREE.Object3D());
  const keysRef = useRef<Set<string>>(new Set());
  const fogRef = useRef<THREE.FogExp2>(null);
  const endedRef = useRef(false);

  const yawRef = useRef(0);
  const pitchRef = useRef(0);
  const dragActiveRef = useRef(false);
  const lastMouseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const crouchToggleRef = useRef(false);

  const monsterDistRef = useRef(36);
  const isHuntingRef = useRef(false);
  const oxygenRef = useRef(100);
  const staminaRef = useRef(100);
  const batteryRef = useRef(100);
  const flashlightOnRef = useRef(true);
  const nightVisionRef = useRef(false);
  const decoyCountRef = useRef(2);
  const empCountRef = useRef(1);
  const strikesLeftRef = useRef(3);
  const keysOwnedRef = useRef<KeycardColor[]>([]);
  const inLockerRef = useRef<{ id: string; label: string; exitPos: Vec3 } | null>(null);
  const useLatchRef = useRef(false);

  const worldRef = useRef<MatchWorldState>(worldState);
  worldRef.current = worldState;

  const activeDecoysRef = useRef<ActiveDecoy[]>(activeDecoys);
  activeDecoysRef.current = activeDecoys;

  const bulkheadDoorsRef = useRef<BulkheadDoorState[]>(worldState.bulkheadDoors);
  bulkheadDoorsRef.current = worldState.bulkheadDoors;

  const hidingSpotCountsRef = useRef<Record<string, number>>({});
  const pendingNoiseRef = useRef<SonarWaveEvent | null>(null);
  const monsterPosRef = useRef<Vec3>([0, 0, -14]);
  const empStunTriggerRef = useRef(0);
  const monsterStateRef = useRef<MonsterSyncState>({
    position: [0, 0, -14],
    rotationY: 0,
    state: 'PATROL',
    targetPosition: [0, 0, -16],
    memoryWarning: null,
    speed: 3.0,
    stepCount: 0,
    stunRemaining: 0,
    slammingDoorId: null,
  });

  const localPlayerRef = useRef<PlayerState>({
    id: localId,
    name: localName,
    position: [...spawnPosition] as Vec3,
    rotationY: 0,
    pitch: 0,
    flashlightOn: true,
    pose: 'idle',
    status: 'alive',
    stasisRemaining: 25,
    carriedFuses: 0,
    dbLevel: 32,
    isSpeaking: false,
    peakDb: 32,
    fusesDelivered: 0,
    revives: 0,
    noiseSpikes: 0,
  });

  const camHeightRef = useRef(1.65);
  const bobPhaseRef = useRef(0);
  const lastStepSignRef = useRef(1);
  const lastSyncAtRef = useRef(0);
  const lastHudAtRef = useRef(0);
  const lastGenAudioRef = useRef(0);
  const lastHackTickRef = useRef(0);
  const lastGlassRef = useRef(0);
  const lastRadarBlipRef = useRef(0);
  const lastDecoyBeepRef = useRef(0);
  const lastBlackoutAtRef = useRef(Date.now());
  const lastSprintNoiseRef = useRef(0);
  const lastCoughSoundRef = useRef(0);
  const reviveHoldRef = useRef(0);
  const toastRef = useRef<{ text: string | null; until: number }>({ text: null, until: 0 });
  const hideSpotDwellRef = useRef<{ spotId: string | null; timer: number; recorded: boolean }>({
    spotId: null,
    timer: 0,
    recorded: false,
  });
  const startTimeRef = useRef(Date.now());
  const escapeCountdownRef = useRef<number | null>(null);

  const forwardVec = useMemo(() => new THREE.Vector3(), []);
  const rightVec = useMemo(() => new THREE.Vector3(), []);
  const upVec = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const fogColor = useMemo(() => new THREE.Color('#070b10'), []);
  const huntFogColor = useMemo(() => new THREE.Color('#1c0608'), []);
  const blackoutFogColor = useMemo(() => new THREE.Color('#020305'), []);
  const nvFogColor = useMemo(() => new THREE.Color('#052010'), []);

  const showToast = useCallback((text: string, ms = 2600) => {
    toastRef.current = { text, until: Date.now() + ms };
  }, []);

  // Expose gadget & toggle actions
  useEffect(() => {
    actionRef.current = {
      toggleLight: () => {
        if (batteryRef.current > 2 && localPlayerRef.current.status === 'alive') {
          flashlightOnRef.current = !flashlightOnRef.current;
          audio.playFlashlightClick();
        }
      },
      toggleNightVision: () => {
        if (batteryRef.current > 4 && localPlayerRef.current.status === 'alive') {
          nightVisionRef.current = !nightVisionRef.current;
          audio.playFlashlightClick();
          showToast(nightVisionRef.current ? 'NIGHT VISION ENGAGED' : 'NIGHT VISION OFF', 1400);
        }
      },
      toggleCrouch: () => {
        crouchToggleRef.current = !crouchToggleRef.current;
      },
      throwDecoy: () => {
        if (decoyCountRef.current <= 0 || localPlayerRef.current.status !== 'alive') return;
        decoyCountRef.current -= 1;
        audio.playDecoyThrow();
        camera.getWorldDirection(forwardVec);
        forwardVec.y = 0;
        if (forwardVec.lengthSq() > 0.001) forwardVec.normalize();
        const tx = localPlayerRef.current.position[0] + forwardVec.x * 5.2;
        const tz = localPlayerRef.current.position[2] + forwardVec.z * 5.2;
        const [rx, rz] = resolveCircleCollision(tx, tz, 0.35, worldRef.current.exitOpen, bulkheadDoorsRef.current);
        const now = Date.now();
        const d: ActiveDecoy = {
          id: `dec-${now}`,
          position: [rx, 0, rz],
          createdAt: now,
          expiresAt: now + 5600,
        };
        setActiveDecoys((prev) => [...prev, d]);
        triggerLocalSonar([rx, 0, rz], 95, localId);
        showToast('SONIC DECOY DEPLOYED!');
      },
      fireEmp: () => {
        if (empCountRef.current <= 0 || localPlayerRef.current.status !== 'alive') return;
        empCountRef.current -= 1;
        audio.playEmpBlast();
        const origin: Vec3 = [...localPlayerRef.current.position] as Vec3;
        setEmpBlasts((prev) => [...prev, { id: `emp-${Date.now()}`, origin, createdAt: Date.now() }]);
        if (distance2D(origin, monsterPosRef.current) <= 12.0) {
          empStunTriggerRef.current += 1;
          showToast('TITAN STUNNED FOR 4.6s!');
        } else {
          showToast('EMP DISCHARGED (NO TARGET IN 12m)');
        }
      },
    };
  }, [actionRef, audio, camera, forwardVec, localId, setActiveDecoys, setEmpBlasts, showToast, triggerLocalSonar]);

  useEffect(() => {
    const target = flashTargetRef.current;
    scene.add(target);
    camera.rotation.order = 'YXZ';
    camera.position.set(spawnPosition[0], 1.65, spawnPosition[2]);
    return () => {
      scene.remove(target);
    };
  }, [camera, scene, spawnPosition]);

  // Mouse drag-to-look + optional PointerLock
  useEffect(() => {
    const dom = gl.domElement;
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 0 || e.button === 2) {
        dragActiveRef.current = true;
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
      }
    };
    const onMouseUp = () => { dragActiveRef.current = false; };
    const onMouseMove = (e: MouseEvent) => {
      const sens = 0.0032;
      if (document.pointerLockElement === dom) {
        yawRef.current -= e.movementX * sens;
        pitchRef.current = Math.max(-1.15, Math.min(1.15, pitchRef.current - e.movementY * sens));
      } else if (dragActiveRef.current) {
        const dx = e.clientX - lastMouseRef.current.x;
        const dy = e.clientY - lastMouseRef.current.y;
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
        yawRef.current -= dx * sens * 1.4;
        pitchRef.current = Math.max(-1.15, Math.min(1.15, pitchRef.current - dy * sens * 1.4));
      }
    };
    const onDoubleClick = () => {
      try {
        const res = dom.requestPointerLock?.() as unknown as Promise<void> | undefined;
        res?.catch?.(() => {});
      } catch {
        // ignore
      }
    };
    dom.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    dom.addEventListener('dblclick', onDoubleClick);
    return () => {
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      dom.removeEventListener('dblclick', onDoubleClick);
    };
  }, [gl]);

  useEffect(() => {
    const onNoiseEvt = (e: Event) => {
      const ce = e as CustomEvent<SonarWaveEvent>;
      pendingNoiseRef.current = ce.detail;
      showToast(`SONAR SPIKE (${ce.detail.db} dB)`, 2200);
    };
    window.addEventListener('lastlight-noise-event', onNoiseEvt);
    return () => window.removeEventListener('lastlight-noise-event', onNoiseEvt);
  }, [showToast]);

  // Universal Keyboard Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      keysRef.current.add(e.code);
      if ((e.code === 'KeyF' || e.code === 'KeyT') && !e.repeat) actionRef.current.toggleLight();
      if (e.code === 'KeyN' && !e.repeat) actionRef.current.toggleNightVision();
      if (e.code === 'KeyC' && !e.repeat) crouchToggleRef.current = !crouchToggleRef.current;
      if ((e.code === 'KeyG' || e.code === 'Digit1') && !e.repeat) actionRef.current.throwDecoy();
      if ((e.code === 'KeyX' || e.code === 'Digit2') && !e.repeat) actionRef.current.fireEmp();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
        useLatchRef.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [actionRef]);

  const finishMatch = useCallback(
    (outcome: 'escaped' | 'silenced') => {
      if (endedRef.current) return;
      endedRef.current = true;
      audio.stopAmbience();
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock?.();
        } catch {
          // ignore
        }
      }
      const survivalTime = Math.max(1, (Date.now() - startTimeRef.current) / 1000);
      const allPlayers: PlayerState[] = [
        localPlayerRef.current,
        ...Object.values(remotePlayersRef.current),
      ];
      let loudest = allPlayers[0];
      let mvp = allPlayers[0];
      for (const p of allPlayers) {
        if (p.peakDb > loudest.peakDb) loudest = p;
        const pScore = p.fusesDelivered * 3 + p.revives * 2 + (p.status === 'escaped' ? 2 : 0);
        const mScore = mvp.fusesDelivered * 3 + mvp.revives * 2 + (mvp.status === 'escaped' ? 2 : 0);
        if (pScore > mScore) mvp = p;
      }
      onMatchEnd({
        outcome,
        survivalTime,
        fusesInstalled: worldRef.current.fusesInserted,
        mode,
        peakDb: Math.max(...allPlayers.map((p) => p.peakDb), peakDbRef.current),
        players: allPlayers.map((p) => ({
          id: p.id,
          name: p.name,
          status: p.status,
          peakDb: p.peakDb,
          fusesDelivered: p.fusesDelivered,
          revives: p.revives,
          noiseSpikes: p.noiseSpikes,
        })),
        mvpName: mvp.name,
        loudestName: loudest.name,
        loudestDb: loudest.peakDb,
        roomCode,
      });
    },
    [audio, mode, onMatchEnd, peakDbRef, remotePlayersRef, roomCode]
  );

  const handleMonsterCatch = useCallback(
    (targetId: string) => {
      if (mode === 'solo') {
        audio.playScreamJumpscare();
        strikesLeftRef.current -= 1;
        if (strikesLeftRef.current <= 0) {
          finishMatch('silenced');
          return;
        }
        // Granny-style Strike wake-up in South Insertion Bay!
        inLockerRef.current = null;
        localPlayerRef.current.position = [...SPAWN_POSITIONS[0]] as Vec3;
        oxygenRef.current = Math.max(50, oxygenRef.current);
        staminaRef.current = 100;
        showToast(`CAUGHT! ${strikesLeftRef.current} ATTEMPT${strikesLeftRef.current > 1 ? 'S' : ''} LEFT`, 3800);
        return;
      }
      if (targetId === localId) {
        inLockerRef.current = null;
        localPlayerRef.current.status = 'downed';
        localPlayerRef.current.stasisRemaining = 25;
        audio.playScreamJumpscare();
        audio.playRadioStaticBurst();
      } else {
        const rp = remotePlayersRef.current[targetId];
        if (rp) {
          rp.status = 'downed';
          rp.stasisRemaining = 25;
          audio.playRadioStaticBurst();
        }
      }
    },
    [audio, finishMatch, localId, mode, remotePlayersRef, showToast]
  );

  const handleDamageDoor = useCallback((doorId: string, dmg: number) => {
    setWorldState((prev) => ({
      ...prev,
      bulkheadDoors: prev.bulkheadDoors.map((d) => {
        if (d.id !== doorId) return d;
        const nextHp = Math.max(0, d.health - dmg);
        if (nextHp <= 0) {
          return { ...d, locked: false, lockRemaining: 0, health: 100, cooldown: 10 };
        }
        return { ...d, health: nextHp };
      }),
    }));
  }, [setWorldState]);

  useFrame((state, rawDelta) => {
    if (endedRef.current) return;
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const nowMs = Date.now();
    const keys = keysRef.current;
    const touch = touchInputRef.current;

    if (!isHostOrSolo && remoteWorldRef.current) {
      const rw = remoteWorldRef.current;
      worldRef.current = rw;
      monsterStateRef.current = rw.monster;
      setWorldState(rw);
    }

    const lp = localPlayerRef.current;

    // Camera Turning
    const turnSpeed = 2.15;
    if (keys.has('ArrowLeft') || keys.has('KeyQ') || keys.has('KeyU')) yawRef.current += turnSpeed * dt;
    if (keys.has('ArrowRight') || keys.has('KeyR') || keys.has('KeyO')) yawRef.current -= turnSpeed * dt;
    if (keys.has('PageUp')) pitchRef.current = Math.min(1.15, pitchRef.current + 1.4 * dt);
    if (keys.has('PageDown')) pitchRef.current = Math.max(-1.15, pitchRef.current - 1.4 * dt);
    if (touch.lookDeltaX !== 0 || touch.lookDeltaY !== 0) {
      yawRef.current -= touch.lookDeltaX * 0.0055;
      pitchRef.current = Math.max(-1.15, Math.min(1.15, pitchRef.current - touch.lookDeltaY * 0.005));
      touch.lookDeltaX = 0;
      touch.lookDeltaY = 0;
    }

    camera.rotation.order = 'YXZ';
    camera.rotation.y = yawRef.current;
    camera.rotation.x = pitchRef.current;
    camera.rotation.z = 0;

    // Cough / Sonar Noise
    const isCoughing = coughingRef.current || keys.has('KeyH') || touch.holdCough;
    if (isCoughing && nowMs - lastCoughSoundRef.current > 850) {
      lastCoughSoundRef.current = nowMs;
      audio.playCoughFallback();
      if (keys.has('KeyH') || touch.holdCough) {
        triggerLocalSonar(lp.position, 85, localId);
        onEmitNoise({ id: `cough-${nowMs}`, origin: [...lp.position] as Vec3, db: 85, createdAt: nowMs, playerId: localId });
      }
    }

    // Active Decoy beeping & expiry
    if (activeDecoysRef.current.length > 0 && nowMs - lastDecoyBeepRef.current > 850) {
      lastDecoyBeepRef.current = nowMs;
      const d = activeDecoysRef.current[activeDecoysRef.current.length - 1];
      audio.playDecoyBeep(distance2D(lp.position, d.position));
      triggerLocalSonar(d.position, 92, 'decoy');
    }

    // Movement (frozen when inside a closed Locker!)
    const isCrouch = crouchToggleRef.current || keys.has('ControlLeft') || keys.has('ControlRight');
    let wantSprint =
      (keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.sprint) &&
      !isCrouch &&
      staminaRef.current > 5;

    let moveFwd = 0;
    let moveStrafe = 0;
    if (lp.status === 'alive' && !inLockerRef.current) {
      if (keys.has('KeyW') || keys.has('KeyI') || keys.has('ArrowUp')) moveFwd += 1;
      if (keys.has('KeyS') || keys.has('KeyK') || keys.has('ArrowDown')) moveFwd -= 1;
      if (keys.has('KeyD') || keys.has('KeyL')) moveStrafe += 1;
      if (keys.has('KeyA') || keys.has('KeyJ')) moveStrafe -= 1;
      moveFwd += touch.moveY;
      moveStrafe += touch.moveX;
    }

    const mag = Math.hypot(moveFwd, moveStrafe);
    const moving = mag > 0.08 && !inLockerRef.current;
    if (!moving) wantSprint = false;

    // Stamina drain/recover + smooth FOV sprint kick
    if (wantSprint && moving) {
      staminaRef.current = Math.max(0, staminaRef.current - dt * 22);
    } else {
      staminaRef.current = Math.min(100, staminaRef.current + dt * 15);
    }
    const cam = camera as THREE.PerspectiveCamera;
    const targetFov = wantSprint && moving ? 84 : isCrouch ? 72 : 76;
    if (Math.abs(cam.fov - targetFov) > 0.1) {
      cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 8);
      cam.updateProjectionMatrix();
    }

    const speed = isCrouch ? 2.45 : wantSprint ? 7.0 : 4.55;
    if (moving && lp.status === 'alive') {
      camera.getWorldDirection(forwardVec);
      forwardVec.y = 0;
      if (forwardVec.lengthSq() > 0.0001) forwardVec.normalize();
      rightVec.crossVectors(forwardVec, upVec).normalize();

      const nf = moveFwd / Math.max(1, mag);
      const ns = moveStrafe / Math.max(1, mag);
      const nx = lp.position[0] + (forwardVec.x * nf + rightVec.x * ns) * speed * dt;
      const nz = lp.position[2] + (forwardVec.z * nf + rightVec.z * ns) * speed * dt;
      const [cx, cz] = resolveCircleCollision(nx, nz, 0.42, worldRef.current.exitOpen, bulkheadDoorsRef.current);
      lp.position[0] = cx;
      lp.position[2] = cz;
    }
    localPosRef.current = [lp.position[0], lp.position[1], lp.position[2]];

    const pose: PlayerPose = isCrouch ? 'crouch' : moving && wantSprint ? 'sprint' : moving ? 'walk' : 'idle';
    lp.pose = pose;

    // Broken Glass Floor Trap check (loud crunch unless crouched!)
    if (moving && !isCrouch && nowMs - lastGlassRef.current > 1200) {
      const onGlass = GLASS_PATCHES.find(
        (g) => Math.hypot(lp.position[0] - g.position[0], lp.position[2] - g.position[2]) < g.radius
      );
      if (onGlass) {
        lastGlassRef.current = nowMs;
        audio.playGlassCrunch();
        triggerLocalSonar(lp.position, 82, localId);
        showToast('BROKEN GLASS! (CROUCH [C] TO SNEAK)');
      }
    }

    // Periodic Steam Hazard Vents (active 3s every 6s)
    const ventActivePhase = Math.floor(t / 3) % 2 === 0;
    if (ventActivePhase && !inLockerRef.current) {
      const inVent = HAZARD_VENTS.find((v) => distance2D(lp.position, v.position) < 1.85);
      if (inVent) {
        oxygenRef.current = Math.max(0, oxygenRef.current - dt * 12);
      }
    }

    // Sprint noise alert
    if (pose === 'sprint' && lp.status === 'alive' && nowMs - lastSprintNoiseRef.current > 1100) {
      lastSprintNoiseRef.current = nowMs;
      if (distance2D(lp.position, monsterPosRef.current) < 17) {
        pendingNoiseRef.current = { id: `sprint-${nowMs}`, origin: [...lp.position] as Vec3, db: 70, createdAt: nowMs, playerId: localId };
      }
    }

    // Hiding spot memory tracker
    const hideSpot = isCrouch ? findNearestHidingSpot(lp.position[0], lp.position[2], 2.6) : null;
    if (hideSpot) {
      if (hideSpotDwellRef.current.spotId !== hideSpot.id) {
        hideSpotDwellRef.current = { spotId: hideSpot.id, timer: 0, recorded: false };
      } else {
        hideSpotDwellRef.current.timer += dt;
        if (hideSpotDwellRef.current.timer >= 2.0 && !hideSpotDwellRef.current.recorded) {
          hideSpotDwellRef.current.recorded = true;
          hidingSpotCountsRef.current[hideSpot.id] = (hidingSpotCountsRef.current[hideSpot.id] ?? 0) + 1;
        }
      }
    } else {
      hideSpotDwellRef.current = { spotId: null, timer: 0, recorded: false };
    }

    // Camera height, head-bob, footsteps & Titan shake
    const targetEyeY = lp.status === 'downed' ? 0.72 : isCrouch ? 1.05 : 1.65;
    camHeightRef.current += (targetEyeY - camHeightRef.current) * Math.min(1, dt * 8);
    if (moving) {
      bobPhaseRef.current += dt * (pose === 'sprint' ? 12.5 : isCrouch ? 5.5 : 8.5);
      const sign = Math.sin(bobPhaseRef.current) >= 0 ? 1 : -1;
      if (sign !== lastStepSignRef.current) {
        lastStepSignRef.current = sign;
        audio.playPlayerFootstep(pose);
      }
    }
    const bobOffset = moving ? Math.sin(bobPhaseRef.current) * (pose === 'sprint' ? 0.06 : 0.03) : 0;

    const mDist = distance2D(lp.position, monsterPosRef.current);
    const isHunting = monsterStateRef.current.state === 'HUNT' && monsterStateRef.current.stunRemaining <= 0;
    const shakeStrength = isHunting && mDist < 14 ? ((14 - mDist) / 14) * 0.068 : mDist < 8 ? ((8 - mDist) / 8) * 0.015 : 0;
    const sx = shakeStrength > 0 ? (Math.random() - 0.5) * shakeStrength : 0;
    const sy = shakeStrength > 0 ? (Math.random() - 0.5) * shakeStrength : 0;

    camera.position.set(lp.position[0] + sx, camHeightRef.current + bobOffset + sy, lp.position[2]);
    camera.getWorldDirection(forwardVec);
    lp.rotationY = Math.atan2(-forwardVec.x, -forwardVec.z);
    lp.pitch = forwardVec.y;

    monsterDistRef.current = mDist;
    isHuntingRef.current = isHunting;

    // Motion tracker audio blip
    if (mDist < 19 && nowMs - lastRadarBlipRef.current > 950) {
      lastRadarBlipRef.current = nowMs;
      audio.playRadarBlip(mDist);
    }

    // Battery & Night Vision drain
    const nvDrain = nightVisionRef.current ? 4.2 : 0;
    const flDrain = flashlightOnRef.current ? 2.4 : 0;
    if ((flashlightOnRef.current || nightVisionRef.current) && lp.status === 'alive') {
      batteryRef.current = Math.max(0, batteryRef.current - dt * (flDrain + nvDrain));
      if (batteryRef.current <= 0) {
        flashlightOnRef.current = false;
        nightVisionRef.current = false;
      }
    } else {
      batteryRef.current = Math.min(100, batteryRef.current + dt * 1.65);
    }
    lp.flashlightOn = flashlightOnRef.current;

    if (flashLightRef.current) {
      const flicker = batteryRef.current < 16 && Math.sin(t * 28) > 0.35 ? 0.2 : 1.0;
      const boost = nightVisionRef.current ? 0.25 : 1.0;
      flashLightRef.current.intensity =
        flashlightOnRef.current && lp.status === 'alive' && !inLockerRef.current
          ? 52 * flicker * boost
          : 0;
      flashLightRef.current.position.copy(camera.position);
      flashTargetRef.current.position.copy(camera.position).addScaledVector(forwardVec, 10);
      flashLightRef.current.target = flashTargetRef.current;
    }

    oxygenRef.current = Math.max(0, oxygenRef.current - dt * (pose === 'sprint' ? 0.6 : 0.34));
    if (oxygenRef.current <= 0) {
      finishMatch('silenced');
      return;
    }

    // Dynamic Facility Blackout every ~68s
    if (isHostOrSolo) {
      if (worldRef.current.blackoutRemaining > 0) {
        worldRef.current.blackoutRemaining = Math.max(0, worldRef.current.blackoutRemaining - dt);
      } else if (nowMs - lastBlackoutAtRef.current > 68000) {
        lastBlackoutAtRef.current = nowMs;
        worldRef.current.blackoutRemaining = 8.5;
        audio.playBlackoutPowerDown();
        showToast('FACILITY BLACKOUT — PRESS [N] FOR NIGHT VISION', 3200);
      }
    }

    // Auto-pickup Supplies (O2 / Battery+EMP / Decoy) & Keycards/Crowbar
    const w = worldRef.current;
    if (lp.status === 'alive' && !inLockerRef.current) {
      const nearSup = w.supplies.find((s) => !s.collected && distance2D(lp.position, s.position) < 1.85);
      if (nearSup) {
        audio.playSupplyPickup(nearSup.kind);
        if (nearSup.kind === 'oxygen') {
          oxygenRef.current = Math.min(100, oxygenRef.current + 35);
          showToast('+35% O2 CANISTER');
        } else if (nearSup.kind === 'battery') {
          batteryRef.current = Math.min(100, batteryRef.current + 45);
          empCountRef.current = Math.min(2, empCountRef.current + 1);
          showToast('+45% BATTERY & +1 EMP CELL');
        } else {
          decoyCountRef.current = Math.min(3, decoyCountRef.current + 1);
          showToast('+1 SONIC DECOY');
        }
        setWorldState((prev) => ({
          ...prev,
          supplies: prev.supplies.map((s) => (s.id === nearSup.id ? { ...s, collected: true } : s)),
        }));
      }

      const nearKey = w.keyItems.find((k) => !k.collected && distance2D(lp.position, k.position) < 1.85);
      if (nearKey) {
        audio.playFusePickup();
        if (!keysOwnedRef.current.includes(nearKey.kind)) {
          keysOwnedRef.current = [...keysOwnedRef.current, nearKey.kind];
        }
        showToast(`COLLECTED ${nearKey.label}!`, 3000);
        setWorldState((prev) => ({
          ...prev,
          keyItems: prev.keyItems.map((k) => (k.id === nearKey.id ? { ...k, collected: true } : k)),
        }));
      }
    }

    // Unified Interactive Check (Fuses, Reactor, Terminals, Doors, Lockers, Vent Escape, Revive)
    let interactLabel: string | null = null;
    let interactProgress = 0;
    const holdUse = keys.has('KeyE') || keys.has('Space') || keys.has('Enter') || touch.holdUse;

    if (lp.status === 'alive') {
      if (inLockerRef.current) {
        interactLabel = `[E / SPACE] EXIT ${inLockerRef.current.label}`;
        if (holdUse && !useLatchRef.current) {
          useLatchRef.current = true;
          lp.position = [...inLockerRef.current.exitPos] as Vec3;
          inLockerRef.current = null;
          audio.playLockerToggle();
        }
      } else {
        const nearFuse = w.fuses.find((f) => !f.collected && distance2D(lp.position, f.position) < 2.9);
        const nearTerm = w.terminals.find((tm) => !tm.hacked && distance2D(lp.position, tm.position) < 3.0);
        const nearDoor = w.bulkheadDoors.find((d) => distance2D(lp.position, d.position) < 3.3);
        const nearLocker = INTERACTIVE_LOCKERS.find((l) => distance2D(lp.position, l.position) < 2.2);
        const nearVent = distance2D(lp.position, VENT_HATCH_POS) < 3.0;

        if (nearFuse) {
          interactLabel = `[E] PICK UP FUSE (${nearFuse.roomName})`;
          if (holdUse || distance2D(lp.position, nearFuse.position) < 1.6) {
            audio.playFusePickup();
            lp.carriedFuses += 1;
            showToast(`ENERGY FUSE (${nearFuse.roomName})`);
            setWorldState((prev) => ({
              ...prev,
              fuses: prev.fuses.map((f) => (f.id === nearFuse.id ? { ...f, collected: true, collectedBy: localId } : f)),
            }));
          }
        } else if (nearTerm) {
          interactLabel = `[HOLD E] HACK TERMINAL (${Math.round((nearTerm.progress / 3) * 100)}%)`;
          interactProgress = Math.min(1, nearTerm.progress / 3);
          if (holdUse) {
            const nextP = Math.min(3, nearTerm.progress + dt);
            if (nowMs - lastHackTickRef.current > 240) {
              lastHackTickRef.current = nowMs;
              audio.playTerminalHackTick(nextP / 3);
            }
            if (nextP >= 3) {
              audio.playTerminalUnlocked();
              showToast('SECURITY OVERRIDE COMPLETE!', 3200);
              setWorldState((prev) => ({
                ...prev,
                terminalsHacked: prev.terminalsHacked + 1,
                terminals: prev.terminals.map((tm) =>
                  tm.id === nearTerm.id ? { ...tm, hacked: true, progress: 3 } : tm
                ),
              }));
            } else {
              setWorldState((prev) => ({
                ...prev,
                terminals: prev.terminals.map((tm) =>
                  tm.id === nearTerm.id ? { ...tm, progress: nextP } : tm
                ),
              }));
            }
          }
        } else if (nearVent && !w.ventEscapeOpen) {
          const hasCrowbar = keysOwnedRef.current.includes('crowbar');
          const hasGold = keysOwnedRef.current.includes('gold');
          interactLabel =
            hasCrowbar && hasGold
              ? '[E] PRY OPEN WEST VENT ESCAPE'
              : 'NEEDS CROWBAR (BIO-LAB) + GOLD KEY (SUBSTATION)';
          if (holdUse && hasCrowbar && hasGold) {
            audio.playBlastDoorOpen();
            showToast('VENT ESCAPE HATCH OPENED!', 3500);
            setWorldState((prev) => ({ ...prev, ventEscapeOpen: true }));
          }
        } else if (distance2D(lp.position, REACTOR_POS) < REACTOR_INTERACT_DIST) {
          if (lp.carriedFuses > 0) {
            interactLabel = `[E] INSERT ${lp.carriedFuses} FUSE${lp.carriedFuses > 1 ? 'S' : ''}`;
            if (holdUse) {
              const added = lp.carriedFuses;
              lp.carriedFuses = 0;
              lp.fusesDelivered += added;
              audio.playFuseInsert();
              const newTotal = Math.min(3, w.fusesInserted + added);
              if (newTotal >= 3) {
                audio.playBlackoutPowerDown();
                showToast('3/3 FUSES — BLACKOUT TRIGGERED!');
              }
              setWorldState((prev) => ({
                ...prev,
                fusesInserted: newTotal,
                blackoutRemaining: newTotal >= 3 ? 7.5 : prev.blackoutRemaining,
              }));
            }
          } else if (w.fusesInserted >= 3 && w.terminalsHacked < 1) {
            interactLabel = 'LOCKED — HACK A SECURITY TERMINAL FIRST';
          } else if (w.fusesInserted >= 3 && !w.generatorPowered) {
            interactLabel = `[HOLD E] POWER REACTOR (${Math.round((w.generatorProgress / 5) * 100)}%)`;
            interactProgress = Math.min(1, w.generatorProgress / 5);
            if (holdUse) {
              const nextProg = Math.min(5, w.generatorProgress + dt);
              if (nowMs - lastGenAudioRef.current > 240) {
                lastGenAudioRef.current = nowMs;
                audio.playGeneratorHum(nextProg / 5);
              }
              if (nextProg >= 5) {
                audio.playBlastDoorOpen();
                showToast('NORTH EXIT BLAST DOOR OPEN!', 4000);
                setWorldState((prev) => ({ ...prev, generatorProgress: 5, generatorPowered: true, exitOpen: true }));
              } else {
                setWorldState((prev) => ({ ...prev, generatorProgress: nextProg }));
              }
            }
          }
        } else if (nearDoor) {
          if (nearDoor.requiresKey && !nearDoor.unlockedPermanently) {
            const hasKey = keysOwnedRef.current.includes(nearDoor.requiresKey);
            interactLabel = hasKey
              ? `[E] UNLOCK ${nearDoor.label}`
              : `LOCKED — REQUIRES ${nearDoor.requiresKey.toUpperCase()} KEYCARD`;
            if (holdUse && hasKey && !useLatchRef.current) {
              useLatchRef.current = true;
              audio.playTerminalUnlocked();
              showToast(`${nearDoor.label} UNLOCKED!`);
              setWorldState((prev) => ({
                ...prev,
                bulkheadDoors: prev.bulkheadDoors.map((d) =>
                  d.id === nearDoor.id ? { ...d, locked: false, unlockedPermanently: true, lockRemaining: 0 } : d
                ),
              }));
            }
          } else if (!nearDoor.locked && nearDoor.cooldown <= 0) {
            interactLabel = `[E] SLAM SHUT ${nearDoor.label} (8s)`;
            if (holdUse && !useLatchRef.current) {
              useLatchRef.current = true;
              audio.playBulkheadSlam();
              showToast('BULKHEAD SEALED (8s)');
              setWorldState((prev) => ({
                ...prev,
                bulkheadDoors: prev.bulkheadDoors.map((d) =>
                  d.id === nearDoor.id ? { ...d, locked: true, lockRemaining: 8.0, health: 100 } : d
                ),
              }));
            }
          }
        } else if (nearLocker) {
          interactLabel = `[E] HIDE IN ${nearLocker.label}`;
          if (holdUse && !useLatchRef.current) {
            useLatchRef.current = true;
            inLockerRef.current = nearLocker;
            lp.position = [...nearLocker.position] as Vec3;
            audio.playLockerToggle();
          }
        } else if (mode === 'coop') {
          const downedMate = Object.values(remotePlayersRef.current).find(
            (p) => p.status === 'downed' && distance2D(lp.position, p.position) < 2.8
          );
          if (downedMate) {
            interactLabel = `[HOLD E] REVIVE ${downedMate.name} (${Math.round((reviveHoldRef.current / 3) * 100)}%)`;
            interactProgress = Math.min(1, reviveHoldRef.current / 3);
            if (holdUse) {
              reviveHoldRef.current += dt;
              if (reviveHoldRef.current >= 3) {
                reviveHoldRef.current = 0;
                downedMate.status = 'alive';
                downedMate.stasisRemaining = 25;
                lp.revives += 1;
                audio.playRadioStaticBurst();
                triggerLocalSonar(lp.position, 77, localId);
              }
            } else {
              reviveHoldRef.current = 0;
            }
          }
        }
      }
    }

    // Update timed bulkhead door lock countdowns
    if (isHostOrSolo) {
      let dirty = false;
      const nextDoors = w.bulkheadDoors.map((d) => {
        if (d.requiresKey && !d.unlockedPermanently) return d;
        if (d.locked) {
          const rem = d.lockRemaining - dt;
          if (rem <= 0) {
            dirty = true;
            return { ...d, locked: false, lockRemaining: 0, cooldown: 8 };
          }
          return { ...d, lockRemaining: rem };
        }
        if (d.cooldown > 0) {
          return { ...d, cooldown: Math.max(0, d.cooldown - dt) };
        }
        return d;
      });
      bulkheadDoorsRef.current = nextDoors;
      if (dirty) {
        setWorldState((prev) => ({ ...prev, bulkheadDoors: nextDoors }));
      }
    }

    // Extraction Check (BOTH Routes: North Airlock & West Service Vent Hatch!)
    const escapedMain = worldRef.current.exitOpen && lp.position[2] < EXTRACT_Z_THRESHOLD;
    const escapedVent = worldRef.current.ventEscapeOpen && lp.position[0] < VENT_EXTRACT_X_THRESHOLD && Math.abs(lp.position[2]) < 4;
    if ((escapedMain || escapedVent) && lp.status === 'alive') {
      lp.status = 'escaped';
      if (mode === 'solo') {
        finishMatch('escaped');
        return;
      }
      if (escapeCountdownRef.current === null) escapeCountdownRef.current = 8.0;
    }

    // Match Clock
    if (isHostOrSolo) {
      worldRef.current.timeRemaining = Math.max(0, worldRef.current.timeRemaining - dt);
      if (worldRef.current.timeRemaining <= 0) {
        finishMatch('silenced');
        return;
      }
      if (mode === 'coop') {
        if (lp.status === 'downed') {
          lp.stasisRemaining = Math.max(0, lp.stasisRemaining - dt);
          if (lp.stasisRemaining <= 0) lp.status = 'dead';
        }
        Object.values(remotePlayersRef.current).forEach((rp) => {
          if (rp.status === 'downed') {
            rp.stasisRemaining = Math.max(0, rp.stasisRemaining - dt);
            if (rp.stasisRemaining <= 0) rp.status = 'dead';
          }
        });
        const allPlayers = [lp, ...Object.values(remotePlayersRef.current)];
        if (!allPlayers.some((p) => p.status === 'alive')) {
          finishMatch(allPlayers.some((p) => p.status === 'escaped') ? 'escaped' : 'silenced');
          return;
        }
        if (escapeCountdownRef.current !== null) {
          escapeCountdownRef.current -= dt;
          if (escapeCountdownRef.current <= 0) {
            finishMatch('escaped');
            return;
          }
        }
      }
    }

    // Dynamic Fog Color (NightVision / Blackout / Hunt / Normal)
    if (fogRef.current) {
      const targetFog = nightVisionRef.current
        ? nvFogColor
        : worldRef.current.blackoutRemaining > 0
        ? blackoutFogColor
        : isHunting
        ? huntFogColor
        : fogColor;
      fogRef.current.color.lerp(targetFog, Math.min(1, dt * 4));
      const targetDens = nightVisionRef.current ? 0.032 : worldRef.current.blackoutRemaining > 0 ? 0.095 : isHunting ? 0.062 : 0.044;
      fogRef.current.density += (targetDens - fogRef.current.density) * Math.min(1, dt * 2.5);
    }

    lp.dbLevel = currentDbRef.current;
    lp.isSpeaking = isSpeakingRef.current;
    lp.peakDb = peakDbRef.current;
    lp.noiseSpikes = noiseSpikeCountRef.current;

    audio.updateProximity(mDist, isHunting, oxygenRef.current);
    updateSpatialAudio(
      [camera.position.x, camera.position.y, camera.position.z],
      [forwardVec.x, forwardVec.y, forwardVec.z],
      [0, 1, 0],
      remotePlayersRef.current,
      (a, b) => hasLineOfSight(a, b, bulkheadDoorsRef.current)
    );

    if (mode === 'coop' && nowMs - lastSyncAtRef.current >= 33) {
      lastSyncAtRef.current = nowMs;
      onSendPlayerUpdate({ ...lp, position: [...lp.position] as Vec3 });
      if (isHostOrSolo) {
        onBroadcastWorld(
          {
            ...worldRef.current,
            monster: { ...monsterStateRef.current },
            hidingSpotCounts: { ...hidingSpotCountsRef.current },
          },
          { [localId]: { ...lp, position: [...lp.position] as Vec3 }, ...remotePlayersRef.current }
        );
      }
    }

    // Decoupled 15Hz HUD snapshot
    if (nowMs - lastHudAtRef.current >= 70) {
      lastHudAtRef.current = nowMs;
      const mates = Object.values(remotePlayersRef.current);
      if (mode === 'coop' && mates.length !== teammatesList.length) setTeammatesList(mates);

      onHudFrameRef.current({
        timeRemaining: worldRef.current.timeRemaining,
        fusesInserted: worldRef.current.fusesInserted,
        carriedFuses: lp.carriedFuses,
        terminalsHacked: worldRef.current.terminalsHacked,
        keysOwned: [...keysOwnedRef.current],
        strikesLeft: strikesLeftRef.current,
        stamina: staminaRef.current,
        decoyCount: decoyCountRef.current,
        empCount: empCountRef.current,
        nightVisionOn: nightVisionRef.current,
        inLocker: Boolean(inLockerRef.current),
        lockerLabel: inLockerRef.current?.label ?? null,
        blackoutRemaining: worldRef.current.blackoutRemaining,
        generatorProgress: worldRef.current.generatorProgress,
        generatorPowered: worldRef.current.generatorPowered,
        exitOpen: worldRef.current.exitOpen,
        ventEscapeOpen: worldRef.current.ventEscapeOpen,
        battery: batteryRef.current,
        flashlightOn: flashlightOnRef.current,
        oxygen: oxygenRef.current,
        pose: lp.pose,
        isHidden: Boolean(hideSpot) || Boolean(inLockerRef.current),
        hiddenSpotLabel: inLockerRef.current?.label ?? hideSpot?.label ?? null,
        status: lp.status,
        stasisRemaining: lp.stasisRemaining,
        monsterDistance: mDist,
        monsterPos: [...monsterPosRef.current] as Vec3,
        monsterState: monsterStateRef.current.state,
        monsterStunned: monsterStateRef.current.stunRemaining > 0,
        playerYaw: yawRef.current,
        memoryWarning: monsterStateRef.current.memoryWarning,
        interactLabel,
        interactProgress,
        pointerLocked: Boolean(document.pointerLockElement),
        teammates: mates,
        localPos: [...lp.position] as Vec3,
        fuses: worldRef.current.fuses,
        terminals: worldRef.current.terminals,
        keyItems: worldRef.current.keyItems,
        toastBanner: toastRef.current.until > nowMs ? toastRef.current.text : null,
      });
    }
  });

  const isHunting = worldState.monster.state === 'HUNT';
  const blackoutActive = worldState.blackoutRemaining > 0;
  const ventStates: HazardVentState[] = HAZARD_VENTS.map((v) => ({
    id: v.id,
    position: v.position,
    active: Math.floor(Date.now() / 3000) % 2 === 0,
  }));

  return (
    <>
      <color attach="background" args={[blackoutActive ? '#020305' : '#070b10']} />
      <fogExp2 ref={fogRef} attach="fog" args={['#070b10', 0.044]} />

      <Environment resolution={128} frames={1} environmentIntensity={blackoutActive ? 0.14 : 0.55}>
        <Lightformer form="rect" intensity={2.4} color="#cbd5e1" position={[0, 10, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[26, 26, 1]} />
        <Lightformer form="ring" intensity={1.8} color="#38bdf8" position={[0, 2.5, 0]} rotation={[Math.PI / 2, 0, 0]} scale={10} />
        <Lightformer form="rect" intensity={1.4} color="#dc2626" position={[0, 4, -38]} scale={[14, 4, 1]} />
      </Environment>

      <hemisphereLight args={['#64748b', '#0d1117', blackoutActive ? 0.16 : 0.72]} />
      <ambientLight intensity={blackoutActive ? 0.06 : 0.22} color="#94a3b8" />

      <spotLight
        ref={flashLightRef}
        color="#f1f5f9"
        intensity={52}
        distance={32}
        angle={0.56}
        penumbra={0.55}
        decay={1.55}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      />

      <BunkerMap
        isMobile={isMobile}
        fuses={worldState.fuses}
        fusesInserted={worldState.fusesInserted}
        keyItems={worldState.keyItems}
        terminals={worldState.terminals}
        supplies={worldState.supplies}
        bulkheadDoors={worldState.bulkheadDoors}
        hazardVents={ventStates}
        activeDecoys={activeDecoys}
        empBlasts={empBlasts}
        slammingDoorId={monsterStateRef.current.slammingDoorId}
        generatorProgress={worldState.generatorProgress}
        generatorPowered={worldState.generatorPowered}
        exitOpen={worldState.exitOpen}
        ventEscapeOpen={worldState.ventEscapeOpen}
        blackoutActive={blackoutActive}
        isHunting={isHunting}
        sonarWaves={sonarWaves}
      />

      <VolumetricFog isHunting={isHunting} exitOpen={worldState.exitOpen} blackoutActive={blackoutActive} />

      <BunkerParticles
        fusesInserted={worldState.fusesInserted}
        generatorProgress={worldState.generatorProgress}
        isHunting={isHunting}
        monsterPosRef={monsterPosRef}
      />

      <MonsterAI
        isHostOrSolo={isHostOrSolo}
        exitOpen={worldState.exitOpen}
        hidingSpotCountsRef={hidingSpotCountsRef}
        playersRef={remotePlayersRef}
        localPlayerRef={localPlayerRef}
        pendingNoiseRef={pendingNoiseRef}
        activeDecoysRef={activeDecoysRef}
        bulkheadDoorsRef={bulkheadDoorsRef}
        playerHiddenInLockerRef={useMemo(() => ({ get current() { return Boolean(inLockerRef.current); }, set current(_v) {} }), []) as React.MutableRefObject<boolean>}
        empStunTriggerRef={empStunTriggerRef}
        monsterStateRef={monsterStateRef}
        monsterPosRef={monsterPosRef}
        onMonsterFootstep={audio.playMonsterFootstep}
        onTitanDoorBang={audio.playTitanDoorBang}
        onHuntStart={audio.playHuntHornSting}
        onCatchPlayer={handleMonsterCatch}
        onDamageDoor={handleDamageDoor}
        onStateChange={(st: MonsterAIState, warn: string | null) => {
          setWorldState((prev) => ({
            ...prev,
            monster: { ...prev.monster, state: st, memoryWarning: warn },
          }));
        }}
      />

      <RemotePlayers players={teammatesList} />

      <PostProcessingFX
        monsterDistRef={monsterDistRef}
        isHuntingRef={isHuntingRef}
        oxygenRef={oxygenRef}
      />
    </>
  );
});

export default function GameCanvas(props: GameCanvasProps) {
  const [sonarWaves, setSonarWaves] = useState<SonarWaveEvent[]>([]);
  const [activeDecoys, setActiveDecoys] = useState<ActiveDecoy[]>([]);
  const [empBlasts, setEmpBlasts] = useState<EmpBlastEvent[]>([]);
  const [teammatesList, setTeammatesList] = useState<PlayerState[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState(false);

  const [worldState, setWorldState] = useState<MatchWorldState>(() => ({
    timeRemaining: 300,
    fuses: props.initialFuses,
    fusesInserted: 0,
    keyItems: createInitialKeyItems(),
    terminals: createInitialTerminals(),
    terminalsHacked: 0,
    supplies: createInitialSupplies(),
    bulkheadDoors: createInitialBulkheadDoors(),
    generatorProgress: 0,
    generatorPowered: false,
    exitOpen: false,
    ventEscapeOpen: false,
    blackoutRemaining: 0,
    monster: {
      position: [0, 0, -14],
      rotationY: 0,
      state: 'PATROL',
      targetPosition: [0, 0, -16],
      memoryWarning: null,
      speed: 3.0,
      stepCount: 0,
      stunRemaining: 0,
      slammingDoorId: null,
    },
    hidingSpotCounts: {},
    phase: 'playing',
    outcome: null,
  }));

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    timeRemaining: 300,
    fusesInserted: 0,
    carriedFuses: 0,
    terminalsHacked: 0,
    keysOwned: [],
    strikesLeft: 3,
    stamina: 100,
    decoyCount: 2,
    empCount: 1,
    nightVisionOn: false,
    inLocker: false,
    lockerLabel: null,
    blackoutRemaining: 0,
    generatorProgress: 0,
    generatorPowered: false,
    exitOpen: false,
    ventEscapeOpen: false,
    battery: 100,
    flashlightOn: true,
    oxygen: 100,
    pose: 'idle',
    isHidden: false,
    hiddenSpotLabel: null,
    status: 'alive',
    stasisRemaining: 25,
    monsterDistance: 36,
    monsterPos: [0, 0, -14],
    monsterState: 'PATROL',
    monsterStunned: false,
    playerYaw: 0,
    memoryWarning: null,
    interactLabel: null,
    interactProgress: 0,
    pointerLocked: false,
    teammates: [],
    localPos: props.spawnPosition,
    fuses: props.initialFuses,
    terminals: createInitialTerminals(),
    keyItems: createInitialKeyItems(),
    toastBanner: null,
  }));

  const localPosRef = useRef<Vec3>([...props.spawnPosition] as Vec3);
  const onHudFrameRef = useRef<(snap: HudSnapshot) => void>(setHud);
  onHudFrameRef.current = setHud;

  const actionRef = useRef({
    toggleLight: () => {},
    toggleNightVision: () => {},
    toggleCrouch: () => {},
    throwDecoy: () => {},
    fireEmp: () => {},
  });
  const touchInputRef = useRef<TouchInputState>({
    moveX: 0,
    moveY: 0,
    sprint: false,
    lookDeltaX: 0,
    lookDeltaY: 0,
    holdUse: false,
    holdCough: false,
  });

  const canvasContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setTouchEnabled(window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
  }, []);

  const triggerLocalSonar = useCallback(
    (origin: Vec3, db: number, playerId: string) => {
      const wave: SonarWaveEvent = {
        id: `wave-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        origin: [...origin] as Vec3,
        db,
        createdAt: Date.now(),
        playerId,
      };
      setSonarWaves((prev) => [...prev.slice(-6), wave]);
      window.dispatchEvent(new CustomEvent('lastlight-noise-event', { detail: wave }));
      props.audio.playSonarPing(distance2D(localPosRef.current, origin));
    },
    [props.audio]
  );

  useEffect(() => {
    props.audio.startAmbience();
    return () => props.audio.stopAmbience();
  }, [props.audio]);

  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent<{ db: number }>;
      triggerLocalSonar(localPosRef.current, ce.detail.db, props.localId);
    };
    window.addEventListener('lastlight-local-mic-spike', handler);
    return () => window.removeEventListener('lastlight-local-mic-spike', handler);
  }, [props.localId, triggerLocalSonar]);

  useEffect(() => {
    if (!props.externalNoiseEvent) return;
    const { event } = props.externalNoiseEvent;
    setSonarWaves((prev) => [...prev.slice(-6), event]);
    props.audio.playSonarPing(distance2D(localPosRef.current, event.origin));
    window.dispatchEvent(new CustomEvent('lastlight-noise-event', { detail: event }));
  }, [props.externalNoiseEvent, props.audio]);

  useEffect(() => {
    const iv = setInterval(() => {
      const now = Date.now();
      setSonarWaves((prev) => prev.filter((w) => w.createdAt > now - 1700));
      setActiveDecoys((prev) => prev.filter((d) => d.expiresAt > now));
      setEmpBlasts((prev) => prev.filter((b) => b.createdAt > now - 850));
    }, 300);
    return () => clearInterval(iv);
  }, []);

  const handleRequestPointerLock = useCallback(() => {
    const canvas = canvasContainerRef.current?.querySelector('canvas');
    if (!canvas) return;
    try {
      const res = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      res?.catch?.(() => {});
    } catch {
      // safe fallback
    }
  }, []);

  return (
    <div
      ref={canvasContainerRef}
      className="fixed inset-0 bg-[#070b10] select-none overflow-hidden"
      style={{ touchAction: 'none' }}
    >
      <Canvas
        shadows
        dpr={[1, 1.5]}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        camera={{ fov: 76, near: 0.1, far: 86 }}
      >
        <SceneInner
          mode={props.mode}
          isHostOrSolo={props.isHostOrSolo}
          isMobile={touchEnabled}
          localId={props.localId}
          localName={props.localName}
          roomCode={props.roomCode}
          spawnPosition={props.spawnPosition}
          currentDbRef={props.currentDbRef}
          isSpeakingRef={props.isSpeakingRef}
          peakDbRef={props.peakDbRef}
          noiseSpikeCountRef={props.noiseSpikeCountRef}
          coughingRef={props.coughingRef}
          remoteWorldRef={props.remoteWorldRef}
          remotePlayersRef={props.remotePlayersRef}
          onSendPlayerUpdate={props.onSendPlayerUpdate}
          onBroadcastWorld={props.onBroadcastWorld}
          onEmitNoise={props.onEmitNoise}
          onMatchEnd={props.onMatchEnd}
          updateSpatialAudio={props.updateSpatialAudio}
          audio={props.audio}
          touchInputRef={touchInputRef}
          actionRef={actionRef}
          onHudFrameRef={onHudFrameRef}
          triggerLocalSonar={triggerLocalSonar}
          sonarWaves={sonarWaves}
          activeDecoys={activeDecoys}
          setActiveDecoys={setActiveDecoys}
          empBlasts={empBlasts}
          setEmpBlasts={setEmpBlasts}
          worldState={worldState}
          setWorldState={setWorldState}
          teammatesList={teammatesList}
          setTeammatesList={setTeammatesList}
          localPosRef={localPosRef}
        />
      </Canvas>

      <HUD
        hud={hud}
        mic={props.micTelemetry}
        mode={props.mode}
        menuOpen={menuOpen}
        touchEnabled={touchEnabled}
        onToggleMenu={() => setMenuOpen((o) => !o)}
        onToggleTouch={() => setTouchEnabled((t) => !t)}
        onToggleNightVision={() => actionRef.current.toggleNightVision()}
        onThrowDecoy={() => actionRef.current.throwDecoy()}
        onFireEmp={() => actionRef.current.fireEmp()}
        onRequestPointerLock={handleRequestPointerLock}
        onAbort={props.onAbort}
      />

      {touchEnabled && !menuOpen && hud.status === 'alive' && (
        <TouchControls
          touchInputRef={touchInputRef}
          canInteract={Boolean(hud.interactLabel)}
          flashlightOn={hud.flashlightOn}
          nightVisionOn={hud.nightVisionOn}
          isCrouched={hud.pose === 'crouch'}
          decoyCount={hud.decoyCount}
          empCount={hud.empCount}
          onToggleFlashlight={() => actionRef.current.toggleLight()}
          onToggleNightVision={() => actionRef.current.toggleNightVision()}
          onToggleCrouch={() => actionRef.current.toggleCrouch()}
          onThrowDecoy={() => actionRef.current.throwDecoy()}
          onFireEmp={() => actionRef.current.fireEmp()}
        />
      )}
    </div>
  );
}
