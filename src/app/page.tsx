'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  FuseItem,
  GameMode,
  GamePhase,
  MatchSummary,
  MatchWorldState,
  PeerMessage,
  PlayerState,
  SonarWaveEvent,
  Vec3,
} from '@/types/game';
import { pickRandomFuses, SPAWN_POSITIONS } from '@/lib/bunkerLayout';
import { useMicDetector } from '@/hooks/useMicDetector';
import { useProceduralAudio } from '@/hooks/useProceduralAudio';
import { usePeerMultiplayer } from '@/hooks/usePeerMultiplayer';
import { ShareCardGenerator } from '@/components/game/ShareCardGenerator';
import {
  Check,
  Copy,
  Mic,
  MicOff,
  Play,
  Radio,
  Sliders,
  Users,
  Volume2,
  X,
} from 'lucide-react';

const GameCanvas = dynamic(() => import('@/components/game/GameCanvas'), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 bg-[#050507] flex flex-col items-center justify-center font-mono text-zinc-400">
      <div className="w-8 h-8 border border-white/20 border-t-red-600 rounded-full animate-spin mb-4" />
      <span className="tracking-[0.28em] text-[11px]">ENTERING BUNKER</span>
    </div>
  ),
});

interface AcousticRipple {
  r: number;
  maxR: number;
  alpha: number;
  color: string;
}

/**
 * Interactive A24-style Horror Acoustic Landing Backdrop
 * - Colossal Titan silhouette hidden deep in drifting darkness
 * - Two glowing crimson eyes smoothly track your mouse cursor or touch finger
 * - Speaking into your mic or clicking "MAKE A SOUND" emits expanding crimson sonar rings
 *   and makes the Titan's eyes flare menacingly and loom closer!
 */
