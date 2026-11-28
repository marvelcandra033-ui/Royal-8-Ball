export const TABLE_WIDTH = 1000;
export const TABLE_HEIGHT = 500;
export const BALL_RADIUS = 13;
export const HEAD_STRING_X = 250;

export interface Pocket {
  x: number;
  y: number;
  radius: number;
  label: string;
}

export const POCKETS: Pocket[] = [
  { x: 4, y: 4, radius: 22, label: 'TL' },
  { x: 500, y: -5, radius: 21, label: 'TM' },
  { x: 996, y: 4, radius: 22, label: 'TR' },
  { x: 4, y: 496, radius: 22, label: 'BL' },
  { x: 500, y: 505, radius: 21, label: 'BM' },
  { x: 996, y: 496, radius: 22, label: 'BR' },
];

export interface CushionSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  isJaw: boolean;
  restitution: number;
}

export const CUSHION_SEGMENTS: CushionSegment[] = [
  // Main flat rails
  { x1: 36, y1: 0, x2: 474, y2: 0, isJaw: false, restitution: 0.79 },
  { x1: 526, y1: 0, x2: 964, y2: 0, isJaw: false, restitution: 0.79 },
  { x1: 36, y1: 500, x2: 474, y2: 500, isJaw: false, restitution: 0.79 },
  { x1: 526, y1: 500, x2: 964, y2: 500, isJaw: false, restitution: 0.79 },
  { x1: 0, y1: 36, x2: 0, y2: 464, isJaw: false, restitution: 0.79 },
  { x1: 1000, y1: 36, x2: 1000, y2: 464, isJaw: false, restitution: 0.79 },

  // Corner pocket angled jaws (knuckles & throat walls)
  { x1: 36, y1: 0, x2: 14, y2: -22, isJaw: true, restitution: 0.66 },
  { x1: 0, y1: 36, x2: -22, y2: 14, isJaw: true, restitution: 0.66 },

  { x1: 964, y1: 0, x2: 986, y2: -22, isJaw: true, restitution: 0.66 },
  { x1: 1000, y1: 36, x2: 1022, y2: 14, isJaw: true, restitution: 0.66 },

  { x1: 36, y1: 500, x2: 14, y2: 522, isJaw: true, restitution: 0.66 },
  { x1: 0, y1: 464, x2: -22, y2: 486, isJaw: true, restitution: 0.66 },

  { x1: 964, y1: 500, x2: 986, y2: 522, isJaw: true, restitution: 0.66 },
  { x1: 1000, y1: 464, x2: 1022, y2: 486, isJaw: true, restitution: 0.66 },

  // Side pocket angled jaws
  { x1: 474, y1: 0, x2: 481, y2: -24, isJaw: true, restitution: 0.64 },
  { x1: 526, y1: 0, x2: 519, y2: -24, isJaw: true, restitution: 0.64 },

  { x1: 474, y1: 500, x2: 481, y2: 524, isJaw: true, restitution: 0.64 },
  { x1: 526, y1: 500, x2: 519, y2: 524, isJaw: true, restitution: 0.64 },
];

export type GameType = '8BALL' | '9BALL';
export type BallGroup = 'SOLIDS' | 'STRIPES';
export type TableGroupState = 'OPEN' | 'ASSIGNED';

export interface BallState {
  id: number; // 0 = cue, 1-7 = solids, 8 = eight, 9-15 = stripes
  x: number;
  y: number;
  z?: number; // height above felt (0 = resting on slate)
  vx: number;
  vy: number;
  vz?: number; // vertical jump velocity
  pocketed: boolean;
  spinX: number; // residual english
  spinY: number; // residual follow/draw
}

export interface CueSkin {
  id: string;
  name: string;
  price: number;
  minLevel: number;
  exclusive?: 'TOURNAMENT';
  powerStat: number; // 1-10 (adds slight max velocity scaling)
  aimStat: number; // 1-10 (extends aim guideline length)
  spinStat: number; // 1-10 (increases spin responsiveness)
  description: string;
  colors: {
    butt: string;
    wrap: string;
    shaft: string;
    ferrule: string;
    tip: string;
    inlay: string;
  };
}

export interface HitFxSkin {
  id: string;
  name: string;
  price: number;
  minLevel: number;
  exclusive?: 'TOURNAMENT';
  description: string;
  primaryColor: string;
  secondaryColor: string;
  style: 'chalk' | 'sparks' | 'shockwave' | 'comet' | 'ember' | 'aurora';
}

export const CUE_SKINS: CueSkin[] = [
  {
    id: 'classic_maple',
    name: 'Classic Parlor Maple',
    price: 0,
    minLevel: 1,
    powerStat: 5,
    aimStat: 5,
    spinStat: 5,
    description: 'Stik kayu maple seimbang dengan grip linen hitam standar turnamen.',
    colors: {
      butt: '#4A2511',
      wrap: '#1E293B',
      shaft: '#E6C896',
      ferrule: '#F8FAFC',
      tip: '#2563EB',
      inlay: '#D97706',
    },
  },
  {
    id: 'emerald_viper',
    name: 'Emerald Viper',
    price: 450,
    minLevel: 2,
    powerStat: 6,
    aimStat: 7,
    spinStat: 6,
    description: 'Lapisan karbon zamrud dengan garis bidik lebih panjang untuk tembakan akurat.',
    colors: {
      butt: '#064E3B',
      wrap: '#0F172A',
      shaft: '#CBD5E1',
      ferrule: '#ECFDF5',
      tip: '#10B981',
      inlay: '#34D399',
    },
  },
  {
    id: 'obsidian_carbon',
    name: 'Obsidian Carbon Pro',
    price: 900,
    minLevel: 4,
    powerStat: 8,
    aimStat: 7,
    spinStat: 8,
    description: 'Komposit karbon matte ultra-kaku untuk kontrol efek putaran (English) presisi.',
    colors: {
      butt: '#0F172A',
      wrap: '#334155',
      shaft: '#1E293B',
      ferrule: '#E2E8F0',
      tip: '#38BDF8',
      inlay: '#94A3B8',
    },
  },
  {
    id: 'crimson_dragon',
    name: 'Crimson Dragon',
    price: 1400,
    minLevel: 6,
    powerStat: 9,
    aimStat: 7,
    spinStat: 7,
    description: 'Daya hentak break maksimal dengan ukiran emas merah menyala.',
    colors: {
      butt: '#7F1D1D',
      wrap: '#18181B',
      shaft: '#F1D3A3',
      ferrule: '#FEF2F2',
      tip: '#EF4444',
      inlay: '#F59E0B',
    },
  },
  {
    id: 'frost_titanium',
    name: 'Frost Titanium',
    price: 2100,
    minLevel: 8,
    powerStat: 8,
    aimStat: 9,
    spinStat: 9,
    description: 'Poros titanium dingin dengan panduan bidik panjang dan putaran stabil.',
    colors: {
      butt: '#1E3A8A',
      wrap: '#0F172A',
      shaft: '#E0F2FE',
      ferrule: '#FFFFFF',
      tip: '#0EA5E9',
      inlay: '#BAE6FD',
    },
  },
  {
    id: 'svb_carbon_premium',
    name: 'SVB Carbon Blue',
    price: 8500,
    minLevel: 15,
    powerStat: 10,
    aimStat: 9,
    spinStat: 10,
    description: 'Stik karbon premium edisi SVB Sapphire Blue (Min Lv.15) dengan Power 10, Bidik 9, dan Spin 10.',
    colors: {
      butt: '#1F5696',
      wrap: '#14171D',
      shaft: '#1B1F27',
      ferrule: '#F8FAFC',
      tip: '#1D4ED8',
      inlay: '#CBD5E1',
    },
  },
  {
    id: 'royal_sovereign',
    name: 'Royal Sovereign Gold',
    price: 3200,
    minLevel: 10,
    powerStat: 9,
    aimStat: 9,
    spinStat: 9,
    description: 'Edisi bangsawan berlapis kuningan emas dan eboni hitam.',
    colors: {
      butt: '#18181B',
      wrap: '#422006',
      shaft: '#FDE68A',
      ferrule: '#FFFBEB',
      tip: '#D97706',
      inlay: '#FACC15',
    },
  },
  {
    id: 'grandmaster_crown',
    name: 'Grandmaster Crown Cue',
    price: 0,
    minLevel: 1,
    exclusive: 'TOURNAMENT',
    powerStat: 10,
    aimStat: 10,
    spinStat: 10,
    description: 'Hadiah eksklusif Juara Turnamen Mingguan. Statistik puncak di semua aspek.',
    colors: {
      butt: '#78350F',
      wrap: '#09090B',
      shaft: '#FEF3C7',
      ferrule: '#FFFFFF',
      tip: '#F59E0B',
      inlay: '#FDE047',
    },
  },
];

