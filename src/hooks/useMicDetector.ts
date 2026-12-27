'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type MicStatus = 'idle' | 'active' | 'denied' | 'unavailable';
export type MicZone = 'green' | 'yellow' | 'red';

interface UseMicDetectorOptions {
  sensitivity: number;
  enabled: boolean;
  onNoiseSpike?: (db: number) => void;
}

export interface MicTelemetry {
  db: number;
  normalized: number; // 0..100
  zone: MicZone;
  peakDb: number;
  noiseSpikes: number;
  isCoughing: boolean;
  micStatus: MicStatus;
}

export function useMicDetector({ sensitivity, enabled, onNoiseSpike }: UseMicDetectorOptions) {
  const [micStatus, setMicStatus] = useState<MicStatus>('idle');
  const [telemetry, setTelemetry] = useState<MicTelemetry>({
    db: 32,
    normalized: 4,
    zone: 'green',
    peakDb: 32,
    noiseSpikes: 0,
    isCoughing: false,
    micStatus: 'idle',
  });
  const [micStream, setMicStream] = useState<MediaStream | null>(null);

  const sensitivityRef = useRef(sensitivity);
  const enabledRef = useRef(enabled);
  const onNoiseSpikeRef = useRef(onNoiseSpike);

  sensitivityRef.current = sensitivity;
  enabledRef.current = enabled;
  onNoiseSpikeRef.current = onNoiseSpike;

  // Imperative refs for zero-rerender 60fps R3F access
  const currentDbRef = useRef(32);
  const normalizedRef = useRef(4);
  const zoneRef = useRef<MicZone>('green');
  const peakDbRef = useRef(32);
  const noiseSpikeCountRef = useRef(0);
  const isSpeakingRef = useRef(false);
  const coughingRef = useRef(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastSpikeAtRef = useRef(0);

  const requestMic = useCallback(async (): Promise<MediaStream | null> => {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicStatus('unavailable');
      return null;
    }

    if (streamRef.current && streamRef.current.active) {
      if (audioCtxRef.current?.state === 'suspended') {
        await audioCtxRef.current.resume().catch(() => {});
      }
      setMicStatus('active');
      return streamRef.current;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      streamRef.current = stream;
      setMicStream(stream);

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.65;
      source.connect(analyser);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      setMicStatus('active');
      return stream;
    } catch (err) {
      console.warn('[useMicDetector] Microphone access denied or unavailable:', err);
      setMicStatus('denied');
      return null;
    }
  }, []);

  const resetStats = useCallback(() => {
    peakDbRef.current = 32;
    noiseSpikeCountRef.current = 0;
    setTelemetry((prev) => ({ ...prev, peakDb: 32, noiseSpikes: 0 }));
  }, []);

  // Keyboard [V] cough/noise fallback
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyV' && !e.repeat) {
        coughingRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyV') {
        coughingRef.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Continuous RMS analyzer loop
  useEffect(() => {
    let rafId = 0;
    let lastEmit = 0;
    const buffer = new Float32Array(1024);

    const tick = (now: number) => {
      let rms = 0;
      const analyser = analyserRef.current;

      if (analyser) {
        analyser.getFloatTimeDomainData(buffer);
        let sumSq = 0;
        for (let i = 0; i < buffer.length; i++) {
          sumSq += buffer[i] * buffer[i];
        }
        rms = Math.sqrt(sumSq / buffer.length);
      }

      const scaled = rms * sensitivityRef.current * 4.8;
      let db = Math.max(30, Math.min(105, Math.round(30 + Math.min(1, scaled) * 72)));
      let normalized = Math.max(0, Math.min(100, Math.round(scaled * 100)));

      // Fallback [V] cough spike
      if (coughingRef.current) {
        db = 82 + Math.round(Math.sin(now * 0.04) * 3 + 3); // 82..88 dB
        normalized = 92;
      }

      const zone: MicZone = normalized >= 75 ? 'red' : normalized >= 45 ? 'yellow' : 'green';
      const isSpeaking = normalized >= 28 || coughingRef.current;

      currentDbRef.current = db;
      normalizedRef.current = normalized;
      zoneRef.current = zone;
      isSpeakingRef.current = isSpeaking;

      if (enabledRef.current) {
        if (db > peakDbRef.current) {
          peakDbRef.current = db;
        }
        if (zone === 'red' && now - lastSpikeAtRef.current > 850) {
          lastSpikeAtRef.current = now;
          noiseSpikeCountRef.current += 1;
          onNoiseSpikeRef.current?.(db);
        }
      }

      if (now - lastEmit >= 65) {
        lastEmit = now;
        setTelemetry({
          db,
          normalized,
          zone,
          peakDb: peakDbRef.current,
          noiseSpikes: noiseSpikeCountRef.current,
          isCoughing: coughingRef.current,
          micStatus,
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [micStatus]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  return {
    micStatus,
    micStream,
    telemetry,
    requestMic,
    resetStats,
    currentDbRef,
    normalizedRef,
    zoneRef,
    peakDbRef,
    noiseSpikeCountRef,
    isSpeakingRef,
    coughingRef,
  };
}
