'use client';

import { useRef, useState } from 'react';
import { Eye, Flashlight, Hand, Mic, PersonStanding, Radio, Zap } from 'lucide-react';

export interface TouchInputState {
  moveX: number;
  moveY: number;
  sprint: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
  holdUse: boolean;
  holdCough: boolean;
}

interface TouchControlsProps {
  touchInputRef: React.MutableRefObject<TouchInputState>;
  canInteract: boolean;
  flashlightOn: boolean;
  nightVisionOn: boolean;
  isCrouched: boolean;
  decoyCount: number;
  empCount: number;
  onToggleFlashlight: () => void;
  onToggleNightVision: () => void;
  onToggleCrouch: () => void;
  onThrowDecoy: () => void;
  onFireEmp: () => void;
}

export function TouchControls({
  touchInputRef,
  canInteract,
  flashlightOn,
  nightVisionOn,
  isCrouched,
  decoyCount,
  empCount,
  onToggleFlashlight,
  onToggleNightVision,
  onToggleCrouch,
  onThrowDecoy,
  onFireEmp,
}: TouchControlsProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [isSprinting, setIsSprinting] = useState(false);
  const joyTouchIdRef = useRef<number | null>(null);
  const joyCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookTouchIdRef = useRef<number | null>(null);
  const lastLookRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const MAX_RADIUS = 46;

  const onJoyStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const touch = e.changedTouches[0];
    if (!touch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    joyTouchIdRef.current = touch.identifier;
    joyCenterRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };

  const onJoyMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== joyTouchIdRef.current) continue;
      let dx = t.clientX - joyCenterRef.current.x;
      let dy = t.clientY - joyCenterRef.current.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, MAX_RADIUS);
      if (dist > 0.001) {
        dx = (dx / dist) * clamped;
        dy = (dy / dist) * clamped;
      }
      setKnob({ x: dx, y: dy });
      const sprint = clamped / MAX_RADIUS > 0.82;
      setIsSprinting(sprint);
      touchInputRef.current.moveX = dx / MAX_RADIUS;
      touchInputRef.current.moveY = -dy / MAX_RADIUS;
      touchInputRef.current.sprint = sprint;
    }
  };

  const onJoyEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchIdRef.current) {
        joyTouchIdRef.current = null;
        setKnob({ x: 0, y: 0 });
        setIsSprinting(false);
        touchInputRef.current.moveX = 0;
        touchInputRef.current.moveY = 0;
        touchInputRef.current.sprint = false;
      }
    }
  };

  const onLookStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.changedTouches[0];
    if (!touch || lookTouchIdRef.current !== null) return;
    lookTouchIdRef.current = touch.identifier;
    lastLookRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const onLookMove = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== lookTouchIdRef.current) continue;
      const dx = t.clientX - lastLookRef.current.x;
      const dy = t.clientY - lastLookRef.current.y;
      lastLookRef.current = { x: t.clientX, y: t.clientY };
      touchInputRef.current.lookDeltaX += dx;
      touchInputRef.current.lookDeltaY += dy;
    }
  };

  const onLookEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchIdRef.current) {
        lookTouchIdRef.current = null;
      }
    }
  };

  return (
    <div className="fixed inset-0 z-30 pointer-events-none select-none">
      {/* Right-half touch drag-to-look */}
      <div
        className="pointer-events-auto absolute top-16 bottom-0 right-0 w-1/2"
        style={{ touchAction: 'none' }}
        onTouchStart={onLookStart}
        onTouchMove={onLookMove}
        onTouchEnd={onLookEnd}
        onTouchCancel={onLookEnd}
      />

      {/* Left Virtual Analog Joystick */}
      <div
        className="pointer-events-auto absolute bottom-16 left-4 w-28 h-28 sm:w-32 sm:h-32 rounded-full border border-white/20 bg-black/35 backdrop-blur-md flex items-center justify-center shadow-2xl"
        style={{ touchAction: 'none' }}
        onTouchStart={onJoyStart}
        onTouchMove={onJoyMove}
        onTouchEnd={onJoyEnd}
        onTouchCancel={onJoyEnd}
      >
        <div
          className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors ${
            isSprinting
              ? 'bg-red-500/50 border-red-300 shadow-[0_0_16px_rgba(239,68,68,0.65)]'
              : 'bg-white/20 border-white/40'
          }`}
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        >
          <span className="font-mono text-[8px] tracking-widest text-white/90">
            {isSprinting ? 'RUN' : 'MOVE'}
          </span>
        </div>
      </div>

      {/* Right Ergonomic Glass Button Cluster */}
      <div
        className="pointer-events-auto absolute bottom-16 right-3 grid grid-cols-3 gap-2"
        style={{ touchAction: 'none' }}
      >
        <button
          type="button"
          onClick={onThrowDecoy}
          disabled={decoyCount <= 0}
          className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-rose-400/50 bg-rose-950/45 disabled:opacity-35 backdrop-blur-md flex flex-col items-center justify-center font-mono text-[8px] text-rose-100 active:scale-95"
        >
          <Radio className="w-3.5 h-3.5" />
          DECOY
          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-[9px] font-bold flex items-center justify-center text-white">
            {decoyCount}
          </span>
        </button>

        <button
          type="button"
          onClick={onFireEmp}
          disabled={empCount <= 0}
          className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-full border disabled:opacity-35 backdrop-blur-md flex flex-col items-center justify-center font-mono text-[8px] active:scale-95 ${
            empCount > 0
              ? 'border-sky-300 bg-sky-900/55 text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.5)]'
              : 'border-white/15 bg-black/40 text-zinc-400'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          EMP
          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-sky-500 text-[9px] font-bold flex items-center justify-center text-black">
            {empCount}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleNightVision}
          className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border backdrop-blur-md flex flex-col items-center justify-center font-mono text-[8px] active:scale-95 ${
            nightVisionOn
              ? 'border-emerald-300 bg-emerald-800/60 text-emerald-100'
              : 'border-white/20 bg-black/45 text-zinc-200'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          NV
        </button>

        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            touchInputRef.current.holdUse = true;
          }}
          onTouchEnd={(e) => {
            e.stopPropagation();
            touchInputRef.current.holdUse = false;
          }}
          onTouchCancel={() => {
            touchInputRef.current.holdUse = false;
          }}
          className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border backdrop-blur-md flex flex-col items-center justify-center font-mono text-[8px] active:scale-95 ${
            canInteract
              ? 'bg-emerald-500/45 border-emerald-300 text-white shadow-[0_0_16px_rgba(16,185,129,0.7)] animate-pulse'
              : 'bg-black/45 border-white/20 text-zinc-200'
          }`}
        >
          <Hand className="w-3.5 h-3.5" />
          USE
        </button>

        <button
          type="button"
          onClick={onToggleFlashlight}
          className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border backdrop-blur-md flex flex-col items-center justify-center font-mono text-[8px] active:scale-95 ${
            flashlightOn
              ? 'bg-white/25 border-white/60 text-white'
              : 'bg-black/45 border-white/20 text-zinc-400'
          }`}
        >
          <Flashlight className="w-3.5 h-3.5" />
          LIGHT
        </button>

        <button
          type="button"
          onClick={onToggleCrouch}
          className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border backdrop-blur-md flex flex-col items-center justify-center font-mono text-[8px] active:scale-95 ${
            isCrouched
              ? 'bg-amber-500/35 border-amber-300 text-amber-100'
              : 'bg-black/45 border-white/20 text-zinc-200'
          }`}
        >
          <PersonStanding className="w-3.5 h-3.5" />
          HIDE
        </button>

        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            touchInputRef.current.holdCough = true;
          }}
          onTouchEnd={(e) => {
            e.stopPropagation();
            touchInputRef.current.holdCough = false;
          }}
          onTouchCancel={() => {
            touchInputRef.current.holdCough = false;
          }}
          className="col-span-3 h-9 rounded-full border border-red-500/45 bg-red-950/45 backdrop-blur-md flex items-center justify-center gap-1.5 font-mono text-[9px] tracking-widest text-red-200 active:bg-red-600/60"
        >
          <Mic className="w-3 h-3" />
          HOLD FOR SONAR
        </button>
      </div>
    </div>
  );
}
