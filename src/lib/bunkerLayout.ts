import type {
  BulkheadDoorState,
  FuseItem,
  KeyItem,
  SecurityTerminal,
  SupplyPickup,
  Vec3,
} from '@/types/game';

/**
 * 23x23 Mega Underground AI Bunker (92m x 92m — over 3.1x larger than v1!)
 * 1 = solid steel/concrete bulkhead wall, 0 = walkable floor
 *
 * 8 Distinct Sectors + Continuous Outer & Inner Loops (zero unfair dead-ends):
 * - South Insertion Bay (spawn z = 38)
 * - Central Nuclear Reactor Atrium (16m x 16m hall at 0,0,0)
 * - North Exit Blast Airlock (z = -38.0) + Alternate West Service Vent Escape
 * - NW: Mainframe Vault, N-Mid: Cryo Stasis Ward, NE: Power Substation
 * - W: Tactical Armory, E: Comms & Radar Hub
 * - SW: Storage Depot, SE: Bio-Containment Lab, S-Flanks: Maintenance Tunnels
 */
export const GRID_SIZE = 23;
export const CELL_SIZE = 4;
export const WALL_HEIGHT = 4.1;
export const HALF_GRID = 11;
export const BUNKER_EXTENT = GRID_SIZE * CELL_SIZE; // 92m x 92m

export const BUNKER_GRID: number[][] = [
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1], // gz 0
  [1,0,0,0,0,0,1,0,0,0,1,0,1,0,0,0,1,0,0,0,0,0,1], // gz 1  (Exit airlock at gx=11)
  [1,0,0,0,0,0,0,0,0,0,1,0,1,0,0,0,0,0,0,0,0,0,1], // gz 2
  [1,0,0,0,0,0,1,0,0,0,1,0,1,0,0,0,1,0,0,0,0,0,1], // gz 3
  [1,0,0,0,0,0,1,0,0,0,1,0,1,0,0,0,1,0,0,0,0,0,1], // gz 4
  [1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1], // gz 5  (Ring door row N)
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // gz 6  (North grand loop corridor)
  [1,0,0,1,1,0,0,1,0,0,0,0,0,0,0,1,0,0,1,1,0,0,1], // gz 7
  [1,0,0,1,0,0,0,1,1,1,1,0,1,1,1,1,0,0,0,1,0,0,1], // gz 8  (Reactor north wall)
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // gz 9  (Reactor atrium)
  [1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,1], // gz 10
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // gz 11 (Grand E-W axis + Vent Hatch at W)
  [1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,1], // gz 12
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // gz 13
  [1,0,0,1,0,0,0,1,1,1,1,0,1,1,1,1,0,0,0,1,0,0,1], // gz 14 (Reactor south wall)
  [1,0,0,1,1,0,0,1,0,0,0,0,0,0,0,1,0,0,1,1,0,0,1], // gz 15
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // gz 16 (South grand loop corridor)
  [1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1], // gz 17 (Ring door row S)
  [1,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,1], // gz 18
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1], // gz 19
  [1,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,1], // gz 20
  [1,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,1], // gz 21 (Spawn bay at gx=11,gz=20..21)
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1], // gz 22
];

export function gridToWorld(gx: number, gz: number): Vec3 {
  return [(gx - HALF_GRID) * CELL_SIZE, 0, (gz - HALF_GRID) * CELL_SIZE];
}

export function worldToGrid(x: number, z: number): [number, number] {
  const gx = Math.round(x / CELL_SIZE + HALF_GRID);
  const gz = Math.round(z / CELL_SIZE + HALF_GRID);
  return [
    Math.max(0, Math.min(GRID_SIZE - 1, gx)),
    Math.max(0, Math.min(GRID_SIZE - 1, gz)),
  ];
}

export interface AABB2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  opaque?: boolean;
}

export type PropKind =
  | 'server_rack'
  | 'locker'
  | 'table'
  | 'crate_stack'
  | 'cryo_pod'
  | 'console'
  | 'bio_tube';

export interface PropDef {
  id: string;
  kind: PropKind;
  position: Vec3;
  size: [number, number, number];
  rotationY: number;
  blocksMovement: boolean;
  opaque: boolean;
}

export const REACTOR_POS: Vec3 = [0, 0, 0];
export const REACTOR_RADIUS = 1.6;
export const REACTOR_INTERACT_DIST = 3.8;

export const EXIT_DOOR_POS: Vec3 = [0, 0, -38.0];
export const EXTRACT_Z_THRESHOLD = -39.1;

// Alternate Granny-style Escape Route: West Service Ventilation Hatch
export const VENT_HATCH_POS: Vec3 = [-41.6, 0, 0];
export const VENT_EXTRACT_X_THRESHOLD = -40.2;

export const SPAWN_POSITIONS: Vec3[] = [
  [0, 0, 36.0],
  [-2.2, 0, 35.5],
  [2.2, 0, 35.5],
  [0, 0, 33.4],
];

