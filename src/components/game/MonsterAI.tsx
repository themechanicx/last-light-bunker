'use client';

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  ActiveDecoy,
  BulkheadDoorState,
  MonsterAIState,
  MonsterSyncState,
  PlayerState,
  SonarWaveEvent,
  Vec3,
} from '@/types/game';
import {
  distance2D,
  findSmartPath,
  hasLineOfSight,
  HIDING_SPOTS,
  isNavWalkable,
  PATROL_WAYPOINTS,
  resolveCircleCollision,
} from '@/lib/bunkerLayout';

interface MonsterAIProps {
  isHostOrSolo: boolean;
  exitOpen: boolean;
  hidingSpotCountsRef: React.MutableRefObject<Record<string, number>>;
  playersRef: React.MutableRefObject<Record<string, PlayerState>>;
  localPlayerRef: React.MutableRefObject<PlayerState>;
  pendingNoiseRef: React.MutableRefObject<SonarWaveEvent | null>;
  activeDecoysRef: React.MutableRefObject<ActiveDecoy[]>;
  bulkheadDoorsRef: React.MutableRefObject<BulkheadDoorState[]>;
  playerHiddenInLockerRef: React.MutableRefObject<boolean>;
  empStunTriggerRef: React.MutableRefObject<number>;
  monsterStateRef: React.MutableRefObject<MonsterSyncState>;
  monsterPosRef: React.MutableRefObject<Vec3>;
  onMonsterFootstep: (dist: number, pan: number) => void;
  onTitanDoorBang: (dist: number, pan: number) => void;
  onHuntStart: () => void;
  onCatchPlayer: (playerId: string) => void;
  onDamageDoor: (doorId: string, dmg: number) => void;
  onStateChange?: (state: MonsterAIState, memoryWarning: string | null) => void;
}

/**
 * Genius-Level Unstoppable Titan-Class Warlord ("THE LISTENER")
 * - 1.0m prop-aware 8-dir A* pathfinding around ALL walls, crates, tables & Reactor
 * - 3-ray whisker obstacle avoidance steering + anti-stuck watchdog
 * - Predictive velocity intercept flanking during HUNT
 * - Dual-Brain AI Director (gently guides patrol toward player's sector after long silence)
 * - Active Sonic Decoy lure + EMP Stun stagger animation + Sealed Bulkhead Door smashing!
 */