function HorrorAcousticBackdrop({
  normalizedRef,
  pulseTrigger,
}: {
  normalizedRef: React.MutableRefObject<number>;
  pulseTrigger: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.42 });
  const eyeTrackRef = useRef({ x: 0.5, y: 0.42 });
  const threatRef = useRef(0);
  const ripplesRef = useRef<AcousticRipple[]>([]);
  const lastAutoRippleRef = useRef(0);

  useEffect(() => {
    if (pulseTrigger > 0) {
      threatRef.current = Math.min(1, threatRef.current + 0.95);
      ripplesRef.current.push({
        r: 24,
        maxR: Math.max(window.innerWidth, window.innerHeight) * 0.62,
        alpha: 0.9,
        color: '#dc2626',
      });
    }
  }, [pulseTrigger]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointerRef.current.x = e.clientX / Math.max(1, window.innerWidth);
      pointerRef.current.y = e.clientY / Math.max(1, window.innerHeight);
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    // Subtle floating dust particles
    const motes = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      s: 0.6 + Math.random() * 1.4,
      vx: (Math.random() - 0.5) * 0.00018,
      vy: -0.0001 - Math.random() * 0.00025,
      a: 0.08 + Math.random() * 0.22,
    }));

    let rafId = 0;
    const render = (now: number) => {
      const W = canvas.width;
      const H = canvas.height;
      const t = now * 0.001;
      const micNorm = normalizedRef.current / 100;

      // Live mic spikes wake the Titan & trigger ripples automatically!
      if (micNorm > 0.35 && now - lastAutoRippleRef.current > 380) {
        lastAutoRippleRef.current = now;
        threatRef.current = Math.min(1, threatRef.current + micNorm * 0.8);
        ripplesRef.current.push({
          r: 18,
          maxR: Math.max(W, H) * (0.28 + micNorm * 0.45),
          alpha: 0.45 + micNorm * 0.45,
          color: micNorm > 0.7 ? '#ef4444' : '#f87171',
        });
      }
      threatRef.current = Math.max(0, threatRef.current - 0.012);

      // Smooth eye gaze tracking
      eyeTrackRef.current.x += (pointerRef.current.x - eyeTrackRef.current.x) * 0.06;
      eyeTrackRef.current.y += (pointerRef.current.y - eyeTrackRef.current.y) * 0.06;

      // Base matte obsidian darkness
      ctx.fillStyle = '#050507';
      ctx.fillRect(0, 0, W, H);

      // Subtle atmospheric crimson back-glow pulsing with threat / breathing
      const cx = W / 2;
      const cy = H * 0.43;
      const breathe = 0.5 + 0.5 * Math.sin(t * 1.15);
      const threat = threatRef.current;
      const glowRadius = Math.min(W, H) * (0.48 + threat * 0.16);
      const bgGlow = ctx.createRadialGradient(cx, cy, 10, cx, cy, glowRadius);
      bgGlow.addColorStop(0, `rgba(153, 27, 27, ${0.14 + breathe * 0.07 + threat * 0.28})`);
      bgGlow.addColorStop(0.55, `rgba(69, 10, 10, ${0.08 + threat * 0.12})`);
      bgGlow.addColorStop(1, 'rgba(5, 5, 7, 0)');
      ctx.fillStyle = bgGlow;
      ctx.fillRect(0, 0, W, H);

      // Looming Colossal Titan Warlord Silhouette in background mist
      const scale = Math.min(W, H) * (0.00095 + threat * 0.00018);
      const shakeX = threat > 0.2 ? (Math.random() - 0.5) * threat * 4 : 0;
      const shakeY = threat > 0.2 ? (Math.random() - 0.5) * threat * 3 : 0;
      ctx.save();
      ctx.translate(cx + shakeX, cy + 55 * scale + breathe * 6 + shakeY);
      ctx.scale(scale, scale);

      // Bulky dark shoulder silhouette (Thanos/Darkseid-style broad armored shoulders)
      ctx.fillStyle = `rgba(10, 10, 14, ${0.88 - threat * 0.12})`;
      ctx.beginPath();
      ctx.moveTo(-420, 480);
      ctx.quadraticCurveTo(-410, 120, -290, -20);
      ctx.lineTo(-190, -60);
      ctx.lineTo(-110, -145);
      ctx.lineTo(-95, -260);
      ctx.quadraticCurveTo(0, -340, 95, -260);
      ctx.lineTo(110, -145);
      ctx.lineTo(190, -60);
      ctx.lineTo(290, -20);
      ctx.quadraticCurveTo(410, 120, 420, 480);
      ctx.closePath();
      ctx.fill();

      // Subtle rim glow along broad pauldrons
      ctx.strokeStyle = `rgba(220, 38, 38, ${0.14 + threat * 0.35})`;
      ctx.lineWidth = 4;
      ctx.stroke();

      // Faint glowing chest Omega core
      ctx.fillStyle = `rgba(220, 38, 38, ${0.08 + breathe * 0.08 + threat * 0.48})`;
      ctx.beginPath();
      ctx.moveTo(0, 65);
      ctx.lineTo(28, 108);
      ctx.lineTo(0, 152);
      ctx.lineTo(-28, 108);
      ctx.closePath();
      ctx.fill();

      // Two tracking blazing crimson eyes!
      const gx = (eyeTrackRef.current.x - 0.5) * 26;
      const gy = (eyeTrackRef.current.y - 0.42) * 16;
      const eyeAlpha = 0.42 + breathe * 0.25 + threat * 0.55;
      const eyeBlur = 16 + threat * 28;
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = eyeBlur;
      ctx.fillStyle = `rgba(255, 40, 40, ${Math.min(1, eyeAlpha)})`;
      // Left angled visor-like Titan eye
      ctx.beginPath();
      ctx.moveTo(-66 + gx, -214 + gy);
      ctx.lineTo(-22 + gx, -204 + gy);
      ctx.lineTo(-26 + gx, -193 + gy);
      ctx.lineTo(-62 + gx, -202 + gy);
      ctx.closePath();
      ctx.fill();
      // Right angled Titan eye
      ctx.beginPath();
      ctx.moveTo(66 + gx, -214 + gy);
      ctx.lineTo(22 + gx, -204 + gy);
      ctx.lineTo(26 + gx, -193 + gy);
      ctx.lineTo(62 + gx, -202 + gy);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();

      // Expanding acoustic sonar ripples
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rp = ripplesRef.current[i];
        rp.r += 9 + threat * 6;
        rp.alpha *= 0.968;
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = Math.max(0, rp.alpha);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (rp.alpha < 0.02 || rp.r > rp.maxR) {
          ripplesRef.current.splice(i, 1);
        }
      }

      // Soft ambient drifting dust motes
      for (const m of motes) {
        m.x = (m.x + m.vx + 1) % 1;
        m.y = (m.y + m.vy + 1) % 1;
        ctx.fillStyle = `rgba(255,255,255,${m.a})`;
        ctx.beginPath();
        ctx.arc(m.x * W, m.y * H, m.s, 0, Math.PI * 2);
        ctx.fill();
      }

      // Sweeping subtle flashlight vignette following cursor/finger
      const fx = eyeTrackRef.current.x * W;
      const fy = eyeTrackRef.current.y * H;
      const vig = ctx.createRadialGradient(fx, fy, 40, fx, fy, Math.max(W, H) * 0.65);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.68)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [normalizedRef]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    />
  );
}