export const HIT_FX_SKINS: HitFxSkin[] = [
  {
    id: 'classic_chalk',
    name: 'Classic Chalk Dust',
    price: 0,
    minLevel: 1,
    description: 'Kepulan kapur biru halus saat stik menyentuh bola putih.',
    primaryColor: '#93C5FD',
    secondaryColor: '#E2E8F0',
    style: 'chalk',
  },
  {
    id: 'golden_sparks',
    name: 'Golden Spark Burst',
    price: 350,
    minLevel: 1,
    description: 'Percikan keemasan tajam setiap terjadi benturan bola keras.',
    primaryColor: '#FBBF24',
    secondaryColor: '#FEF08A',
    style: 'sparks',
  },
  {
    id: 'emerald_shockwave',
    name: 'Emerald Shockwave',
    price: 700,
    minLevel: 3,
    description: 'Gelombang kejut melingkar bersih saat bola menghantam sasaran.',
    primaryColor: '#10B981',
    secondaryColor: '#A7F3D0',
    style: 'shockwave',
  },
  {
    id: 'ice_comet',
    name: 'Glacier Comet Trail',
    price: 1100,
    minLevel: 5,
    description: 'Jejak kristal es mengkilap di belakang bola putih berkecepatan tinggi.',
    primaryColor: '#38BDF8',
    secondaryColor: '#E0F2FE',
    style: 'comet',
  },
  {
    id: 'crimson_ember',
    name: 'Crimson Ember Flare',
    price: 1650,
    minLevel: 7,
    description: 'Bara api halus berhamburan di sekitar titik tumbukan dan kantong.',
    primaryColor: '#F97316',
    secondaryColor: '#EF4444',
    style: 'ember',
  },
  {
    id: 'champion_aurora',
    name: 'Champion Aurora',
    price: 0,
    minLevel: 1,
    exclusive: 'TOURNAMENT',
    description: 'Efek visual eksklusif pemenang Top 3 Turnamen Mingguan.',
    primaryColor: '#FACC15',
    secondaryColor: '#34D399',
    style: 'aurora',
  },
];

export interface TableTheme {
  id: string;
  name: string;
  feltCenter: string;
  feltMid: string;
  feltEdge: string;
  cushionFill: string;
  cushionHighlight: string;
  railTop: string;
  railMid: string;
  railBottom: string;
  trimColor: string;
  pocketPlate: string;
  diamondColor: string;
}

export const TABLE_THEMES: TableTheme[] = [
  {
    id: 'slate_ash_grey',
    name: 'Tournament Ash Grey',
    feltCenter: '#878D96',
    feltMid: '#737982',
    feltEdge: '#5D636C',
    cushionFill: '#6A7078',
    cushionHighlight: 'rgba(226, 232, 240, 0.35)',
    railTop: '#9AA0A8',
    railMid: '#7B8189',
    railBottom: '#595F67',
    trimColor: 'rgba(226, 232, 240, 0.45)',
    pocketPlate: '#CBD5E1',
    diamondColor: '#F8FAFC',
  },
  {
    id: 'classic_8ball_blue',
    name: 'Classic 8-Ball Blue',
    feltCenter: '#459AC9',
    feltMid: '#2E7DA8',
    feltEdge: '#1E5A80',
    cushionFill: '#2473A3',
    cushionHighlight: 'rgba(176, 228, 255, 0.58)',
    railTop: '#7E2120',
    railMid: '#591313',
    railBottom: '#390909',
    trimColor: 'rgba(225, 190, 130, 0.36)',
    pocketPlate: '#1D2129',
    diamondColor: '#EFECE6',
  },
  {
    id: 'emerald_parlor',
    name: 'Emerald Parlor',
    feltCenter: '#186A45',
    feltMid: '#104E32',
    feltEdge: '#093421',
    cushionFill: '#0B4329',
    cushionHighlight: 'rgba(110, 231, 183, 0.16)',
    railTop: '#4A2B18',
    railMid: '#341D0F',
    railBottom: '#241209',
    trimColor: 'rgba(216, 184, 120, 0.35)',
    pocketPlate: '#8A5B28',
    diamondColor: '#EAE4DA',
  },
  {
    id: 'tournament_blue',
    name: 'Championship Blue',
    feltCenter: '#205A8A',
    feltMid: '#15436A',
    feltEdge: '#0D2E4B',
    cushionFill: '#123A5C',
    cushionHighlight: 'rgba(147, 197, 253, 0.18)',
    railTop: '#362D2A',
    railMid: '#26201D',
    railBottom: '#1B1614',
    trimColor: 'rgba(203, 213, 225, 0.3)',
    pocketPlate: '#7C6F64',
    diamondColor: '#E2E8F0',
  },
  {
    id: 'soft_sage',
    name: 'Soft Sage Linen',
    feltCenter: '#4E7A66',
    feltMid: '#3D6352',
    feltEdge: '#2B4A3C',
    cushionFill: '#345747',
    cushionHighlight: 'rgba(226, 232, 240, 0.2)',
    railTop: '#6A4E3B',
    railMid: '#523B2C',
    railBottom: '#3B291E',
    trimColor: 'rgba(232, 213, 183, 0.38)',
    pocketPlate: '#A38158',
    diamondColor: '#F5F0E8',
  },
  {
    id: 'burgundy_velvet',
    name: 'Burgundy Velvet',
    feltCenter: '#782836',
    feltMid: '#5B1C27',
    feltEdge: '#3F111A',
    cushionFill: '#4D1620',
    cushionHighlight: 'rgba(253, 186, 116, 0.16)',
    railTop: '#3B2018',
    railMid: '#2A1610',
    railBottom: '#1C0D09',
    trimColor: 'rgba(216, 184, 120, 0.38)',
    pocketPlate: '#966A33',
    diamondColor: '#F3EAD8',
  },
  {
    id: 'obsidian_slate',
    name: 'Obsidian Slate',
    feltCenter: '#333B46',
    feltMid: '#262D36',
    feltEdge: '#1A1F26',
    cushionFill: '#20262E',
    cushionHighlight: 'rgba(216, 184, 120, 0.2)',
    railTop: '#242529',
    railMid: '#1A1B1E',
    railBottom: '#121316',
    trimColor: 'rgba(216, 184, 120, 0.42)',
    pocketPlate: '#9C8253',
    diamondColor: '#D8B878',
  },
];

export function getTableTheme(id: string): TableTheme {
  return TABLE_THEMES.find((t) => t.id === id) ?? TABLE_THEMES[0];
}

export function getCueSkin(id: string): CueSkin {
  return CUE_SKINS.find((c) => c.id === id) ?? CUE_SKINS[0];
}

export function getHitFxSkin(id: string): HitFxSkin {
  return HIT_FX_SKINS.find((f) => f.id === id) ?? HIT_FX_SKINS[0];
}

export function xpForLevel(level: number): number {
  return Math.floor(120 * Math.pow(level, 1.35));
}

export function xpRequiredForLevel(targetLevel: number): number {
  const clamped = Math.max(1, Math.min(99, Math.floor(targetLevel)));
  let total = 0;
  for (let lvl = 1; lvl < clamped; lvl++) {
    total += xpForLevel(lvl);
  }
  return total;
}

export function computeLevelFromTotalXp(totalXp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  title: string;
} {
  let lvl = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  while (lvl < 99) {
    const needed = xpForLevel(lvl);
    if (remaining < needed) {
      return {
        level: lvl,
        currentLevelXp: remaining,
        nextLevelXp: needed,
        title: getRankTitle(lvl),
      };
    }
    remaining -= needed;
    lvl++;
  }
  return {
    level: 99,
    currentLevelXp: remaining,
    nextLevelXp: xpForLevel(99),
    title: getRankTitle(99),
  };
}