export function MonsterAI({
  isHostOrSolo,
  exitOpen,
  hidingSpotCountsRef,
  playersRef,
  localPlayerRef,
  pendingNoiseRef,
  activeDecoysRef,
  bulkheadDoorsRef,
  playerHiddenInLockerRef,
  empStunTriggerRef,
  monsterStateRef,
  monsterPosRef,
  onMonsterFootstep,
  onTitanDoorBang,
  onHuntStart,
  onCatchPlayer,
  onDamageDoor,
  onStateChange,
}: MonsterAIProps) {
  const groupRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const auraLightRef = useRef<THREE.PointLight>(null);

  const armorMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#1a1d24',
        metalness: 0.88,
        roughness: 0.28,
        clearcoat: 0.65,
        clearcoatRoughness: 0.22,
      }),
    []
  );
  const darkStoneSkinMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#2b2d38', metalness: 0.35, roughness: 0.68 }),
    []
  );
  const trimArmorMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#343946', metalness: 0.92, roughness: 0.24 }),
    []
  );
  const eyeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ff2a2a',
        emissive: '#ff1212',
        emissiveIntensity: 3.6,
        roughness: 0.1,
      }),
    []
  );
  const omegaMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#dc2626',
        emissiveIntensity: 2.3,
        roughness: 0.2,
      }),
    []
  );

  const aiRef = useRef({
    state: 'PATROL' as MonsterAIState,
    pos: [0, 0, -14] as Vec3,
    rotY: 0,
    path: [] as Vec3[],
    target: [0, 0, -16] as Vec3,
    waypointIdx: 0,
    scanTimer: 0,
    huntTimer: 0,
    repathTimer: 0,
    catchCooldown: 0,
    memoryTimer: 12,
    directorTimer: 26,
    memoryWarning: null as string | null,
    stepPhase: 0,
    lastStepSign: 1,
    wasHunting: false,
    twitchTimer: 0,
    twitchTargetY: 0,
    twitchTargetZ: 0,
    // Anti-stuck watchdog
    stuckAnchor: [0, 0, -14] as Vec3,
    stuckTimer: 0,
    // Predictive velocity tracking
    prevTargetPos: null as Vec3 | null,
    // Door smashing & EMP stun
    slamTimer: 0,
    slammingDoorId: null as string | null,
    stunRemaining: 0,
    lastEmpSeen: 0,
  });

  useFrame((clockState, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clockState.clock.elapsedTime;
    const ai = aiRef.current;

    const getStereoPan = (dist: number) => {
      const lp = localPlayerRef.current;
      const dx = ai.pos[0] - lp.position[0];
      const dz = ai.pos[2] - lp.position[2];
      const rx = Math.cos(lp.rotationY);
      const rz = -Math.sin(lp.rotationY);
      return Math.max(-0.9, Math.min(0.9, (dx * rx + dz * rz) / Math.max(1, dist)));
    };

    if (isHostOrSolo) {
      // Check EMP Stun Pulse trigger
      if (empStunTriggerRef.current !== ai.lastEmpSeen) {
        ai.lastEmpSeen = empStunTriggerRef.current;
        ai.stunRemaining = 4.6;
        ai.slammingDoorId = null;
      }

      if (ai.stunRemaining > 0) {
        ai.stunRemaining = Math.max(0, ai.stunRemaining - dt);
        monsterStateRef.current.stunRemaining = ai.stunRemaining;
        monsterStateRef.current.speed = 0;
        monsterPosRef.current = [ai.pos[0], 0, ai.pos[2]];
        // Visual stagger animation handled below
      } else {
        monsterStateRef.current.stunRemaining = 0;
        if (ai.catchCooldown > 0) ai.catchCooldown -= dt;
        ai.repathTimer -= dt;
        ai.memoryTimer -= dt;
        ai.directorTimer -= dt;
        ai.slamTimer -= dt;

        const doors = bulkheadDoorsRef.current;

        // 1. Check active Sonic Decoy flares (highest non-LOS lure priority!)
        const activeDecoy = activeDecoysRef.current[activeDecoysRef.current.length - 1];
        if (activeDecoy && ai.state !== 'HUNT') {
          if (distance2D(ai.target, activeDecoy.position) > 1.8 && ai.repathTimer <= 0) {
            ai.state = 'INVESTIGATE';
            ai.target = [activeDecoy.position[0], 0, activeDecoy.position[2]];
            ai.path = findSmartPath(ai.pos, ai.target, doors);
            ai.scanTimer = 3.2;
            ai.repathTimer = 0.65;
            ai.memoryWarning = null;
          }
        }

        // 2. Consume pending noise spike event
        const noise = pendingNoiseRef.current;
        if (noise) {
          pendingNoiseRef.current = null;
          const dToNoise = distance2D(ai.pos, noise.origin);
          if (dToNoise <= 7.0 && ai.catchCooldown <= 0 && !playerHiddenInLockerRef.current) {
            ai.state = 'HUNT';
            ai.huntTimer = 6.5;
            ai.target = [noise.origin[0], 0, noise.origin[2]];
            ai.path = findSmartPath(ai.pos, ai.target, doors);
            ai.memoryWarning = null;
          } else if (ai.state !== 'HUNT') {
            ai.state = 'INVESTIGATE';
            ai.target = [noise.origin[0], 0, noise.origin[2]];
            ai.path = findSmartPath(ai.pos, ai.target, doors);
            ai.scanTimer = 4.0;
            ai.memoryWarning = null;
          }
        }

        // 3. Sensory scan across alive players (locker hiding shields visual detection!)
        const candidates: PlayerState[] = [
          localPlayerRef.current,
          ...Object.values(playersRef.current),
        ].filter((p) => p && p.status === 'alive');

        let closestVisible: PlayerState | null = null;
        let closestVisDist = Infinity;

        for (let i = 0; i < candidates.length; i++) {
          const p = candidates[i];
          if (p.id === localPlayerRef.current.id && playerHiddenInLockerRef.current) {
            // Only loud mic screaming exposes a locker hider!
            if (p.dbLevel >= 78 && distance2D(ai.pos, p.position) < 6.0) {
              closestVisible = p;
              closestVisDist = distance2D(ai.pos, p.position);
            }
            continue;
          }

          const dist = distance2D(ai.pos, p.position);
          const detectRange = p.flashlightOn ? 18.0 : p.pose === 'crouch' ? 6.0 : 10.5;

          if (p.dbLevel >= 74 && dist <= 7.0 && ai.catchCooldown <= 0) {
            closestVisible = p;
            closestVisDist = dist;
            break;
          }
          if (p.pose === 'sprint' && dist < 17.0 && ai.state !== 'HUNT' && ai.repathTimer <= 0) {
            ai.state = 'INVESTIGATE';
            ai.target = [p.position[0], 0, p.position[2]];
            ai.path = findSmartPath(ai.pos, ai.target, doors);
            ai.scanTimer = 3.5;
            ai.repathTimer = 0.5;
          }
          if (dist < detectRange && ai.catchCooldown <= 0 && hasLineOfSight(ai.pos, p.position, doors)) {
            if (dist < closestVisDist) {
              closestVisDist = dist;
              closestVisible = p;
            }
          }
        }

        // 4. Predictive Intercept Flanking when Hunting
        if (closestVisible && ai.catchCooldown <= 0) {
          ai.state = 'HUNT';
          ai.huntTimer = 6.2;
          ai.memoryWarning = null;

          let goalX = closestVisible.position[0];
          let goalZ = closestVisible.position[2];
          if (ai.prevTargetPos && closestVisDist > 5.5) {
            const vx = (closestVisible.position[0] - ai.prevTargetPos[0]) / Math.max(0.016, dt);
            const vz = (closestVisible.position[2] - ai.prevTargetPos[2]) / Math.max(0.016, dt);
            const predX = goalX + Math.max(-6, Math.min(6, vx * 1.15));
            const predZ = goalZ + Math.max(-6, Math.min(6, vz * 1.15));
            if (isNavWalkable(predX, predZ)) {
              goalX = predX;
              goalZ = predZ;
            }
          }
          ai.prevTargetPos = [closestVisible.position[0], 0, closestVisible.position[2]];
          ai.target = [goalX, 0, goalZ];
          if (ai.repathTimer <= 0) {
            ai.path = findSmartPath(ai.pos, ai.target, doors);
            ai.repathTimer = 0.35;
          }
        } else {
          ai.prevTargetPos = null;
        }

        // 5. Dual-Brain AI Director (keeps tension high in the huge 92m bunker!)
        if (ai.state === 'PATROL' && ai.directorTimer <= 0 && candidates.length > 0) {
          ai.directorTimer = 28 + Math.random() * 12;
          const victim = candidates[0];
          const dx = victim.position[0] + (Math.random() - 0.5) * 14;
          const dz = victim.position[2] + (Math.random() - 0.5) * 14;
          ai.target = [dx, 0, dz];
          ai.path = findSmartPath(ai.pos, ai.target, doors);
        }

        // 6. State Machine Speeds & Goals
        let speed = 3.0;
        if (ai.state === 'PATROL') {
          speed = 3.05;
          if (ai.path.length === 0) {
            const frequentSpot = HIDING_SPOTS.find(
              (spot) => (hidingSpotCountsRef.current[spot.id] ?? 0) >= 2
            );
            if (frequentSpot && ai.memoryTimer <= 0) {
              ai.state = 'SEARCH_MEMORY';
              ai.target = [...frequentSpot.inspectPosition] as Vec3;
              ai.path = findSmartPath(ai.pos, ai.target, doors);
              ai.scanTimer = 3.8;
              ai.memoryTimer = 22;
              ai.memoryWarning = `IT REMEMBERS: ${frequentSpot.label}`;
            } else {
              ai.waypointIdx = (ai.waypointIdx + 1) % PATROL_WAYPOINTS.length;
              ai.target = [...PATROL_WAYPOINTS[ai.waypointIdx]] as Vec3;
              ai.path = findSmartPath(ai.pos, ai.target, doors);
            }
          }
        } else if (ai.state === 'INVESTIGATE') {
          speed = 4.75;
          if (ai.path.length === 0) {
            speed = 0;
            ai.scanTimer -= dt;
            if (ai.scanTimer <= 0) {
              ai.state = 'PATROL';
              ai.memoryWarning = null;
            }
          }
        } else if (ai.state === 'SEARCH_MEMORY') {
          speed = 3.9;
          if (ai.path.length === 0) {
            speed = 0;
            ai.scanTimer -= dt;
            for (const p of candidates) {
              if (distance2D(ai.pos, p.position) < 4.0 && ai.catchCooldown <= 0) {
                ai.state = 'HUNT';
                ai.huntTimer = 6.2;
                ai.target = [...p.position] as Vec3;
                ai.path = findSmartPath(ai.pos, ai.target, doors);
                ai.memoryWarning = null;
                break;
              }
            }
            if (ai.scanTimer <= 0 && ai.state === 'SEARCH_MEMORY') {
              ai.state = 'PATROL';
              ai.memoryWarning = null;
            }
          }
        } else if (ai.state === 'HUNT') {
          speed = 5.95;
          ai.huntTimer -= dt;
          if (ai.huntTimer <= 0) {
            ai.state = 'INVESTIGATE';
            ai.scanTimer = 3.4;
            ai.path = findSmartPath(ai.pos, ai.target, doors);
          }
        }

        // 7. Check if a Locked Bulkhead Door is directly blocking the Titan -> SMASH IT!
        const blockingDoor = doors.find(
          (d) => d.locked && distance2D(ai.pos, d.position) < 2.35
        );
        if (blockingDoor) {
          ai.slammingDoorId = blockingDoor.id;
          speed = 0;
          if (ai.slamTimer <= 0) {
            ai.slamTimer = 1.05;
            const dLocal = distance2D(ai.pos, localPlayerRef.current.position);
            onTitanDoorBang(dLocal, getStereoPan(dLocal));
            onDamageDoor(blockingDoor.id, 38);
          }
        } else {
          ai.slammingDoorId = null;
        }

        // 8. Smooth A* Following + 3-Ray Whisker Steering + Collision Slide
        if (ai.path.length > 0 && speed > 0) {
          const next = ai.path[0];
          const dx = next[0] - ai.pos[0];
          const dz = next[2] - ai.pos[2];
          const dist = Math.hypot(dx, dz);

          if (dist < 0.75) {
            ai.path.shift();
          } else {
            let dirX = dx / dist;
            let dirZ = dz / dist;

            // 3-ray whisker obstacle clearance check (prevents snagging on prop corners!)
            const feelDist = 1.05;
            if (!isNavWalkable(ai.pos[0] + dirX * feelDist, ai.pos[2] + dirZ * feelDist)) {
              const ang = Math.atan2(dirZ, dirX);
              const lAng = ang + 0.7;
              const rAng = ang - 0.7;
              const lOk = isNavWalkable(ai.pos[0] + Math.cos(lAng) * feelDist, ai.pos[2] + Math.sin(lAng) * feelDist);
              const rOk = isNavWalkable(ai.pos[0] + Math.cos(rAng) * feelDist, ai.pos[2] + Math.sin(rAng) * feelDist);
              if (lOk) {
                dirX = Math.cos(lAng);
                dirZ = Math.sin(lAng);
              } else if (rOk) {
                dirX = Math.cos(rAng);
                dirZ = Math.sin(rAng);
              }
            }

            const move = Math.min(dist, speed * dt);
            const [cx, cz] = resolveCircleCollision(
              ai.pos[0] + dirX * move,
              ai.pos[2] + dirZ * move,
              0.62,
              exitOpen,
              doors
            );
            ai.pos[0] = cx;
            ai.pos[2] = cz;

            const desiredRot = Math.atan2(dirX, dirZ);
            let diff = desiredRot - ai.rotY;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            ai.rotY += diff * Math.min(1, dt * 8.5);
          }

          // Anti-Stuck Watchdog: forces instant fresh A* repath if displaced < 0.22m in 0.45s
          ai.stuckTimer += dt;
          if (ai.stuckTimer >= 0.45) {
            const moved = distance2D(ai.pos, ai.stuckAnchor);
            ai.stuckAnchor = [ai.pos[0], 0, ai.pos[2]];
            ai.stuckTimer = 0;
            if (moved < 0.22 && !ai.slammingDoorId) {
              // Force repath around obstacle from fresh snapped cell
              ai.path = findSmartPath(ai.pos, ai.target, doors);
              // Gentle lateral sidestep perpendicular to current heading
              const sideX = Math.cos(ai.rotY) * 0.45;
              const sideZ = -Math.sin(ai.rotY) * 0.45;
              const [sx, sz] = resolveCircleCollision(ai.pos[0] + sideX, ai.pos[2] + sideZ, 0.62, exitOpen, doors);
              ai.pos[0] = sx;
              ai.pos[2] = sz;
            }
          }
        }

        // 9. Catch Check (cannot catch someone safely tucked inside a closed Locker!)
        if (ai.catchCooldown <= 0) {
          for (const p of candidates) {
            if (p.id === localPlayerRef.current.id && playerHiddenInLockerRef.current) continue;
            if (distance2D(ai.pos, p.position) < 1.75) {
              ai.catchCooldown = 5.0;
              ai.state = 'PATROL';
              ai.memoryWarning = null;
              ai.waypointIdx = (ai.waypointIdx + 5) % PATROL_WAYPOINTS.length;
              ai.path = findSmartPath(ai.pos, PATROL_WAYPOINTS[ai.waypointIdx], doors);
              onCatchPlayer(p.id);
              break;
            }
          }
        }

        const prevState = monsterStateRef.current.state;
        const prevWarn = monsterStateRef.current.memoryWarning;
        monsterStateRef.current = {
          position: [ai.pos[0], 0, ai.pos[2]],
          rotationY: ai.rotY,
          state: ai.state,
          targetPosition: ai.target,
          memoryWarning: ai.memoryWarning,
          speed,
          stepCount: monsterStateRef.current.stepCount,
          stunRemaining: 0,
          slammingDoorId: ai.slammingDoorId,
        };
        if (prevState !== ai.state || prevWarn !== ai.memoryWarning) {
          onStateChange?.(ai.state, ai.memoryWarning);
        }
      }
    } else {
      const sync = monsterStateRef.current;
      ai.pos[0] += (sync.position[0] - ai.pos[0]) * Math.min(1, dt * 10);
      ai.pos[2] += (sync.position[2] - ai.pos[2]) * Math.min(1, dt * 10);
      let diff = sync.rotationY - ai.rotY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ai.rotY += diff * Math.min(1, dt * 10);
      ai.state = sync.state;
      ai.memoryWarning = sync.memoryWarning;
      ai.stunRemaining = sync.stunRemaining;
      ai.slammingDoorId = sync.slammingDoorId;
    }

    const isHunt = ai.state === 'HUNT';
    const isStunned = ai.stunRemaining > 0;
    if (isHunt && !ai.wasHunting && !isStunned) {
      ai.wasHunting = true;
      onHuntStart();
    } else if (!isHunt && ai.wasHunting) {
      ai.wasHunting = false;
    }

    monsterPosRef.current = [ai.pos[0], 0, ai.pos[2]];

    if (groupRef.current) {
      const jitterX = isStunned ? (Math.random() - 0.5) * 0.14 : 0;
      const jitterZ = isStunned ? (Math.random() - 0.5) * 0.14 : 0;
      groupRef.current.position.set(ai.pos[0] + jitterX, 0, ai.pos[2] + jitterZ);
      groupRef.current.rotation.y = ai.rotY;
    }

    const activeSpeed = monsterStateRef.current.speed || 0;
    const isMoving = activeSpeed > 0.2 && !isStunned;
    const freq = isHunt ? 9.8 : isMoving ? 4.8 : 1.4;

    ai.stepPhase += dt * freq;
    const s = Math.sin(ai.stepPhase);
    const sign = s >= 0 ? 1 : -1;

    if (isMoving && sign !== ai.lastStepSign) {
      ai.lastStepSign = sign;
      const distToLocal = distance2D(ai.pos, localPlayerRef.current.position);
      if (distToLocal < 34) {
        onMonsterFootstep(distToLocal, getStereoPan(distToLocal));
        monsterStateRef.current.stepCount += 1;
      }
    }

    const strideAmp = isHunt ? 0.65 : isMoving ? 0.36 : 0.04;
    if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.rotation.x = isStunned ? 0.15 : s * strideAmp;
      rightLegRef.current.rotation.x = isStunned ? -0.15 : -s * strideAmp;
    }
    if (leftArmRef.current && rightArmRef.current) {
      if (ai.slammingDoorId) {
        const smash = Math.sin(t * 14) * 0.75;
        leftArmRef.current.rotation.x = -1.25 + smash;
        rightArmRef.current.rotation.x = -1.25 - smash;
      } else if (isStunned) {
        leftArmRef.current.rotation.x = 0.2 + Math.sin(t * 28) * 0.12;
        rightArmRef.current.rotation.x = 0.2 - Math.sin(t * 28) * 0.12;
      } else {
        leftArmRef.current.rotation.x = isHunt ? -0.58 + s * 0.48 : -s * 0.28;
        rightArmRef.current.rotation.x = isHunt ? -0.58 - s * 0.48 : s * 0.28;
      }
    }
    if (torsoRef.current) {
      const targetPitch = isStunned
        ? 0.48
        : isHunt
        ? 0.22
        : ai.state === 'SEARCH_MEMORY'
        ? 0.32
        : 0.06;
      torsoRef.current.rotation.x += (targetPitch - torsoRef.current.rotation.x) * Math.min(1, dt * 6);
      torsoRef.current.rotation.z = isMoving ? s * 0.05 : 0;
      torsoRef.current.position.y =
        (isStunned ? 1.48 : 1.78) + (isMoving ? Math.abs(s) * 0.09 : Math.sin(t * 1.8) * 0.03);
    }

    if (headRef.current) {
      ai.twitchTimer -= dt;
      if (ai.twitchTimer <= 0) {
        const range = isHunt ? 0.18 : ai.state === 'PATROL' ? 0.25 : 0.65;
        ai.twitchTargetY = (Math.random() - 0.5) * range * 1.5;
        ai.twitchTargetZ = (Math.random() - 0.5) * range * 0.45;
        ai.twitchTimer = isHunt ? 0.25 : 0.6 + Math.random() * 1.0;
      }
      headRef.current.rotation.y += (ai.twitchTargetY - headRef.current.rotation.y) * Math.min(1, dt * 10);
      headRef.current.rotation.z += (ai.twitchTargetZ - headRef.current.rotation.z) * Math.min(1, dt * 10);
    }

    // State-reactive Omega Core (ELECTRIC BLUE when EMP stunned!)
    const isAlert = ai.state === 'INVESTIGATE' || ai.state === 'SEARCH_MEMORY';
    if (isStunned) {
      const arc = 2.0 + Math.sin(t * 36) * 2.0;
      eyeMat.emissive.set('#38bdf8');
      eyeMat.emissiveIntensity = arc;
      omegaMat.emissive.set('#38bdf8');
      omegaMat.emissiveIntensity = arc;
      if (auraLightRef.current) {
        auraLightRef.current.color.set('#38bdf8');
        auraLightRef.current.intensity = 18 + Math.sin(t * 30) * 10;
      }
    } else {
      const pulse = isHunt ? 3.4 + Math.sin(t * 18) * 1.8 : isAlert ? 2.8 : 2.1;
      eyeMat.emissive.set(isHunt ? '#ff1744' : isAlert ? '#fb923c' : '#ef4444');
      eyeMat.emissiveIntensity = pulse;
      omegaMat.emissive.set(isHunt ? '#ff1744' : isAlert ? '#f59e0b' : '#dc2626');
      omegaMat.emissiveIntensity = isHunt ? 3.1 + Math.sin(t * 14) * 1.1 : 1.7;
      if (auraLightRef.current) {
        auraLightRef.current.color.set(isHunt ? '#ff1744' : isAlert ? '#f59e0b' : '#dc2626');
        auraLightRef.current.intensity = isHunt ? 22 + Math.sin(t * 18) * 8 : 14;
      }
    }
  });

  return (
    <group ref={groupRef} position={[0, 0, -14]}>
      <pointLight
        ref={auraLightRef}
        position={[0, 2.35, 0.75]}
        color="#dc2626"
        intensity={14}
        distance={14}
        decay={2}
      />

      <group ref={torsoRef} position={[0, 1.78, 0]}>
        <mesh castShadow receiveShadow position={[0, 0.36, 0]} material={armorMat}>
          <boxGeometry args={[1.28, 0.86, 0.74]} />
        </mesh>
        <mesh castShadow position={[-0.3, 0.44, 0.35]} rotation={[-0.12, 0.14, 0]} material={trimArmorMat}>
          <boxGeometry args={[0.56, 0.42, 0.22]} />
        </mesh>
        <mesh castShadow position={[0.3, 0.44, 0.35]} rotation={[-0.12, -0.14, 0]} material={trimArmorMat}>
          <boxGeometry args={[0.56, 0.42, 0.22]} />
        </mesh>
        <mesh position={[0, 0.38, 0.41]} material={omegaMat}>
          <octahedronGeometry args={[0.17, 0]} />
        </mesh>
        <mesh position={[-0.34, 0.16, 0.39]} rotation={[0, 0, 0.35]} material={omegaMat}>
          <boxGeometry args={[0.42, 0.04, 0.04]} />
        </mesh>
        <mesh position={[0.34, 0.16, 0.39]} rotation={[0, 0, -0.35]} material={omegaMat}>
          <boxGeometry args={[0.42, 0.04, 0.04]} />
        </mesh>
        <mesh castShadow position={[0, 0.42, -0.38]} material={armorMat}>
          <boxGeometry args={[1.18, 0.92, 0.34]} />
        </mesh>
        {[-0.12, 0.16, 0.44, 0.72].map((y, idx) => (
          <mesh key={idx} position={[0, y, -0.55]} rotation={[0.25, 0, 0]} material={omegaMat}>
            <boxGeometry args={[0.18, 0.12, 0.1]} />
          </mesh>
        ))}
        <mesh castShadow position={[0, -0.22, 0]} material={armorMat}>
          <boxGeometry args={[0.98, 0.44, 0.62]} />
        </mesh>
        <mesh castShadow position={[0, -0.44, 0.02]} material={trimArmorMat}>
          <boxGeometry args={[1.1, 0.2, 0.68]} />
        </mesh>
        <mesh position={[0, -0.44, 0.37]} material={omegaMat}>
          <boxGeometry args={[0.28, 0.14, 0.06]} />
        </mesh>
        <mesh castShadow position={[0, 0.82, -0.02]} material={trimArmorMat}>
          <cylinderGeometry args={[0.42, 0.58, 0.22, 8]} />
        </mesh>

        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.86, 0.58, 0]} rotation={[0, 0, -side * 0.26]}>
            <mesh castShadow material={armorMat}>
              <boxGeometry args={[0.62, 0.52, 0.78]} />
            </mesh>
            <mesh castShadow position={[side * 0.12, 0.24, 0]} rotation={[0, 0, -side * 0.18]} material={trimArmorMat}>
              <boxGeometry args={[0.56, 0.24, 0.68]} />
            </mesh>
            <mesh position={[side * 0.18, 0.06, 0.38]} material={omegaMat}>
              <boxGeometry args={[0.38, 0.055, 0.05]} />
            </mesh>
            <mesh castShadow position={[side * 0.16, 0.42, -0.06]} rotation={[-0.25, 0, -side * 0.4]} material={trimArmorMat}>
              <coneGeometry args={[0.14, 0.42, 4]} />
            </mesh>
          </group>
        ))}

        <group ref={headRef} position={[0, 1.12, 0.08]}>
          <mesh castShadow material={darkStoneSkinMat}>
            <boxGeometry args={[0.46, 0.48, 0.46]} />
          </mesh>
          <mesh castShadow position={[0, 0.1, 0.24]} material={armorMat}>
            <boxGeometry args={[0.5, 0.13, 0.12]} />
          </mesh>
          <mesh castShadow position={[0, -0.18, 0.16]} material={darkStoneSkinMat}>
            <boxGeometry args={[0.4, 0.18, 0.26]} />
          </mesh>
          <mesh castShadow position={[-0.24, -0.08, 0.06]} material={armorMat}>
            <boxGeometry args={[0.12, 0.32, 0.36]} />
          </mesh>
          <mesh castShadow position={[0.24, -0.08, 0.06]} material={armorMat}>
            <boxGeometry args={[0.12, 0.32, 0.36]} />
          </mesh>
          <mesh castShadow position={[0, 0.26, -0.02]} material={armorMat}>
            <boxGeometry args={[0.52, 0.18, 0.54]} />
          </mesh>
          <mesh castShadow position={[0, 0.4, -0.04]} material={trimArmorMat}>
            <boxGeometry args={[0.14, 0.18, 0.5]} />
          </mesh>
          <mesh position={[-0.12, 0.02, 0.24]} material={eyeMat}>
            <boxGeometry args={[0.11, 0.048, 0.05]} />
          </mesh>
          <mesh position={[0.12, 0.02, 0.24]} material={eyeMat}>
            <boxGeometry args={[0.11, 0.048, 0.05]} />
          </mesh>
        </group>

        <group ref={leftArmRef} position={[-0.88, 0.38, 0]}>
          <mesh castShadow position={[0, -0.34, 0]} material={darkStoneSkinMat}>
            <cylinderGeometry args={[0.22, 0.19, 0.62, 10]} />
          </mesh>
          <mesh castShadow position={[-0.04, -0.62, -0.06]} material={trimArmorMat}>
            <boxGeometry args={[0.3, 0.2, 0.3]} />
          </mesh>
          <mesh castShadow position={[0, -0.96, 0.08]} rotation={[-0.18, 0, 0]} material={armorMat}>
            <boxGeometry args={[0.34, 0.6, 0.34]} />
          </mesh>
          <mesh castShadow position={[0, -1.32, 0.16]} material={trimArmorMat}>
            <boxGeometry args={[0.38, 0.32, 0.4]} />
          </mesh>
          <mesh position={[0, -1.34, 0.37]} material={omegaMat}>
            <boxGeometry args={[0.28, 0.08, 0.06]} />
          </mesh>
        </group>

        <group ref={rightArmRef} position={[0.88, 0.38, 0]}>
          <mesh castShadow position={[0, -0.34, 0]} material={darkStoneSkinMat}>
            <cylinderGeometry args={[0.22, 0.19, 0.62, 10]} />
          </mesh>
          <mesh castShadow position={[0.04, -0.62, -0.06]} material={trimArmorMat}>
            <boxGeometry args={[0.3, 0.2, 0.3]} />
          </mesh>
          <mesh castShadow position={[0, -0.96, 0.08]} rotation={[-0.18, 0, 0]} material={armorMat}>
            <boxGeometry args={[0.34, 0.6, 0.34]} />
          </mesh>
          <mesh castShadow position={[0, -1.32, 0.16]} material={trimArmorMat}>
            <boxGeometry args={[0.38, 0.32, 0.4]} />
          </mesh>
          <mesh position={[0, -1.34, 0.37]} material={omegaMat}>
            <boxGeometry args={[0.28, 0.08, 0.06]} />
          </mesh>
        </group>
      </group>

      <group ref={leftLegRef} position={[-0.36, 1.32, 0]}>
        <mesh castShadow position={[0, -0.34, 0]} material={armorMat}>
          <boxGeometry args={[0.42, 0.72, 0.46]} />
        </mesh>
        <mesh castShadow position={[0, -0.7, 0.22]} material={trimArmorMat}>
          <boxGeometry args={[0.34, 0.24, 0.18]} />
        </mesh>
        <mesh castShadow position={[0, -0.98, 0]} material={armorMat}>
          <boxGeometry args={[0.38, 0.56, 0.42]} />
        </mesh>
        <mesh castShadow position={[0, -1.22, 0.12]} material={trimArmorMat}>
          <boxGeometry args={[0.44, 0.22, 0.64]} />
        </mesh>
      </group>

      <group ref={rightLegRef} position={[0.36, 1.32, 0]}>
        <mesh castShadow position={[0, -0.34, 0]} material={armorMat}>
          <boxGeometry args={[0.42, 0.72, 0.46]} />
        </mesh>
        <mesh castShadow position={[0, -0.7, 0.22]} material={trimArmorMat}>
          <boxGeometry args={[0.34, 0.24, 0.18]} />
        </mesh>
        <mesh castShadow position={[0, -0.98, 0]} material={armorMat}>
          <boxGeometry args={[0.38, 0.56, 0.42]} />
        </mesh>
        <mesh castShadow position={[0, -1.22, 0.12]} material={trimArmorMat}>
          <boxGeometry args={[0.44, 0.22, 0.64]} />
        </mesh>
      </group>
    </group>
  );
}