export const PROPS: PropDef[] = [
  // NW: MAINFRAME VAULT (-36..-24, -36..-28)
  { id: 'mf-1', kind: 'server_rack', position: [-38.5, 0, -37.5], size: [1.1, 2.7, 2.2], rotationY: 0, blocksMovement: true, opaque: true },
  { id: 'mf-2', kind: 'server_rack', position: [-34.0, 0, -38.5], size: [2.2, 2.7, 1.0], rotationY: 0, blocksMovement: true, opaque: true },
  { id: 'mf-3', kind: 'server_rack', position: [-29.0, 0, -37.5], size: [1.1, 2.7, 2.2], rotationY: 0, blocksMovement: true, opaque: true },
  { id: 'mf-4', kind: 'console', position: [-33.0, 0, -31.5], size: [1.8, 1.2, 0.9], rotationY: 0.3, blocksMovement: true, opaque: false },
  { id: 'mf-5', kind: 'locker', position: [-39.0, 0, -29.0], size: [0.9, 2.3, 2.0], rotationY: 0, blocksMovement: true, opaque: true },

  // N-CENTER: CRYO STASIS WARD (flanking exit airlock)
  { id: 'cryo-1', kind: 'cryo_pod', position: [-14.0, 0, -38.2], size: [1.2, 2.6, 1.2], rotationY: 0, blocksMovement: true, opaque: false },
  { id: 'cryo-2', kind: 'cryo_pod', position: [-10.5, 0, -38.2], size: [1.2, 2.6, 1.2], rotationY: 0, blocksMovement: true, opaque: false },
  { id: 'cryo-3', kind: 'cryo_pod', position: [10.5, 0, -38.2], size: [1.2, 2.6, 1.2], rotationY: 0, blocksMovement: true, opaque: false },
  { id: 'cryo-4', kind: 'cryo_pod', position: [14.0, 0, -38.2], size: [1.2, 2.6, 1.2], rotationY: 0, blocksMovement: true, opaque: false },
  { id: 'cryo-5', kind: 'table', position: [-12.0, 0, -31.5], size: [2.2, 0.9, 1.0], rotationY: 0, blocksMovement: true, opaque: false },
  { id: 'cryo-6', kind: 'table', position: [12.0, 0, -31.5], size: [2.2, 0.9, 1.0], rotationY: 0, blocksMovement: true, opaque: false },

  // NE: POWER SUBSTATION (26..38, -38..-28)
  { id: 'sub-1', kind: 'server_rack', position: [38.0, 0, -37.0], size: [1.2, 2.7, 2.4], rotationY: 0, blocksMovement: true, opaque: true },
  { id: 'sub-2', kind: 'crate_stack', position: [29.5, 0, -37.5], size: [1.7, 1.8, 1.7], rotationY: 0.2, blocksMovement: true, opaque: true },
  { id: 'sub-3', kind: 'console', position: [33.5, 0, -33.5], size: [1.8, 1.2, 1.0], rotationY: -0.4, blocksMovement: true, opaque: false },
  { id: 'sub-4', kind: 'locker', position: [39.0, 0, -29.5], size: [0.9, 2.3, 2.0], rotationY: 0, blocksMovement: true, opaque: true },

  // W: TACTICAL ARMORY (-38..-24, -10..10)
  { id: 'arm-1', kind: 'locker', position: [-38.5, 0, -8.5], size: [0.9, 2.35, 2.4], rotationY: 0, blocksMovement: true, opaque: true },
  { id: 'arm-2', kind: 'locker', position: [-38.5, 0, 8.5], size: [0.9, 2.35, 2.4], rotationY: 0, blocksMovement: true, opaque: true },
  { id: 'arm-3', kind: 'table', position: [-29.0, 0, -6.5], size: [2.4, 0.95, 1.1], rotationY: 0, blocksMovement: true, opaque: false },
  { id: 'arm-4', kind: 'crate_stack', position: [-26.5, 0, 6.5], size: [1.6, 1.6, 1.6], rotationY: 0.25, blocksMovement: true, opaque: true },

  // E: COMMS & RADAR HUB (24..38, -10..10)
  { id: 'com-1', kind: 'console', position: [38.0, 0, -6.0], size: [1.2, 1.3, 3.0], rotationY: 0, blocksMovement: true, opaque: false },
  { id: 'com-2', kind: 'server_rack', position: [38.0, 0, 6.0], size: [1.2, 2.6, 2.2], rotationY: 0, blocksMovement: true, opaque: true },
  { id: 'com-3', kind: 'table', position: [29.0, 0, -7.5], size: [2.2, 0.92, 1.0], rotationY: 0, blocksMovement: true, opaque: false },
  { id: 'com-4', kind: 'crate_stack', position: [28.0, 0, 7.5], size: [1.5, 1.5, 1.5], rotationY: -0.2, blocksMovement: true, opaque: true },

  // SW: STORAGE DEPOT (-38..-24, 28..38)
  { id: 'sto-1', kind: 'crate_stack', position: [-38.0, 0, 37.5], size: [1.9, 1.95, 1.9], rotationY: 0.1, blocksMovement: true, opaque: true },
  { id: 'sto-2', kind: 'crate_stack', position: [-29.0, 0, 37.5], size: [1.8, 1.75, 1.8], rotationY: -0.2, blocksMovement: true, opaque: true },
  { id: 'sto-3', kind: 'crate_stack', position: [-37.0, 0, 30.0], size: [1.6, 1.7, 1.6], rotationY: 0.35, blocksMovement: true, opaque: true },
  { id: 'sto-4', kind: 'table', position: [-29.5, 0, 30.5], size: [2.2, 0.92, 1.0], rotationY: 0, blocksMovement: true, opaque: false },

  // SE: BIO-CONTAINMENT LAB (24..38, 28..38)
  { id: 'bio-1', kind: 'bio_tube', position: [37.5, 0, 37.5], size: [1.3, 2.8, 1.3], rotationY: 0, blocksMovement: true, opaque: false },
  { id: 'bio-2', kind: 'bio_tube', position: [33.5, 0, 38.0], size: [1.3, 2.8, 1.3], rotationY: 0, blocksMovement: true, opaque: false },
  { id: 'bio-3', kind: 'bio_tube', position: [29.5, 0, 37.5], size: [1.3, 2.8, 1.3], rotationY: 0, blocksMovement: true, opaque: false },
  { id: 'bio-4', kind: 'table', position: [34.0, 0, 30.5], size: [2.2, 0.92, 1.0], rotationY: 0, blocksMovement: true, opaque: false },

  // Central Reactor Atrium Tactical Cover
  { id: 'ctr-1', kind: 'console', position: [-7.5, 0, -6.5], size: [1.4, 1.2, 1.0], rotationY: Math.PI / 4, blocksMovement: true, opaque: false },
  { id: 'ctr-2', kind: 'console', position: [7.5, 0, -6.5], size: [1.4, 1.2, 1.0], rotationY: -Math.PI / 4, blocksMovement: true, opaque: false },
  { id: 'ctr-3', kind: 'locker', position: [-7.8, 0, 6.8], size: [1.2, 2.25, 0.85], rotationY: -Math.PI / 4, blocksMovement: true, opaque: true },
  { id: 'ctr-4', kind: 'crate_stack', position: [7.5, 0, 6.5], size: [1.4, 1.4, 1.4], rotationY: 0.15, blocksMovement: true, opaque: true },
  { id: 'ctr-5', kind: 'locker', position: [0, 0, 29.0], size: [1.8, 2.25, 0.85], rotationY: 0, blocksMovement: true, opaque: true },

  // Outer Corridor Tactical Hiding Lockers (*Outlast* style)
  { id: 'hlk-1', kind: 'locker', position: [-20.0, 0, -21.0], size: [1.0, 2.3, 1.8], rotationY: 0, blocksMovement: true, opaque: true },
  { id: 'hlk-2', kind: 'locker', position: [20.0, 0, -21.0], size: [1.0, 2.3, 1.8], rotationY: 0, blocksMovement: true, opaque: true },
  { id: 'hlk-3', kind: 'locker', position: [-20.0, 0, 21.0], size: [1.0, 2.3, 1.8], rotationY: 0, blocksMovement: true, opaque: true },
  { id: 'hlk-4', kind: 'locker', position: [20.0, 0, 21.0], size: [1.0, 2.3, 1.8], rotationY: 0, blocksMovement: true, opaque: true },
];