export function getRankTitle(level: number): string {
  if (level >= 25) return 'Grandmaster';
  if (level >= 15) return 'Club Master';
  if (level >= 10) return 'Pool Shark';
  if (level >= 5) return 'Sharp Shooter';
  if (level >= 2) return 'Contender';
  return 'Rookie';
}

export function getBallColor(id: number): { base: string; stripe: boolean; numberColor: string } {
  const palette: Record<number, string> = {
    0: '#F8FAFC',
    1: '#FACC15', // Yellow
    2: '#2563EB', // Blue
    3: '#DC2626', // Red
    4: '#7C3AED', // Purple
    5: '#EA580C', // Orange
    6: '#16A34A', // Green
    7: '#881337', // Maroon
    8: '#111827', // Black
    9: '#FACC15',
    10: '#2563EB',
    11: '#DC2626',
    12: '#7C3AED',
    13: '#EA580C',
    14: '#16A34A',
    15: '#881337',
  };
  return {
    base: palette[id] ?? '#FFFFFF',
    stripe: id >= 9,
    numberColor: '#0F172A',
  };
}

export function createInitialRack(gameType: GameType = '8BALL'): BallState[] {
  const balls: BallState[] = [
    {
      id: 0,
      x: HEAD_STRING_X,
      y: TABLE_HEIGHT / 2,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      pocketed: false,
      spinX: 0,
      spinY: 0,
    },
  ];

  const startX = 720;
  const startY = TABLE_HEIGHT / 2;
  // Tight pro rack with microscopic natural tolerances so break shockwave scatters cleanly
  const dx = BALL_RADIUS * Math.sqrt(3) + 0.06;
  const dy = BALL_RADIUS * 2 + 0.06;

  if (gameType === '9BALL') {
    // Classic 9-Ball diamond rack: 1 at apex, 9 in dead center
    const diamondRows: number[][] = [
      [1],
      [2, 3],
      [4, 9, 5],
      [6, 7],
      [8],
    ];
    for (let row = 0; row < diamondRows.length; row++) {
      const ids = diamondRows[row];
      for (let col = 0; col < ids.length; col++) {
        const id = ids[col];
        const microX = ((id * 17) % 5 - 2) * 0.02;
        const microY = ((id * 31) % 5 - 2) * 0.02;
        const x = startX + row * dx + microX;
        const y = startY + (col - (ids.length - 1) / 2) * dy + microY;
        balls.push({
          id,
          x,
          y,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          pocketed: false,
          spinX: 0,
          spinY: 0,
        });
      }
    }
    return balls;
  }

  // Classic 8-ball triangle rack: 8 in row 2 col 1 (index 4), corners 1 solid & 1 stripe
  const rackOrder = [
    1,
    9, 2,
    3, 8, 10,
    11, 4, 12, 5,
    6, 13, 7, 14, 15,
  ];

  let idx = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= row; col++) {
      const id = rackOrder[idx++];
      const microX = ((id * 17) % 5 - 2) * 0.02;
      const microY = ((id * 31) % 5 - 2) * 0.02;
      const x = startX + row * dx + microX;
      const y = startY + (col - row / 2) * dy + microY;
      balls.push({
        id,
        x,
        y,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        pocketed: false,
        spinX: 0,
        spinY: 0,
      });
    }
  }

  return balls;
}

export function cloneBalls(balls: BallState[]): BallState[] {
  return balls.map((b) => ({
    ...b,
    z: b.z ?? 0,
    vz: b.vz ?? 0,
  }));
}

export function getBallGroup(id: number): BallGroup | 'CUE' | 'EIGHT' {
  if (id === 0) return 'CUE';
  if (id === 8) return 'EIGHT';
  return id >= 1 && id <= 7 ? 'SOLIDS' : 'STRIPES';
}

export interface ShotPayload {
  angle: number;
  power: number; // 0.04 .. 1.0
  spinX: number; // -1 .. 1
  spinY: number; // -1 .. 1
  jump?: boolean; // Stik Jumpshot mode
  cueBallPos?: { x: number; y: number };
}

export interface PhysicsEvent {
  type: 'ball_hit' | 'rail_hit' | 'pocket' | 'jump_bounce';
  x: number;
  y: number;
  z?: number;
  targetX?: number;
  targetY?: number;
  vx?: number;
  vy?: number;
  intensity: number;
  ballId?: number;
  otherId?: number;
}

export interface StepResult {
  moving: boolean;
  events: PhysicsEvent[];
  firstHitBallId: number | null;
  pocketedIds: number[];
  railHits: number;
}

const FRICTION_EXP = 0.9908;
const FRICTION_LINEAR = 0.032;
const STOP_THRESHOLD = 0.06;
const BALL_RESTITUTION = 0.955;
const JUMP_GRAVITY = 0.34; // vertical deceleration per 60Hz frame
const SUBSTEPS = 5;

export function applyShotToBalls(
  balls: BallState[],
  shot: ShotPayload,
  cueSkin: CueSkin
): void {
  const cue = balls.find((b) => b.id === 0);
  if (!cue) return;
  if (shot.cueBallPos) {
    cue.x = shot.cueBallPos.x;
    cue.y = shot.cueBallPos.y;
    cue.pocketed = false;
  }
  cue.z = 0;
  cue.vz = 0;
  const clampedPower = Math.max(0.04, Math.min(1, shot.power));
  const powerScale = 1 + (cueSkin.powerStat - 5) * 0.025;
  const maxSpeed = 25.0 * powerScale;
  const rawSpeed = Math.max(1.15, clampedPower * maxSpeed);

  if (shot.jump) {
    // Dedicated Jump Cue shot: launches cue ball upward scaled by shot power to vault over obstructing balls
    const horizSpeed = rawSpeed * 0.36;
    cue.vx = Math.cos(shot.angle) * horizSpeed;
    cue.vy = Math.sin(shot.angle) * horizSpeed;
    cue.vz = (1.35 + clampedPower * 4.25) * (0.94 + cueSkin.powerStat * 0.012);
  } else {
    cue.vx = Math.cos(shot.angle) * rawSpeed;
    cue.vy = Math.sin(shot.angle) * rawSpeed;
    cue.vz = 0;
  }

  const spinScale = 0.72 + (cueSkin.spinStat / 10) * 0.56;
  const powerSpinFactor = 0.2 + clampedPower * 1.05;
  cue.spinX = Math.max(-1, Math.min(1, shot.spinX)) * spinScale * powerSpinFactor;
  cue.spinY = Math.max(-1, Math.min(1, shot.spinY)) * spinScale * powerSpinFactor;
}

