import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CUE_SKINS,
  HIT_FX_SKINS,
  TABLE_THEMES,
  computeLevelFromTotalXp,
  xpRequiredForLevel,
} from '../src/shared/billiard.ts';

export interface MatchRecord {
  id: string;
  mode: 'BOT' | 'FRIEND' | 'TOURNAMENT' | 'PRACTICE';
  opponentName: string;
  won: boolean;
  eloDelta: number;
  coinsEarned: number;
  xpEarned: number;
  weeklyPointsEarned: number;
  verifiedShots: number;
  createdAt: string;
}

export interface UserAccount {
  id: string;
  username: string; // lowercase unique handle
  displayName: string;
  passwordHash: string;
  coins: number;
  xp: number;
  elo: number;
  wins: number;
  losses: number;
  winStreak: number;
  bestStreak: number;
  weeklyPoints: number;
  weeklyWins: number;
  equippedCueId: string;
  equippedFxId: string;
  equippedTableId?: string;
  ownedCueIds: string[];
  ownedFxIds: string[];
  friends?: string[];
  matchHistory: MatchRecord[];
  antiCheatCleanMatches: number;
  antiCheatFlags: number;
  isBotSeed?: boolean;
  createdAt: string;
}

export interface PublicUserProfile {
  id: string;
  username: string;
  displayName: string;
  coins: number;
  xp: number;
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  rankTitle: string;
  elo: number;
  wins: number;
  losses: number;
  winStreak: number;
  bestStreak: number;
  weeklyPoints: number;
  weeklyWins: number;
  equippedCueId: string;
  equippedFxId: string;
  equippedTableId: string;
  ownedCueIds: string[];
  ownedFxIds: string[];
  friends: string[];
  matchHistory: MatchRecord[];
  antiCheatCleanMatches: number;
  antiCheatFlags: number;
  isOwner?: boolean;
}

export interface LeaderboardEntry {
  id: string;
  displayName: string;
  username: string;
  level: number;
  rankTitle: string;
  elo: number;
  wins: number;
  losses: number;
  winRate: number;
  winStreak: number;
  weeklyPoints: number;
  weeklyWins: number;
  equippedCueId: string;
  isVerifiedClean: boolean;
}

export interface TournamentWinnerRecord {
  weekId: string;
  winners: {
    rank: 1 | 2 | 3;
    userId: string;
    displayName: string;
    weeklyPoints: number;
    prizeLabel: string;
  }[];
  awardedAt: string;
}

interface DatabaseSchema {
  currentWeekId: string;
  weekEndsAt: number;
  sessionSecret?: string;
  gameEnabled?: boolean;
  aimGuideLength?: 'short' | 'standard' | 'extended';
  ownerId?: string | null;
  ownerPinHash?: string | null;
  owner2faPinHash?: string | null;
  maintenanceMessage?: string;
  users: Record<string, UserAccount>;
  pastTournaments: TournamentWinnerRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'billiard-db.json');

let runtimeSessionSecret =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return runtimeSessionSecret;
}