export const INTERACTIVE_LOCKERS: Array<{ id: string; label: string; position: Vec3; exitPos: Vec3 }> = [
  { id: 'hlk-1', label: 'NORTH-WEST LOCKER', position: [-20.0, 0, -21.0], exitPos: [-18.2, 0, -21.0] },
  { id: 'hlk-2', label: 'NORTH-EAST LOCKER', position: [20.0, 0, -21.0], exitPos: [18.2, 0, -21.0] },
  { id: 'hlk-3', label: 'SOUTH-WEST LOCKER', position: [-20.0, 0, 21.0], exitPos: [-18.2, 0, 21.0] },
  { id: 'hlk-4', label: 'SOUTH-EAST LOCKER', position: [20.0, 0, 21.0], exitPos: [18.2, 0, 21.0] },
  { id: 'ctr-3', label: 'ATRIUM LOCKER', position: [-7.8, 0, 6.8], exitPos: [-6.1, 0, 5.8] },
  { id: 'arm-1', label: 'ARMORY LOCKER', position: [-38.5, 0, -8.5], exitPos: [-36.6, 0, -8.5] },
  { id: 'mf-5', label: 'MAINFRAME LOCKER', position: [-39.0, 0, -29.0], exitPos: [-37.1, 0, -29.0] },
  { id: 'sub-4', label: 'SUBSTATION LOCKER', position: [39.0, 0, -29.5], exitPos: [37.1, 0, -29.5] },
];

// Environmental Noise Traps: stepping on broken glass emits 78dB unless crouched!
export const GLASS_PATCHES: Array<{ id: string; position: Vec3; radius: number }> = [
  { id: 'gl-1', position: [0, 0.02, -20], radius: 2.0 },
  { id: 'gl-2', position: [-16, 0.02, -8], radius: 1.9 },
  { id: 'gl-3', position: [16, 0.02, -8], radius: 1.9 },
  { id: 'gl-4', position: [-24, 0.02, 0], radius: 2.0 },
  { id: 'gl-5', position: [24, 0.02, 0], radius: 2.0 },
  { id: 'gl-6', position: [-12, 0.02, 20], radius: 2.0 },
  { id: 'gl-7', position: [12, 0.02, 20], radius: 2.0 },
  { id: 'gl-8', position: [0, 0.02, 20], radius: 1.8 },
];