export function stepPhysicsFrame(
  balls: BallState[],
  stateTracker: { firstHitBallId: number | null; cueHitObjectYet: boolean }
): StepResult {
  const events: PhysicsEvent[] = [];
  const pocketedIds: number[] = [];
  let railHits = 0;

  const subDt = 1 / SUBSTEPS;

  for (let s = 0; s < SUBSTEPS; s++) {
    // 1. Move active balls & apply realistic swerve/masse curve when heavy spin is applied
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.pocketed) continue;

      const zNow = b.z ?? 0;
      const vzNow = b.vz ?? 0;
      const isAirborne = zNow > 0.6 || Math.abs(vzNow) > 0.05;

      if (b.id === 0 && !isAirborne && Math.abs(b.spinX) > 0.05) {
        const spd = Math.hypot(b.vx, b.vy);
        if (spd > 0.6 && spd < 22) {
          // Masse / swerve curve: lateral acceleration proportional to side spin & follow/draw
          const swerveStrength = 0.052 * b.spinX * (1 + Math.abs(b.spinY) * 0.55) * subDt;
          const perpX = -b.vy / spd;
          const perpY = b.vx / spd;
          b.vx += perpX * swerveStrength;
          b.vy += perpY * swerveStrength;
        }
      }

      b.x += b.vx * subDt;
      b.y += b.vy * subDt;

      // 3D vertical gravity & felt bounce for jump shots
      if (zNow > 0 || vzNow !== 0) {
        let nextVz = vzNow - JUMP_GRAVITY * subDt;
        let nextZ = zNow + nextVz * subDt;
        if (nextZ <= 0) {
          nextZ = 0;
          if (nextVz < -0.55) {
            const impact = Math.min(1, Math.abs(nextVz) / 5.5);
            events.push({
              type: 'jump_bounce',
              x: b.x,
              y: b.y,
              z: 0,
              intensity: impact,
              ballId: b.id,
            });
            nextVz = -nextVz * 0.42;
          } else {
            nextVz = 0;
          }
        }
        b.z = nextZ;
        b.vz = nextVz;
      }

      // Pocket lip gravity & capture check (only when low enough to drop into pocket well)
      let captured = false;
      const currentHeight = b.z ?? 0;
      if (currentHeight < BALL_RADIUS * 1.15) {
        for (let p = 0; p < POCKETS.length; p++) {
          const pocket = POCKETS[p];
          const dx = pocket.x - b.x;
          const dy = pocket.y - b.y;
          const distSq = dx * dx + dy * dy;
          const lipRadius = pocket.radius + 9;

          if (distSq <= pocket.radius * pocket.radius && currentHeight < BALL_RADIUS * 0.95) {
            const entrySpeed = Math.hypot(b.vx, b.vy);
            const entryX = b.x;
            const entryY = b.y;
            const entryVx = b.vx;
            const entryVy = b.vy;
            b.pocketed = true;
            b.vx = 0;
            b.vy = 0;
            b.vz = 0;
            b.z = 0;
            b.spinX = 0;
            b.spinY = 0;
            pocketedIds.push(b.id);
            events.push({
              type: 'pocket',
              x: entryX,
              y: entryY,
              targetX: pocket.x,
              targetY: pocket.y,
              vx: entryVx,
              vy: entryVy,
              intensity: Math.min(1, 0.35 + entrySpeed / 16),
              ballId: b.id,
            });
            captured = true;
            break;
          } else if (distSq < lipRadius * lipRadius && currentHeight < BALL_RADIUS * 0.35) {
            // Subtle slate-shelf gravity pull toward pocket center when ball is on the lip
            const dist = Math.sqrt(distSq);
            if (dist > 0.01) {
              const pull = (1 - dist / lipRadius) * 0.24 * subDt;
              b.vx += (dx / dist) * pull;
              b.vy += (dy / dist) * pull;
            }
          }
        }
      }
      if (captured) continue;

      // Segment-based cushion & pocket-jaw collisions (blocks jumping balls from leaving the table)
      for (let c = 0; c < CUSHION_SEGMENTS.length; c++) {
        const seg = CUSHION_SEGMENTS[c];
        const sdx = seg.x2 - seg.x1;
        const sdy = seg.y2 - seg.y1;
        const lenSq = sdx * sdx + sdy * sdy;
        if (lenSq === 0) continue;

        let t = ((b.x - seg.x1) * sdx + (b.y - seg.y1) * sdy) / lenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;

        const closestX = seg.x1 + t * sdx;
        const closestY = seg.y1 + t * sdy;
        const distX = b.x - closestX;
        const distY = b.y - closestY;
        const distSq = distX * distX + distY * distY;

        if (distSq < BALL_RADIUS * BALL_RADIUS) {
          const dist = Math.sqrt(distSq);
          let nx = 0;
          let ny = 0;
          if (dist > 0.0001) {
            nx = distX / dist;
            ny = distY / dist;
          } else {
            const segLen = Math.sqrt(lenSq);
            nx = -sdy / segLen;
            ny = sdx / segLen;
          }

          // Push ball out of cushion
          const overlap = BALL_RADIUS - dist + 0.05;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            b.vx -= (1 + seg.restitution) * vn * nx;
            b.vy -= (1 + seg.restitution) * vn * ny;

            // Cue ball English spin transfer off flat cushions proportional to impact force
            if (b.id === 0 && !seg.isJaw && Math.abs(b.spinX) > 0.04) {
              const tx = -ny;
              const ty = nx;
              const normalFactor = 0.45 + Math.min(1.5, Math.abs(vn) / 7.5);
              b.vx += tx * b.spinX * 1.45 * normalFactor;
              b.vy += ty * b.spinX * 1.45 * normalFactor;
              b.spinX *= 0.42;
            }

            const impact = Math.min(1, Math.abs(vn) / 14);
            if (impact > 0.04) {
              railHits++;
              events.push({
                type: 'rail_hit',
                x: closestX,
                y: closestY,
                intensity: impact,
                ballId: b.id,
              });
            }
          }
        }
      }
    }

    // 2. 3D Ball-to-Ball elastic collisions (supports jumping cleanly OVER obstructing balls!)
    const minDist = BALL_RADIUS * 2;
    const minDistSq = minDist * minDist;
    const emittedPairs = new Set<number>();
    const COLLISION_PASSES = 3;

    for (let pass = 0; pass < COLLISION_PASSES; pass++) {
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        if (a.pocketed) continue;

        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j];
          if (b.pocketed) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dz = (b.z ?? 0) - (a.z ?? 0);
          const distSq = dx * dx + dy * dy + dz * dz;

          if (distSq > 0 && distSq < minDistSq) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const nz = dz / dist;

            // Separate overlapping balls (mostly horizontal if resting on slate)
            const overlap = (minDist - dist) * 0.501;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;
            if (Math.abs(nz) > 0.02) {
              a.z = Math.max(0, (a.z ?? 0) - nz * overlap);
              b.z = Math.max(0, (b.z ?? 0) + nz * overlap);
            }

            // Relative 3D velocity along normal
            const avz = a.vz ?? 0;
            const bvz = b.vz ?? 0;
            const rvx = a.vx - b.vx;
            const rvy = a.vy - b.vy;
            const rvz = avz - bvz;
            const velAlongNormal = rvx * nx + rvy * ny + rvz * nz;

            if (velAlongNormal > 0) {
              const preCueVx = a.id === 0 ? a.vx : b.vx;
              const preCueVy = a.id === 0 ? a.vy : b.vy;
              const impulse = velAlongNormal * BALL_RESTITUTION;
              a.vx -= impulse * nx;
              a.vy -= impulse * ny;
              b.vx += impulse * nx;
              b.vy += impulse * ny;
              if (Math.abs(nz) > 0.03) {
                a.vz = Math.max(-2, avz - impulse * nz * 0.45);
                b.vz = Math.max(0, bvz + impulse * nz * 0.25);
              }

              // Track first ball hit by cue ball
              if ((a.id === 0 || b.id === 0) && stateTracker.firstHitBallId === null) {
                stateTracker.firstHitBallId = a.id === 0 ? b.id : a.id;
              }

              // Apply topspin/backspin/throw AND immediate rack break shockwave on first object hit
              if ((a.id === 0 || b.id === 0) && !stateTracker.cueHitObjectYet) {
                const cue = a.id === 0 ? a : b;
                const obj = a.id === 0 ? b : a;
                const planarLen = Math.hypot(nx, ny) || 1;
                const dirX = a.id === 0 ? nx / planarLen : -nx / planarLen;
                const dirY = a.id === 0 ? ny / planarLen : -ny / planarLen;
                stateTracker.cueHitObjectYet = true;

                // Detect packed rack cluster around the struck object ball for immediate power-scaled scatter
                const cluster: BallState[] = [obj];
                const visited = new Set<number>([obj.id]);
                const clusterRadiusSq = (BALL_RADIUS * 2.48) ** 2;
                for (let q = 0; q < cluster.length; q++) {
                  const curr = cluster[q];
                  for (let k = 0; k < balls.length; k++) {
                    const cand = balls[k];
                    if (cand.id === 0 || cand.pocketed || visited.has(cand.id)) continue;
                    if (Math.hypot(cand.vx, cand.vy) > 1.2) continue;
                    const cdx = cand.x - curr.x;
                    const cdy = cand.y - curr.y;
                    if (cdx * cdx + cdy * cdy <= clusterRadiusSq) {
                      visited.add(cand.id);
                      cluster.push(cand);
                    }
                  }
                }

                if (cluster.length >= 5) {
                  const cueSpeedBefore = Math.hypot(preCueVx, preCueVy);
                  const cueDirX = cueSpeedBefore > 0.01 ? preCueVx / cueSpeedBefore : dirX;
                  const cueDirY = cueSpeedBefore > 0.01 ? preCueVy / cueSpeedBefore : dirY;
                  const powerNorm = Math.min(1.15, Math.max(0.04, cueSpeedBefore / 25.0));
                  const hitClarity = 0.45 + 0.55 * Math.min(1, velAlongNormal / Math.max(0.1, cueSpeedBefore));
                  const breakForce = powerNorm * hitClarity;

                  let rackCx = 0;
                  let rackCy = 0;
                  for (let c = 0; c < cluster.length; c++) {
                    rackCx += cluster[c].x;
                    rackCy += cluster[c].y;
                  }
                  rackCx /= cluster.length;
                  rackCy /= cluster.length;

                  const strikeBiasY = Math.max(-1, Math.min(1, (cue.y - rackCy) / (BALL_RADIUS * 2.2)));

                  for (let c = 0; c < cluster.length; c++) {
                    const m = cluster[c];
                    const rx = m.x - rackCx;
                    const ry = m.y - rackCy;
                    const rDist = Math.hypot(rx, ry);

                    let outX: number;
                    let outY: number;
                    if (rDist > 2) {
                      outX = rx / rDist;
                      outY = ry / rDist;
                      // Break symmetric center-line deadlocks so center balls split decisively
                      if (Math.abs(outY) < 0.24) {
                        const sideSign = m.id % 2 === 0 ? 1 : -1;
                        outY += sideSign * (0.42 + (m.id % 3) * 0.14) - strikeBiasY * 0.16;
                      }
                    } else {
                      const goldenAngle = (m.id * 2.39996) + strikeBiasY * 0.45;
                      outX = Math.cos(goldenAngle);
                      outY = Math.sin(goldenAngle);
                    }

                    // Slight deterministic asymmetry per ball ID for authentic billiard spread
                    const jitterAngle = (((m.id * 53) % 11) - 5) * 0.045 - strikeBiasY * 0.08;
                    const cosJ = Math.cos(jitterAngle);
                    const sinJ = Math.sin(jitterAngle);
                    const rotX = outX * cosJ - outY * sinJ;
                    const rotY = outX * sinJ + outY * cosJ;
                    const normLen = Math.hypot(rotX, rotY) || 1;
                    const ux = rotX / normLen;
                    const uy = rotY / normLen;

                    const isApexHit = m.id === obj.id;
                    const isNineCenter = m.id === 9 && rDist < 12;
                    const centerBoost = isNineCenter ? 0.38 : rDist < 36 ? 1.24 : rDist < 54 ? 1.12 : 0.98;
                    const ballVar = 0.86 + ((m.id * 19) % 7) * 0.065;
                    const radialSpeed = breakForce * (isApexHit ? 4.2 : 11.8) * centerBoost * ballVar;
                    const forwardCarry = breakForce * (isApexHit ? 0.8 : isNineCenter ? 0.9 : 2.0 + ((m.x - rackCx) / 85) * 1.5);

                    m.vx += ux * radialSpeed + cueDirX * forwardCarry;
                    m.vy += uy * radialSpeed + cueDirY * forwardCarry;
                    m.spinX = (((m.id * 37) % 9) - 4) * 0.12 * breakForce;
                    m.spinY = (ux * cueDirX + uy * cueDirY) * 0.45 * breakForce;
                  }

                  events.push({
                    type: 'ball_hit',
                    x: rackCx,
                    y: rackCy,
                    intensity: Math.min(1, 0.35 + breakForce * 0.65),
                    ballId: obj.id,
                    otherId: cue.id,
                  });
                }

                if (Math.abs(cue.spinY) > 0.04) {
                  // Realistic draw (backspin) or follow (topspin) impulse after contact
                  const spinMag = Math.min(18, impulse * 0.92) * cue.spinY;
                  cue.vx += dirX * spinMag;
                  cue.vy += dirY * spinMag;
                  cue.spinY *= 0.22;
                }
                if (Math.abs(cue.spinX) > 0.04) {
                  // Spin-induced throw on object ball proportional to impact & English
                  const tx = -dirY;
                  const ty = dirX;
                  const throwMag = (0.35 + Math.min(1.2, impulse / 14)) * cue.spinX * 0.55;
                  obj.vx += tx * throwMag;
                  obj.vy += ty * throwMag;
                }
              }

              const pairKey = a.id < b.id ? a.id * 32 + b.id : b.id * 32 + a.id;
              const impactIntensity = Math.min(1, velAlongNormal / 16);
              if (impactIntensity > 0.04 && !emittedPairs.has(pairKey)) {
                emittedPairs.add(pairKey);
                events.push({
                  type: 'ball_hit',
                  x: (a.x + b.x) / 2,
                  y: (a.y + b.y) / 2,
                  intensity: impactIntensity,
                  ballId: a.id,
                  otherId: b.id,
                });
              }
            }
          }
        }
      }
    }
  }

  // 3. Apply realistic cloth rolling friction once per frame (only when touching slate!)
  let moving = false;
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.pocketed) continue;

    const airborne = (b.z ?? 0) > 1.2 || Math.abs(b.vz ?? 0) > 0.15;
    if (airborne) {
      moving = true;
      continue;
    }

    b.vx *= FRICTION_EXP;
    b.vy *= FRICTION_EXP;
    b.spinX *= 0.986;
    b.spinY *= 0.986;

    const speed = Math.hypot(b.vx, b.vy);
    if (speed <= STOP_THRESHOLD + FRICTION_LINEAR) {
      b.vx = 0;
      b.vy = 0;
      b.z = 0;
      b.vz = 0;
      b.spinX = 0;
      b.spinY = 0;
    } else {
      const nextSpeed = speed - FRICTION_LINEAR;
      const ratio = nextSpeed / speed;
      b.vx *= ratio;
      b.vy *= ratio;
      moving = true;
    }
  }

  return {
    moving,
    events,
    firstHitBallId: stateTracker.firstHitBallId,
    pocketedIds,
    railHits,
  };
}

