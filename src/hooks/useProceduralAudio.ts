'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { PlayerPose, SupplyKind } from '@/types/game';

/**
 * Hollywood-grade Multi-Bus Procedural Web Audio DSP Horror Engine
 * Zero external audio files required.
 */
export function useProceduralAudio() {
  const ctxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const dryBusRef = useRef<GainNode | null>(null);
  const reverbBusRef = useRef<GainNode | null>(null);
  const ambienceNodesRef = useRef<AudioNode[]>([]);
  const ambienceRunningRef = useRef(false);
  const groanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const noiseBufferRef = useRef<AudioBuffer | null>(null);
  const lastHeartbeatAtRef = useRef(0);
  const lastSirenAtRef = useRef(0);
  const sirenOscRef = useRef<OscillatorNode | null>(null);
  const sirenGainRef = useRef<GainNode | null>(null);
  const dreadGainRef = useRef<GainNode | null>(null);

  const createCavernImpulse = (ctx: AudioContext, duration = 2.35): AudioBuffer => {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const decay = Math.pow(1 - t, 2.75);
        const early =
          i < sampleRate * 0.08
            ? Math.sin(i * 0.03 + ch * 1.4) * 0.35 + (i % 1400 < 24 ? 0.55 : 0)
            : 0;
        const white = Math.random() * 2 - 1;
        data[i] = (white * 0.72 + early) * decay;
      }
      let prev = 0;
      for (let i = 0; i < length; i++) {
        prev = prev * 0.78 + data[i] * 0.22;
        data[i] = prev;
      }
    }
    return impulse;
  };

  const ensureContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!ctxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.18;

      const master = ctx.createGain();
      master.gain.value = 0.9;

      const dryBus = ctx.createGain();
      dryBus.gain.value = 0.95;

      const reverbBus = ctx.createGain();
      reverbBus.gain.value = 0.52;

      const convolver = ctx.createConvolver();
      convolver.buffer = createCavernImpulse(ctx, 2.35);

      const reverbLP = ctx.createBiquadFilter();
      reverbLP.type = 'lowpass';
      reverbLP.frequency.value = 2600;

      dryBus.connect(compressor);
      reverbBus.connect(convolver);
      convolver.connect(reverbLP);
      reverbLP.connect(compressor);

      compressor.connect(master);
      master.connect(ctx.destination);

      ctxRef.current = ctx;
      masterGainRef.current = master;
      dryBusRef.current = dryBus;
      reverbBusRef.current = reverbBus;

      const length = Math.floor(ctx.sampleRate * 2.5);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      noiseBufferRef.current = buffer;
    }

    if (ctxRef.current.state === 'suspended') {
      ctxRef.current.resume().catch(() => {});
    }
    return ctxRef.current;
  }, []);

  const routeWithReverb = useCallback(
    (node: AudioNode, dryAmt = 0.9, wetAmt = 0.35, pan = 0) => {
      const ctx = ctxRef.current;
      const dryBus = dryBusRef.current;
      const reverbBus = reverbBusRef.current;
      if (!ctx || !dryBus || !reverbBus) return;

      let out: AudioNode = node;
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        node.connect(panner);
        out = panner;
      }

      const dGain = ctx.createGain();
      dGain.gain.value = dryAmt;
      out.connect(dGain);
      dGain.connect(dryBus);

      if (wetAmt > 0.001) {
        const wGain = ctx.createGain();
        wGain.gain.value = wetAmt;
        out.connect(wGain);
        wGain.connect(reverbBus);
      }
    },
    []
  );

  const unlockAudio = useCallback(() => {
    ensureContext();
  }, [ensureContext]);

  const playDistantMetallicGroan = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const pan = (Math.random() - 0.5) * 1.6;
    const startFreq = 72 + Math.random() * 55;
    const endFreq = startFreq * (0.58 + Math.random() * 0.25);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 2.4);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(240 + Math.random() * 280, now);
    bp.frequency.linearRampToValueAtTime(140, now + 2.4);
    bp.Q.value = 6.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.65);

    osc.connect(bp);
    bp.connect(g);
    routeWithReverb(g, 0.25, 0.85, pan);

    osc.start(now);
    osc.stop(now + 2.7);
  }, [routeWithReverb]);

  const stopAmbience = useCallback(() => {
    if (groanIntervalRef.current) {
      clearInterval(groanIntervalRef.current);
      groanIntervalRef.current = null;
    }
    ambienceNodesRef.current.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // already stopped
      }
    });
    ambienceNodesRef.current = [];
    ambienceRunningRef.current = false;
    sirenOscRef.current = null;
    sirenGainRef.current = null;
    dreadGainRef.current = null;
  }, []);

  const startAmbience = useCallback(() => {
    const ctx = ensureContext();
    const dryBus = dryBusRef.current;
    const reverbBus = reverbBusRef.current;
    if (!ctx || !dryBus || !reverbBus || ambienceRunningRef.current) return;
    ambienceRunningRef.current = true;

    const nodes: AudioNode[] = [];

    const subLP = ctx.createBiquadFilter();
    subLP.type = 'lowpass';
    subLP.frequency.value = 95;
    subLP.Q.value = 1.6;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.16;
    subLP.connect(subGain);
    subGain.connect(dryBus);

    const subLFO = ctx.createOscillator();
    subLFO.frequency.value = 0.11;
    const subLFOGain = ctx.createGain();
    subLFOGain.gain.value = 32;
    subLFO.connect(subLFOGain);
    subLFOGain.connect(subLP.frequency);
    subLFO.start();

    [29, 38.5, 58.2].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'sawtooth';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 0.85 : 0.28;
      osc.connect(g);
      g.connect(subLP);
      osc.start();
      nodes.push(osc, g);
    });

    const wpCarrier = ctx.createOscillator();
    wpCarrier.type = 'triangle';
    wpCarrier.frequency.value = 211;
    const wpMod = ctx.createOscillator();
    wpMod.type = 'sine';
    wpMod.frequency.value = 6.7;
    const wpModGain = ctx.createGain();
    wpModGain.gain.value = 14;
    wpMod.connect(wpModGain);
    wpModGain.connect(wpCarrier.frequency);

    const wpFilter = ctx.createBiquadFilter();
    wpFilter.type = 'bandpass';
    wpFilter.frequency.value = 640;
    wpFilter.Q.value = 8.5;

    const wpGain = ctx.createGain();
    wpGain.gain.value = 0.018;

    const wpLFO = ctx.createOscillator();
    wpLFO.frequency.value = 0.07;
    const wpLFOGain = ctx.createGain();
    wpLFOGain.gain.value = 260;
    wpLFO.connect(wpLFOGain);
    wpLFOGain.connect(wpFilter.frequency);

    wpCarrier.connect(wpFilter);
    wpFilter.connect(wpGain);
    wpGain.connect(reverbBus);

    wpCarrier.start();
    wpMod.start();
    wpLFO.start();

    if (noiseBufferRef.current) {
      const hissSrc = ctx.createBufferSource();
      hissSrc.buffer = noiseBufferRef.current;
      hissSrc.loop = true;
      const hissFilter = ctx.createBiquadFilter();
      hissFilter.type = 'bandpass';
      hissFilter.frequency.value = 420;
      hissFilter.Q.value = 0.7;
      const hissGain = ctx.createGain();
      hissGain.gain.value = 0.025;
      hissSrc.connect(hissFilter);
      hissFilter.connect(hissGain);
      hissGain.connect(dryBus);
      hissSrc.start();
      nodes.push(hissSrc, hissFilter, hissGain);
    }

    const sirenOsc = ctx.createOscillator();
    sirenOsc.type = 'sawtooth';
    sirenOsc.frequency.value = 390;
    const sirenFilter = ctx.createBiquadFilter();
    sirenFilter.type = 'bandpass';
    sirenFilter.frequency.value = 580;
    sirenFilter.Q.value = 2.4;
    const sirenGain = ctx.createGain();
    sirenGain.gain.value = 0.0;
    sirenOsc.connect(sirenFilter);
    sirenFilter.connect(sirenGain);
    sirenGain.connect(dryBus);
    const sirenWet = ctx.createGain();
    sirenWet.gain.value = 0.55;
    sirenGain.connect(sirenWet);
    sirenWet.connect(reverbBus);
    sirenOsc.start();
    sirenOscRef.current = sirenOsc;
    sirenGainRef.current = sirenGain;

    const dreadOsc = ctx.createOscillator();
    dreadOsc.type = 'sine';
    dreadOsc.frequency.value = 3760;
    const dreadGain = ctx.createGain();
    dreadGain.gain.value = 0.0;
    dreadOsc.connect(dreadGain);
    dreadGain.connect(reverbBus);
    dreadOsc.start();
    dreadGainRef.current = dreadGain;

    nodes.push(
      subLP, subGain, subLFO, subLFOGain,
      wpCarrier, wpMod, wpModGain, wpFilter, wpGain, wpLFO, wpLFOGain,
      sirenOsc, sirenFilter, sirenGain, sirenWet, dreadOsc, dreadGain
    );
    ambienceNodesRef.current = nodes;

    groanIntervalRef.current = setInterval(() => {
      if (Math.random() < 0.72) playDistantMetallicGroan();
    }, 8500);
  }, [ensureContext, playDistantMetallicGroan]);

  const playHuntHornSting = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = Math.tanh(x * 3.4);
    }
    shaper.curve = curve;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3.2;
    lp.frequency.setValueAtTime(160, now);
    lp.frequency.exponentialRampToValueAtTime(2100, now + 0.24);
    lp.frequency.exponentialRampToValueAtTime(240, now + 2.8);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.32, now + 0.14);
    env.gain.exponentialRampToValueAtTime(0.001, now + 3.0);

    [55, 55.6, 110, 109.1, 164.8].forEach((f) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + 2.8);
      const og = ctx.createGain();
      og.gain.value = 0.24;
      osc.connect(og);
      og.connect(shaper);
      osc.start(now);
      osc.stop(now + 3.05);
    });

    const cannon = ctx.createOscillator();
    cannon.type = 'sine';
    cannon.frequency.setValueAtTime(118, now);
    cannon.frequency.exponentialRampToValueAtTime(24, now + 0.85);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.65, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    cannon.connect(cg);
    routeWithReverb(cg, 1.0, 0.45, 0);
    cannon.start(now);
    cannon.stop(now + 1.0);

    shaper.connect(lp);
    lp.connect(env);
    routeWithReverb(env, 0.85, 0.78, 0);
  }, [ensureContext, routeWithReverb]);

  const playHeartbeatBeat = useCallback(
    (gainLevel: number) => {
      const ctx = ctxRef.current;
      if (!ctx) return;
      const now = ctx.currentTime;
      const scheduleChamber = (offset: number, peak: number, fStart: number) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(fStart, now + offset);
        osc.frequency.exponentialRampToValueAtTime(24, now + offset + 0.16);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.linearRampToValueAtTime(peak, now + offset + 0.022);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.2);
        osc.connect(g);
        routeWithReverb(g, 1.0, 0.12, 0);
        osc.start(now + offset);
        osc.stop(now + offset + 0.22);
      };
      scheduleChamber(0, gainLevel, 68);
      scheduleChamber(0.19, gainLevel * 0.72, 56);
    },
    [routeWithReverb]
  );

  const updateProximity = useCallback(
    (monsterDist: number, isHunting: boolean, oxygenPct: number) => {
      const ctx = ctxRef.current;
      if (!ctx || ctx.state !== 'running') return;
      const nowMs = performance.now();

      const threatDist = Math.max(0, 1 - monsterDist / 22);
      const threatOxy = oxygenPct < 35 ? (35 - oxygenPct) / 35 : 0;
      const intensity = Math.min(1, Math.max(threatDist, threatOxy * 0.6, isHunting ? 0.75 : 0));

      if (intensity > 0.08) {
        const intervalMs = 1080 - intensity * 720;
        if (nowMs - lastHeartbeatAtRef.current >= intervalMs) {
          lastHeartbeatAtRef.current = nowMs;
          playHeartbeatBeat(0.12 + intensity * 0.42);
        }
      }

      if (sirenOscRef.current && sirenGainRef.current) {
        const t = ctx.currentTime;
        if (isHunting) {
          if (nowMs - lastSirenAtRef.current > 1250) {
            lastSirenAtRef.current = nowMs;
            sirenOscRef.current.frequency.cancelScheduledValues(t);
            sirenOscRef.current.frequency.setValueAtTime(340, t);
            sirenOscRef.current.frequency.linearRampToValueAtTime(680, t + 0.58);
            sirenOscRef.current.frequency.linearRampToValueAtTime(340, t + 1.18);
          }
          sirenGainRef.current.gain.setTargetAtTime(0.068, t, 0.08);
        } else {
          sirenGainRef.current.gain.setTargetAtTime(0.0, t, 0.16);
        }
      }

      if (dreadGainRef.current) {
        const dreadTarget = monsterDist < 7 ? ((7 - monsterDist) / 7) * 0.016 : 0;
        dreadGainRef.current.gain.setTargetAtTime(dreadTarget, ctx.currentTime, 0.15);
      }
    },
    [playHeartbeatBeat]
  );

  const playMonsterFootstep = useCallback(
    (distance: number, pan = 0) => {
      const ctx = ensureContext();
      if (!ctx) return;
      const atten = Math.max(0.04, Math.min(1, 1 / (1 + distance * 0.12)));
      const now = ctx.currentTime;

      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(84, now);
      sub.frequency.exponentialRampToValueAtTime(20, now + 0.28);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.75 * atten, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      sub.connect(subGain);
      routeWithReverb(subGain, 1.0, 0.45 * atten, pan);
      sub.start(now);
      sub.stop(now + 0.36);

      [148, 286].forEach((freq, i) => {
        const body = ctx.createOscillator();
        body.type = 'triangle';
        body.frequency.setValueAtTime(freq, now);
        body.frequency.exponentialRampToValueAtTime(freq * 0.55, now + 0.16);
        const bg = ctx.createGain();
        bg.gain.setValueAtTime((i === 0 ? 0.24 : 0.11) * atten, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        body.connect(bg);
        routeWithReverb(bg, 0.65, 0.62 * atten, pan);
        body.start(now);
        body.stop(now + 0.2);
      });

      if (noiseBufferRef.current) {
        const n = ctx.createBufferSource();
        n.buffer = noiseBufferRef.current;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 420 + Math.random() * 180;
        bp.Q.value = 2.8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.28 * atten, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        n.connect(bp);
        bp.connect(g);
        routeWithReverb(g, 0.7, 0.6 * atten, pan);
        n.start(now);
        n.stop(now + 0.2);
      }
    },
    [ensureContext, routeWithReverb]
  );

  const playPlayerFootstep = useCallback(
    (pose: PlayerPose) => {
      const ctx = ctxRef.current;
      if (!ctx || ctx.state !== 'running' || !noiseBufferRef.current) return;
      const now = ctx.currentTime;
      const vol = pose === 'sprint' ? 0.12 : pose === 'crouch' ? 0.025 : 0.065;

      const n = ctx.createBufferSource();
      n.buffer = noiseBufferRef.current;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = (pose === 'sprint' ? 620 : 440) + Math.random() * 120;
      bp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      n.connect(bp);
      bp.connect(g);
      routeWithReverb(g, 0.85, 0.25, 0);
      n.start(now);
      n.stop(now + 0.09);
    },
    [routeWithReverb]
  );

  const playSonarPing = useCallback(
    (distance = 0) => {
      const ctx = ensureContext();
      if (!ctx) return;
      const atten = Math.max(0.22, 1 / (1 + distance * 0.06));
      const now = ctx.currentTime;

      const ping = (offset: number, vol: number, freq: number) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + offset);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.68, now + offset + 0.7);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.linearRampToValueAtTime(vol * atten, now + offset + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.75);
        osc.connect(g);
        routeWithReverb(g, 0.75, 0.78, 0);
        osc.start(now + offset);
        osc.stop(now + offset + 0.8);
      };

      ping(0, 0.28, 1380);
      ping(0.26, 0.11, 1140);
      ping(0.55, 0.05, 960);

      const drop = ctx.createOscillator();
      drop.type = 'sine';
      drop.frequency.setValueAtTime(92, now);
      drop.frequency.exponentialRampToValueAtTime(32, now + 0.45);
      const dg = ctx.createGain();
      dg.gain.setValueAtTime(0.22 * atten, now);
      dg.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      drop.connect(dg);
      routeWithReverb(dg, 0.9, 0.35, 0);
      drop.start(now);
      drop.stop(now + 0.52);
    },
    [ensureContext, routeWithReverb]
  );

  // ===== NEW HOLLYWOOD GADGET, TRAP, DOOR & MULTI-ESCAPE SFX =====

  const playDecoyThrow = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx || !noiseBufferRef.current) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBufferRef.current;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1200, now);
    bp.frequency.exponentialRampToValueAtTime(380, now + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(bp);
    bp.connect(g);
    routeWithReverb(g, 0.85, 0.45, 0);
    src.start(now);
    src.stop(now + 0.24);
  }, [ensureContext, routeWithReverb]);

  const playDecoyBeep = useCallback(
    (distance = 0) => {
      const ctx = ensureContext();
      if (!ctx) return;
      const atten = Math.max(0.15, 1 / (1 + distance * 0.08));
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1850, now);
      osc.frequency.setValueAtTime(2200, now + 0.08);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.2 * atten, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g);
      routeWithReverb(g, 0.7, 0.72, 0);
      osc.start(now);
      osc.stop(now + 0.26);
    },
    [ensureContext, routeWithReverb]
  );

  const playEmpBlast = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.95);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.85, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    sub.connect(sg);
    routeWithReverb(sg, 1.0, 0.6, 0);
    sub.start(now);
    sub.stop(now + 1.1);

    const arc = ctx.createOscillator();
    arc.type = 'sawtooth';
    arc.frequency.setValueAtTime(2600, now);
    arc.frequency.exponentialRampToValueAtTime(110, now + 0.65);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, now);
    bp.Q.value = 3.0;
    const ag = ctx.createGain();
    ag.gain.setValueAtTime(0.25, now);
    ag.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    arc.connect(bp);
    bp.connect(ag);
    routeWithReverb(ag, 0.8, 0.7, 0);
    arc.start(now);
    arc.stop(now + 0.75);
  }, [ensureContext, routeWithReverb]);

  const playBulkheadSlam = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const slam = ctx.createOscillator();
    slam.type = 'square';
    slam.frequency.setValueAtTime(110, now);
    slam.frequency.exponentialRampToValueAtTime(28, now + 0.28);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    slam.connect(lp);
    lp.connect(g);
    routeWithReverb(g, 0.9, 0.65, 0);
    slam.start(now);
    slam.stop(now + 0.36);
  }, [ensureContext, routeWithReverb]);

  const playTitanDoorBang = useCallback(
    (distance = 0, pan = 0) => {
      const ctx = ensureContext();
      if (!ctx) return;
      const atten = Math.max(0.12, 1 / (1 + distance * 0.08));
      const now = ctx.currentTime;
      const hit = ctx.createOscillator();
      hit.type = 'sawtooth';
      hit.frequency.setValueAtTime(92, now);
      hit.frequency.exponentialRampToValueAtTime(19, now + 0.35);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.85 * atten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      hit.connect(lp);
      lp.connect(g);
      routeWithReverb(g, 0.95, 0.85 * atten, pan);
      hit.start(now);
      hit.stop(now + 0.45);
    },
    [ensureContext, routeWithReverb]
  );

  const playGlassCrunch = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx || !noiseBufferRef.current) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBufferRef.current;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(hp);
    hp.connect(g);
    routeWithReverb(g, 0.9, 0.45, 0);
    src.start(now);
    src.stop(now + 0.18);
  }, [ensureContext, routeWithReverb]);

  const playLockerToggle = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    routeWithReverb(g, 0.85, 0.4, 0);
    osc.start(now);
    osc.stop(now + 0.2);
  }, [ensureContext, routeWithReverb]);

  const playTerminalHackTick = useCallback(
    (progress01: number) => {
      const ctx = ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 720 + progress01 * 560;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.045, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(g);
      routeWithReverb(g, 0.8, 0.2, 0);
      osc.start(now);
      osc.stop(now + 0.06);
    },
    [ensureContext, routeWithReverb]
  );

  const playTerminalUnlocked = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.07);
      g.gain.linearRampToValueAtTime(0.18, now + i * 0.07 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.4);
      o.connect(g);
      routeWithReverb(g, 0.8, 0.6, 0);
      o.start(now + i * 0.07);
      o.stop(now + i * 0.07 + 0.44);
    });
  }, [ensureContext, routeWithReverb]);

  const playSupplyPickup = useCallback(
    (kind: SupplyKind) => {
      const ctx = ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freqs =
        kind === 'oxygen' ? [340, 520, 680] : kind === 'battery' ? [520, 780, 1040] : [600, 480, 720];
      freqs.forEach((f, i) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now + i * 0.045);
        g.gain.linearRampToValueAtTime(0.14, now + i * 0.045 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.18);
        o.connect(g);
        routeWithReverb(g, 0.85, 0.35, 0);
        o.start(now + i * 0.045);
        o.stop(now + i * 0.045 + 0.2);
      });
    },
    [ensureContext, routeWithReverb]
  );

  const playBlackoutPowerDown = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 1.6);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);
    lp.frequency.exponentialRampToValueAtTime(80, now + 1.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.7);
    osc.connect(lp);
    lp.connect(g);
    routeWithReverb(g, 0.9, 0.72, 0);
    osc.start(now);
    osc.stop(now + 1.75);
  }, [ensureContext, routeWithReverb]);

  const playRadarBlip = useCallback(
    (distance = 10) => {
      const ctx = ctxRef.current;
      if (!ctx || ctx.state !== 'running') return;
      const atten = Math.max(0.08, 1 - distance / 26);
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 1980;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.075 * atten, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      routeWithReverb(g, 0.8, 0.25, 0);
      osc.start(now);
      osc.stop(now + 0.1);
    },
    [routeWithReverb]
  );

  const playFusePickup = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 659.25, 880, 1174.66].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.05);
      osc.frequency.exponentialRampToValueAtTime(f * 1.12, now + idx * 0.05 + 0.25);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.05);
      g.gain.linearRampToValueAtTime(0.16, now + idx * 0.05 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.3);
      osc.connect(g);
      routeWithReverb(g, 0.8, 0.55, 0);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.32);
    });
  }, [ensureContext, routeWithReverb]);

  const playFuseInsert = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const clunk = ctx.createOscillator();
    clunk.type = 'square';
    clunk.frequency.setValueAtTime(145, now);
    clunk.frequency.exponentialRampToValueAtTime(36, now + 0.16);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.28, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    clunk.connect(cg);
    routeWithReverb(cg, 0.9, 0.55, 0);
    clunk.start(now);
    clunk.stop(now + 0.22);

    const synth = ctx.createOscillator();
    synth.type = 'sawtooth';
    synth.frequency.setValueAtTime(150, now + 0.04);
    synth.frequency.exponentialRampToValueAtTime(620, now + 0.55);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.14, now + 0.04);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    synth.connect(lp);
    lp.connect(sg);
    routeWithReverb(sg, 0.8, 0.5, 0);
    synth.start(now + 0.04);
    synth.stop(now + 0.65);
  }, [ensureContext, routeWithReverb]);

  const playGeneratorHum = useCallback(
    (progress01: number) => {
      const ctx = ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const baseFreq = 95 + progress01 * 420;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.linearRampToValueAtTime(baseFreq + 58, now + 0.22);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 780 + progress01 * 1200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(lp);
      lp.connect(g);
      routeWithReverb(g, 0.75, 0.45, 0);
      osc.start(now);
      osc.stop(now + 0.28);
    },
    [ensureContext, routeWithReverb]
  );

  const playBlastDoorOpen = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (noiseBufferRef.current) {
      const hiss = ctx.createBufferSource();
      hiss.buffer = noiseBufferRef.current;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, now);
      bp.frequency.exponentialRampToValueAtTime(320, now + 1.8);
      bp.Q.value = 1.2;
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.001, now);
      hg.gain.linearRampToValueAtTime(0.22, now + 0.15);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
      hiss.connect(bp);
      bp.connect(hg);
      routeWithReverb(hg, 0.7, 0.65, 0);
      hiss.start(now);
      hiss.stop(now + 2.1);
    }

    const sub = ctx.createOscillator();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(48, now);
    sub.frequency.linearRampToValueAtTime(28, now + 2.2);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 190;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.34, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.3);
    sub.connect(lp);
    lp.connect(g);
    routeWithReverb(g, 0.85, 0.6, 0);
    sub.start(now);
    sub.stop(now + 2.4);

    [392, 523.25, 659.25, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, now + 0.4 + i * 0.12);
      cg.gain.linearRampToValueAtTime(0.14, now + 0.46 + i * 0.12);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 1.8 + i * 0.12);
      o.connect(cg);
      routeWithReverb(cg, 0.65, 0.75, 0);
      o.start(now + 0.4 + i * 0.12);
      o.stop(now + 1.9 + i * 0.12);
    });
  }, [ensureContext, routeWithReverb]);

  const playRadioStaticBurst = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx || !noiseBufferRef.current) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = noiseBufferRef.current;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2100, now);
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.34, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    src.connect(bp);
    bp.connect(g);
    routeWithReverb(g, 0.9, 0.35, 0);
    src.start(now);
    src.stop(now + 0.6);

    const sq = ctx.createOscillator();
    sq.type = 'sine';
    sq.frequency.setValueAtTime(1850, now + 0.44);
    sq.frequency.exponentialRampToValueAtTime(540, now + 0.58);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.14, now + 0.44);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    sq.connect(sg);
    routeWithReverb(sg, 0.9, 0.25, 0);
    sq.start(now + 0.44);
    sq.stop(now + 0.62);
  }, [ensureContext, routeWithReverb]);

  const playFlashlightClick = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx || !noiseBufferRef.current) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBufferRef.current;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    src.connect(hp);
    hp.connect(g);
    routeWithReverb(g, 0.95, 0.12, 0);
    src.start(now);
    src.stop(now + 0.03);
  }, [ensureContext, routeWithReverb]);

  const playCoughFallback = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx || !noiseBufferRef.current) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBufferRef.current;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(220, now + 0.16);
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(bp);
    bp.connect(g);
    routeWithReverb(g, 0.85, 0.5, 0);
    src.start(now);
    src.stop(now + 0.24);
  }, [ensureContext, routeWithReverb]);

  const playScreamJumpscare = useCallback(() => {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const impact = ctx.createOscillator();
    impact.type = 'sine';
    impact.frequency.setValueAtTime(140, now);
    impact.frequency.exponentialRampToValueAtTime(22, now + 0.75);
    const ig = ctx.createGain();
    ig.gain.setValueAtTime(0.85, now);
    ig.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    impact.connect(ig);
    routeWithReverb(ig, 1.0, 0.65, 0);
    impact.start(now);
    impact.stop(now + 0.95);

    [138.59, 196, 261.63, 369.99, 698.46].forEach((f) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.48, now + 1.15);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2400, now);
      lp.frequency.exponentialRampToValueAtTime(340, now + 1.15);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
      osc.connect(lp);
      lp.connect(g);
      routeWithReverb(g, 0.85, 0.78, 0);
      osc.start(now);
      osc.stop(now + 1.25);
    });
  }, [ensureContext, routeWithReverb]);

  useEffect(() => {
    return () => {
      stopAmbience();
      ctxRef.current?.close().catch(() => {});
    };
  }, [stopAmbience]);

  return {
    unlockAudio,
    startAmbience,
    stopAmbience,
    updateProximity,
    playHuntHornSting,
    playMonsterFootstep,
    playPlayerFootstep,
    playSonarPing,
    playDecoyThrow,
    playDecoyBeep,
    playEmpBlast,
    playBulkheadSlam,
    playTitanDoorBang,
    playGlassCrunch,
    playLockerToggle,
    playTerminalHackTick,
    playTerminalUnlocked,
    playSupplyPickup,
    playBlackoutPowerDown,
    playRadarBlip,
    playFusePickup,
    playFuseInsert,
    playGeneratorHum,
    playBlastDoorOpen,
    playRadioStaticBurst,
    playFlashlightClick,
    playCoughFallback,
    playScreamJumpscare,
  };
}