export const FUSE_SPAWN_CANDIDATES: Array<{ roomName: string; position: Vec3 }> = [
  { roomName: 'MAINFRAME VAULT', position: [-34.0, 1.05, -34.5] },
  { roomName: 'CRYO STASIS WARD', position: [-12.0, 1.05, -34.5] },
  { roomName: 'POWER SUBSTATION', position: [34.0, 1.05, -34.5] },
  { roomName: 'TACTICAL ARMORY', position: [-34.0, 1.05, -4.0] },
  { roomName: 'COMMS & RADAR HUB', position: [34.0, 1.05, -4.0] },
  { roomName: 'STORAGE DEPOT', position: [-34.0, 1.05, 34.0] },
  { roomName: 'BIO-CONTAINMENT LAB', position: [34.0, 1.05, 34.0] },
  { roomName: 'CRYO EAST WING', position: [12.0, 1.05, -34.5] },
];

export function pickRandomFuses(): FuseItem[] {
  const pool = [...FUSE_SPAWN_CANDIDATES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3).map((candidate, idx) => ({
    id: `fuse-${idx + 1}-${Date.now().toString(36)}`,
    roomName: candidate.roomName,
    position: [...candidate.position] as Vec3,
    collected: false,
    collectedBy: null,
  }));
}

export function createInitialKeyItems(): KeyItem[] {
  return [
    { id: 'key-red', kind: 'red', label: 'RED KEYCARD', roomName: 'STORAGE DEPOT', position: [-32.5, 1.0, 32.0], collected: false },
    { id: 'key-blue', kind: 'blue', label: 'BLUE KEYCARD', roomName: 'CRYO STASIS WARD', position: [12.2, 1.0, -32.2], collected: false },
    { id: 'key-gold', kind: 'gold', label: 'GOLD KEYCARD', roomName: 'POWER SUBSTATION', position: [32.5, 1.0, -30.5], collected: false },
    { id: 'tool-crowbar', kind: 'crowbar', label: 'CROWBAR', roomName: 'BIO-CONTAINMENT LAB', position: [31.5, 1.0, 32.0], collected: false },
  ];
}

export function createInitialTerminals(): SecurityTerminal[] {
  return [
    { id: 'term-nw', roomName: 'MAINFRAME VAULT', position: [-33.0, 0, -29.2], hacked: false, progress: 0 },
    { id: 'term-e', roomName: 'COMMS & RADAR HUB', position: [35.0, 0, 2.5], hacked: false, progress: 0 },
  ];
}

export function createInitialSupplies(): SupplyPickup[] {
  return [
    { id: 'sup-o2-1', kind: 'oxygen', position: [-18, 0.85, 12], collected: false },
    { id: 'sup-o2-2', kind: 'oxygen', position: [18, 0.85, -12], collected: false },
    { id: 'sup-o2-3', kind: 'oxygen', position: [-8, 0.85, -28], collected: false },
    { id: 'sup-bat-1', kind: 'battery', position: [20, 0.85, 18], collected: false },
    { id: 'sup-bat-2', kind: 'battery', position: [-20, 0.85, -18], collected: false },
    { id: 'sup-bat-3', kind: 'battery', position: [32, 0.85, -20], collected: false },
    { id: 'sup-dec-1', kind: 'decoy', position: [-8, 0.85, 24], collected: false },
    { id: 'sup-dec-2', kind: 'decoy', position: [26, 0.85, -24], collected: false },
    { id: 'sup-dec-3', kind: 'decoy', position: [-32, 0.85, 12], collected: false },
  ];
}

export function createInitialBulkheadDoors(): BulkheadDoorState[] {
  return [
    { id: 'door-n', label: 'NORTH RING BULKHEAD', position: [0, 0, -24.0], axis: 'x', locked: false, lockRemaining: 0, cooldown: 0, health: 100 },
    { id: 'door-s', label: 'SOUTH RING BULKHEAD', position: [0, 0, 24.0], axis: 'x', locked: false, lockRemaining: 0, cooldown: 0, health: 100 },
    { id: 'door-w', label: 'ARMORY RED KEY DOOR', position: [-24.0, 0, 0], axis: 'z', locked: true, lockRemaining: 999, cooldown: 0, health: 100, requiresKey: 'red', unlockedPermanently: false },
    { id: 'door-e', label: 'COMMS BLUE KEY DOOR', position: [24.0, 0, 0], axis: 'z', locked: true, lockRemaining: 999, cooldown: 0, health: 100, requiresKey: 'blue', unlockedPermanently: false },
  ];
}

export const HAZARD_VENTS: Array<{ id: string; position: Vec3 }> = [
  { id: 'vent-1', position: [-16, 0, -20] },
  { id: 'vent-2', position: [16, 0, 20] },
  { id: 'vent-3', position: [20, 0, -12] },
  { id: 'vent-4', position: [-20, 0, 12] },
];

export interface HidingSpot {
  id: string;
  label: string;
  position: Vec3;
  inspectPosition: Vec3;
}