export interface ShotEvaluationInput {
  ballsBefore: BallState[];
  ballsAfter: BallState[];
  currentPlayer: 1 | 2;
  player1Group: BallGroup | null;
  player2Group: BallGroup | null;
  isBreakShot: boolean;
  firstHitBallId: number | null;
  pocketedIds: number[];
  railHits: number;
}

export interface ShotOutcome {
  nextPlayer: 1 | 2;
  player1Group: BallGroup | null;
  player2Group: BallGroup | null;
  ballInHand: boolean;
  foulReason: string | null;
  winner: 1 | 2 | null;
  winReason: string | null;
  scoredOwnBall: boolean;
}

export function evaluateEightBallShot(input: ShotEvaluationInput): ShotOutcome {
  const {
    ballsBefore,
    ballsAfter,
    currentPlayer,
    isBreakShot,
    firstHitBallId,
    pocketedIds,
    railHits,
  } = input;

  let p1Group = input.player1Group;
  let p2Group = input.player2Group;
  const activeGroup = currentPlayer === 1 ? p1Group : p2Group;
  const otherPlayer: 1 | 2 = currentPlayer === 1 ? 2 : 1;

  const cuePocketed = pocketedIds.includes(0);
  const eightPocketed = pocketedIds.includes(8);
  const objectPocketed = pocketedIds.filter((id) => id !== 0 && id !== 8);

  // Count remaining group balls BEFORE the shot
  const remainingOwnBefore = activeGroup
    ? ballsBefore.filter((b) => !b.pocketed && getBallGroup(b.id) === activeGroup).length
    : 7;

  // Determine fouls
  let foulReason: string | null = null;
  if (cuePocketed) {
    foulReason = 'Scratch: Bola putih masuk ke kantong.';
  } else if (firstHitBallId === null) {
    foulReason = 'Foul: Bola putih tidak menyentuh bola target.';
  } else if (!isBreakShot && activeGroup !== null) {
    const hitGroup = getBallGroup(firstHitBallId);
    if (remainingOwnBefore > 0 && hitGroup !== activeGroup) {
      foulReason = `Foul: Harus menyentuh bola ${activeGroup === 'SOLIDS' ? 'Solid (1-7)' : 'Stripe (9-15)'} terlebih dahulu.`;
    } else if (remainingOwnBefore === 0 && firstHitBallId !== 8) {
      foulReason = 'Foul: Harus menyentuh Bola 8 terlebih dahulu.';
    }
  } else if (isBreakShot && objectPocketed.length === 0 && railHits < 3 && !eightPocketed) {
    // Gentle break check (relaxed for playability, only foul if super weak no-hit)
    if (firstHitBallId === null) {
      foulReason = 'Foul: Break tidak mengenai tumpukan bola.';
    }
  }

  // Check 8-ball outcome
  if (eightPocketed) {
    if (isBreakShot) {
      if (cuePocketed) {
        return {
          nextPlayer: otherPlayer,
          player1Group: p1Group,
          player2Group: p2Group,
          ballInHand: true,
          foulReason: 'Scratch saat Bola 8 masuk di break!',
          winner: otherPlayer,
          winReason: 'Lawan melakukan scratch saat Bola 8 masuk.',
          scoredOwnBall: false,
        };
      }
      // Pocketed 8 on break legally -> re-spot 8-ball & keep turn if not fouled
      const eightBall = ballsAfter.find((b) => b.id === 8);
      if (eightBall) {
        eightBall.pocketed = false;
        eightBall.x = 720;
        eightBall.y = TABLE_HEIGHT / 2;
        eightBall.vx = 0;
        eightBall.vy = 0;
      }
    } else if (foulReason !== null || activeGroup === null || remainingOwnBefore > 0) {
      return {
        nextPlayer: otherPlayer,
        player1Group: p1Group,
        player2Group: p2Group,
        ballInHand: false,
        foulReason: foulReason ?? 'Bola 8 masuk terlalu dini sebelum bola grup habis!',
        winner: otherPlayer,
        winReason: 'Lawan memasukkan Bola 8 sebelum waktunya.',
        scoredOwnBall: false,
      };
    } else {
      return {
        nextPlayer: currentPlayer,
        player1Group: p1Group,
        player2Group: p2Group,
        ballInHand: false,
        foulReason: null,
        winner: currentPlayer,
        winReason: 'Bola 8 masuk secara sah!',
        scoredOwnBall: true,
      };
    }
  }

  // Assign groups if table is still OPEN after break
  let scoredOwnBall = false;
  if (!isBreakShot && p1Group === null && p2Group === null && foulReason === null && objectPocketed.length > 0) {
    const firstNonEight = objectPocketed[0];
    const g = getBallGroup(firstNonEight);
    if (g === 'SOLIDS' || g === 'STRIPES') {
      if (currentPlayer === 1) {
        p1Group = g;
        p2Group = g === 'SOLIDS' ? 'STRIPES' : 'SOLIDS';
      } else {
        p2Group = g;
        p1Group = g === 'SOLIDS' ? 'STRIPES' : 'SOLIDS';
      }
      scoredOwnBall = true;
    }
  } else if (foulReason === null && objectPocketed.length > 0) {
    const nowGroup = currentPlayer === 1 ? p1Group : p2Group;
    if (nowGroup === null) {
      // Break shot pocketed something -> keep turn
      scoredOwnBall = true;
    } else {
      scoredOwnBall = objectPocketed.some((id) => getBallGroup(id) === nowGroup);
    }
  }

  // Restore cue ball safely if scratch (will be placed by next player with ballInHand)
  if (cuePocketed) {
    const cue = ballsAfter.find((b) => b.id === 0);
    if (cue) {
      const safe = findSafeCuePlacement(ballsAfter, false);
      cue.pocketed = false;
      cue.x = safe.x;
      cue.y = safe.y;
      cue.z = 0;
      cue.vx = 0;
      cue.vy = 0;
      cue.vz = 0;
    }
  }

  const keepTurn = foulReason === null && scoredOwnBall;
  return {
    nextPlayer: keepTurn ? currentPlayer : otherPlayer,
    player1Group: p1Group,
    player2Group: p2Group,
    ballInHand: foulReason !== null,
    foulReason,
    winner: null,
    winReason: null,
    scoredOwnBall,
  };
}

