export type Vec3 = [number, number, number];

export type GameMode = 'solo' | 'coop';

export type GamePhase = 'lobby' | 'playing' | 'ended';

export type MonsterAIState = 'PATROL' | 'INVESTIGATE' | 'HUNT' | 'SEARCH_MEMORY';

export type PlayerStatus = 'alive' | 'downed' | 'dead' | 'escaped';

export type PlayerPose = 'idle' | 'walk' | 'sprint' | 'crouch';

export type SupplyKind = 'oxygen' | 'battery' | 'decoy';

export type KeycardColor = 'red' | 'blue' | 'gold' | 'crowbar';

export interface PlayerState {
  id: string;
  name: string;
  position: Vec3;
  rotationY: number;
  pitch: number;
  flashlightOn: boolean;
  pose: PlayerPose;
  status: PlayerStatus;
  stasisRemaining: number;
  carriedFuses: number;
  dbLevel: number;
  isSpeaking: boolean;
  peakDb: number;
  fusesDelivered: number;
  revives: number;
  noiseSpikes: number;
}

export interface RosterEntry {
  id: string;
  peerId: string;
  name: string;
  isHost: boolean;
  micActive: boolean;
}

export interface FuseItem {
  id: string;
  roomName: string;
  position: Vec3;
  collected: boolean;
  collectedBy: string | null;
}

export interface KeyItem {
  id: string;
  kind: KeycardColor;
  label: string;
  roomName: string;
  position: Vec3;
  collected: boolean;
}

export interface SupplyPickup {
  id: string;
  kind: SupplyKind;
  position: Vec3;
  collected: boolean;
}

export interface SecurityTerminal {
  id: string;
  roomName: string;
  position: Vec3;
  hacked: boolean;
  progress: number;
}

export interface BulkheadDoorState {
  id: string;
  label: string;
  position: Vec3;
  axis: 'x' | 'z';
  locked: boolean;
  lockRemaining: number;
  cooldown: number;
  health: number;
  requiresKey?: KeycardColor | null;
  unlockedPermanently?: boolean;
}

export interface ActiveDecoy {
  id: string;
  position: Vec3;
  createdAt: number;
  expiresAt: number;
}

export interface EmpBlastEvent {
  id: string;
  origin: Vec3;
  createdAt: number;
}

export interface HazardVentState {
  id: string;
  position: Vec3;
  active: boolean;
}

export interface SonarWaveEvent {
  id: string;
  origin: Vec3;
  db: number;
  createdAt: number;
  playerId: string;
}

export interface MonsterSyncState {
  position: Vec3;
  rotationY: number;
  state: MonsterAIState;
  targetPosition: Vec3;
  memoryWarning: string | null;
  speed: number;
  stepCount: number;
  stunRemaining: number;
  slammingDoorId: string | null;
}

export interface MatchWorldState {
  timeRemaining: number;
  fuses: FuseItem[];
  fusesInserted: number;
  keyItems: KeyItem[];
  terminals: SecurityTerminal[];
  terminalsHacked: number;
  supplies: SupplyPickup[];
  bulkheadDoors: BulkheadDoorState[];
  generatorProgress: number;
  generatorPowered: boolean;
  exitOpen: boolean;
  ventEscapeOpen: boolean;
  blackoutRemaining: number;
  monster: MonsterSyncState;
  hidingSpotCounts: Record<string, number>;
  phase: GamePhase;
  outcome: 'escaped' | 'silenced' | null;
}

export interface PlayerSummaryEntry {
  id: string;
  name: string;
  status: PlayerStatus;
  peakDb: number;
  fusesDelivered: number;
  revives: number;
  noiseSpikes: number;
}

export interface MatchSummary {
  outcome: 'escaped' | 'silenced';
  survivalTime: number;
  fusesInstalled: number;
  mode: GameMode;
  peakDb: number;
  players: PlayerSummaryEntry[];
  mvpName: string;
  loudestName: string;
  loudestDb: number;
  roomCode?: string;
}

export type PeerMessage =
  | { type: 'HELLO'; peerId: string; name: string; micActive: boolean }
  | { type: 'ROSTER_UPDATE'; roster: RosterEntry[]; roomCode: string }
  | { type: 'START_GAME'; fuses: FuseItem[]; spawnPositions: Record<string, Vec3>; startedAt: number }
  | { type: 'PLAYER_UPDATE'; player: PlayerState }
  | {
      type: 'WORLD_SNAPSHOT';
      world: MatchWorldState;
      players: Record<string, PlayerState>;
    }
  | { type: 'NOISE_EVENT'; event: SonarWaveEvent; senderName: string }
  | { type: 'FUSE_PICKUP'; fuseId: string; playerId: string }
  | { type: 'FUSE_INSERT'; playerId: string; count: number }
  | { type: 'GENERATOR_CHARGE'; playerId: string; dt: number }
  | { type: 'HIDE_SPOT_RECORD'; spotId: string }
  | { type: 'REVIVE_TICK'; targetId: string; reviverId: string; dt: number }
  | { type: 'PLAYER_ESCAPED'; playerId: string }
  | { type: 'MATCH_END'; summary: MatchSummary };