export const HIDING_SPOTS: HidingSpot[] = [
  { id: 'hide-mf', label: 'MAINFRAME RACKS', position: [-36.5, 0, -37.5], inspectPosition: [-35.2, 0, -35.8] },
  { id: 'hide-cryo-w', label: 'CRYO TABLE WEST', position: [-12.0, 0, -30.2], inspectPosition: [-12.0, 0, -28.6] },
  { id: 'hide-cryo-e', label: 'CRYO TABLE EAST', position: [12.0, 0, -30.2], inspectPosition: [12.0, 0, -28.6] },
  { id: 'hide-sub', label: 'SUBSTATION CRATES', position: [29.5, 0, -35.8], inspectPosition: [29.5, 0, -33.8] },
  { id: 'hide-arm-w', label: 'ARMORY TABLE', position: [-29.0, 0, -5.0], inspectPosition: [-29.0, 0, -3.2] },
  { id: 'hide-com-e', label: 'COMMS DESK', position: [29.0, 0, -6.0], inspectPosition: [29.0, 0, -4.0] },
  { id: 'hide-sto', label: 'STORAGE CRATES', position: [-36.0, 0, 36.0], inspectPosition: [-34.0, 0, 34.5] },
  { id: 'hide-bio', label: 'BIO LAB TABLE', position: [34.0, 0, 29.0], inspectPosition: [34.0, 0, 27.2] },
  { id: 'hide-atr-1', label: 'ATRIUM CRATES', position: [9.0, 0, 6.5], inspectPosition: [10.4, 0, 6.5] },
  { id: 'hide-atr-2', label: 'ATRIUM CONSOLE', position: [-7.5, 0, -4.8], inspectPosition: [-7.5, 0, -3.2] },
];

export const PATROL_WAYPOINTS: Vec3[] = [
  [0, 0, -16],
  [16, 0, -16],
  [20, 0, 0],
  [16, 0, 16],
  [0, 0, 16],
  [-16, 0, 16],
  [-20, 0, 0],
  [-16, 0, -16],
  [-32, 0, -32],
  [-12, 0, -32],
  [12, 0, -32],
  [32, 0, -32],
  [-32, 0, 0],
  [32, 0, 0],
  [-32, 0, 32],
  [32, 0, 32],
  [-20, 0, -28],
  [20, 0, 28],
];

export const DOOR_SIGNS: Array<{
  label: string;
  accent: string;
  pos: Vec3;
  rotY: number;
}> = [
  { label: 'EXIT AIRLOCK', accent: '#ef4444', pos: [0, 3.45, -33.6], rotY: 0 },
  { label: 'REACTOR CORE', accent: '#38bdf8', pos: [0, 3.45, 22.0], rotY: 0 },
  { label: 'REACTOR CORE', accent: '#38bdf8', pos: [0, 3.45, -13.9], rotY: Math.PI },
  { label: 'MAINFRAME', accent: '#60a5fa', pos: [-26.2, 3.45, -24.0], rotY: 0 },
  { label: 'CRYO WARD', accent: '#22d3ee', pos: [-12.0, 3.45, -24.0], rotY: 0 },
  { label: 'SUBSTATION', accent: '#facc15', pos: [30.0, 3.45, -24.0], rotY: 0 },
  { label: 'ARMORY [RED]', accent: '#ef4444', pos: [-21.8, 3.45, 0], rotY: Math.PI / 2 },
  { label: 'COMMS [BLUE]', accent: '#3b82f6', pos: [21.8, 3.45, 0], rotY: -Math.PI / 2 },
  { label: 'STORAGE DEPOT', accent: '#f59e0b', pos: [-28.0, 3.45, 24.0], rotY: Math.PI },
  { label: 'BIO-LAB', accent: '#10b981', pos: [28.0, 3.45, 24.0], rotY: Math.PI },
  { label: 'VENT [CROWBAR]', accent: '#facc15', pos: [-39.6, 2.75, 0], rotY: Math.PI / 2 },
  { label: 'INSERTION BAY', accent: '#94a3b8', pos: [0, 3.45, 28.0], rotY: Math.PI },
];

export const CEILING_LIGHT_POSITIONS: Array<{ pos: Vec3; color: string; isStrobe: boolean }> = [
  { pos: [0, 3.9, 0], color: '#38bdf8', isStrobe: true },
  { pos: [0, 3.9, -16], color: '#bae6fd', isStrobe: true },
  { pos: [0, 3.9, 16], color: '#bae6fd', isStrobe: true },
  { pos: [-16, 3.9, 0], color: '#94a3b8', isStrobe: true },
  { pos: [16, 3.9, 0], color: '#94a3b8', isStrobe: true },
  { pos: [0, 3.9, -32], color: '#ef4444', isStrobe: true },
  { pos: [0, 3.9, 34], color: '#bae6fd', isStrobe: false },
  { pos: [-34, 3.9, -34], color: '#60a5fa', isStrobe: false },
  { pos: [-12, 3.9, -34], color: '#22d3ee', isStrobe: false },
  { pos: [12, 3.9, -34], color: '#22d3ee', isStrobe: false },
  { pos: [34, 3.9, -34], color: '#facc15', isStrobe: false },
  { pos: [-34, 3.9, 0], color: '#ef4444', isStrobe: false },
  { pos: [34, 3.9, 0], color: '#38bdf8', isStrobe: false },
  { pos: [-34, 3.9, 34], color: '#f59e0b', isStrobe: false },
  { pos: [34, 3.9, 34], color: '#34d399', isStrobe: false },
  { pos: [-20, 3.9, -20], color: '#94a3b8', isStrobe: false },
  { pos: [20, 3.9, -20], color: '#94a3b8', isStrobe: false },
  { pos: [-20, 3.9, 20], color: '#94a3b8', isStrobe: false },
  { pos: [20, 3.9, 20], color: '#94a3b8', isStrobe: false },
];