export function isValidCuePlacement(
  x: number,
  y: number,
  balls: BallState[],
  isBreak: boolean
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (x < BALL_RADIUS + 2 || x > TABLE_WIDTH - BALL_RADIUS - 2) return false;
  if (y < BALL_RADIUS + 2 || y > TABLE_HEIGHT - BALL_RADIUS - 2) return false;
  if (isBreak && x > HEAD_STRING_X) return false;

  const minDistSq = (BALL_RADIUS * 2 + 1) ** 2;
  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    if (dx * dx + dy * dy < minDistSq) return false;
  }
  return true;
}

export function findSafeCuePlacement(balls: BallState[], isBreak: boolean): { x: number; y: number } {
  const startX = isBreak ? 210 : HEAD_STRING_X;
  for (let offsetX = 0; offsetX <= 200; offsetX += 20) {
    for (let offsetY = 0; offsetY <= 200; offsetY += 20) {
      for (const sy of [1, -1]) {
        const cx = Math.max(BALL_RADIUS + 8, Math.min(isBreak ? HEAD_STRING_X - 4 : TABLE_WIDTH - BALL_RADIUS - 8, startX - offsetX));
        const cy = Math.max(BALL_RADIUS + 8, Math.min(TABLE_HEIGHT - BALL_RADIUS - 8, TABLE_HEIGHT / 2 + sy * offsetY));
        if (isValidCuePlacement(cx, cy, balls, isBreak)) {
          return { x: cx, y: cy };
        }
      }
    }
  }
  return { x: HEAD_STRING_X, y: TABLE_HEIGHT / 2 };
}

export function findSafeObjectSpot(
  balls: BallState[],
  ballId: number,
  prefX: number,
  prefY: number
): { x: number; y: number } {
  const minDistSq = (BALL_RADIUS * 2 + 1.5) ** 2;
  const isClear = (x: number, y: number) => {
    if (x < BALL_RADIUS + 6 || x > TABLE_WIDTH - BALL_RADIUS - 6) return false;
    if (y < BALL_RADIUS + 6 || y > TABLE_HEIGHT - BALL_RADIUS - 6) return false;
    for (const b of balls) {
      if (b.id === ballId || b.pocketed) continue;
      const dx = b.x - x;
      const dy = b.y - y;
      if (dx * dx + dy * dy < minDistSq) return false;
    }
    return true;
  };
  for (let offsetX = 0; offsetX <= 300; offsetX += 16) {
    for (let offsetY = 0; offsetY <= 160; offsetY += 16) {
      for (const sx of [1, -1]) {
        for (const sy of [1, -1]) {
          const cx = prefX + sx * offsetX;
          const cy = prefY + sy * offsetY;
          if (isClear(cx, cy)) return { x: cx, y: cy };
        }
      }
    }
  }
  return findSafeCuePlacement(balls, false);
}

export function getLowestActiveBallId(balls: BallState[]): number | null {
  let minId: number | null = null;
  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    if (minId === null || b.id < minId) {
      minId = b.id;
    }
  }
  return minId;
}

