'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DataConnection, MediaConnection } from 'peerjs';
import type Peer from 'peerjs';
import type {
  FuseItem,
  MatchSummary,
  MatchWorldState,
  PeerMessage,
  PlayerState,
  RosterEntry,
  SonarWaveEvent,
  Vec3,
} from '@/types/game';
import { pickRandomFuses, SPAWN_POSITIONS } from '@/lib/bunkerLayout';

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'lastlight-bunker-v1-';

function randomCode(len = 4): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return out;
}

interface RemoteAudioChain {
  peerId: string;
  audioEl: HTMLAudioElement;
  source: MediaStreamAudioSourceNode;
  filter: BiquadFilterNode;
  panner: PannerNode;
  gain: GainNode;
  wasDowned: boolean;
}

interface UsePeerMultiplayerCallbacks {
  onGameStart?: (fuses: FuseItem[], spawnPos: Vec3) => void;
  onPeerMessage?: (msg: PeerMessage, fromPeerId: string) => void;
  onTeammateDowned?: (peerId: string) => void;
  onMatchEnd?: (summary: MatchSummary) => void;
}

export function usePeerMultiplayer(callbacks: UsePeerMultiplayerCallbacks) {
  const [roomCode, setRoomCode] = useState<string>('');
  const [isHost, setIsHost] = useState(false);
  const [connStatus, setConnStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [connError, setConnError] = useState<string | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [localPeerId, setLocalPeerId] = useState<string>('');

  const peerRef = useRef<Peer | null>(null);
  const dataConnsRef = useRef<Map<string, DataConnection>>(new Map());
  const mediaConnsRef = useRef<Map<string, MediaConnection>>(new Map());
  const audioChainsRef = useRef<Map<string, RemoteAudioChain>>(new Map());
  const spatialCtxRef = useRef<AudioContext | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const silentStreamRef = useRef<MediaStream | null>(null);
  const rosterRef = useRef<RosterEntry[]>([]);
  const roomCodeRef = useRef<string>('');
  const isHostRef = useRef(false);
  const callbacksRef = useRef(callbacks);

  callbacksRef.current = callbacks;
  rosterRef.current = roster;
  roomCodeRef.current = roomCode;
  isHostRef.current = isHost;

  const ensureSpatialCtx = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!spatialCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      spatialCtxRef.current = new AudioCtx();
    }
    if (spatialCtxRef.current.state === 'suspended') {
      spatialCtxRef.current.resume().catch(() => {});
    }
    return spatialCtxRef.current;
  }, []);

  const getOutgoingAudioStream = useCallback((): MediaStream | null => {
    if (localStreamRef.current && localStreamRef.current.active) {
      return localStreamRef.current;
    }
    if (!silentStreamRef.current) {
      const ctx = ensureSpatialCtx();
      if (!ctx) return null;
      const dest = ctx.createMediaStreamDestination();
      silentStreamRef.current = dest.stream;
    }
    return silentStreamRef.current;
  }, [ensureSpatialCtx]);

  const attachRemoteAudioStream = useCallback(
    (peerId: string, stream: MediaStream) => {
      const ctx = ensureSpatialCtx();
      if (!ctx) return;

      // Replace existing chain if reconnecting
      const existing = audioChainsRef.current.get(peerId);
      if (existing) {
        try {
          existing.source.disconnect();
          existing.filter.disconnect();
          existing.panner.disconnect();
          existing.gain.disconnect();
          existing.audioEl.pause();
          existing.audioEl.srcObject = null;
          existing.audioEl.remove();
        } catch {
          // ignore
        }
      }

      // Chromium requires attaching remote WebRTC stream to a muted <audio> element
      // so MediaStreamAudioSourceNode actually outputs audio samples.
      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.setAttribute('playsinline', 'true');
      audioEl.muted = true;
      audioEl.srcObject = stream;
      audioEl.style.display = 'none';
      document.body.appendChild(audioEl);
      audioEl.play().catch(() => {});

      const source = ctx.createMediaStreamSource(stream);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 14000;
      filter.Q.value = 0.7;

      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 2.5;
      panner.maxDistance = 32;
      panner.rolloffFactor = 1.45;

      const gain = ctx.createGain();
      gain.gain.value = 1.0;

      source.connect(filter);
      filter.connect(panner);
      panner.connect(gain);
      gain.connect(ctx.destination);

      audioChainsRef.current.set(peerId, {
        peerId,
        audioEl,
        source,
        filter,
        panner,
        gain,
        wasDowned: false,
      });
    },
    [ensureSpatialCtx]
  );

  const sendMessage = useCallback((msg: PeerMessage, targetPeerId?: string) => {
    if (targetPeerId) {
      const conn = dataConnsRef.current.get(targetPeerId);
      if (conn && conn.open) conn.send(msg);
      return;
    }
    dataConnsRef.current.forEach((conn) => {
      if (conn.open) conn.send(msg);
    });
  }, []);

  const broadcastRoster = useCallback(
    (nextRoster: RosterEntry[]) => {
      setRoster(nextRoster);
      rosterRef.current = nextRoster;
      sendMessage({
        type: 'ROSTER_UPDATE',
        roster: nextRoster,
        roomCode: roomCodeRef.current,
      });
    },
    [sendMessage]
  );

  const callPeer = useCallback(
    (targetPeerId: string) => {
      const peer = peerRef.current;
      if (!peer || mediaConnsRef.current.has(targetPeerId)) return;
      const stream = getOutgoingAudioStream();
      if (!stream) return;
      try {
        const call = peer.call(targetPeerId, stream);
        if (!call) return;
        mediaConnsRef.current.set(targetPeerId, call);
        call.on('stream', (remoteStream) => {
          attachRemoteAudioStream(targetPeerId, remoteStream);
        });
        call.on('close', () => {
          mediaConnsRef.current.delete(targetPeerId);
        });
      } catch (err) {
        console.warn('[Peer] Voice call setup failed:', err);
      }
    },
    [attachRemoteAudioStream, getOutgoingAudioStream]
  );

  const handleDataConnection = useCallback(
    (conn: DataConnection) => {
      conn.on('open', () => {
        dataConnsRef.current.set(conn.peer, conn);
      });

      conn.on('data', (raw) => {
        const msg = raw as PeerMessage;
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'HELLO' && isHostRef.current) {
          const exists = rosterRef.current.some((r) => r.peerId === msg.peerId);
          if (!exists && rosterRef.current.length < 4) {
            const nextRoster: RosterEntry[] = [
              ...rosterRef.current,
              {
                id: msg.peerId,
                peerId: msg.peerId,
                name: msg.name.slice(0, 14) || 'OPERATIVE',
                isHost: false,
                micActive: msg.micActive,
              },
            ];
            broadcastRoster(nextRoster);
            callPeer(msg.peerId);
          }
          return;
        }

        if (msg.type === 'ROSTER_UPDATE') {
          setRoster(msg.roster);
          rosterRef.current = msg.roster;
          setRoomCode(msg.roomCode);
          roomCodeRef.current = msg.roomCode;
          // Establish mesh voice calls with other guests
          const selfId = peerRef.current?.id;
          msg.roster.forEach((entry) => {
            if (entry.peerId !== selfId && !mediaConnsRef.current.has(entry.peerId)) {
              callPeer(entry.peerId);
            }
          });
          return;
        }

        if (msg.type === 'START_GAME') {
          const selfId = peerRef.current?.id ?? '';
          const mySpawn = msg.spawnPositions[selfId] ?? SPAWN_POSITIONS[0];
          callbacksRef.current.onGameStart?.(msg.fuses, mySpawn);
          return;
        }

        if (msg.type === 'MATCH_END') {
          callbacksRef.current.onMatchEnd?.(msg.summary);
          return;
        }

        callbacksRef.current.onPeerMessage?.(msg, conn.peer);
      });

      conn.on('close', () => {
        dataConnsRef.current.delete(conn.peer);
        if (isHostRef.current) {
          const next = rosterRef.current.filter((r) => r.peerId !== conn.peer);
          broadcastRoster(next);
        }
        const chain = audioChainsRef.current.get(conn.peer);
        if (chain) {
          chain.audioEl.remove();
          audioChainsRef.current.delete(conn.peer);
        }
      });
    },
    [broadcastRoster, callPeer]
  );

  const disconnect = useCallback(() => {
    dataConnsRef.current.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    dataConnsRef.current.clear();

    mediaConnsRef.current.forEach((m) => {
      try {
        m.close();
      } catch {
        // ignore
      }
    });
    mediaConnsRef.current.clear();

    audioChainsRef.current.forEach((chain) => {
      try {
        chain.source.disconnect();
        chain.filter.disconnect();
        chain.panner.disconnect();
        chain.gain.disconnect();
        chain.audioEl.pause();
        chain.audioEl.srcObject = null;
        chain.audioEl.remove();
      } catch {
        // ignore
      }
    });
    audioChainsRef.current.clear();

    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {
        // ignore
      }
      peerRef.current = null;
    }

    setRoomCode('');
    setIsHost(false);
    setConnStatus('idle');
    setConnError(null);
    setRoster([]);
    setLocalPeerId('');
  }, []);

  const createRoom = useCallback(
    async (playerName: string, micStream: MediaStream | null) => {
      disconnect();
      localStreamRef.current = micStream;
      ensureSpatialCtx();
      setConnStatus('connecting');
      setConnError(null);

      const code = randomCode(4);
      const hostId = `${PEER_PREFIX}${code}`;

      try {
        const { default: PeerLib } = await import('peerjs');
        const peer = new PeerLib(hostId, { debug: 0 });
        peerRef.current = peer;

        peer.on('open', (id) => {
          setLocalPeerId(id);
          setRoomCode(code);
          roomCodeRef.current = code;
          setIsHost(true);
          isHostRef.current = true;
          setConnStatus('connected');
          const initial: RosterEntry[] = [
            {
              id,
              peerId: id,
              name: playerName.slice(0, 14) || 'HOST',
              isHost: true,
              micActive: Boolean(micStream),
            },
          ];
          setRoster(initial);
          rosterRef.current = initial;
        });

        peer.on('connection', handleDataConnection);

        peer.on('call', (call) => {
          const outStream = getOutgoingAudioStream();
          call.answer(outStream ?? undefined);
          mediaConnsRef.current.set(call.peer, call);
          call.on('stream', (remoteStream) => {
            attachRemoteAudioStream(call.peer, remoteStream);
          });
        });

        peer.on('error', (err) => {
          console.warn('[Peer Host Error]:', err);
          setConnError(err.message || 'PeerJS host error');
          setConnStatus('error');
        });
      } catch (err) {
        setConnError(err instanceof Error ? err.message : 'Failed to create room');
        setConnStatus('error');
      }
    },
    [attachRemoteAudioStream, disconnect, ensureSpatialCtx, getOutgoingAudioStream, handleDataConnection]
  );

  const joinRoom = useCallback(
    async (inputCode: string, playerName: string, micStream: MediaStream | null) => {
      const code = inputCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
      if (code.length !== 4) {
        setConnError('Enter a valid 4-character Room Code.');
        setConnStatus('error');
        return;
      }

      disconnect();
      localStreamRef.current = micStream;
      ensureSpatialCtx();
      setConnStatus('connecting');
      setConnError(null);

      const guestId = `${PEER_PREFIX}${code}-${randomCode(4)}`;
      const hostId = `${PEER_PREFIX}${code}`;

      try {
        const { default: PeerLib } = await import('peerjs');
        const peer = new PeerLib(guestId, { debug: 0 });
        peerRef.current = peer;

        peer.on('open', (id) => {
          setLocalPeerId(id);
          setRoomCode(code);
          roomCodeRef.current = code;
          setIsHost(false);
          isHostRef.current = false;

          const conn = peer.connect(hostId, { reliable: true });
          conn.on('open', () => {
            dataConnsRef.current.set(hostId, conn);
            setConnStatus('connected');
            conn.send({
              type: 'HELLO',
              peerId: id,
              name: playerName.slice(0, 14) || 'OPERATIVE',
              micActive: Boolean(micStream),
            } satisfies PeerMessage);
            callPeer(hostId);
          });
          conn.on('error', (err) => {
            setConnError(err.message || 'Could not reach room host.');
            setConnStatus('error');
          });
          handleDataConnection(conn);
        });

        peer.on('call', (call) => {
          const outStream = getOutgoingAudioStream();
          call.answer(outStream ?? undefined);
          mediaConnsRef.current.set(call.peer, call);
          call.on('stream', (remoteStream) => {
            attachRemoteAudioStream(call.peer, remoteStream);
          });
        });

        peer.on('error', (err) => {
          console.warn('[Peer Guest Error]:', err);
          setConnError('Room not found or connection blocked.');
          setConnStatus('error');
        });
      } catch (err) {
        setConnError(err instanceof Error ? err.message : 'Failed to join room');
        setConnStatus('error');
      }
    },
    [attachRemoteAudioStream, callPeer, disconnect, ensureSpatialCtx, getOutgoingAudioStream, handleDataConnection]
  );

  const startCoopMatch = useCallback(() => {
    if (!isHostRef.current) return null;
    const fuses = pickRandomFuses();
    const spawnPositions: Record<string, Vec3> = {};
    rosterRef.current.forEach((entry, idx) => {
      spawnPositions[entry.peerId] = SPAWN_POSITIONS[idx % SPAWN_POSITIONS.length];
    });
    const msg: PeerMessage = {
      type: 'START_GAME',
      fuses,
      spawnPositions,
      startedAt: Date.now(),
    };
    sendMessage(msg);
    const selfId = peerRef.current?.id ?? '';
    const mySpawn = spawnPositions[selfId] ?? SPAWN_POSITIONS[0];
    callbacksRef.current.onGameStart?.(fuses, mySpawn);
    return { fuses, mySpawn };
  }, [sendMessage]);

  const sendPlayerUpdate = useCallback(
    (player: PlayerState) => {
      sendMessage({ type: 'PLAYER_UPDATE', player });
    },
    [sendMessage]
  );

  const broadcastWorldSnapshot = useCallback(
    (world: MatchWorldState, players: Record<string, PlayerState>) => {
      if (!isHostRef.current) return;
      sendMessage({ type: 'WORLD_SNAPSHOT', world, players });
    },
    [sendMessage]
  );

  const broadcastNoiseEvent = useCallback(
    (event: SonarWaveEvent, senderName: string) => {
      sendMessage({ type: 'NOISE_EVENT', event, senderName });
    },
    [sendMessage]
  );

  const broadcastMatchEnd = useCallback(
    (summary: MatchSummary) => {
      if (!isHostRef.current) return;
      sendMessage({ type: 'MATCH_END', summary });
    },
    [sendMessage]
  );

  const updateSpatialAudio = useCallback(
    (
      listenerPos: Vec3,
      forward: Vec3,
      up: Vec3,
      remotePlayers: Record<string, PlayerState>,
      hasWallOcclusion: (from: Vec3, to: Vec3) => boolean
    ) => {
      const ctx = spatialCtxRef.current;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const listener = ctx.listener;

      if (listener.positionX) {
        listener.positionX.setValueAtTime(listenerPos[0], now);
        listener.positionY.setValueAtTime(listenerPos[1], now);
        listener.positionZ.setValueAtTime(listenerPos[2], now);
        listener.forwardX.setValueAtTime(forward[0], now);
        listener.forwardY.setValueAtTime(forward[1], now);
        listener.forwardZ.setValueAtTime(forward[2], now);
        listener.upX.setValueAtTime(up[0], now);
        listener.upY.setValueAtTime(up[1], now);
        listener.upZ.setValueAtTime(up[2], now);
      } else {
        listener.setPosition(listenerPos[0], listenerPos[1], listenerPos[2]);
        listener.setOrientation(forward[0], forward[1], forward[2], up[0], up[1], up[2]);
      }

      audioChainsRef.current.forEach((chain, peerId) => {
        const p = remotePlayers[peerId];
        if (!p) return;

        // Update 3D HRTF panner coordinates
        if (chain.panner.positionX) {
          chain.panner.positionX.setTargetAtTime(p.position[0], now, 0.04);
          chain.panner.positionY.setTargetAtTime(p.position[1] + 1.5, now, 0.04);
          chain.panner.positionZ.setTargetAtTime(p.position[2], now, 0.04);
        } else {
          chain.panner.setPosition(p.position[0], p.position[1] + 1.5, p.position[2]);
        }

        const isCutOff = p.status === 'downed' || p.status === 'dead';
        if (isCutOff && !chain.wasDowned) {
          chain.wasDowned = true;
          callbacksRef.current.onTeammateDowned?.(peerId);
        } else if (!isCutOff && chain.wasDowned) {
          chain.wasDowned = false;
        }

        if (isCutOff) {
          chain.gain.gain.setTargetAtTime(0, now, 0.05);
          chain.filter.frequency.setTargetAtTime(320, now, 0.05);
          return;
        }

        const dist = Math.hypot(
          p.position[0] - listenerPos[0],
          p.position[2] - listenerPos[2]
        );
        const occluded = hasWallOcclusion(listenerPos, p.position);
        const targetCutoff = occluded
          ? Math.max(650, 1900 - dist * 45)
          : Math.max(1800, 16000 - dist * 380);

        chain.gain.gain.setTargetAtTime(1.0, now, 0.08);
        chain.filter.frequency.setTargetAtTime(targetCutoff, now, 0.08);
      });
    },
    []
  );

  useEffect(() => {
    return () => {
      disconnect();
      spatialCtxRef.current?.close().catch(() => {});
    };
  }, [disconnect]);

  return {
    roomCode,
    isHost,
    connStatus,
    connError,
    roster,
    localPeerId,
    createRoom,
    joinRoom,
    startCoopMatch,
    disconnect,
    sendMessage,
    sendPlayerUpdate,
    broadcastWorldSnapshot,
    broadcastNoiseEvent,
    broadcastMatchEnd,
    updateSpatialAudio,
  };
}