export const VOLUMETRIC_LIGHT_SPOTS: Array<{ pos: Vec3; color: string; radius: number; isHuntSensitive: boolean }> = [
  { pos: [0, 3.8, 0], color: '#38bdf8', radius: 3.4, isHuntSensitive: true },
  { pos: [0, 3.8, -32], color: '#ef4444', radius: 2.6, isHuntSensitive: true },
  { pos: [-34, 3.8, -34], color: '#60a5fa', radius: 2.8, isHuntSensitive: false },
  { pos: [34, 3.8, -34], color: '#facc15', radius: 2.8, isHuntSensitive: false },
  { pos: [-34, 3.8, 0], color: '#ef4444', radius: 2.6, isHuntSensitive: false },
  { pos: [34, 3.8, 0], color: '#38bdf8', radius: 2.6, isHuntSensitive: false },
  { pos: [-34, 3.8, 34], color: '#f59e0b', radius: 2.6, isHuntSensitive: false },
  { pos: [34, 3.8, 34], color: '#34d399', radius: 2.6, isHuntSensitive: false },
  { pos: [0, 3.8, 34], color: '#bae6fd', radius: 2.4, isHuntSensitive: false },
];

export const STEAM_VENT_SPOTS: Array<{ pos: Vec3; dir: Vec3 }> = [
  { pos: [-16, 3.6, -19], dir: [0, -1, 0.2] },
  { pos: [16, 3.6, 19], dir: [0, -1, -0.2] },
  { pos: [-30, 0.3, -30], dir: [0.2, 1, 0.2] },
  { pos: [30, 0.3, 30], dir: [-0.2, 1, -0.2] },
  { pos: [0, 0.35, -30], dir: [0, 1, 0.3] },
  { pos: [-16, 0.3, 16], dir: [0.2, 1, -0.2] },
];

// Precompute static wall AABBs once
const WALL_AABBS: AABB2D[] = [];
export const WALL_POSITIONS: Vec3[] = [];

for (let gz = 0; gz < GRID_SIZE; gz++) {
  for (let gx = 0; gx < GRID_SIZE; gx++) {
    if (BUNKER_GRID[gz][gx] === 1) {
      const [wx, , wz] = gridToWorld(gx, gz);
      WALL_POSITIONS.push([wx, WALL_HEIGHT / 2, wz]);
      const half = CELL_SIZE / 2;
      WALL_AABBS.push({
        minX: wx - half,
        maxX: wx + half,
        minZ: wz - half,
        maxZ: wz + half,
        opaque: true,
      });
    }
  }
}

const PROP_AABBS: AABB2D[] = PROPS.filter((p) => p.blocksMovement).map((p) => {
  const halfW = p.size[0] / 2;
  const halfD = p.size[2] / 2;
  return {
    minX: p.position[0] - halfW,
    maxX: p.position[0] + halfW,
    minZ: p.position[2] - halfD,
    maxZ: p.position[2] + halfD,
    opaque: p.opaque,
  };
});

const REACTOR_AABB: AABB2D = {
  minX: REACTOR_POS[0] - REACTOR_RADIUS,
  maxX: REACTOR_POS[0] + REACTOR_RADIUS,
  minZ: REACTOR_POS[2] - REACTOR_RADIUS,
  maxZ: REACTOR_POS[2] + REACTOR_RADIUS,
  opaque: true,
};

const EXIT_DOOR_AABB: AABB2D = {
  minX: EXIT_DOOR_POS[0] - 2.1,
  maxX: EXIT_DOOR_POS[0] + 2.1,
  minZ: EXIT_DOOR_POS[2] - 0.35,
  maxZ: EXIT_DOOR_POS[2] + 0.35,
  opaque: true,
};

function doorToAABB(d: BulkheadDoorState): AABB2D {
  if (d.axis === 'x') {
    return {
      minX: d.position[0] - 2.0,
      maxX: d.position[0] + 2.0,
      minZ: d.position[2] - 0.35,
      maxZ: d.position[2] + 0.35,
      opaque: true,
    };
  }
  return {
    minX: d.position[0] - 0.35,
    maxX: d.position[0] + 0.35,
    minZ: d.position[2] - 2.0,
    maxZ: d.position[2] + 2.0,
    opaque: true,
  };
}

export function getWallAABBs(): AABB2D[] {
  return WALL_AABBS;
}

export function getColliderAABBs(
  exitOpen: boolean,
  closedDoors: BulkheadDoorState[] = []
): AABB2D[] {
  const list = [...WALL_AABBS, ...PROP_AABBS, REACTOR_AABB];
  if (!exitOpen) list.push(EXIT_DOOR_AABB);
  for (let i = 0; i < closedDoors.length; i++) {
    if (closedDoors[i].locked) list.push(doorToAABB(closedDoors[i]));
  }
  return list;
}

export function resolveCircleCollision(
  x: number,
  z: number,
  radius: number,
  exitOpen: boolean,
  closedDoors: BulkheadDoorState[] = []
): [number, number] {
  let rx = x;
  let rz = z;
  const boxes = getColliderAABBs(exitOpen, closedDoors);

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 0.000001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          const dl = Math.abs(rx - b.minX);
          const dr = Math.abs(b.maxX - rx);
          const dt = Math.abs(rz - b.minZ);
          const db = Math.abs(b.maxZ - rz);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) rx = b.minX - radius;
          else if (m === dr) rx = b.maxX + radius;
          else if (m === dt) rz = b.minZ - radius;
          else rz = b.maxZ + radius;
        }
      }
    }
  }
  return [rx, rz];
}