export function evaluateNineBallShot(input: ShotEvaluationInput): ShotOutcome {
  const {
    ballsBefore,
    ballsAfter,
    currentPlayer,
    firstHitBallId,
    pocketedIds,
    railHits,
  } = input;

  const otherPlayer: 1 | 2 = currentPlayer === 1 ? 2 : 1;
  const lowestBefore = getLowestActiveBallId(ballsBefore);
  const cuePocketed = pocketedIds.includes(0);
  const ninePocketed = pocketedIds.includes(9);
  const objectPocketed = pocketedIds.filter((id) => id !== 0);

  let foulReason: string | null = null;
  if (cuePocketed) {
    foulReason = 'Scratch: Bola putih masuk ke kantong.';
  } else if (firstHitBallId === null) {
    foulReason = 'Foul: Bola putih tidak menyentuh bola target.';
  } else if (lowestBefore !== null && firstHitBallId !== lowestBefore) {
    foulReason = `Foul 9-Ball: Harus menyentuh bola terkecil (#${lowestBefore}) terlebih dahulu!`;
  } else if (objectPocketed.length === 0 && railHits === 0) {
    // Soft no-rail foul check only if zero rails and nothing pocketed after contact
    if (firstHitBallId === null) {
      foulReason = 'Foul: Pukulan tidak mengenai bola.';
    }
  }

  // Restore cue ball safely if scratch (next player gets Ball-in-Hand)
  if (cuePocketed) {
    const cue = ballsAfter.find((b) => b.id === 0);
    if (cue) {
      const safe = findSafeCuePlacement(ballsAfter, false);
      cue.pocketed = false;
      cue.x = safe.x;
      cue.y = safe.y;
      cue.z = 0;
      cue.vx = 0;
      cue.vy = 0;
      cue.vz = 0;
    }
  }

  // Handle 9-Ball pocketed
  if (ninePocketed) {
    if (foulReason === null) {
      return {
        nextPlayer: currentPlayer,
        player1Group: null,
        player2Group: null,
        ballInHand: false,
        foulReason: null,
        winner: currentPlayer,
        winReason: 'Bola 9 masuk secara sah!',
        scoredOwnBall: true,
      };
    }
    // 9-Ball pocketed on a foul -> safely re-spot 9-Ball near foot spot and award Ball-in-Hand to opponent
    const nineBall = ballsAfter.find((b) => b.id === 9);
    if (nineBall) {
      nineBall.pocketed = false;
      nineBall.z = 0;
      nineBall.vx = 0;
      nineBall.vy = 0;
      nineBall.vz = 0;
      const spot = findSafeObjectSpot(ballsAfter, 9, 720, TABLE_HEIGHT / 2);
      nineBall.x = spot.x;
      nineBall.y = spot.y;
    }
  }

  const scoredOwnBall = foulReason === null && objectPocketed.length > 0;
  return {
    nextPlayer: scoredOwnBall ? currentPlayer : otherPlayer,
    player1Group: null,
    player2Group: null,
    ballInHand: foulReason !== null,
    foulReason,
    winner: null,
    winReason: null,
    scoredOwnBall,
  };
}

export function simulateFullShotHeadless(
  ballsBefore: BallState[],
  shot: ShotPayload,
  cueSkin: CueSkin,
  context: {
    gameType?: GameType;
    currentPlayer: 1 | 2;
    player1Group: BallGroup | null;
    player2Group: BallGroup | null;
    isBreakShot: boolean;
  }
): {
  ballsAfter: BallState[];
  outcome: ShotOutcome;
  frames: number;
} {
  const ballsAfter = cloneBalls(ballsBefore);
  applyShotToBalls(ballsAfter, shot, cueSkin);

  const tracker = { firstHitBallId: null as number | null, cueHitObjectYet: false };
  const allPocketed: number[] = [];
  let totalRailHits = 0;
  let frames = 0;
  const maxFrames = 900; // 15 seconds max simulation cap

  while (frames < maxFrames) {
    const res = stepPhysicsFrame(ballsAfter, tracker);
    if (res.pocketedIds.length > 0) {
      allPocketed.push(...res.pocketedIds);
    }
    totalRailHits += res.railHits;
    frames++;
    if (!res.moving) break;
  }

  // Ensure velocities are zeroed if maxFrames reached
  for (const b of ballsAfter) {
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.z = 0;
    b.spinX = 0;
    b.spinY = 0;
  }

  const evalInput: ShotEvaluationInput = {
    ballsBefore,
    ballsAfter,
    currentPlayer: context.currentPlayer,
    player1Group: context.player1Group,
    player2Group: context.player2Group,
    isBreakShot: context.isBreakShot,
    firstHitBallId: tracker.firstHitBallId,
    pocketedIds: allPocketed,
    railHits: totalRailHits,
  };

  const outcome =
    context.gameType === '9BALL'
      ? evaluateNineBallShot(evalInput)
      : evaluateEightBallShot(evalInput);

  return { ballsAfter, outcome, frames };
}

/**
 * Smart Bot AI shot planner for Solo vs Club Master Bot matches.
 * Picks a legal target ball + pocket alignment with slight human jitter.
 */
export function computeBotShot(
  balls: BallState[],
  botGroup: BallGroup | null,
  isBreakShot: boolean,
  ballInHand: boolean,
  gameType: GameType = '8BALL'
): ShotPayload {
  const cue = balls.find((b) => b.id === 0)!;
  let cueBallPos: { x: number; y: number } | undefined;

  if (isBreakShot) {
    return {
      angle: (Math.random() - 0.5) * 0.04,
      power: 0.94,
      spinX: 0,
      spinY: 0.25,
    };
  }

  // Determine legal target balls
  let targets: BallState[];
  if (gameType === '9BALL') {
    const lowestId = getLowestActiveBallId(balls);
    const lowestBall = lowestId !== null ? balls.find((b) => b.id === lowestId) : undefined;
    targets = lowestBall ? [lowestBall] : [];
  } else {
    targets = balls.filter((b) => !b.pocketed && b.id !== 0 && b.id !== 8);
    if (botGroup !== null) {
      const groupBalls = targets.filter((b) => getBallGroup(b.id) === botGroup);
      if (groupBalls.length > 0) {
        targets = groupBalls;
      } else {
        const eight = balls.find((b) => b.id === 8 && !b.pocketed);
        targets = eight ? [eight] : targets;
      }
    }
  }

  if (targets.length === 0) {
    return { angle: 0, power: 0.5, spinX: 0, spinY: 0 };
  }

  if (ballInHand) {
    // Evaluate all 6 pockets to place cue ball cleanly behind the easiest unobstructed pocket line
    let bestPlaceScore = -Infinity;
    for (const target of targets) {
      for (const pocket of POCKETS) {
        const dxTP = pocket.x - target.x;
        const dyTP = pocket.y - target.y;
        const distTP = Math.hypot(dxTP, dyTP);
        if (distTP < 1) continue;
        const ux = dxTP / distTP;
        const uy = dyTP / distTP;
        for (const backDist of [95, 130, 72]) {
          const idealX = target.x - ux * backDist;
          const idealY = target.y - uy * backDist;
          if (!isValidCuePlacement(idealX, idealY, balls, false)) continue;
          const pathBlocked = balls.some((other) => {
            if (other.pocketed || other.id === 0 || other.id === target.id) return false;
            const t = Math.max(0, Math.min(1, ((other.x - target.x) * dxTP + (other.y - target.y) * dyTP) / (distTP * distTP)));
            return Math.hypot(other.x - (target.x + t * dxTP), other.y - (target.y + t * dyTP)) < BALL_RADIUS * 2.1;
          });
          const sc = (pathBlocked ? -120 : 100) - distTP * 0.1;
          if (sc > bestPlaceScore) {
            bestPlaceScore = sc;
            cueBallPos = { x: idealX, y: idealY };
          }
        }
      }
    }
    if (!cueBallPos) {
      cueBallPos = findSafeCuePlacement(balls, false);
    }
  }

  const cueX = cueBallPos?.x ?? cue.x;
  const cueY = cueBallPos?.y ?? cue.y;

  const isLineBlocked = (ax: number, ay: number, bx: number, by: number, ignoreId: number): boolean => {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1) return false;
    for (const other of balls) {
      if (other.pocketed || other.id === 0 || other.id === ignoreId) continue;
      const t = Math.max(0, Math.min(1, ((other.x - ax) * dx + (other.y - ay) * dy) / lenSq));
      if (Math.hypot(other.x - (ax + t * dx), other.y - (ay + t * dy)) < BALL_RADIUS * 2.05) {
        return true;
      }
    }
    return false;
  };

  let bestScore = -Infinity;
  let bestAngle = 0;
  let bestPower = 0.6;
  let useJump = false;

  for (const target of targets) {
    for (const pocket of POCKETS) {
      const dxTP = pocket.x - target.x;
      const dyTP = pocket.y - target.y;
      const distTP = Math.hypot(dxTP, dyTP);
      if (distTP < 1) continue;

      const ux = dxTP / distTP;
      const uy = dyTP / distTP;

      // Ghost ball position
      const ghostX = target.x - ux * (BALL_RADIUS * 2);
      const ghostY = target.y - uy * (BALL_RADIUS * 2);
      if (ghostX < BALL_RADIUS || ghostX > TABLE_WIDTH - BALL_RADIUS || ghostY < BALL_RADIUS || ghostY > TABLE_HEIGHT - BALL_RADIUS) {
        continue;
      }

      const dxCG = ghostX - cueX;
      const dyCG = ghostY - cueY;
      const distCG = Math.hypot(dxCG, dyCG);
      if (distCG < 1) continue;

      const cux = dxCG / distCG;
      const cuy = dyCG / distCG;

      // Dot product alignment (1 = straight shot, 0 = 90 degree cut)
      const alignment = cux * ux + cuy * uy;
      if (alignment < 0.22) continue;

      const blocked = isLineBlocked(cueX, cueY, ghostX, ghostY, target.id);
      const pocketBlocked = isLineBlocked(target.x, target.y, pocket.x, pocket.y, target.id);

      const score = alignment * 120 - distTP * 0.08 - distCG * 0.06 - (blocked ? 95 : 0) - (pocketBlocked ? 110 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestAngle = Math.atan2(dyCG, dxCG);
        if (blocked && distCG > 90 && distCG < 300) {
          useJump = true;
          bestPower = Math.max(0.58, Math.min(0.94, 0.42 + distCG / 430));
        } else {
          useJump = false;
          bestPower = Math.max(0.35, Math.min(0.86, 0.36 + (distCG + distTP) / 1450));
        }
      }
    }
  }

  if (bestScore === -Infinity) {
    const t = targets[0];
    const directDist = Math.hypot(t.x - cueX, t.y - cueY);
    const directBlocked = isLineBlocked(cueX, cueY, t.x, t.y, t.id);

    if (!directBlocked) {
      bestAngle = Math.atan2(t.y - cueY, t.x - cueX);
      bestPower = 0.58;
    } else {
      // Try 1-cushion kick shot off top/bottom/left/right cushions so 9-Ball AI hits lowest ball legally
      let foundKick = false;
      const mirrors: { mx: number; my: number }[] = [
        { mx: t.x, my: 2 * BALL_RADIUS - t.y },
        { mx: t.x, my: 2 * (TABLE_HEIGHT - BALL_RADIUS) - t.y },
        { mx: 2 * BALL_RADIUS - t.x, my: t.y },
        { mx: 2 * (TABLE_WIDTH - BALL_RADIUS) - t.x, my: t.y },
      ];
      for (const m of mirrors) {
        const ang = Math.atan2(m.my - cueY, m.mx - cueX);
        if (!isLineBlocked(cueX, cueY, m.mx, m.my, t.id)) {
          bestAngle = ang;
          bestPower = 0.68;
          useJump = false;
          foundKick = true;
          break;
        }
      }
      if (!foundKick) {
        bestAngle = Math.atan2(t.y - cueY, t.x - cueX);
        if (directDist > 85 && directDist < 310) {
          useJump = true;
          bestPower = Math.max(0.62, Math.min(0.95, 0.42 + directDist / 420));
        } else {
          bestPower = 0.62;
        }
      }
    }
  } else {
    // Subtle realistic human imperfection (~1.1 degrees)
    bestAngle += (Math.random() - 0.5) * 0.025;
  }

  return {
    angle: bestAngle,
    power: bestPower,
    spinX: 0,
    spinY: 0,
    jump: useJump,
    cueBallPos,
  };
}

