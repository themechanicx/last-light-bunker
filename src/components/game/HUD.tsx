'use client';

import type {
  FuseItem,
  KeycardColor,
  KeyItem,
  MonsterAIState,
  PlayerPose,
  PlayerState,
  PlayerStatus,
  SecurityTerminal,
} from '@/types/game';
import type { MicTelemetry } from '@/hooks/useMicDetector';
import { EXIT_DOOR_POS, sampleNearbyWalls, VENT_HATCH_POS } from '@/lib/bunkerLayout';
import {
  AlertTriangle,
  BatteryCharging,
  BatteryLow,
  Eye,
  Flashlight,
  Heart,
  KeyRound,
  Lock,
  Menu,
  Mic,
  MicOff,
  Radio,
  ShieldAlert,
  Smartphone,
  Terminal,
  Users,
  Wind,
  X,
  Zap,
} from 'lucide-react';

export interface HudSnapshot {
  timeRemaining: number;
  fusesInserted: number;
  carriedFuses: number;
  terminalsHacked: number;
  keysOwned: KeycardColor[];
  strikesLeft: number; // Granny-style 3 attempts in Solo
  stamina: number;
  decoyCount: number;
  empCount: number;
  nightVisionOn: boolean;
  inLocker: boolean;
  lockerLabel: string | null;
  blackoutRemaining: number;
  generatorProgress: number;
  generatorPowered: boolean;
  exitOpen: boolean;
  ventEscapeOpen: boolean;
  battery: number;
  flashlightOn: boolean;
  oxygen: number;
  pose: PlayerPose;
  isHidden: boolean;
  hiddenSpotLabel: string | null;
  status: PlayerStatus;
  stasisRemaining: number;
  monsterDistance: number;
  monsterPos: [number, number, number];
  monsterState: MonsterAIState;
  monsterStunned: boolean;
  playerYaw: number;
  memoryWarning: string | null;
  interactLabel: string | null;
  interactProgress: number;
  pointerLocked: boolean;
  teammates: PlayerState[];
  localPos: [number, number, number];
  fuses: FuseItem[];
  terminals: SecurityTerminal[];
  keyItems: KeyItem[];
  toastBanner: string | null;
}