// =====================================================================
// 1.0-METER PROP-AWARE A* NAVIGATION GRID (FIXES MONSTER GETTING STUCK!)
// =====================================================================
const NAV_SIZE = BUNKER_EXTENT; // 92 cells x 92 cells at 1.0m resolution
const NAV_HALF = NAV_SIZE / 2; // 46
const NAV_INFLATE = 0.72; // Titan clearance inflation around EVERY wall, prop & reactor

const STATIC_NAV_WALKABLE = new Uint8Array(NAV_SIZE * NAV_SIZE);

(function buildStaticNavGrid() {
  const staticBoxes = [...WALL_AABBS, ...PROP_AABBS, REACTOR_AABB];
  for (let nz = 0; nz < NAV_SIZE; nz++) {
    const wz = nz - NAV_HALF + 0.5;
    for (let nx = 0; nx < NAV_SIZE; nx++) {
      const wx = nx - NAV_HALF + 0.5;
      let ok = 1;
      for (let i = 0; i < staticBoxes.length; i++) {
        const b = staticBoxes[i];
        if (
          wx >= b.minX - NAV_INFLATE &&
          wx <= b.maxX + NAV_INFLATE &&
          wz >= b.minZ - NAV_INFLATE &&
          wz <= b.maxZ + NAV_INFLATE
        ) {
          ok = 0;
          break;
        }
      }
      STATIC_NAV_WALKABLE[nz * NAV_SIZE + nx] = ok;
    }
  }
})();

function worldToNav(x: number, z: number): [number, number] {
  return [
    Math.max(0, Math.min(NAV_SIZE - 1, Math.floor(x + NAV_HALF))),
    Math.max(0, Math.min(NAV_SIZE - 1, Math.floor(z + NAV_HALF))),
  ];
}

function navToWorld(nx: number, nz: number): Vec3 {
  return [nx - NAV_HALF + 0.5, 0, nz - NAV_HALF + 0.5];
}

export function isNavWalkable(x: number, z: number): boolean {
  const [nx, nz] = worldToNav(x, z);
  return STATIC_NAV_WALKABLE[nz * NAV_SIZE + nx] === 1;
}

function snapToNearestWalkable(nx: number, nz: number): [number, number] {
  if (STATIC_NAV_WALKABLE[nz * NAV_SIZE + nx] === 1) return [nx, nz];
  for (let r = 1; r <= 5; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const cx = nx + dx;
        const cz = nz + dz;
        if (cx < 0 || cz < 0 || cx >= NAV_SIZE || cz >= NAV_SIZE) continue;
        if (STATIC_NAV_WALKABLE[cz * NAV_SIZE + cx] === 1) return [cx, cz];
      }
    }
  }
  return [nx, nz];
}

// Reusable typed buffers for ultra-fast GC-free A*
const A_GSCORE = new Float32Array(NAV_SIZE * NAV_SIZE);
const A_FSCORE = new Float32Array(NAV_SIZE * NAV_SIZE);
const A_PARENT = new Int32Array(NAV_SIZE * NAV_SIZE);
const A_CLOSED = new Uint8Array(NAV_SIZE * NAV_SIZE);

const DIRS_8: Array<[number, number, number]> = [
  [1, 0, 1.0],
  [-1, 0, 1.0],
  [0, 1, 1.0],
  [0, -1, 1.0],
  [1, 1, 1.414],
  [-1, 1, 1.414],
  [1, -1, 1.414],
  [-1, -1, 1.414],
];

/**
 * Fast 8-directional prop-aware A* over the 1.0m navigation grid.
 * Routes effortlessly around walls, crates, tables, consoles, server racks, and the Reactor!
 */