export interface TargetBallTrail {
  id: number;
  path: { x: number; y: number }[];
  endX: number;
  endY: number;
  pocketed: boolean;
  pocketX?: number;
  pocketY?: number;
}

export interface ShotPrediction {
  powerUsed: number;
  cuePath: { x: number; y: number }[];
  cueFinal: { x: number; y: number; scratch: boolean; pocketX?: number; pocketY?: number };
  targetTrails: TargetBallTrail[];
  firstHitBallId: number | null;
}

export function predictShotTrajectory(
  ballsBefore: BallState[],
  shot: ShotPayload,
  cueSkin: CueSkin
): ShotPrediction {
  const sim = cloneBalls(ballsBefore);
  applyShotToBalls(sim, shot, cueSkin);

  const tracker = { firstHitBallId: null as number | null, cueHitObjectYet: false };
  const cueStart = sim.find((b) => b.id === 0);
  const cuePath: { x: number; y: number }[] = cueStart ? [{ x: cueStart.x, y: cueStart.y }] : [];
  const objPaths = new Map<number, { x: number; y: number }[]>();
  const startPositions = new Map<number, { x: number; y: number; pocketed: boolean }>();

  for (const b of sim) {
    startPositions.set(b.id, { x: b.x, y: b.y, pocketed: b.pocketed });
    if (b.id !== 0 && !b.pocketed) {
      objPaths.set(b.id, [{ x: b.x, y: b.y }]);
    }
  }

  let cuePocketCoords: { x: number; y: number } | null = null;
  const objPocketCoords = new Map<number, { x: number; y: number }>();

  for (let frame = 0; frame < 900; frame++) {
    const step = stepPhysicsFrame(sim, tracker);

    for (const ev of step.events) {
      if (ev.type === 'pocket' && typeof ev.ballId === 'number') {
        const px = ev.targetX ?? ev.x;
        const py = ev.targetY ?? ev.y;
        if (ev.ballId === 0) {
          cuePocketCoords = { x: px, y: py };
        } else {
          objPocketCoords.set(ev.ballId, { x: px, y: py });
        }
      }
      if (ev.type === 'rail_hit' || ev.type === 'ball_hit') {
        const c = sim.find((b) => b.id === 0);
        if (c && !c.pocketed) {
          const last = cuePath[cuePath.length - 1];
          if (!last || Math.hypot(c.x - last.x, c.y - last.y) > 2) {
            cuePath.push({ x: c.x, y: c.y });
          }
        }
      }
    }

    const cue = sim.find((b) => b.id === 0);
    if (cue && !cue.pocketed) {
      const last = cuePath[cuePath.length - 1];
      if (!last || Math.hypot(cue.x - last.x, cue.y - last.y) >= 9) {
        cuePath.push({ x: cue.x, y: cue.y });
      }
    }

    for (const b of sim) {
      if (b.id === 0 || b.pocketed) continue;
      const arr = objPaths.get(b.id);
      if (arr) {
        const last = arr[arr.length - 1];
        if (!last || Math.hypot(b.x - last.x, b.y - last.y) >= 10) {
          arr.push({ x: b.x, y: b.y });
        }
      }
    }

    if (!step.moving) break;
  }

  const cueEnd = sim.find((b) => b.id === 0);
  if (cueEnd) {
    const finalPt = cuePocketCoords ?? { x: cueEnd.x, y: cueEnd.y };
    const last = cuePath[cuePath.length - 1];
    if (!last || Math.hypot(finalPt.x - last.x, finalPt.y - last.y) > 1) {
      cuePath.push(finalPt);
    }
  }

  const targetTrails: TargetBallTrail[] = [];
  for (const b of sim) {
    if (b.id === 0) continue;
    const start = startPositions.get(b.id);
    if (!start || start.pocketed) continue;
    const moved = Math.hypot(b.x - start.x, b.y - start.y) > 2;
    const pCoords = objPocketCoords.get(b.id);
    if (!moved && !b.pocketed) continue;

    const path = objPaths.get(b.id) ?? [];
    const endX = pCoords ? pCoords.x : b.x;
    const endY = pCoords ? pCoords.y : b.y;
    const last = path[path.length - 1];
    if (!last || Math.hypot(endX - last.x, endY - last.y) > 1) {
      path.push({ x: endX, y: endY });
    }
    targetTrails.push({
      id: b.id,
      path: path.slice(0, 60),
      endX,
      endY,
      pocketed: b.pocketed,
      pocketX: pCoords?.x,
      pocketY: pCoords?.y,
    });
  }

  return {
    powerUsed: shot.power,
    cuePath: cuePath.slice(0, 80),
    cueFinal: {
      x: cuePocketCoords ? cuePocketCoords.x : (cueEnd?.x ?? 0),
      y: cuePocketCoords ? cuePocketCoords.y : (cueEnd?.y ?? 0),
      scratch: Boolean(cueEnd?.pocketed),
      pocketX: cuePocketCoords?.x,
      pocketY: cuePocketCoords?.y,
    },
    targetTrails,
    firstHitBallId: tracker.firstHitBallId,
  };
}