export function getIsoWeekInfo(now = new Date()): { weekId: string; endsAt: number } {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  const weekId = `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;

  // End of current ISO week (Sunday 23:59:59 UTC)
  const end = new Date(now);
  const currentDay = end.getUTCDay() || 7;
  end.setUTCDate(end.getUTCDate() + (7 - currentDay));
  end.setUTCHours(23, 59, 59, 999);
  return { weekId, endsAt: end.getTime() };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signSessionToken(userId: string): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7; // 7 days
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): string | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return String(parsed.uid);
  } catch {
    return null;
  }
}

export function signOwnerStep1Token(): string {
  const exp = Date.now() + 1000 * 60 * 3; // 3 minutes to complete 2FA step
  const payload = Buffer.from(JSON.stringify({ stage: 'owner_step1', exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyOwnerStep1Token(token: string | undefined | null): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed.stage === 'owner_step1' && typeof parsed.exp === 'number' && parsed.exp >= Date.now();
  } catch {
    return false;
  }
}

export function signOwnerToken(): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7; // 7 days
  const payload = Buffer.from(JSON.stringify({ role: 'owner', exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyOwnerToken(token: string | undefined | null): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed.role === 'owner' && typeof parsed.exp === 'number' && parsed.exp >= Date.now();
  } catch {
    return false;
  }
}

function createSeededUsers(): Record<string, UserAccount> {
  return {};
}

class BilliardStore {
  private db: DatabaseSchema;
  private persistScheduled = false;

  constructor() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const weekInfo = getIsoWeekInfo();
    if (fs.existsSync(DB_PATH)) {
      try {
        const raw = fs.readFileSync(DB_PATH, 'utf8');
        this.db = JSON.parse(raw) as DatabaseSchema;
        let needsInitialPersist = false;
        if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
          runtimeSessionSecret = process.env.SESSION_SECRET;
        } else if (typeof this.db.sessionSecret === 'string' && this.db.sessionSecret.length >= 32) {
          runtimeSessionSecret = this.db.sessionSecret;
        } else {
          this.db.sessionSecret = runtimeSessionSecret;
          needsInitialPersist = true;
        }
        if (typeof this.db.gameEnabled !== 'boolean') this.db.gameEnabled = true;
        if (
          this.db.aimGuideLength !== 'short' &&
          this.db.aimGuideLength !== 'standard' &&
          this.db.aimGuideLength !== 'extended'
        ) {
          this.db.aimGuideLength = 'short';
        }
        if (!this.db.users || typeof this.db.users !== 'object') this.db.users = {};
        if (!Array.isArray(this.db.pastTournaments)) this.db.pastTournaments = [];
        if (this.db.ownerId === undefined) this.db.ownerId = null;
        if (this.db.ownerPinHash === undefined) this.db.ownerPinHash = null;
        if (this.db.owner2faPinHash === undefined) this.db.owner2faPinHash = null;
        if (!this.db.maintenanceMessage) this.db.maintenanceMessage = '';
        let removedSeedUsers = false;
        for (const [id, user] of Object.entries(this.db.users)) {
          if (user?.isBotSeed || id.startsWith('seed_')) {
            delete this.db.users[id];
            removedSeedUsers = true;
          }
        }
        if (removedSeedUsers || needsInitialPersist) {
          this.persistSync();
        }
        this.checkWeeklyRollover();
      } catch {
        this.db = {
          currentWeekId: weekInfo.weekId,
          weekEndsAt: weekInfo.endsAt,
          sessionSecret: runtimeSessionSecret,
          gameEnabled: true,
          aimGuideLength: 'short',
          ownerId: null,
          ownerPinHash: null,
          maintenanceMessage: '',
          users: createSeededUsers(),
          pastTournaments: [],
        };
        this.persistSync();
      }
    } else {
      this.db = {
        currentWeekId: weekInfo.weekId,
        weekEndsAt: weekInfo.endsAt,
        sessionSecret: runtimeSessionSecret,
        gameEnabled: true,
        aimGuideLength: 'short',
        ownerId: null,
        ownerPinHash: null,
        maintenanceMessage: '',
        users: createSeededUsers(),
        pastTournaments: [],
      };
      this.persistSync();
    }
  }

  private persistSync(): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.db, null, 2), 'utf8');
    fs.renameSync(tmpPath, DB_PATH);
  }

  private schedulePersist(): void {
    if (this.persistScheduled) return;
    this.persistScheduled = true;
    setTimeout(() => {
      this.persistScheduled = false;
      try {
        this.persistSync();
      } catch (err) {
        console.error('Failed to persist store:', err);
      }
    }, 150);
  }

  checkWeeklyRollover(): boolean {
    const nowInfo = getIsoWeekInfo();
    if (this.db.currentWeekId !== nowInfo.weekId) {
      const sorted = Object.values(this.db.users)
        .filter((u) => !u.isBotSeed && u.weeklyPoints > 0)
        .sort((a, b) => b.weeklyPoints - a.weeklyPoints || b.elo - a.elo)
        .slice(0, 3);

      const winners: TournamentWinnerRecord['winners'] = [];
      sorted.forEach((user, idx) => {
        const rank = (idx + 1) as 1 | 2 | 3;
        if (rank === 1) {
          if (!user.ownedCueIds.includes('grandmaster_crown')) {
            user.ownedCueIds.push('grandmaster_crown');
          }
          if (!user.ownedFxIds.includes('champion_aurora')) {
            user.ownedFxIds.push('champion_aurora');
          }
          user.coins += 5000;
          winners.push({
            rank,
            userId: user.id,
            displayName: user.displayName,
            weeklyPoints: user.weeklyPoints,
            prizeLabel: 'Grandmaster Crown Cue + Aurora FX + 5.000 Koin',
          });
        } else if (rank === 2) {
          if (!user.ownedFxIds.includes('champion_aurora')) {
            user.ownedFxIds.push('champion_aurora');
          }
          user.coins += 2500;
          winners.push({
            rank,
            userId: user.id,
            displayName: user.displayName,
            weeklyPoints: user.weeklyPoints,
            prizeLabel: 'Champion Aurora FX + 2.500 Koin',
          });
        } else {
          user.coins += 1200;
          winners.push({
            rank,
            userId: user.id,
            displayName: user.displayName,
            weeklyPoints: user.weeklyPoints,
            prizeLabel: '1.200 Koin Eksklusif',
          });
        }
      });

      if (winners.length > 0) {
        this.db.pastTournaments.unshift({
          weekId: this.db.currentWeekId,
          winners,
          awardedAt: new Date().toISOString(),
        });
        this.db.pastTournaments = this.db.pastTournaments.slice(0, 8);
      }

      // Reset weekly points for the new week
      for (const u of Object.values(this.db.users)) {
        u.weeklyPoints = 0;
        u.weeklyWins = 0;
      }

      this.db.currentWeekId = nowInfo.weekId;
      this.db.weekEndsAt = nowInfo.endsAt;
      this.schedulePersist();
      return true;
    }
    return false;
  }

  toPublicProfile(user: UserAccount): PublicUserProfile {
    const lvlInfo = computeLevelFromTotalXp(user.xp);
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      coins: user.coins,
      xp: user.xp,
      level: lvlInfo.level,
      currentLevelXp: lvlInfo.currentLevelXp,
      nextLevelXp: lvlInfo.nextLevelXp,
      rankTitle: lvlInfo.title,
      elo: user.elo,
      wins: user.wins,
      losses: user.losses,
      winStreak: user.winStreak,
      bestStreak: user.bestStreak,
      weeklyPoints: user.weeklyPoints,
      weeklyWins: user.weeklyWins,
      equippedCueId: user.equippedCueId,
      equippedFxId: user.equippedFxId,
      equippedTableId: user.equippedTableId ?? 'slate_ash_grey',
      ownedCueIds: [...user.ownedCueIds],
      ownedFxIds: [...user.ownedFxIds],
      friends: [...(user.friends ?? [])],
      matchHistory: [...user.matchHistory].slice(0, 15),
      antiCheatCleanMatches: user.antiCheatCleanMatches,
      antiCheatFlags: user.antiCheatFlags,
      isOwner: this.db.ownerId === user.id,
    };
  }

  registerUser(usernameRaw: string, displayNameRaw: string, password: string): { user?: PublicUserProfile; error?: string } {
    const username = usernameRaw.trim().replace(/^@/, '').toLowerCase();
    const displayName = displayNameRaw.trim() || username;
    if (!/^[a-z0-9_.-]{3,24}$/.test(username)) {
      return { error: 'Username harus 3–24 karakter (huruf, angka, titik, strip, atau underscore tanpa spasi).' };
    }
    if (displayName.length < 2 || displayName.length > 24) {
      return { error: 'Nama tampilan harus 2–24 karakter.' };
    }
    if (password.length < 6 || password.length > 72) {
      return { error: 'Kata sandi minimal 6 karakter.' };
    }
    const exists = Object.values(this.db.users).some((u) => u.username.toLowerCase() === username);
    if (exists) {
      return { error: 'Username sudah terdaftar. Silakan login atau pilih nama lain.' };
    }

    const id = `usr_${crypto.randomUUID().slice(0, 12)}`;
    const newUser: UserAccount = {
      id,
      username,
      displayName,
      passwordHash: hashPassword(password),
      coins: 800, // Welcome bonus coins for shop exploration
      xp: 0,
      elo: 1200,
      wins: 0,
      losses: 0,
      winStreak: 0,
      bestStreak: 0,
      weeklyPoints: 0,
      weeklyWins: 0,
      equippedCueId: 'classic_maple',
      equippedFxId: 'classic_chalk',
      equippedTableId: 'slate_ash_grey',
      ownedCueIds: ['classic_maple'],
      ownedFxIds: ['classic_chalk'],
      friends: [],
      matchHistory: [],
      antiCheatCleanMatches: 0,
      antiCheatFlags: 0,
      createdAt: new Date().toISOString(),
    };
    this.db.users[id] = newUser;
    this.persistSync();
    return { user: this.toPublicProfile(newUser) };
  }

  authenticateUser(usernameRaw: string, password: string): { user?: PublicUserProfile; error?: string } {
    const identifier = usernameRaw.trim().replace(/^@/, '').toLowerCase();
    if (!identifier || !password) {
      return { error: 'Username dan kata sandi wajib diisi.' };
    }
    const candidates = Object.values(this.db.users).filter((u) => !u.isBotSeed);
    const exactMatch = candidates.find((u) => u.username.toLowerCase() === identifier);
    if (exactMatch && verifyPassword(password, exactMatch.passwordHash)) {
      return { user: this.toPublicProfile(exactMatch) };
    }
    // Fallback: allow logging in with Display Name if user typed their display name instead of username
    const displayMatch = candidates.find(
      (u) => u.displayName.trim().toLowerCase() === identifier && verifyPassword(password, u.passwordHash)
    );
    if (displayMatch) {
      return { user: this.toPublicProfile(displayMatch) };
    }
    return { error: 'Username atau kata sandi salah.' };
  }

  getUserById(id: string): UserAccount | undefined {
    return this.db.users[id];
  }

  getPublicUserById(id: string): PublicUserProfile | undefined {
    const u = this.db.users[id];
    return u ? this.toPublicProfile(u) : undefined;
  }

  buyCue(userId: string, cueId: string): { user?: PublicUserProfile; error?: string } {
    const user = this.db.users[userId];
    if (!user) return { error: 'Akun tidak ditemukan.' };
    const cue = CUE_SKINS.find((c) => c.id === cueId);
    if (!cue) return { error: 'Skin cue tidak valid.' };
    if (cue.exclusive === 'TOURNAMENT') {
      return { error: 'Item ini eksklusif hadiah Juara Turnamen Mingguan.' };
    }
    if (user.ownedCueIds.includes(cue.id)) {
      return { error: 'Kamu sudah memiliki cue ini.' };
    }
    const levelInfo = computeLevelFromTotalXp(user.xp);
    if (levelInfo.level < cue.minLevel) {
      return { error: `Minimal Level ${cue.minLevel} diperlukan untuk membuka cue ini.` };
    }
    if (user.coins < cue.price) {
      return { error: 'Koin tidak cukup. Menangkan pertandingan untuk mengumpulkan koin!' };
    }

    user.coins -= cue.price;
    user.ownedCueIds.push(cue.id);
    user.equippedCueId = cue.id;
    this.persistSync();
    return { user: this.toPublicProfile(user) };
  }

  equipCue(userId: string, cueId: string): { user?: PublicUserProfile; error?: string } {
    const user = this.db.users[userId];
    if (!user) return { error: 'Akun tidak ditemukan.' };
    if (!user.ownedCueIds.includes(cueId)) {
      return { error: 'Kamu belum memiliki cue ini.' };
    }
    user.equippedCueId = cueId;
    this.persistSync();
    return { user: this.toPublicProfile(user) };
  }

  buyHitFx(userId: string, fxId: string): { user?: PublicUserProfile; error?: string } {
    const user = this.db.users[userId];
    if (!user) return { error: 'Akun tidak ditemukan.' };
    const fx = HIT_FX_SKINS.find((f) => f.id === fxId);
    if (!fx) return { error: 'Efek visual tidak valid.' };
    if (fx.exclusive === 'TOURNAMENT') {
      return { error: 'Efek ini eksklusif hadiah Top 3 Turnamen Mingguan.' };
    }
    if (user.ownedFxIds.includes(fx.id)) {
      return { error: 'Kamu sudah memiliki efek ini.' };
    }
    const levelInfo = computeLevelFromTotalXp(user.xp);
    if (levelInfo.level < fx.minLevel) {
      return { error: `Minimal Level ${fx.minLevel} diperlukan untuk membuka efek ini.` };
    }
    if (user.coins < fx.price) {
      return { error: 'Koin tidak cukup.' };
    }

    user.coins -= fx.price;
    user.ownedFxIds.push(fx.id);
    user.equippedFxId = fx.id;
    this.persistSync();
    return { user: this.toPublicProfile(user) };
  }

  equipHitFx(userId: string, fxId: string): { user?: PublicUserProfile; error?: string } {
    const user = this.db.users[userId];
    if (!user) return { error: 'Akun tidak ditemukan.' };
    if (!user.ownedFxIds.includes(fxId)) {
      return { error: 'Kamu belum memiliki efek visual ini.' };
    }
    user.equippedFxId = fxId;
    this.persistSync();
    return { user: this.toPublicProfile(user) };
  }

  equipTable(userId: string, tableId: string): { user?: PublicUserProfile; error?: string } {
    const user = this.db.users[userId];
    if (!user) return { error: 'Akun tidak ditemukan.' };
    const valid = TABLE_THEMES.some((t) => t.id === tableId);
    if (!valid) return { error: 'Tema meja tidak valid.' };
    user.equippedTableId = tableId;
    this.persistSync();
    return { user: this.toPublicProfile(user) };
  }

  getInspectedPlayer(targetId: string) {
    const u = this.db.users[targetId];
    if (!u) return null;
    const lvl = computeLevelFromTotalXp(u.xp);
    return {
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      level: lvl.level,
      rankTitle: lvl.title,
      elo: u.elo,
      wins: u.wins,
      losses: u.losses,
      winStreak: u.winStreak,
      bestStreak: u.bestStreak,
      weeklyPoints: u.weeklyPoints,
      equippedCueId: u.equippedCueId,
      equippedFxId: u.equippedFxId,
      equippedTableId: u.equippedTableId ?? 'slate_ash_grey',
      isVerifiedClean: u.antiCheatFlags === 0,
    };
  }

  addFriend(userId: string, targetId: string): { user?: PublicUserProfile; error?: string } {
    const user = this.db.users[userId];
    const target = this.db.users[targetId];
    if (!user || !target) return { error: 'Pemain tidak ditemukan.' };
    if (userId === targetId) return { error: 'Tidak bisa menambahkan diri sendiri.' };
    if (!user.friends) user.friends = [];
    if (!user.friends.includes(targetId)) {
      user.friends.push(targetId);
    }
    if (!target.friends) target.friends = [];
    if (!target.friends.includes(userId)) {
      target.friends.push(userId);
    }
    this.schedulePersist();
    return { user: this.toPublicProfile(user) };
  }

  removeFriend(userId: string, targetId: string): { user?: PublicUserProfile; error?: string } {
    const user = this.db.users[userId];
    if (!user) return { error: 'Akun tidak ditemukan.' };
    user.friends = (user.friends ?? []).filter((id) => id !== targetId);
    const target = this.db.users[targetId];
    if (target?.friends) {
      target.friends = target.friends.filter((id) => id !== userId);
    }
    this.schedulePersist();
    return { user: this.toPublicProfile(user) };
  }

  getFriendsDetails(userId: string) {
    const user = this.db.users[userId];
    if (!user) return [];
    return (user.friends ?? [])
      .map((fid) => this.db.users[fid])
      .filter((u): u is UserAccount => Boolean(u))
      .map((u) => {
        const lvl = computeLevelFromTotalXp(u.xp);
        return {
          id: u.id,
          username: u.username,
          displayName: u.displayName,
          level: lvl.level,
          rankTitle: lvl.title,
          elo: u.elo,
          wins: u.wins,
          losses: u.losses,
        };
      });
  }

  getServerStatus() {
    const envPass = process.env.OWNER_PASSCODE?.trim() ?? '';
    const env2fa = process.env.OWNER_2FA_PIN?.trim() ?? '';
    return {
      gameEnabled: this.db.gameEnabled !== false,
      aimGuideLength: this.db.aimGuideLength ?? 'short',
      hasOwner: Boolean(this.db.ownerId),
      hasOwnerPasscode: Boolean(envPass || this.db.ownerPinHash),
      hasOwner2fa: Boolean(env2fa || this.db.owner2faPinHash),
      maintenanceMessage: this.db.maintenanceMessage ?? '',
    };
  }

  isOwnerUser(userId: string | null): boolean {
    return Boolean(userId && this.db.ownerId === userId);
  }

  verifyOwnerPasscode(passcode: string): boolean {
    if (!passcode || typeof passcode !== 'string') return false;
    const envPass = process.env.OWNER_PASSCODE?.trim() ?? '';
    if (envPass.length > 0) {
      const a = crypto.createHash('sha256').update(passcode).digest();
      const b = crypto.createHash('sha256').update(envPass).digest();
      return crypto.timingSafeEqual(a, b);
    }
    if (this.db.ownerPinHash) {
      return verifyPassword(passcode, this.db.ownerPinHash);
    }
    return false;
  }

  verifyOwner2faPin(pin: string): boolean {
    if (!pin || typeof pin !== 'string') return false;
    const env2fa = process.env.OWNER_2FA_PIN?.trim() ?? '';
    if (env2fa.length > 0) {
      const a = crypto.createHash('sha256').update(pin).digest();
      const b = crypto.createHash('sha256').update(env2fa).digest();
      return crypto.timingSafeEqual(a, b);
    }
    if (this.db.owner2faPinHash) {
      return verifyPassword(pin, this.db.owner2faPinHash);
    }
    return false;
  }

  claimOwner(
    userId: string | null,
    pin: string,
    twoFactorPin: string
  ): { user?: PublicUserProfile; error?: string } {
    const envPass = process.env.OWNER_PASSCODE?.trim() ?? '';
    if (envPass) {
      return { error: 'Password Owner sudah diatur melalui Environment Secret.' };
    }
    if (this.db.ownerPinHash) {
      return { error: 'Password Owner sudah pernah dibuat sebelumnya.' };
    }
    if (pin.length < 4 || pin.length > 72) {
      return { error: 'Password Owner minimal 4 karakter.' };
    }
    if (twoFactorPin.length < 4 || twoFactorPin.length > 72) {
      return { error: 'PIN Verifikasi 2 Langkah minimal 4 karakter.' };
    }
    if (twoFactorPin === pin) {
      return { error: 'PIN Verifikasi 2 Langkah harus berbeda dari Password Owner.' };
    }
    this.db.ownerPinHash = hashPassword(pin);
    this.db.owner2faPinHash = hashPassword(twoFactorPin);
    if (userId && this.db.users[userId]) {
      this.db.ownerId = userId;
    }
    this.persistSync();
    return {
      user: userId && this.db.users[userId] ? this.toPublicProfile(this.db.users[userId]) : undefined,
    };
  }

  setupOwner2fa(twoFactorPin: string): { status?: ReturnType<BilliardStore['getServerStatus']>; error?: string } {
    const env2fa = process.env.OWNER_2FA_PIN?.trim() ?? '';
    if (env2fa || this.db.owner2faPinHash) {
      return { error: 'PIN Verifikasi 2 Langkah sudah diatur sebelumnya.' };
    }
    if (twoFactorPin.length < 4 || twoFactorPin.length > 72) {
      return { error: 'PIN Verifikasi 2 Langkah minimal 4 karakter.' };
    }
    this.db.owner2faPinHash = hashPassword(twoFactorPin);
    this.persistSync();
    return { status: this.getServerStatus() };
  }

  linkOwnerAccount(userId: string, passcode: string): { user?: PublicUserProfile; error?: string } {
    const user = this.db.users[userId];
    if (!user) return { error: 'Silakan login terlebih dahulu.' };
    if (!this.verifyOwnerPasscode(passcode)) {
      return { error: 'Password Owner salah.' };
    }
    this.db.ownerId = userId;
    this.schedulePersist();
    return { user: this.toPublicProfile(user) };
  }

  grantOwnerCoins(
    targetUsernameOrId: string | null,
    amount: number,
    fallbackUserId: string | null
  ): { targetUser?: PublicUserProfile; addedAmount?: number; error?: string } {
    if (!Number.isInteger(amount) || amount < 1 || amount > 10_000_000) {
      return { error: 'Nominal koin harus berupa bilangan bulat antara 1 hingga 10.000.000.' };
    }
    const rawTarget = typeof targetUsernameOrId === 'string' ? targetUsernameOrId.trim().replace(/^@/, '') : '';
    let target: UserAccount | undefined;
    if (rawTarget.length > 0) {
      const lower = rawTarget.toLowerCase();
      target = Object.values(this.db.users).find(
        (u) => !u.isBotSeed && (u.username.toLowerCase() === lower || u.id === rawTarget)
      );
      if (!target) {
        return { error: `Akun "@${rawTarget}" tidak ditemukan.` };
      }
    } else if (fallbackUserId) {
      target = this.db.users[fallbackUserId];
    }

    if (!target || target.isBotSeed) {
      return { error: 'Silakan login ke akun Anda atau masukkan username pemain tujuan yang valid.' };
    }

    target.coins = Math.min(999_999_999, target.coins + amount);
    this.persistSync();
    return {
      targetUser: this.toPublicProfile(target),
      addedAmount: amount,
    };
  }

  setOwnerTargetLevel(
    targetUsernameOrId: string | null,
    level: number,
    fallbackUserId: string | null
  ): { targetUser?: PublicUserProfile; newLevel?: number; error?: string } {
    if (!Number.isInteger(level) || level < 1 || level > 99) {
      return { error: 'Level harus berupa bilangan bulat antara 1 hingga 99.' };
    }
    const rawTarget = typeof targetUsernameOrId === 'string' ? targetUsernameOrId.trim().replace(/^@/, '') : '';
    let target: UserAccount | undefined;
    if (rawTarget.length > 0) {
      const lower = rawTarget.toLowerCase();
      target = Object.values(this.db.users).find(
        (u) => !u.isBotSeed && (u.username.toLowerCase() === lower || u.id === rawTarget)
      );
      if (!target) {
        return { error: `Akun "@${rawTarget}" tidak ditemukan.` };
      }
    } else if (fallbackUserId) {
      target = this.db.users[fallbackUserId];
    }

    if (!target || target.isBotSeed) {
      return { error: 'Silakan login ke akun Anda atau masukkan username pemain tujuan yang valid.' };
    }

    target.xp = xpRequiredForLevel(level);
    this.persistSync();
    return {
      targetUser: this.toPublicProfile(target),
      newLevel: computeLevelFromTotalXp(target.xp).level,
    };
  }

  setAimGuideLength(length: string): { status?: ReturnType<BilliardStore['getServerStatus']>; error?: string } {
    if (length !== 'short' && length !== 'standard' && length !== 'extended') {
      return { error: 'Pilihan panjang garis bidik tidak valid.' };
    }
    this.db.aimGuideLength = length;
    this.persistSync();
    return { status: this.getServerStatus() };
  }

  toggleGameEnabled(
    enabled: boolean,
    maintenanceMessage?: string
  ): { status?: ReturnType<BilliardStore['getServerStatus']>; error?: string } {
    this.db.gameEnabled = Boolean(enabled);
    if (typeof maintenanceMessage === 'string') {
      this.db.maintenanceMessage = maintenanceMessage.trim().slice(0, 180);
    }
    this.persistSync();
    return { status: this.getServerStatus() };
  }

  recordVerifiedMatchResult(params: {
    userId: string;
    mode: 'BOT' | 'FRIEND' | 'TOURNAMENT';
    opponentName: string;
    won: boolean;
    verifiedShots: number;
    opponentElo?: number;
  }): PublicUserProfile | null {
    const user = this.db.users[params.userId];
    if (!user) return null;

    this.checkWeeklyRollover();

    const prevLevel = computeLevelFromTotalXp(user.xp).level;
    const expectedScore = 1 / (1 + Math.pow(10, ((params.opponentElo ?? 1250) - user.elo) / 400));
    const kFactor = params.mode === 'BOT' ? 18 : params.mode === 'TOURNAMENT' ? 32 : 26;
    const rawDelta = Math.round(kFactor * ((params.won ? 1 : 0) - expectedScore));
    const eloDelta = params.won ? Math.max(8, rawDelta) : Math.min(-5, rawDelta);

    const baseCoins = params.mode === 'TOURNAMENT' ? (params.won ? 450 : 90) : params.mode === 'FRIEND' ? (params.won ? 320 : 80) : (params.won ? 200 : 55);
    const shotBonusXp = Math.min(80, Math.max(0, params.verifiedShots) * 8);
    const modeBaseXp =
      params.mode === 'TOURNAMENT'
        ? params.won ? 280 : 125
        : params.mode === 'FRIEND'
          ? params.won ? 220 : 110
          : params.won ? 180 : 95;
    const baseXp = modeBaseXp + shotBonusXp;
    const weeklyPointsEarned = params.mode === 'TOURNAMENT'
      ? (params.won ? 100 : 25)
      : params.won
        ? 45
        : 10;

    user.elo = Math.max(800, user.elo + eloDelta);
    user.xp += baseXp;
    user.coins += baseCoins;
    user.weeklyPoints += weeklyPointsEarned;

    if (params.won) {
      user.wins += 1;
      user.winStreak += 1;
      user.bestStreak = Math.max(user.bestStreak, user.winStreak);
      user.weeklyWins += 1;
    } else {
      user.losses += 1;
      user.winStreak = 0;
    }

    const newLevel = computeLevelFromTotalXp(user.xp).level;
    let levelUpBonus = 0;
    if (newLevel > prevLevel) {
      levelUpBonus = (newLevel - prevLevel) * 150;
      user.coins += levelUpBonus;
    }

    user.antiCheatCleanMatches += 1;
    user.matchHistory.unshift({
      id: `m_${crypto.randomUUID().slice(0, 10)}`,
      mode: params.mode,
      opponentName: params.opponentName,
      won: params.won,
      eloDelta,
      coinsEarned: baseCoins + levelUpBonus,
      xpEarned: baseXp,
      weeklyPointsEarned,
      verifiedShots: params.verifiedShots,
      createdAt: new Date().toISOString(),
    });
    user.matchHistory = user.matchHistory.slice(0, 20);

    this.persistSync();
    return this.toPublicProfile(user);
  }

  recordPracticeCompletion(userId: string, verifiedShots: number): PublicUserProfile | null {
    const user = this.db.users[userId];
    if (!user || verifiedShots < 3) return null;

    const prevLevel = computeLevelFromTotalXp(user.xp).level;
    const xpEarned = 130 + Math.min(50, verifiedShots * 4);
    const baseCoins = 50;

    user.xp += xpEarned;
    user.coins += baseCoins;

    const newLevel = computeLevelFromTotalXp(user.xp).level;
    let levelUpBonus = 0;
    if (newLevel > prevLevel) {
      levelUpBonus = (newLevel - prevLevel) * 150;
      user.coins += levelUpBonus;
    }

    user.matchHistory.unshift({
      id: `m_${crypto.randomUUID().slice(0, 10)}`,
      mode: 'PRACTICE',
      opponentName: 'Meja Latihan',
      won: true,
      eloDelta: 0,
      coinsEarned: baseCoins + levelUpBonus,
      xpEarned,
      weeklyPointsEarned: 0,
      verifiedShots,
      createdAt: new Date().toISOString(),
    });
    user.matchHistory = user.matchHistory.slice(0, 20);

    this.persistSync();
    return this.toPublicProfile(user);
  }

  flagAntiCheat(userId: string): void {
    const user = this.db.users[userId];
    if (!user) return;
    user.antiCheatFlags += 1;
    this.schedulePersist();
  }

  getLeaderboardSnapshot(): {
    globalTop: LeaderboardEntry[];
    weeklyTop: LeaderboardEntry[];
    currentWeekId: string;
    weekEndsAt: number;
    pastTournaments: TournamentWinnerRecord[];
  } {
    this.checkWeeklyRollover();
    const allEntries: LeaderboardEntry[] = Object.values(this.db.users)
      .filter((u) => !u.isBotSeed && u.wins + u.losses > 0)
      .map((u) => {
        const lvl = computeLevelFromTotalXp(u.xp);
        const totalGames = u.wins + u.losses;
        return {
          id: u.id,
          displayName: u.displayName,
          username: u.username,
          level: lvl.level,
          rankTitle: lvl.title,
          elo: u.elo,
          wins: u.wins,
          losses: u.losses,
          winRate: totalGames > 0 ? Math.round((u.wins / totalGames) * 100) : 0,
          winStreak: u.winStreak,
          weeklyPoints: u.weeklyPoints,
          weeklyWins: u.weeklyWins,
          equippedCueId: u.equippedCueId,
          isVerifiedClean: u.antiCheatFlags === 0,
        };
      });

    const globalTop = [...allEntries]
      .sort((a, b) => b.elo - a.elo || b.wins - a.wins)
      .slice(0, 25);

    const weeklyTop = [...allEntries]
      .filter((e) => e.weeklyPoints > 0)
      .sort((a, b) => b.weeklyPoints - a.weeklyPoints || b.weeklyWins - a.weeklyWins || b.elo - a.elo)
      .slice(0, 25);

    return {
      globalTop,
      weeklyTop,
      currentWeekId: this.db.currentWeekId,
      weekEndsAt: this.db.weekEndsAt,
      pastTournaments: this.db.pastTournaments,
    };
  }
}

export const store = new BilliardStore();