export function findSmartPath(
  start: Vec3,
  goal: Vec3,
  _closedDoors?: BulkheadDoorState[]
): Vec3[] {
  let [sx, sz] = worldToNav(start[0], start[2]);
  let [tx, tz] = worldToNav(goal[0], goal[2]);
  [sx, sz] = snapToNearestWalkable(sx, sz);
  [tx, tz] = snapToNearestWalkable(tx, tz);

  if (sx === tx && sz === tz) return [[goal[0], 0, goal[2]]];

  A_GSCORE.fill(1e9);
  A_FSCORE.fill(1e9);
  A_PARENT.fill(-1);
  A_CLOSED.fill(0);

  const startIdx = sz * NAV_SIZE + sx;
  const goalIdx = tz * NAV_SIZE + tx;
  A_GSCORE[startIdx] = 0;
  A_FSCORE[startIdx] = Math.hypot(tx - sx, tz - sz);

  // Compact binary min-heap on cell indices
  const heap: number[] = [startIdx];
  const push = (idx: number) => {
    heap.push(idx);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (A_FSCORE[heap[p]] <= A_FSCORE[heap[i]]) break;
      const tmp = heap[p];
      heap[p] = heap[i];
      heap[i] = tmp;
      i = p;
    }
  };
  const pop = (): number => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      while (true) {
        let s = i;
        const l = i * 2 + 1;
        const r = i * 2 + 2;
        if (l < heap.length && A_FSCORE[heap[l]] < A_FSCORE[heap[s]]) s = l;
        if (r < heap.length && A_FSCORE[heap[r]] < A_FSCORE[heap[s]]) s = r;
        if (s === i) break;
        const tmp = heap[i];
        heap[i] = heap[s];
        heap[s] = tmp;
        i = s;
      }
    }
    return top;
  };

  let iterations = 0;
  let found = false;
  while (heap.length > 0 && iterations++ < 4200) {
    const cur = pop();
    if (cur === goalIdx) {
      found = true;
      break;
    }
    if (A_CLOSED[cur]) continue;
    A_CLOSED[cur] = 1;

    const cx = cur % NAV_SIZE;
    const cz = (cur - cx) / NAV_SIZE;
    const curG = A_GSCORE[cur];

    for (let i = 0; i < 8; i++) {
      const [dx, dz, cost] = DIRS_8[i];
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= NAV_SIZE || nz >= NAV_SIZE) continue;
      const nIdx = nz * NAV_SIZE + nx;
      if (A_CLOSED[nIdx] || STATIC_NAV_WALKABLE[nIdx] === 0) continue;

      // Prevent diagonal corner clipping through obstacles
      if (dx !== 0 && dz !== 0) {
        if (
          STATIC_NAV_WALKABLE[cz * NAV_SIZE + nx] === 0 ||
          STATIC_NAV_WALKABLE[nz * NAV_SIZE + cx] === 0
        ) {
          continue;
        }
      }

      const tentG = curG + cost;
      if (tentG < A_GSCORE[nIdx]) {
        A_PARENT[nIdx] = cur;
        A_GSCORE[nIdx] = tentG;
        A_FSCORE[nIdx] = tentG + Math.hypot(tx - nx, tz - nz);
        push(nIdx);
      }
    }
  }

  if (!found) {
    const [fx, , fz] = navToWorld(tx, tz);
    return [[fx, 0, fz]];
  }

  const raw: Vec3[] = [];
  let cur = goalIdx;
  while (cur !== -1 && cur !== startIdx) {
    const nx = cur % NAV_SIZE;
    const nz = (cur - nx) / NAV_SIZE;
    raw.push(navToWorld(nx, nz));
    cur = A_PARENT[cur];
  }
  raw.reverse();

  // Simplify collinear waypoints for silky smooth steering
  if (raw.length <= 2) return raw;
  const smooth: Vec3[] = [raw[0]];
  for (let i = 1; i < raw.length - 1; i++) {
    const prev = smooth[smooth.length - 1];
    const curr = raw[i];
    const next = raw[i + 1];
    const d1x = Math.sign(curr[0] - prev[0]);
    const d1z = Math.sign(curr[2] - prev[2]);
    const d2x = Math.sign(next[0] - curr[0]);
    const d2z = Math.sign(next[2] - curr[2]);
    if (d1x !== d2x || d1z !== d2z || i % 3 === 0) {
      smooth.push(curr);
    }
  }
  smooth.push(raw[raw.length - 1]);
  return smooth;
}

export function findGridPath(start: Vec3, goal: Vec3): Vec3[] {
  return findSmartPath(start, goal);
}

/**
 * 2D line-of-sight ray-march against bunker walls, tall opaque props & locked bulkhead doors.
 */
export function hasLineOfSight(
  from: Vec3,
  to: Vec3,
  closedDoors: BulkheadDoorState[] = []
): boolean {
  const dx = to[0] - from[0];
  const dz = to[2] - from[2];
  const dist = Math.hypot(dx, dz);
  if (dist < 0.4) return true;

  const steps = Math.ceil(dist / 0.4);
  const stepX = dx / steps;
  const stepZ = dz / steps;

  const doorAABBs = closedDoors.filter((d) => d.locked).map(doorToAABB);
  let x = from[0];
  let z = from[2];

  for (let i = 1; i < steps; i++) {
    x += stepX;
    z += stepZ;
    const [gx, gz] = worldToGrid(x, z);
    if (BUNKER_GRID[gz]?.[gx] === 1) return false;

    for (let p = 0; p < PROP_AABBS.length; p++) {
      const b = PROP_AABBS[p];
      if (!b.opaque) continue;
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return false;
    }

    for (let d = 0; d < doorAABBs.length; d++) {
      const b = doorAABBs[d];
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return false;
    }
  }
  return true;
}

export function findNearestHidingSpot(
  x: number,
  z: number,
  maxDist = 2.6
): HidingSpot | null {
  let best: HidingSpot | null = null;
  let bestDist = maxDist;
  for (let i = 0; i < HIDING_SPOTS.length; i++) {
    const spot = HIDING_SPOTS[i];
    const d = Math.hypot(x - spot.position[0], z - spot.position[2]);
    if (d < bestDist) {
      bestDist = d;
      best = spot;
    }
  }
  return best;
}

/**
 * Samples nearby wall points for the Alien-style HUD Motion Tracker Radar.
 */
export function sampleNearbyWalls(
  px: number,
  pz: number,
  radius = 24
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const rCells = Math.ceil(radius / CELL_SIZE);
  const [pgx, pgz] = worldToGrid(px, pz);
  for (let dz = -rCells; dz <= rCells; dz++) {
    for (let dx = -rCells; dx <= rCells; dx++) {
      const gx = pgx + dx;
      const gz = pgz + dz;
      if (gx < 0 || gz < 0 || gx >= GRID_SIZE || gz >= GRID_SIZE) continue;
      if (BUNKER_GRID[gz][gx] === 1) {
        const [wx, , wz] = gridToWorld(gx, gz);
        if (Math.hypot(wx - px, wz - pz) <= radius) {
          out.push([wx, wz]);
        }
      }
    }
  }
  return out;
}

export function distance2D(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[2] - b[2]);
}