export default function HomePage() {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [mode, setMode] = useState<GameMode>('solo');
  const [coopOpen, setCoopOpen] = useState(false);
  const [coopTab, setCoopTab] = useState<'create' | 'join'>('create');
  const [showCalib, setShowCalib] = useState(false);
  const [playerName, setPlayerName] = useState('GHOST-01');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [sensitivity, setSensitivity] = useState(1.0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pulseTrigger, setPulseTrigger] = useState(0);

  const [initialFuses, setInitialFuses] = useState<FuseItem[]>([]);
  const [spawnPos, setSpawnPos] = useState<Vec3>(SPAWN_POSITIONS[0]);
  const [summary, setSummary] = useState<MatchSummary | null>(null);
  const [externalNoiseEvent, setExternalNoiseEvent] = useState<{
    event: SonarWaveEvent;
    senderName: string;
  } | null>(null);

  const remoteWorldRef = useRef<MatchWorldState | null>(null);
  const remotePlayersRef = useRef<Record<string, PlayerState>>({});
  const phaseRef = useRef<GamePhase>('lobby');
  phaseRef.current = phase;

  const audio = useProceduralAudio();

  const onMicSpike = useCallback((db: number) => {
    if (phaseRef.current !== 'playing') return;
    window.dispatchEvent(new CustomEvent('lastlight-local-mic-spike', { detail: { db } }));
  }, []);

  const mic = useMicDetector({
    sensitivity,
    enabled: phase === 'playing',
    onNoiseSpike: onMicSpike,
  });

  const handlePeerMessage = useCallback((msg: PeerMessage) => {
    if (msg.type === 'PLAYER_UPDATE') {
      remotePlayersRef.current[msg.player.id] = msg.player;
    } else if (msg.type === 'WORLD_SNAPSHOT') {
      remoteWorldRef.current = msg.world;
      Object.entries(msg.players).forEach(([id, p]) => {
        if (id !== localIdRef.current) {
          remotePlayersRef.current[id] = p;
        }
      });
    } else if (msg.type === 'NOISE_EVENT') {
      setExternalNoiseEvent({ event: msg.event, senderName: msg.senderName });
    }
  }, []);

  const handleCoopStart = useCallback(
    (fuses: FuseItem[], mySpawn: Vec3) => {
      audio.unlockAudio();
      mic.resetStats();
      remotePlayersRef.current = {};
      remoteWorldRef.current = null;
      setInitialFuses(fuses);
      setSpawnPos(mySpawn);
      setSummary(null);
      setCoopOpen(false);
      setMode('coop');
      setPhase('playing');
    },
    [audio, mic]
  );

  const handleMatchEndRemote = useCallback((s: MatchSummary) => {
    setSummary(s);
    setPhase('ended');
  }, []);

  const peer = usePeerMultiplayer({
    onGameStart: handleCoopStart,
    onPeerMessage: handlePeerMessage,
    onTeammateDowned: () => audio.playRadioStaticBurst(),
    onMatchEnd: handleMatchEndRemote,
  });

  const localIdRef = useRef('solo-local');
  localIdRef.current = mode === 'coop' && peer.localPeerId ? peer.localPeerId : 'solo-local';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const r = params.get('room');
    if (r) {
      setMode('coop');
      setCoopOpen(true);
      setCoopTab('join');
      setJoinCodeInput(r.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4));
    }
  }, []);

  const handleTestSound = () => {
    try {
      audio.unlockAudio();
      audio.playSonarPing(0);
    } catch {
      // ignore mobile audio autoplay quirk
    }
    setPulseTrigger((p) => p + 1);
  };

  const handleStartSolo = async () => {
    try {
      audio.unlockAudio();
    } catch {
      // ignore mobile audio autoplay quirk
    }
    void mic.requestMic();
    mic.resetStats();
    remotePlayersRef.current = {};
    remoteWorldRef.current = null;
    setInitialFuses(pickRandomFuses());
    setSpawnPos(SPAWN_POSITIONS[0]);
    setSummary(null);
    setMode('solo');
    setPhase('playing');
  };

  const handleCreateRoom = async () => {
    try {
      audio.unlockAudio();
    } catch {
      // ignore mobile audio autoplay quirk
    }
    const stream = await mic.requestMic();
    setMode('coop');
    setCoopTab('create');
    await peer.createRoom(playerName.trim() || 'HOST', stream);
  };

  const handleJoinRoom = async () => {
    try {
      audio.unlockAudio();
    } catch {
      // ignore mobile audio autoplay quirk
    }
    const stream = await mic.requestMic();
    setMode('coop');
    setCoopTab('join');
    await peer.joinRoom(joinCodeInput, playerName.trim() || 'GHOST', stream);
  };

  const handleCopyInvite = async () => {
    if (!peer.roomCode || typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?room=${peer.roomCode}`);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleMatchEnd = useCallback(
    (s: MatchSummary) => {
      if (mode === 'coop' && peer.isHost) peer.broadcastMatchEnd(s);
      setSummary(s);
      setPhase('ended');
    },
    [mode, peer]
  );

  const handlePlayAgain = () => {
    if (mode === 'coop' && peer.isHost) {
      peer.startCoopMatch();
    } else if (mode === 'solo') {
      void handleStartSolo();
    } else {
      setPhase('lobby');
    }
  };

  const handleReturnLobby = () => {
    audio.stopAmbience();
    setPhase('lobby');
    setSummary(null);
  };

  if (phase === 'playing') {
    return (
      <GameCanvas
        mode={mode}
        isHostOrSolo={mode === 'solo' || peer.isHost}
        localId={localIdRef.current}
        localName={playerName.trim() || 'GHOST'}
        roomCode={peer.roomCode || undefined}
        initialFuses={initialFuses}
        spawnPosition={spawnPos}
        micTelemetry={mic.telemetry}
        currentDbRef={mic.currentDbRef}
        isSpeakingRef={mic.isSpeakingRef}
        peakDbRef={mic.peakDbRef}
        noiseSpikeCountRef={mic.noiseSpikeCountRef}
        coughingRef={mic.coughingRef}
        externalNoiseEvent={externalNoiseEvent}
        remoteWorldRef={remoteWorldRef}
        remotePlayersRef={remotePlayersRef}
        onSendPlayerUpdate={peer.sendPlayerUpdate}
        onBroadcastWorld={peer.broadcastWorldSnapshot}
        onEmitNoise={(ev) => peer.broadcastNoiseEvent(ev, playerName.trim() || 'GHOST')}
        onMatchEnd={handleMatchEnd}
        onAbort={handleReturnLobby}
        updateSpatialAudio={peer.updateSpatialAudio}
        audio={audio}
      />
    );
  }

  return (
    <main className="relative min-h-screen bg-[#050507] text-zinc-100 overflow-hidden flex flex-col justify-between">
      {/* Live Interactive Acoustic Titan Backdrop */}
      <HorrorAcousticBackdrop
        normalizedRef={mic.normalizedRef}
        pulseTrigger={pulseTrigger}
      />

      {/* Top Minimal Hairline Header */}
      <header className="relative z-10 flex items-center justify-between px-5 sm:px-8 pt-5 sm:pt-7">
        <div className="flex items-center gap-2.5 font-mono text-[10px] tracking-[0.26em] text-zinc-500">
          <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse" />
          SECTOR 07
        </div>

        <input
          type="text"
          maxLength={14}
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value.toUpperCase())}
          aria-label="Callsign"
          className="w-32 sm:w-36 bg-transparent border-b border-white/15 focus:border-red-500 focus:outline-none text-right font-mono text-[11px] tracking-[0.2em] text-zinc-300 pb-0.5 transition-colors"
        />
      </header>

      {/* Center Minimalist A24 Horror Title & 2 Primary Actions */}
      <section className="relative z-10 flex flex-col items-center text-center px-6 my-auto py-12">
        <p className="font-mono text-[10px] sm:text-[11px] tracking-[0.38em] text-red-500/90 mb-4 uppercase animate-subtle-flicker">
          It hears everything
        </p>

        <h1 className="text-5xl sm:text-7xl md:text-8xl font-extralight tracking-[0.24em] text-white pl-[0.24em] leading-none drop-shadow-[0_0_40px_rgba(220,38,38,0.28)]">
          LAST LIGHT
        </h1>

        <p className="font-mono text-[11px] sm:text-xs tracking-[0.42em] text-zinc-500 mt-4 pl-[0.42em]">
          AI BUNKER
        </p>

        {/* Clean 2-Button Action Row */}
        <div className="flex flex-col sm:flex-row items-center gap-3.5 mt-12 w-full max-w-sm sm:max-w-none justify-center">
          <button
            type="button"
            onClick={() => void handleStartSolo()}
            className="touch-manipulation w-full sm:w-auto px-10 py-3.5 rounded-full bg-white text-black hover:bg-zinc-200 font-mono text-xs font-bold tracking-[0.25em] flex items-center justify-center gap-2.5 cursor-pointer transition-all hover:scale-[1.03] active:scale-[0.98] shadow-[0_0_32px_rgba(255,255,255,0.12)]"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            PLAY SOLO
          </button>

          <button
            type="button"
            onClick={() => {
              try {
                audio.unlockAudio();
              } catch {
                // ignore mobile audio autoplay quirk
              }
              setCoopOpen(true);
            }}
            className="touch-manipulation w-full sm:w-auto px-9 py-3.5 rounded-full border border-white/20 hover:border-red-500/70 bg-black/40 hover:bg-red-950/30 backdrop-blur-sm text-zinc-200 font-mono text-xs font-medium tracking-[0.24em] flex items-center justify-center gap-2.5 cursor-pointer transition-all"
          >
            <Users className="w-3.5 h-3.5 text-red-500" />
            CO-OP SQUAD
          </button>
        </div>

        {/* Playful Interactive Sound Dare */}
        <button
          type="button"
          onClick={handleTestSound}
          className="touch-manipulation mt-7 inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.22em] text-zinc-500 hover:text-red-400 cursor-pointer transition-colors"
        >
          <Volume2 className="w-3.5 h-3.5" />
          TAP TO MAKE A SOUND
        </button>
      </section>

      {/* Bottom Compact Acoustic Bar */}
      <footer className="relative z-10 px-5 sm:px-8 pb-5 sm:pb-7 flex flex-col items-center gap-3">
        {showCalib && (
          <div className="w-full max-w-xs flex items-center gap-3 px-4 py-2.5 rounded-full bg-black/70 border border-white/10 backdrop-blur-md">
            <span className="font-mono text-[10px] tracking-widest text-zinc-400">
              SENS
            </span>
            <input
              type="range"
              min={0.2}
              max={2.5}
              step={0.1}
              value={sensitivity}
              onChange={(e) => setSensitivity(parseFloat(e.target.value))}
              className="minimal-slider flex-1"
            />
            <span className="font-mono text-[10px] text-white w-8 text-right">
              {sensitivity.toFixed(1)}x
            </span>
          </div>
        )}

        <div className="w-full max-w-lg flex items-center justify-between gap-3 px-4 py-2.5 rounded-full bg-black/55 border border-white/10 backdrop-blur-md">
          <button
            type="button"
            onClick={() => void mic.requestMic()}
            className="touch-manipulation flex items-center gap-2 font-mono text-[10px] tracking-[0.18em] text-zinc-300 hover:text-white cursor-pointer transition-colors shrink-0"
          >
            {mic.micStatus === 'active' ? (
              <Mic className="w-3.5 h-3.5 text-red-500" />
            ) : (
              <MicOff className="w-3.5 h-3.5 text-zinc-500" />
            )}
            <span className="hidden xs:inline">
              {mic.micStatus === 'active' ? 'MIC LIVE' : 'ENABLE MIC'}
            </span>
          </button>

          {/* Minimalist live waveform line */}
          <div className="flex-1 h-1 bg-white/10 rounded-full overflow-hidden relative">
            <div
              className={`h-full transition-all duration-75 ${
                mic.telemetry.zone === 'red'
                  ? 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.9)]'
                  : 'bg-white/80'
              }`}
              style={{ width: `${mic.telemetry.normalized}%` }}
            />
            <div className="absolute top-0 bottom-0 w-px bg-red-500" style={{ left: '75%' }} />
          </div>

          <span
            className={`font-mono text-[10px] w-11 text-right shrink-0 ${
              mic.telemetry.zone === 'red' ? 'text-red-400 font-bold' : 'text-zinc-400'
            }`}
          >
            {mic.telemetry.db} dB
          </span>

          <button
            type="button"
            onClick={() => setShowCalib((s) => !s)}
            aria-label="Mic Sensitivity"
            className="p-1 text-zinc-400 hover:text-white cursor-pointer transition-colors shrink-0"
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>
        </div>

        <p className="font-mono text-[9px] tracking-[0.2em] text-zinc-600 text-center">
          PC: WASD / ARROWS / DRAG · MOBILE: TOUCH CONTROLS · NO MIC: HOLD [V]
        </p>
      </footer>

      {/* Minimal Glass Co-op Squad Sheet (Only opens when user clicks CO-OP SQUAD) */}
      {coopOpen && (
        <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#08090c] p-6 shadow-2xl flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-[10px] tracking-[0.24em] text-red-500">
                  2–4 PLAYERS · PROXIMITY VOICE
                </p>
                <h2 className="text-xl font-light tracking-[0.18em] text-white mt-0.5">
                  CO-OP SQUAD
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCoopOpen(false)}
                className="p-1.5 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 rounded-full bg-white/5 border border-white/10 p-1 font-mono text-[11px]">
              <button
                type="button"
                onClick={() => setCoopTab('create')}
                className={`touch-manipulation py-2 rounded-full tracking-widest cursor-pointer transition-colors ${
                  coopTab === 'create' ? 'bg-white text-black font-bold' : 'text-zinc-400'
                }`}
              >
                CREATE
              </button>
              <button
                type="button"
                onClick={() => setCoopTab('join')}
                className={`touch-manipulation py-2 rounded-full tracking-widest cursor-pointer transition-colors ${
                  coopTab === 'join' ? 'bg-white text-black font-bold' : 'text-zinc-400'
                }`}
              >
                JOIN
              </button>
            </div>

            {coopTab === 'create' ? (
              <div className="flex flex-col gap-4">
                {!peer.roomCode ? (
                  <button
                    type="button"
                    onClick={() => void handleCreateRoom()}
                    disabled={peer.connStatus === 'connecting'}
                    className="touch-manipulation w-full py-3.5 rounded-full bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-mono text-xs font-bold tracking-[0.22em] cursor-pointer transition-colors"
                  >
                    {peer.connStatus === 'connecting' ? 'OPENING LINK...' : 'GENERATE ROOM CODE'}
                  </button>
                ) : (
                  <>
                    <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-white/[0.03] border border-white/10">
                      <div>
                        <span className="block font-mono text-[9px] tracking-[0.22em] text-zinc-500">
                          ROOM CODE
                        </span>
                        <span className="font-mono text-3xl font-bold tracking-[0.28em] text-white">
                          {peer.roomCode}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyInvite()}
                        className="touch-manipulation px-3.5 py-2 rounded-full border border-white/20 hover:border-white/40 font-mono text-[10px] tracking-widest text-zinc-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedLink ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            COPIED
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            INVITE
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex flex-col gap-1.5 font-mono text-xs">
                      {peer.roster.map((entry) => (
                        <div
                          key={entry.peerId}
                          className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/[0.03] border border-white/5"
                        >
                          <span className="flex items-center gap-2 text-zinc-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                            {entry.name} {entry.isHost && <span className="text-zinc-500">(HOST)</span>}
                          </span>
                          <span className="text-[10px] text-zinc-500">
                            {entry.micActive ? 'MIC' : 'LISTEN'}
                          </span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => peer.startCoopMatch()}
                      className="touch-manipulation w-full py-3.5 rounded-full bg-white hover:bg-zinc-200 text-black font-mono text-xs font-bold tracking-[0.22em] cursor-pointer transition-colors"
                    >
                      DEPLOY SQUAD ({peer.roster.length}/4)
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={4}
                    value={joinCodeInput}
                    onChange={(e) =>
                      setJoinCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                    }
                    placeholder="CODE"
                    className="flex-1 px-4 py-3 rounded-full bg-white/5 border border-white/15 focus:border-red-500 focus:outline-none font-mono text-xl font-bold tracking-[0.35em] text-center text-white uppercase"
                  />
                  <button
                    type="button"
                    onClick={() => void handleJoinRoom()}
                    disabled={peer.connStatus === 'connecting' || joinCodeInput.length !== 4}
                    className="touch-manipulation px-6 py-3 rounded-full bg-white hover:bg-zinc-200 disabled:opacity-40 text-black font-mono text-xs font-bold tracking-widest cursor-pointer transition-colors"
                  >
                    {peer.connStatus === 'connecting' ? '...' : 'JOIN'}
                  </button>
                </div>

                {peer.connStatus === 'connected' && !peer.isHost && (
                  <div className="px-4 py-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 font-mono text-[11px] text-emerald-200 flex items-center gap-2">
                    <Radio className="w-3.5 h-3.5 animate-pulse" />
                    Connected ({peer.roster.length}/4) · Awaiting host...
                  </div>
                )}
              </div>
            )}

            {peer.connError && (
              <p className="font-mono text-[11px] text-red-400 text-center">{peer.connError}</p>
            )}
          </div>
        </div>
      )}

      {/* End-of-Match Viral 9:16 Share Card */}
      {phase === 'ended' && summary && (
        <ShareCardGenerator
          summary={summary}
          onPlayAgain={handlePlayAgain}
          onReturnLobby={handleReturnLobby}
        />
      )}
    </main>
  );
}