interface HUDProps {
  hud: HudSnapshot;
  mic: MicTelemetry;
  mode: 'solo' | 'coop';
  menuOpen: boolean;
  touchEnabled: boolean;
  onToggleMenu: () => void;
  onToggleTouch: () => void;
  onToggleNightVision: () => void;
  onThrowDecoy: () => void;
  onFireEmp: () => void;
  onRequestPointerLock: () => void;
  onAbort: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function MotionRadar({ hud }: { hud: HudSnapshot }) {
  const RANGE = 28;
  const SIZE = 96;
  const HALF = SIZE / 2;
  const [px, , pz] = hud.localPos;
  const cos = Math.cos(hud.playerYaw);
  const sin = Math.sin(hud.playerYaw);

  const project = (wx: number, wz: number): [number, number] | null => {
    const dx = wx - px;
    const dz = wz - pz;
    const rx = dx * cos - dz * sin;
    const rz = dx * sin + dz * cos;
    const d = Math.hypot(rx, rz);
    if (d > RANGE) return null;
    return [HALF + (rx / RANGE) * (HALF - 6), HALF + (rz / RANGE) * (HALF - 6)];
  };

  const walls = sampleNearbyWalls(px, pz, RANGE);
  const mPt = project(hud.monsterPos[0], hud.monsterPos[2]);
  const exitPt = project(EXIT_DOOR_POS[0], EXIT_DOOR_POS[2]);
  const ventPt = project(VENT_HATCH_POS[0], VENT_HATCH_POS[2]);

  return (
    <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-white/15 bg-black/65 backdrop-blur-md overflow-hidden shadow-xl">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full h-full">
        <circle cx={HALF} cy={HALF} r={HALF - 8} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <circle cx={HALF} cy={HALF} r={HALF * 0.48} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <line x1={HALF} y1={0} x2={HALF} y2={SIZE} stroke="rgba(255,255,255,0.06)" />
        <line x1={0} y1={HALF} x2={SIZE} y2={HALF} stroke="rgba(255,255,255,0.06)" />

        {/* Walls */}
        {walls.map(([wx, wz], i) => {
          const pt = project(wx, wz);
          if (!pt) return null;
          return <rect key={i} x={pt[0] - 2} y={pt[1] - 2} width={4} height={4} fill="rgba(148,163,184,0.35)" />;
        })}

        {/* Fuses */}
        {hud.fuses
          .filter((f) => !f.collected)
          .map((f) => {
            const pt = project(f.position[0], f.position[2]);
            if (!pt) return null;
            return <circle key={f.id} cx={pt[0]} cy={pt[1]} r={2.6} fill="#22d3ee" />;
          })}

        {/* Security Terminals */}
        {hud.terminals
          .filter((t) => !t.hacked)
          .map((t) => {
            const pt = project(t.position[0], t.position[2]);
            if (!pt) return null;
            return <rect key={t.id} x={pt[0] - 2.5} y={pt[1] - 2.5} width={5} height={5} fill="#f59e0b" />;
          })}

        {/* Keycards & Crowbar */}
        {hud.keyItems
          .filter((k) => !k.collected)
          .map((k) => {
            const pt = project(k.position[0], k.position[2]);
            if (!pt) return null;
            const c = k.kind === 'red' ? '#ef4444' : k.kind === 'blue' ? '#3b82f6' : '#facc15';
            return <circle key={k.id} cx={pt[0]} cy={pt[1]} r={2.2} fill={c} />;
          })}

        {/* Exits */}
        {exitPt && <circle cx={exitPt[0]} cy={exitPt[1]} r={3} fill={hud.exitOpen ? '#22c55e' : '#ef4444'} />}
        {ventPt && <circle cx={ventPt[0]} cy={ventPt[1]} r={2.8} fill={hud.ventEscapeOpen ? '#22c55e' : '#facc15'} />}

        {/* Titan Threat Blip */}
        {mPt && (
          <circle
            cx={mPt[0]}
            cy={mPt[1]}
            r={hud.monsterStunned ? 4.2 : 3.8}
            fill={hud.monsterStunned ? '#38bdf8' : '#ef4444'}
          />
        )}

        {/* Player arrow */}
        <polygon points={`${HALF},${HALF - 4} ${HALF - 3},${HALF + 3} ${HALF + 3},${HALF + 3}`} fill="#ffffff" />
      </svg>
    </div>
  );
}

export function HUD({
  hud,
  mic,
  mode,
  menuOpen,
  touchEnabled,
  onToggleMenu,
  onToggleTouch,
  onToggleNightVision,
  onThrowDecoy,
  onFireEmp,
  onRequestPointerLock,
  onAbort,
}: HUDProps) {
  const danger01 = Math.max(0, Math.min(1, (10 - hud.monsterDistance) / 8));
  const isHunting = hud.monsterState === 'HUNT' && !hud.monsterStunned;
  const lowTime = hud.timeRemaining <= 40;
  const lowOxy = hud.oxygen <= 25;

  let objectiveText = 'FIND 3 FUSES + HACK 1 TERMINAL (OR CROWBAR + GOLD KEY)';
  if (hud.exitOpen || hud.ventEscapeOpen) {
    objectiveText = hud.exitOpen ? 'ESCAPE NORTH AIRLOCK' : 'ESCAPE WEST VENT HATCH';
  } else if (hud.fusesInserted >= 3 && hud.terminalsHacked >= 1) {
    objectiveText = 'HOLD [E/SPACE] AT CENTRAL REACTOR';
  } else if (hud.fusesInserted >= 3 && hud.terminalsHacked === 0) {
    objectiveText = 'HACK A SECURITY TERMINAL (MAINFRAME OR COMMS)';
  } else if (hud.carriedFuses > 0) {
    objectiveText = `INSERT ${hud.carriedFuses} FUSE${hud.carriedFuses > 1 ? 'S' : ''} AT REACTOR`;
  }

  const micBarColor =
    mic.zone === 'red' ? 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.8)]' : mic.zone === 'yellow' ? 'bg-amber-400' : 'bg-zinc-200';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none">
      {/* Outlast-style Phosphor Green Night Vision Overlay */}
      {hud.nightVisionOn && (
        <div
          className="fixed inset-0 mix-blend-screen pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(34,197,94,0.22) 0%, rgba(5,46,22,0.58) 100%)',
            boxShadow: 'inset 0 0 110px rgba(0,0,0,0.85)',
          }}
        />
      )}

      {/* Slatted Steel Hiding Locker Overlay */}
      {hud.inLocker && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'repeating-linear-gradient(to bottom, rgba(0,0,0,0.92) 0px, rgba(0,0,0,0.92) 26px, transparent 26px, transparent 48px)',
            boxShadow: 'inset 0 0 140px 60px rgba(0,0,0,0.96)',
          }}
        >
          <div className="absolute top-24 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/80 border border-white/15 font-mono text-[10px] tracking-[0.2em] text-zinc-300">
            HIDING IN {hud.lockerLabel ?? 'LOCKER'} · [E] EXIT
          </div>
        </div>
      )}

      {/* Proximity crimson danger vignette */}
      {(danger01 > 0 || isHunting) && (
        <div
          className="fixed inset-0 transition-opacity duration-150"
          style={{
            opacity: isHunting ? Math.max(0.5, danger01) : danger01 * 0.85,
            background: 'radial-gradient(circle at center, transparent 48%, rgba(185,28,28,0.52) 100%)',
          }}
        />
      )}

      {isHunting && <div className="animate-strobe-red fixed inset-0 bg-red-700/15 mix-blend-screen" />}

      {/* Top Bar */}
      <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
        {/* Top Left: Motion Tracker Radar + Threat Pill */}
        <div className="flex items-start gap-2.5">
          <MotionRadar hud={hud} />
          <div className="hidden sm:flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 border border-white/10 backdrop-blur-md">
              <span
                className={`w-2 h-2 rounded-full ${
                  hud.monsterStunned
                    ? 'bg-sky-400 animate-ping'
                    : isHunting
                    ? 'bg-red-500 animate-ping'
                    : hud.monsterState === 'PATROL'
                    ? 'bg-zinc-400'
                    : 'bg-amber-400 animate-pulse'
                }`}
              />
              <span className="font-mono text-[10px] tracking-[0.14em] text-zinc-200">
                {hud.monsterStunned ? 'STUNNED' : hud.monsterState}
              </span>
              <span className="font-mono text-[10px] font-bold text-red-400">
                {hud.monsterDistance < 32 ? `${hud.monsterDistance.toFixed(0)}m` : 'FAR'}
              </span>
            </div>

            {mode === 'solo' && (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/60 border border-white/10">
                {[0, 1, 2].map((i) => (
                  <Heart
                    key={i}
                    className={`w-3 h-3 ${
                      i < hud.strikesLeft ? 'text-red-500 fill-red-500' : 'text-zinc-700'
                    }`}
                  />
                ))}
              </div>
            )}

            {hud.keysOwned.length > 0 && (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/60 border border-white/10">
                <KeyRound className="w-3 h-3 text-zinc-400" />
                {hud.keysOwned.map((k) => (
                  <span
                    key={k}
                    className={`w-2.5 h-2.5 rounded-full ${
                      k === 'red'
                        ? 'bg-red-500'
                        : k === 'blue'
                        ? 'bg-blue-500'
                        : k === 'gold'
                        ? 'bg-yellow-400'
                        : 'bg-orange-400'
                    }`}
                    title={k.toUpperCase()}
                  />
                ))}
              </div>
            )}

            {mode === 'coop' && hud.teammates.length > 0 && (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/60 border border-white/10 font-mono text-[10px] text-zinc-300">
                <Users className="w-3 h-3" />
                {hud.teammates.length + 1}/4
              </div>
            )}
          </div>
        </div>

        {/* Top Center: Timer, Fuses & Terminal Override */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2.5 sm:gap-3.5 px-3 sm:px-4 py-1.5 rounded-full bg-black/65 border border-white/10 backdrop-blur-md">
            <span className={`font-mono text-sm sm:text-lg font-bold tracking-[0.08em] ${lowTime ? 'text-red-400 animate-pulse' : 'text-white'}`}>
              {formatTime(hud.timeRemaining)}
            </span>
            <span className="h-3.5 w-px bg-white/15" />
            <div className="flex items-center gap-1">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className={`w-2.5 h-3.5 rounded-[3px] border flex items-center justify-center ${
                    idx < hud.fusesInserted
                      ? 'bg-cyan-400 border-cyan-200'
                      : idx < hud.fusesInserted + hud.carriedFuses
                      ? 'bg-amber-400 border-amber-200 animate-pulse'
                      : 'bg-white/5 border-white/20'
                  }`}
                >
                  <Zap className="w-2 h-2 text-black" />
                </div>
              ))}
            </div>
            <span className="h-3.5 w-px bg-white/15" />
            <div className="flex items-center gap-1 font-mono text-[10px]">
              <Terminal className={`w-3 h-3 ${hud.terminalsHacked >= 1 ? 'text-emerald-400' : 'text-amber-400'}`} />
              <span className={hud.terminalsHacked >= 1 ? 'text-emerald-300' : 'text-amber-200'}>
                {hud.terminalsHacked}/1
              </span>
            </div>
          </div>

          <span
            className={`px-2.5 py-0.5 rounded-full font-mono text-[9px] sm:text-[10px] tracking-[0.14em] border backdrop-blur-sm text-center max-w-[260px] sm:max-w-none ${
              hud.blackoutRemaining > 0
                ? 'bg-red-950/90 border-red-400/70 text-red-100 animate-pulse'
                : hud.exitOpen || hud.ventEscapeOpen
                ? 'bg-emerald-950/85 border-emerald-400/60 text-emerald-200 animate-pulse'
                : isHunting
                ? 'bg-red-950/90 border-red-500/70 text-red-200'
                : 'bg-black/55 border-white/10 text-zinc-200'
            }`}
          >
            {hud.blackoutRemaining > 0
              ? `BLACKOUT ${Math.ceil(hud.blackoutRemaining)}s — PRESS [N] FOR NIGHT VISION`
              : isHunting
              ? 'HUNT ACTIVE — SLAM DOORS / [X] EMP / [G] DECOY'
              : objectiveText}
          </span>

          {hud.memoryWarning && (
            <div className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-950/85 border border-amber-400/60 text-amber-200 font-mono text-[9px] animate-pulse">
              <AlertTriangle className="w-3 h-3" />
              {hud.memoryWarning}
            </div>
          )}

          {hud.toastBanner && (
            <div className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-zinc-900/90 border border-cyan-400/50 text-cyan-200 font-mono text-[10px]">
              <Radio className="w-3 h-3" />
              {hud.toastBanner}
            </div>
          )}
        </div>

        {/* Top Right: Non-blocking Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {!touchEnabled && (
            <button
              type="button"
              onClick={onRequestPointerLock}
              className="hidden md:flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-black/55 hover:bg-white/10 border border-white/15 text-zinc-300 font-mono text-[10px] cursor-pointer"
            >
              <Lock className="w-3 h-3" />
              {hud.pointerLocked ? 'LOCKED' : 'LOCK'}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTouch}
            className={`p-1.5 rounded-full border cursor-pointer ${
              touchEnabled ? 'bg-white/20 border-white/40 text-white' : 'bg-black/55 border-white/15 text-zinc-400'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleMenu}
            className="p-1.5 rounded-full bg-black/55 hover:bg-white/10 border border-white/15 text-zinc-200 cursor-pointer"
          >
            <Menu className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center Reticle & Interact Prompt */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-2.5">
        <div className={`w-1.5 h-1.5 rounded-full ${hud.interactLabel ? 'bg-cyan-300 scale-150' : 'bg-white/60'}`} />
        {hud.interactLabel && (
          <div className="flex flex-col items-center gap-1 px-3.5 py-1.5 rounded-full bg-black/80 border border-white/20 backdrop-blur-md">
            <span className="font-mono text-[10px] sm:text-xs font-semibold tracking-wider text-white">
              {hud.interactLabel}
            </span>
            {hud.interactProgress > 0 && (
              <div className="w-32 h-1 bg-white/15 rounded-full overflow-hidden">
                <div className="h-full bg-cyan-300" style={{ width: `${Math.min(100, hud.interactProgress * 100)}%` }} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Compact Status & Gadget Bar */}
      <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
        {/* Battery, Air & Stamina */}
        <div className="flex items-center gap-2 sm:gap-3 px-3 py-2 rounded-full bg-black/65 border border-white/10 backdrop-blur-md">
          <div className="flex items-center gap-1">
            {hud.battery < 20 ? (
              <BatteryLow className="w-3.5 h-3.5 text-red-400" />
            ) : hud.flashlightOn ? (
              <Flashlight className="w-3.5 h-3.5 text-white" />
            ) : (
              <BatteryCharging className="w-3.5 h-3.5 text-zinc-400" />
            )}
            <span className="font-mono text-[10px] text-zinc-200">{Math.round(hud.battery)}%</span>
          </div>
          <span className="h-3 w-px bg-white/15" />
          <div className="flex items-center gap-1">
            <Wind className={`w-3.5 h-3.5 ${lowOxy ? 'text-red-400 animate-pulse' : 'text-zinc-300'}`} />
            <span className={`font-mono text-[10px] ${lowOxy ? 'text-red-400 font-bold' : 'text-zinc-200'}`}>
              {Math.round(hud.oxygen)}%
            </span>
          </div>
          <span className="h-3 w-px bg-white/15 hidden sm:block" />
          <div className="hidden sm:flex items-center gap-1.5">
            <span className="font-mono text-[9px] text-zinc-400">STM</span>
            <div className="w-12 h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div className="h-full bg-amber-300" style={{ width: `${Math.round(hud.stamina)}%` }} />
            </div>
          </div>
        </div>

        {/* Desktop Interactive Gadget Quick-Bar */}
        {!touchEnabled && (
          <div className="pointer-events-auto hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 border border-white/10 backdrop-blur-md font-mono text-[10px]">
            <button
              type="button"
              onClick={onThrowDecoy}
              disabled={hud.decoyCount <= 0}
              className="px-2 py-0.5 rounded-full border border-rose-500/40 text-rose-200 disabled:opacity-35 cursor-pointer hover:bg-rose-950/50"
            >
              [G] DECOY ({hud.decoyCount})
            </button>
            <button
              type="button"
              onClick={onFireEmp}
              disabled={hud.empCount <= 0}
              className="px-2 py-0.5 rounded-full border border-sky-400/50 text-sky-200 disabled:opacity-35 cursor-pointer hover:bg-sky-950/50"
            >
              [X] EMP ({hud.empCount})
            </button>
            <button
              type="button"
              onClick={onToggleNightVision}
              className={`px-2 py-0.5 rounded-full border flex items-center gap-1 cursor-pointer ${
                hud.nightVisionOn ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200' : 'border-white/15 text-zinc-300'
              }`}
            >
              <Eye className="w-3 h-3" />
              [N] NV
            </button>
          </div>
        )}

        {/* Mic Decibel Pill */}
        <div className="flex items-center gap-2 px-3 py-2 rounded-full bg-black/65 border border-white/10 backdrop-blur-md">
          {mic.micStatus === 'active' ? (
            <Mic className={`w-3.5 h-3.5 ${mic.zone === 'red' ? 'text-red-400' : 'text-zinc-200'}`} />
          ) : (
            <MicOff className="w-3.5 h-3.5 text-zinc-500" />
          )}
          <div className="relative w-14 sm:w-20 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className={`h-full transition-all duration-75 ${micBarColor}`} style={{ width: `${mic.normalized}%` }} />
            <div className="absolute top-0 bottom-0 w-px bg-red-400" style={{ left: '75%' }} />
          </div>
          <span className={`font-mono text-[10px] font-bold ${mic.zone === 'red' ? 'text-red-400' : 'text-zinc-200'}`}>
            {mic.db}dB
          </span>
        </div>
      </div>

      {hud.status === 'downed' && (
        <div className="fixed inset-0 bg-red-950/60 border-4 border-red-600/80 flex flex-col items-center justify-center z-30">
          <ShieldAlert className="w-12 h-12 text-red-400 animate-pulse mb-2" />
          <h2 className="font-mono text-2xl sm:text-3xl font-black tracking-[0.22em] text-red-100">
            TRAPPED IN STASIS
          </h2>
          <p className="font-mono text-xs sm:text-sm text-red-300 mt-1.5">
            VOICE CUT · {Math.ceil(hud.stasisRemaining)}s REMAINING
          </p>
        </div>
      )}

      {menuOpen && (
        <div className="pointer-events-auto fixed inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#08090c] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <span className="font-mono text-xs tracking-[0.25em] text-zinc-400">MISSION PAUSED</span>
              <button type="button" onClick={onToggleMenu} className="p-1 text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-zinc-300 border-y border-white/10 py-4 mb-4">
              <span><b className="text-white">WASD / IJKL</b> Move</span>
              <span><b className="text-white">Arrows / Q,R</b> Turn</span>
              <span><b className="text-white">E / Space</b> Use / Locker</span>
              <span><b className="text-white">Shift</b> Sprint</span>
              <span><b className="text-white">F / T</b> Flashlight</span>
              <span><b className="text-emerald-300">N</b> Night Vision</span>
              <span><b className="text-rose-300">G / 1</b> Throw Decoy</span>
              <span><b className="text-sky-300">X / 2</b> EMP Stun</span>
              <span><b className="text-white">C / Ctrl</b> Crouch / Glass</span>
              <span><b className="text-red-400">Hold V / H</b> Cough</span>
            </div>
            <p className="font-mono text-[10px] text-zinc-400 mb-4 leading-relaxed">
              <b className="text-white">2 ESCAPE ROUTES:</b><br />
              1. North Airlock: 3 Fuses + 1 Terminal + Power Core<br />
              2. West Vent Hatch: Crowbar + Gold Keycard
            </p>
            <div className="flex flex-col gap-2">
              <button type="button" onClick={onToggleMenu} className="w-full py-3 rounded-full bg-white text-black font-mono text-xs font-bold tracking-[0.2em] cursor-pointer">
                RESUME
              </button>
              <button type="button" onClick={onAbort} className="w-full py-2.5 rounded-full border border-red-500/40 text-red-300 font-mono text-xs tracking-[0.2em] cursor-pointer">
                EXIT TO TITLE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
