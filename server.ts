import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  type BallGroup,
  type BallState,
  type GameType,
  type ShotOutcome,
  type ShotPayload,
  cloneBalls,
  computeBotShot,
  createInitialRack,
  findSafeCuePlacement,
  getCueSkin,
  isValidCuePlacement,
  predictShotTrajectory,
  simulateFullShotHeadless,
} from './src/shared/billiard.ts';
import {
  type PublicUserProfile,
  signOwnerStep1Token,
  signOwnerToken,
  signSessionToken,
  store,
  verifyOwnerStep1Token,
  verifyOwnerToken,
  verifySessionToken,
} from './server/store.ts';

const PORT = Number(process.env.PORT || 3000);
const COOKIE_NAME = 'r8bc_session';

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  kind: 'TEXT' | 'SYSTEM';
  createdAt: number;
}

interface RoomPlayer {
  slot: 1 | 2;
  sessionId: string;
  userId: string | null;
  displayName: string;
  level: number;
  elo: number;
  cueId: string;
  fxId: string;
  isBot: boolean;
  ws: WebSocket | null;
}

interface GameRoom {
  id: string;
  mode: 'BOT' | 'FRIEND' | 'TOURNAMENT' | 'PRACTICE';
  gameType: GameType;
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  players: { 1: RoomPlayer | null; 2: RoomPlayer | null };
  balls: BallState[];
  currentPlayer: 1 | 2;
  player1Group: BallGroup | null;
  player2Group: BallGroup | null;
  isBreakShot: boolean;
  ballInHand: boolean;
  winner: 1 | 2 | null;
  winReason: string | null;
  lastShotAt: number;
  verifiedShots: number;
  chat: ChatMessage[];
  botTimer: NodeJS.Timeout | null;
  createdAt: number;
}

const rooms = new Map<string, GameRoom>();
const clientSockets = new Map<WebSocket, { sessionId: string; userId: string | null; roomId: string | null }>();

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

function getRequestUserId(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const uid = verifySessionToken(authHeader.slice(7).trim());
    if (uid) return uid;
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[COOKIE_NAME]) {
    return verifySessionToken(cookies[COOKIE_NAME]);
  }
  return null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const isIframe = req.headers['sec-fetch-dest'] === 'iframe';
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps && isIframe ? 'none' : 'lax',
    ...(isHttps && isIframe ? { partitioned: true } : {}),
    maxAge: 1000 * 60 * 60 * 24 * 7,
    path: '/',
  });
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const isIframe = req.headers['sec-fetch-dest'] === 'iframe';
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps && isIframe ? 'none' : 'lax',
    ...(isHttps && isIframe ? { partitioned: true } : {}),
    path: '/',
  });
}

function requireCsrfOrBearer(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    next();
    return;
  }
  res.status(403).json({ error: 'Permintaan tidak terverifikasi.' });
}

function sendWs(ws: WebSocket | null, payload: unknown): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: GameRoom, payload: unknown): void {
  sendWs(room.players[1]?.ws ?? null, payload);
  sendWs(room.players[2]?.ws ?? null, payload);
}

function broadcastLeaderboardGlobal(): void {
  const snapshot = store.getLeaderboardSnapshot();
  const message = JSON.stringify({ type: 'leaderboard:update', data: snapshot });
  for (const ws of clientSockets.keys()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    }
  }
}

function broadcastServerStatus(): void {
  const status = store.getServerStatus();
  const message = JSON.stringify({ type: 'server:status', data: status });
  for (const ws of clientSockets.keys()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    }
  }
}

function serializeRoom(room: GameRoom) {
  return {
    id: room.id,
    mode: room.mode,
    gameType: room.gameType,
    status: room.status,
    players: {
      1: room.players[1]
        ? {
            slot: 1,
            userId: room.players[1].userId,
            displayName: room.players[1].displayName,
            level: room.players[1].level,
            elo: room.players[1].elo,
            cueId: room.players[1].cueId,
            fxId: room.players[1].fxId,
            isBot: room.players[1].isBot,
          }
        : null,
      2: room.players[2]
        ? {
            slot: 2,
            userId: room.players[2].userId,
            displayName: room.players[2].displayName,
            level: room.players[2].level,
            elo: room.players[2].elo,
            cueId: room.players[2].cueId,
            fxId: room.players[2].fxId,
            isBot: room.players[2].isBot,
          }
        : null,
    },
    balls: room.balls,
    currentPlayer: room.currentPlayer,
    player1Group: room.player1Group,
    player2Group: room.player2Group,
    isBreakShot: room.isBreakShot,
    ballInHand: room.ballInHand,
    winner: room.winner,
    winReason: room.winReason,
    verifiedShots: room.verifiedShots,
    chat: room.chat,
  };
}

function validateShotAntiCheat(
  room: GameRoom,
  slot: 1 | 2,
  shot: ShotPayload
): { ok: true; sanitized: ShotPayload } | { ok: false; reason: string } {
  if (room.status !== 'PLAYING') {
    return { ok: false, reason: 'Pertandingan belum dimulai atau sudah selesai.' };
  }
  if (room.currentPlayer !== slot) {
    return { ok: false, reason: 'Anti-Cheat: Bukan giliran Anda untuk memukul.' };
  }
  const now = Date.now();
  if (now - room.lastShotAt < 650) {
    return { ok: false, reason: 'Anti-Cheat: Interval pukulan terlalu cepat (terdeteksi spam).' };
  }
  if (
    typeof shot.angle !== 'number' ||
    !Number.isFinite(shot.angle) ||
    typeof shot.power !== 'number' ||
    !Number.isFinite(shot.power)
  ) {
    return { ok: false, reason: 'Anti-Cheat: Parameter sudut atau kekuatan tidak valid.' };
  }
  if (shot.power < 0.04 || shot.power > 1.001) {
    return { ok: false, reason: 'Anti-Cheat: Kekuatan pukulan melebihi batas fisik.' };
  }
  const spinX = typeof shot.spinX === 'number' && Number.isFinite(shot.spinX) ? shot.spinX : 0;
  const spinY = typeof shot.spinY === 'number' && Number.isFinite(shot.spinY) ? shot.spinY : 0;
  if (Math.hypot(spinX, spinY) > 1.08) {
    return { ok: false, reason: 'Anti-Cheat: Nilai spin melebihi batas legal.' };
  }

  let cueBallPos: { x: number; y: number } | undefined;
  if (shot.cueBallPos) {
    if (!room.ballInHand && !room.isBreakShot) {
      return { ok: false, reason: 'Anti-Cheat: Pemindahan bola putih tidak sah tanpa Ball-in-Hand.' };
    }
    if (!isValidCuePlacement(shot.cueBallPos.x, shot.cueBallPos.y, room.balls, room.isBreakShot)) {
      return { ok: false, reason: 'Anti-Cheat: Posisi bola putih berada di luar area sah.' };
    }
    cueBallPos = { x: shot.cueBallPos.x, y: shot.cueBallPos.y };
  }

  return {
    ok: true,
    sanitized: {
      angle: shot.angle,
      power: Math.min(1, Math.max(0.04, shot.power)),
      spinX: Math.max(-1, Math.min(1, spinX)),
      spinY: Math.max(-1, Math.min(1, spinY)),
      jump: Boolean(shot.jump),
      cueBallPos,
    },
  };
}

function finalizeMatchIfWinner(room: GameRoom, outcome: ShotOutcome): Record<1 | 2, PublicUserProfile | null> {
  const updatedProfiles: Record<1 | 2, PublicUserProfile | null> = { 1: null, 2: null };
  if (outcome.winner === null) return updatedProfiles;

  room.status = 'FINISHED';
  room.winner = outcome.winner;
  room.winReason = outcome.winReason;
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }

  const p1 = room.players[1];
  const p2 = room.players[2];

  if (room.mode === 'PRACTICE') {
    if (p1 && p1.userId && outcome.winner === 1) {
      updatedProfiles[1] = store.recordPracticeCompletion(p1.userId, room.verifiedShots);
      if (updatedProfiles[1]) {
        p1.level = updatedProfiles[1].level;
      }
    }
    return updatedProfiles;
  }

  if (p1 && p1.userId) {
    updatedProfiles[1] = store.recordVerifiedMatchResult({
      userId: p1.userId,
      mode: room.mode,
      opponentName: p2?.displayName ?? 'Lawan',
      won: outcome.winner === 1,
      verifiedShots: room.verifiedShots,
      opponentElo: p2?.elo ?? 1250,
    });
    if (updatedProfiles[1]) {
      p1.elo = updatedProfiles[1].elo;
      p1.level = updatedProfiles[1].level;
    }
  }

  if (p2 && p2.userId && !p2.isBot) {
    updatedProfiles[2] = store.recordVerifiedMatchResult({
      userId: p2.userId,
      mode: room.mode,
      opponentName: p1?.displayName ?? 'Lawan',
      won: outcome.winner === 2,
      verifiedShots: room.verifiedShots,
      opponentElo: p1?.elo ?? 1250,
    });
    if (updatedProfiles[2]) {
      p2.elo = updatedProfiles[2].elo;
      p2.level = updatedProfiles[2].level;
    }
  }

  broadcastLeaderboardGlobal();
  return updatedProfiles;
}

function executeVerifiedShot(room: GameRoom, slot: 1 | 2, shot: ShotPayload): void {
  const actor = room.players[slot];
  if (!actor) return;

  const ballsBefore = cloneBalls(room.balls);
  const cueSkin = getCueSkin(actor.cueId);
  const { ballsAfter, outcome, frames } = simulateFullShotHeadless(ballsBefore, shot, cueSkin, {
    gameType: room.gameType,
    currentPlayer: slot,
    player1Group: room.player1Group,
    player2Group: room.player2Group,
    isBreakShot: room.isBreakShot,
  });

  room.balls = ballsAfter;

  if (room.mode === 'PRACTICE') {
    const cueBall = ballsAfter.find((b) => b.id === 0);
    const cueScratched = Boolean(cueBall?.pocketed) || Boolean(outcome.foulReason?.includes('Scratch'));
    if (cueBall && cueBall.pocketed) {
      const safe = findSafeCuePlacement(ballsAfter, false);
      cueBall.pocketed = false;
      cueBall.x = safe.x;
      cueBall.y = safe.y;
      cueBall.z = 0;
      cueBall.vx = 0;
      cueBall.vy = 0;
      cueBall.vz = 0;
    }
    const remainingObjects = ballsAfter.filter((b) => b.id !== 0 && !b.pocketed).length;
    outcome.nextPlayer = 1;
    outcome.player1Group = null;
    outcome.player2Group = null;
    outcome.foulReason = null;
    outcome.ballInHand = cueScratched;
    if (remainingObjects === 0) {
      outcome.winner = 1;
      outcome.winReason =
        room.gameType === '9BALL'
          ? 'Semua 9 bola berhasil dimasukkan! Susun ulang untuk latihan lagi.'
          : 'Semua 15 bola berhasil dimasukkan! Susun ulang untuk latihan lagi.';
      room.status = 'FINISHED';
      room.winner = 1;
      room.winReason = outcome.winReason;
    } else {
      outcome.winner = null;
      outcome.winReason = null;
    }
  }

  room.currentPlayer = outcome.nextPlayer;
  room.player1Group = outcome.player1Group;
  room.player2Group = outcome.player2Group;
  room.ballInHand = outcome.ballInHand;
  room.isBreakShot = false;
  room.lastShotAt = Date.now();
  room.verifiedShots += 1;

  const updatedProfiles = finalizeMatchIfWinner(room, outcome);

  broadcastRoom(room, {
    type: 'shot:verified',
    actorSlot: slot,
    cueId: actor.cueId,
    fxId: actor.fxId,
    shot,
    ballsBefore,
    estimatedMs: Math.min(15000, Math.round((frames / 60) * 1000)),
    outcome,
    room: serializeRoom(room),
    updatedProfiles,
  });

  // If next turn belongs to Bot, schedule bot turn cleanly after animation settles
  if (room.status === 'PLAYING' && room.players[room.currentPlayer]?.isBot) {
    if (room.botTimer) clearTimeout(room.botTimer);
    const delayMs = Math.min(15500, Math.max(1500, Math.round((frames / 60) * 1000) + 900));
    room.botTimer = setTimeout(() => {
      if (room.status !== 'PLAYING' || !room.players[room.currentPlayer]?.isBot) return;
      const botSlot = room.currentPlayer;
      const botGroup = botSlot === 1 ? room.player1Group : room.player2Group;
      const botShot = computeBotShot(room.balls, botGroup, room.isBreakShot, room.ballInHand, room.gameType);
      executeVerifiedShot(room, botSlot, botShot);
    }, delayMs);
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // --- Auth API ---
  app.post('/api/auth/register', requireCsrfOrBearer, (req, res) => {
    const { username, displayName, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof displayName !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Data registrasi tidak lengkap.' });
      return;
    }
    const result = store.registerUser(username, displayName, password);
    if (result.error || !result.user) {
      res.status(400).json({ error: result.error ?? 'Registrasi gagal.' });
      return;
    }
    const token = signSessionToken(result.user.id);
    setSessionCookie(req, res, token);
    res.json({ user: result.user, token });
  });

  app.post('/api/auth/login', requireCsrfOrBearer, (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
      return;
    }
    const result = store.authenticateUser(username, password);
    if (result.error || !result.user) {
      res.status(401).json({ error: result.error ?? 'Login gagal.' });
      return;
    }
    const token = signSessionToken(result.user.id);
    setSessionCookie(req, res, token);
    res.json({ user: result.user, token });
  });

  app.post('/api/auth/logout', requireCsrfOrBearer, (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const uid = getRequestUserId(req);
    if (!uid) {
      res.json({ user: null });
      return;
    }
    const user = store.getPublicUserById(uid);
    if (!user) {
      clearSessionCookie(req, res);
      res.json({ user: null });
      return;
    }
    const token = signSessionToken(user.id);
    res.json({ user, token });
  });

  // --- Shop & Locker API ---
  app.post('/api/shop/buy-cue', requireCsrfOrBearer, (req, res) => {
    const uid = getRequestUserId(req);
    if (!uid) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    const cueId = typeof req.body?.cueId === 'string' ? req.body.cueId : '';
    const result = store.buyCue(uid, cueId);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    broadcastLeaderboardGlobal();
    res.json({ user: result.user });
  });

  app.post('/api/shop/equip-cue', requireCsrfOrBearer, (req, res) => {
    const uid = getRequestUserId(req);
    if (!uid) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    const cueId = typeof req.body?.cueId === 'string' ? req.body.cueId : '';
    const result = store.equipCue(uid, cueId);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ user: result.user });
  });

  app.post('/api/shop/buy-fx', requireCsrfOrBearer, (req, res) => {
    const uid = getRequestUserId(req);
    if (!uid) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    const fxId = typeof req.body?.fxId === 'string' ? req.body.fxId : '';
    const result = store.buyHitFx(uid, fxId);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ user: result.user });
  });

  app.post('/api/shop/equip-fx', requireCsrfOrBearer, (req, res) => {
    const uid = getRequestUserId(req);
    if (!uid) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    const fxId = typeof req.body?.fxId === 'string' ? req.body.fxId : '';
    const result = store.equipHitFx(uid, fxId);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ user: result.user });
  });

  app.post('/api/shop/equip-table', requireCsrfOrBearer, (req, res) => {
    const uid = getRequestUserId(req);
    if (!uid) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    const tableId = typeof req.body?.tableId === 'string' ? req.body.tableId : '';
    const result = store.equipTable(uid, tableId);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ user: result.user });
  });

  // --- Player Profiles & Friends API ---
  app.get('/api/players/:id', (req, res) => {
    const profile = store.getInspectedPlayer(req.params.id);
    if (!profile) {
      res.status(404).json({ error: 'Profil pemain tidak ditemukan.' });
      return;
    }
    res.json({ player: profile });
  });

  app.get('/api/friends', (req, res) => {
    const uid = getRequestUserId(req);
    if (!uid) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    res.json({ friends: store.getFriendsDetails(uid) });
  });

  app.post('/api/friends/add', requireCsrfOrBearer, (req, res) => {
    const uid = getRequestUserId(req);
    if (!uid) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu untuk menambah teman.' });
      return;
    }
    const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId : '';
    const result = store.addFriend(uid, targetId);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ user: result.user, friends: store.getFriendsDetails(uid) });
  });

  app.post('/api/friends/remove', requireCsrfOrBearer, (req, res) => {
    const uid = getRequestUserId(req);
    if (!uid) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId : '';
    const result = store.removeFriend(uid, targetId);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ user: result.user, friends: store.getFriendsDetails(uid) });
  });

  // --- Owner Server Control (Kill-Switch & Aim Guide Length) ---
  const ownerAuthAttempts = new Map<string, { count: number; resetAt: number }>();
  function checkOwnerRateLimit(req: Request, res: Response): boolean {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const rec = ownerAuthAttempts.get(key);
    if (rec && rec.resetAt > now) {
      if (rec.count >= 8) {
        res.status(429).json({ error: 'Terlalu banyak percobaan password Owner. Coba lagi 1 menit.' });
        return false;
      }
      rec.count += 1;
    } else {
      ownerAuthAttempts.set(key, { count: 1, resetAt: now + 60_000 });
    }
    return true;
  }

  app.get('/api/status', (_req, res) => {
    res.json(store.getServerStatus());
  });

  app.post('/api/owner/claim', requireCsrfOrBearer, (req, res) => {
    const uid = getRequestUserId(req);
    const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
    const twoFactorPin = typeof req.body?.twoFactorPin === 'string' ? req.body.twoFactorPin : '';
    const result = store.claimOwner(uid, pin, twoFactorPin);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    broadcastServerStatus();
    res.json({
      user: result.user ?? null,
      status: store.getServerStatus(),
      ownerToken: signOwnerToken(),
    });
  });

  app.post('/api/owner/verify-step1', requireCsrfOrBearer, (req, res) => {
    if (!checkOwnerRateLimit(req, res)) return;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!store.verifyOwnerPasscode(password)) {
      res.status(403).json({ error: 'Password Owner salah.' });
      return;
    }
    const status = store.getServerStatus();
    res.json({
      ok: true,
      step1Token: signOwnerStep1Token(),
      needsSetup2fa: !status.hasOwner2fa,
      status,
    });
  });

  app.post('/api/owner/setup-2fa', requireCsrfOrBearer, (req, res) => {
    if (!checkOwnerRateLimit(req, res)) return;
    const step1Token = typeof req.body?.step1Token === 'string' ? req.body.step1Token : '';
    if (!verifyOwnerStep1Token(step1Token)) {
      res.status(403).json({ error: 'Sesi verifikasi langkah 1 berakhir. Silakan masukkan ulang Password Owner.' });
      return;
    }
    const twoFactorPin = typeof req.body?.twoFactorPin === 'string' ? req.body.twoFactorPin : '';
    const result = store.setupOwner2fa(twoFactorPin);
    if (result.error || !result.status) {
      res.status(400).json({ error: result.error ?? 'Gagal menyimpan PIN Verifikasi 2 Langkah.' });
      return;
    }
    broadcastServerStatus();
    res.json({ ok: true, ownerToken: signOwnerToken(), status: result.status });
  });

  app.post('/api/owner/verify-step2', requireCsrfOrBearer, (req, res) => {
    if (!checkOwnerRateLimit(req, res)) return;
    const step1Token = typeof req.body?.step1Token === 'string' ? req.body.step1Token : '';
    if (!verifyOwnerStep1Token(step1Token)) {
      res.status(403).json({ error: 'Sesi verifikasi langkah 1 berakhir. Silakan ulangi Password Owner.' });
      return;
    }
    const twoFactorPin = typeof req.body?.twoFactorPin === 'string' ? req.body.twoFactorPin : '';
    if (!store.verifyOwner2faPin(twoFactorPin)) {
      res.status(403).json({ error: 'PIN Verifikasi 2 Langkah salah.' });
      return;
    }
    res.json({ ok: true, ownerToken: signOwnerToken(), status: store.getServerStatus() });
  });

  app.post('/api/owner/unlock', requireCsrfOrBearer, (req, res) => {
    if (!checkOwnerRateLimit(req, res)) return;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const twoFactorPin = typeof req.body?.twoFactorPin === 'string' ? req.body.twoFactorPin : '';
    if (!store.verifyOwnerPasscode(password)) {
      res.status(403).json({ error: 'Password Owner salah.' });
      return;
    }
    const status = store.getServerStatus();
    if (!status.hasOwner2fa) {
      res.status(403).json({
        error: 'Verifikasi 2 Langkah belum diatur.',
        needsSetup2fa: true,
        step1Token: signOwnerStep1Token(),
      });
      return;
    }
    if (!twoFactorPin || !store.verifyOwner2faPin(twoFactorPin)) {
      res.status(403).json({
        error: twoFactorPin
          ? 'PIN Verifikasi 2 Langkah salah.'
          : 'Verifikasi 2 Langkah wajib diisi sebelum membuka akses Owner.',
        requiresTwoFactor: true,
        step1Token: signOwnerStep1Token(),
      });
      return;
    }
    res.json({ ok: true, ownerToken: signOwnerToken(), status });
  });

  app.post('/api/owner/grant-coins', requireCsrfOrBearer, (req, res) => {
    const tokenHeader =
      typeof req.headers['x-owner-token'] === 'string' ? req.headers['x-owner-token'] : '';
    if (!verifyOwnerToken(tokenHeader)) {
      res.status(403).json({ error: 'Akses Owner wajib melalui verifikasi 2 langkah terlebih dahulu.' });
      return;
    }
    const uid = getRequestUserId(req);
    const amount = Number(req.body?.amount);
    const targetUsername = typeof req.body?.targetUsername === 'string' ? req.body.targetUsername : null;
    const result = store.grantOwnerCoins(targetUsername, amount, uid);
    if (result.error || !result.targetUser) {
      res.status(400).json({ error: result.error ?? 'Gagal menambahkan koin.' });
      return;
    }
    res.json({
      ok: true,
      addedAmount: result.addedAmount,
      targetUser: result.targetUser,
      isSelf: Boolean(uid && result.targetUser.id === uid),
    });
  });

  app.post('/api/owner/set-level', requireCsrfOrBearer, (req, res) => {
    const tokenHeader =
      typeof req.headers['x-owner-token'] === 'string' ? req.headers['x-owner-token'] : '';
    if (!verifyOwnerToken(tokenHeader)) {
      res.status(403).json({ error: 'Akses Owner wajib melalui verifikasi 2 langkah terlebih dahulu.' });
      return;
    }
    const uid = getRequestUserId(req);
    const level = Number(req.body?.level);
    const targetUsername = typeof req.body?.targetUsername === 'string' ? req.body.targetUsername : null;
    const result = store.setOwnerTargetLevel(targetUsername, level, uid);
    if (result.error || !result.targetUser) {
      res.status(400).json({ error: result.error ?? 'Gagal mengatur level.' });
      return;
    }
    broadcastLeaderboardGlobal();
    res.json({
      ok: true,
      newLevel: result.newLevel,
      targetUser: result.targetUser,
      isSelf: Boolean(uid && result.targetUser.id === uid),
    });
  });

  app.post('/api/owner/predict-shot', requireCsrfOrBearer, (req, res) => {
    const tokenHeader =
      typeof req.headers['x-owner-token'] === 'string' ? req.headers['x-owner-token'] : '';
    if (!verifyOwnerToken(tokenHeader)) {
      res.status(403).json({ error: 'Akses Owner tidak sah atau sesi berakhir.' });
      return;
    }
    const { balls, shot, cueId } = req.body ?? {};
    if (!Array.isArray(balls) || !shot || typeof shot.angle !== 'number' || typeof shot.power !== 'number') {
      res.status(400).json({ error: 'Parameter prediksi tidak valid.' });
      return;
    }
    const sanitizedShot: ShotPayload = {
      angle: Number.isFinite(shot.angle) ? shot.angle : 0,
      power: Math.max(0.04, Math.min(1, Number.isFinite(shot.power) ? shot.power : 0.55)),
      spinX: Math.max(-1, Math.min(1, Number.isFinite(shot.spinX) ? shot.spinX : 0)),
      spinY: Math.max(-1, Math.min(1, Number.isFinite(shot.spinY) ? shot.spinY : 0)),
      jump: Boolean(shot.jump),
      cueBallPos:
        shot.cueBallPos && typeof shot.cueBallPos.x === 'number' && typeof shot.cueBallPos.y === 'number'
          ? { x: shot.cueBallPos.x, y: shot.cueBallPos.y }
          : undefined,
    };
    const prediction = predictShotTrajectory(
      balls as BallState[],
      sanitizedShot,
      getCueSkin(typeof cueId === 'string' ? cueId : 'classic_maple')
    );
    res.json({ prediction });
  });

  app.post('/api/owner/aim-guide', requireCsrfOrBearer, (req, res) => {
    const tokenHeader =
      typeof req.headers['x-owner-token'] === 'string' ? req.headers['x-owner-token'] : '';
    if (!verifyOwnerToken(tokenHeader)) {
      res.status(403).json({ error: 'Akses Owner wajib melalui verifikasi 2 langkah terlebih dahulu.' });
      return;
    }
    const aimGuideLength = typeof req.body?.aimGuideLength === 'string' ? req.body.aimGuideLength : '';
    const result = store.setAimGuideLength(aimGuideLength);
    if (result.error || !result.status) {
      res.status(400).json({ error: result.error ?? 'Gagal memperbarui panjang garis bidik.' });
      return;
    }
    broadcastServerStatus();
    res.json({ status: result.status });
  });

  app.post('/api/owner/toggle', requireCsrfOrBearer, (req, res) => {
    const tokenHeader =
      typeof req.headers['x-owner-token'] === 'string' ? req.headers['x-owner-token'] : '';
    if (!verifyOwnerToken(tokenHeader)) {
      res.status(403).json({ error: 'Akses Owner wajib melalui verifikasi 2 langkah terlebih dahulu.' });
      return;
    }
    const enabled = Boolean(req.body?.enabled);
    const maintenanceMessage =
      typeof req.body?.maintenanceMessage === 'string' ? req.body.maintenanceMessage : undefined;
    const result = store.toggleGameEnabled(enabled, maintenanceMessage);
    if (result.error || !result.status) {
      res.status(400).json({ error: result.error ?? 'Gagal mengubah status game.' });
      return;
    }
    broadcastServerStatus();
    res.json({ status: result.status });
  });

  // --- Leaderboard & Weekly Tournament API ---
  app.get('/api/leaderboard', (_req, res) => {
    res.json(store.getLeaderboardSnapshot());
  });

  // --- Vite / Static Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const aliveMap = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (ws, req) => {
    aliveMap.set(ws, true);
    ws.on('pong', () => {
      aliveMap.set(ws, true);
    });

    const sessionId = `sess_${crypto.randomUUID().slice(0, 10)}`;
    const cookies = parseCookies(req.headers.cookie);
    const cookieUid = cookies[COOKIE_NAME] ? verifySessionToken(cookies[COOKIE_NAME]) : null;
    clientSockets.set(ws, { sessionId, userId: cookieUid, roomId: null });

    sendWs(ws, {
      type: 'leaderboard:update',
      data: store.getLeaderboardSnapshot(),
    });
    sendWs(ws, {
      type: 'server:status',
      data: store.getServerStatus(),
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      const clientInfo = clientSockets.get(ws);
      if (!clientInfo) return;

      const type = String(msg.type || '');

      if (type === 'auth:identify') {
        const token = typeof msg.token === 'string' ? msg.token : null;
        const uid = verifySessionToken(token);
        clientInfo.userId = uid;
        return;
      }

      const resolvePlayerMeta = (fallbackName?: string) => {
        const user = clientInfo.userId ? store.getPublicUserById(clientInfo.userId) : undefined;
        if (user) {
          return {
            userId: user.id,
            displayName: user.displayName,
            level: user.level,
            elo: user.elo,
            cueId: user.equippedCueId,
            fxId: user.equippedFxId,
          };
        }
        const safeGuest =
          typeof fallbackName === 'string' && fallbackName.trim().length >= 2
            ? fallbackName.trim().slice(0, 20)
            : `Tamu ${sessionId.slice(-4).toUpperCase()}`;
        return {
          userId: null,
          displayName: safeGuest,
          level: 1,
          elo: 1200,
          cueId: 'classic_maple',
          fxId: 'classic_chalk',
        };
      };

      if (type === 'room:create') {
        const srvStatus = store.getServerStatus();
        if (!srvStatus.gameEnabled && !store.isOwnerUser(clientInfo.userId)) {
          sendWs(ws, {
            type: 'room:error',
            error: srvStatus.maintenanceMessage || 'Permainan sedang dimatikan sementara oleh Owner.',
          });
          return;
        }
        const mode =
          msg.mode === 'FRIEND' || msg.mode === 'TOURNAMENT' || msg.mode === 'BOT' || msg.mode === 'PRACTICE'
            ? msg.mode
            : 'BOT';
        const gameType: GameType = msg.gameType === '9BALL' ? '9BALL' : '8BALL';

        // Clean up any previous room when starting a new match
        if (clientInfo.roomId) {
          const prev = rooms.get(clientInfo.roomId);
          if (prev?.botTimer) clearTimeout(prev.botTimer);
        }

        const roomId = generateRoomCode();
        const p1Meta = resolvePlayerMeta(typeof msg.guestName === 'string' ? msg.guestName : undefined);

        const room: GameRoom = {
          id: roomId,
          mode,
          gameType,
          status: mode === 'FRIEND' ? 'WAITING' : 'PLAYING',
          players: {
            1: {
              slot: 1,
              sessionId: clientInfo.sessionId,
              ...p1Meta,
              isBot: false,
              ws,
            },
            2:
              mode === 'FRIEND' || mode === 'PRACTICE'
                ? null
                : {
                    slot: 2,
                    sessionId: 'bot_club_master',
                    userId: null,
                    displayName: mode === 'TOURNAMENT' ? 'Club Master Bot (Pro)' : 'Master Hendra (AI)',
                    level: mode === 'TOURNAMENT' ? 16 : 8,
                    elo: mode === 'TOURNAMENT' ? 1420 : 1240,
                    cueId: mode === 'TOURNAMENT' ? 'royal_sovereign' : 'emerald_viper',
                    fxId: mode === 'TOURNAMENT' ? 'golden_sparks' : 'classic_chalk',
                    isBot: true,
                    ws: null,
                  },
          },
          balls: createInitialRack(gameType),
          currentPlayer: 1,
          player1Group: null,
          player2Group: null,
          isBreakShot: true,
          ballInHand: false,
          winner: null,
          winReason: null,
          lastShotAt: Date.now() - 2000,
          verifiedShots: 0,
          chat: [
            {
              id: `sys_${Date.now()}`,
              senderId: 'system',
              senderName: 'Wasit Klub',
              text:
                mode === 'FRIEND'
                  ? `Ruang ${gameType === '9BALL' ? '9-Ball' : '8-Ball'} #${roomId} dibuat. Bagikan tautan undangan ke teman Anda!`
                  : mode === 'TOURNAMENT'
                    ? `Pertandingan Turnamen ${gameType === '9BALL' ? '9-Ball' : '8-Ball'} dimulai! Semua pukulan diverifikasi server.`
                    : mode === 'PRACTICE'
                      ? `Meja Latihan ${gameType === '9BALL' ? '9-Ball' : '8-Ball'} siap! Bebas berlatih break, jump shot, & spin.`
                      : `Pertandingan ${gameType === '9BALL' ? '9-Ball' : '8-Ball'} dimulai! Lakukan pukulan Break.`,
              kind: 'SYSTEM',
              createdAt: Date.now(),
            },
          ],
          botTimer: null,
          createdAt: Date.now(),
        };

        rooms.set(roomId, room);
        clientInfo.roomId = roomId;

        sendWs(ws, {
          type: 'room:state',
          yourSlot: 1,
          room: serializeRoom(room),
        });
        return;
      }

      if (type === 'room:join') {
        const srvStatus = store.getServerStatus();
        if (!srvStatus.gameEnabled && !store.isOwnerUser(clientInfo.userId)) {
          sendWs(ws, {
            type: 'room:error',
            error: srvStatus.maintenanceMessage || 'Permainan sedang dimatikan sementara oleh Owner.',
          });
          return;
        }
        const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim().toUpperCase() : '';
        const room = rooms.get(roomId);
        if (!room) {
          sendWs(ws, { type: 'room:error', error: `Ruang "${roomId}" tidak ditemukan atau sudah berakhir.` });
          return;
        }
        // Rejoin if same session
        if (room.players[1]?.sessionId === clientInfo.sessionId) {
          room.players[1].ws = ws;
          clientInfo.roomId = roomId;
          sendWs(ws, { type: 'room:state', yourSlot: 1, room: serializeRoom(room) });
          return;
        }
        if (room.players[2]?.sessionId === clientInfo.sessionId) {
          room.players[2].ws = ws;
          clientInfo.roomId = roomId;
          sendWs(ws, { type: 'room:state', yourSlot: 2, room: serializeRoom(room) });
          return;
        }
        if (room.players[2] !== null) {
          sendWs(ws, { type: 'room:error', error: 'Ruang pertandingan sudah penuh (2/2 pemain).' });
          return;
        }

        const p2Meta = resolvePlayerMeta(typeof msg.guestName === 'string' ? msg.guestName : undefined);
        room.players[2] = {
          slot: 2,
          sessionId: clientInfo.sessionId,
          ...p2Meta,
          isBot: false,
          ws,
        };
        room.status = 'PLAYING';
        room.lastShotAt = Date.now() - 1500;
        room.chat.push({
          id: `sys_${Date.now()}`,
          senderId: 'system',
          senderName: 'Wasit Klub',
          text: `${p2Meta.displayName} bergabung ke meja! Pertandingan dimulai.`,
          kind: 'SYSTEM',
          createdAt: Date.now(),
        });
        clientInfo.roomId = roomId;

        sendWs(room.players[1]?.ws ?? null, { type: 'room:state', yourSlot: 1, room: serializeRoom(room) });
        sendWs(room.players[2]?.ws ?? null, { type: 'room:state', yourSlot: 2, room: serializeRoom(room) });
        return;
      }

      if (!clientInfo.roomId) return;
      const room = rooms.get(clientInfo.roomId);
      if (!room) return;

      const playerSlot: 1 | 2 | null =
        room.players[1]?.sessionId === clientInfo.sessionId
          ? 1
          : room.players[2]?.sessionId === clientInfo.sessionId
            ? 2
            : null;
      if (!playerSlot) return;

      if (type === 'aim:sync') {
        const angle = typeof msg.angle === 'number' && Number.isFinite(msg.angle) ? msg.angle : 0;
        const power = typeof msg.power === 'number' && Number.isFinite(msg.power) ? msg.power : 0;
        const otherSlot: 1 | 2 = playerSlot === 1 ? 2 : 1;
        sendWs(room.players[otherSlot]?.ws ?? null, {
          type: 'aim:update',
          actorSlot: playerSlot,
          angle,
          power,
        });
        return;
      }

      if (type === 'ball:place') {
        if (room.currentPlayer !== playerSlot || (!room.ballInHand && !room.isBreakShot)) return;
        const x = Number(msg.x);
        const y = Number(msg.y);
        if (!isValidCuePlacement(x, y, room.balls, room.isBreakShot)) return;
        const cue = room.balls.find((b) => b.id === 0);
        if (cue) {
          cue.x = x;
          cue.y = y;
        }
        const otherSlot: 1 | 2 = playerSlot === 1 ? 2 : 1;
        sendWs(room.players[otherSlot]?.ws ?? null, {
          type: 'ball:placed',
          x,
          y,
        });
        return;
      }

      if (type === 'shot:submit') {
        const srvStatus = store.getServerStatus();
        if (!srvStatus.gameEnabled && !store.isOwnerUser(clientInfo.userId)) {
          sendWs(ws, {
            type: 'room:error',
            error: srvStatus.maintenanceMessage || 'Permainan sedang dinonaktifkan oleh Owner.',
          });
          return;
        }
        const shot = (msg.shot ?? {}) as ShotPayload;
        const check = validateShotAntiCheat(room, playerSlot, shot);
        if (check.ok === false) {
          if (clientInfo.userId) {
            store.flagAntiCheat(clientInfo.userId);
          }
          sendWs(ws, {
            type: 'anticheat:rejected',
            reason: check.reason,
          });
          return;
        }
        executeVerifiedShot(room, playerSlot, check.sanitized);
        return;
      }

      if (type === 'chat:send') {
        const rawText = typeof msg.text === 'string' ? msg.text.trim() : '';
        if (!rawText || rawText.length > 180) return;
        const player = room.players[playerSlot];
        if (!player) return;

        const chatMsg: ChatMessage = {
          id: `c_${crypto.randomUUID().slice(0, 8)}`,
          senderId: player.sessionId,
          senderName: player.displayName,
          text: rawText,
          kind: 'TEXT',
          createdAt: Date.now(),
        };
        room.chat.push(chatMsg);
        if (room.chat.length > 60) room.chat.shift();
        broadcastRoom(room, { type: 'chat:message', message: chatMsg });
        return;
      }

      if (type === 'room:rerack') {
        if (room.mode !== 'PRACTICE') return;
        room.balls = createInitialRack(room.gameType);
        room.currentPlayer = 1;
        room.player1Group = null;
        room.player2Group = null;
        room.isBreakShot = true;
        room.ballInHand = false;
        room.winner = null;
        room.winReason = null;
        room.verifiedShots = 0;
        room.status = 'PLAYING';
        room.lastShotAt = Date.now() - 1500;
        sendWs(ws, { type: 'room:state', yourSlot: 1, room: serializeRoom(room) });
        return;
      }

      if (type === 'room:practice-freeball') {
        if (room.mode !== 'PRACTICE' || room.status !== 'PLAYING') return;
        room.ballInHand = !room.ballInHand;
        sendWs(ws, { type: 'room:state', yourSlot: 1, room: serializeRoom(room) });
        return;
      }

      if (type === 'room:rematch') {
        if (room.status !== 'FINISHED') return;
        room.balls = createInitialRack(room.gameType);
        room.currentPlayer = 1;
        room.player1Group = null;
        room.player2Group = null;
        room.isBreakShot = true;
        room.ballInHand = false;
        room.winner = null;
        room.winReason = null;
        room.verifiedShots = 0;
        room.status = room.players[2] || room.mode === 'PRACTICE' ? 'PLAYING' : 'WAITING';
        room.lastShotAt = Date.now() - 1500;
        room.chat.push({
          id: `sys_${Date.now()}`,
          senderId: 'system',
          senderName: 'Wasit Klub',
          text: 'Pertandingan ulang dimulai!',
          kind: 'SYSTEM',
          createdAt: Date.now(),
        });
        if (room.players[1]?.ws) {
          sendWs(room.players[1].ws, { type: 'room:state', yourSlot: 1, room: serializeRoom(room) });
        }
        if (room.players[2]?.ws) {
          sendWs(room.players[2].ws, { type: 'room:state', yourSlot: 2, room: serializeRoom(room) });
        }
        return;
      }

      if (type === 'room:leave') {
        if (room.botTimer) {
          clearTimeout(room.botTimer);
          room.botTimer = null;
        }
        const leavingPlayer = room.players[playerSlot];
        if (leavingPlayer) {
          leavingPlayer.ws = null;
        }
        clientInfo.roomId = null;
        const otherSlot: 1 | 2 = playerSlot === 1 ? 2 : 1;
        const otherWs = room.players[otherSlot]?.ws;
        if (otherWs && leavingPlayer) {
          const leaveMsg: ChatMessage = {
            id: `sys_${Date.now()}`,
            senderId: 'system',
            senderName: 'Wasit Klub',
            text: `${leavingPlayer.displayName} keluar dari meja menuju Lobi.`,
            kind: 'SYSTEM',
            createdAt: Date.now(),
          };
          room.chat.push(leaveMsg);
          sendWs(otherWs, { type: 'chat:message', message: leaveMsg });
        } else if (room.mode !== 'FRIEND' || (!room.players[1]?.ws && !room.players[2]?.ws)) {
          rooms.delete(room.id);
        }
      }
    });

    ws.on('close', () => {
      const info = clientSockets.get(ws);
      if (info?.roomId) {
        const room = rooms.get(info.roomId);
        if (room) {
          if (room.players[1]?.ws === ws) room.players[1].ws = null;
          if (room.players[2]?.ws === ws) room.players[2].ws = null;
          if (room.mode === 'BOT' && room.botTimer) {
            clearTimeout(room.botTimer);
            room.botTimer = null;
          }
        }
      }
      clientSockets.delete(ws);
    });
  });

  // WebSocket heartbeat to keep mobile 4G/5G & Cloud Run connections alive
  const wsHeartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (aliveMap.get(ws) === false) {
        ws.terminate();
        continue;
      }
      aliveMap.set(ws, false);
      try {
        ws.ping();
      } catch {
        ws.terminate();
      }
    }
  }, 20000);
  wsHeartbeat.unref();

  // Periodic room cleanup (stale rooms > 2 hours)
  setInterval(() => {
    const cutoff = Date.now() - 1000 * 60 * 60 * 2;
    for (const [id, r] of rooms.entries()) {
      if (r.createdAt < cutoff && !r.players[1]?.ws && !r.players[2]?.ws) {
        if (r.botTimer) clearTimeout(r.botTimer);
        rooms.delete(id);
      }
    }
  }, 1000 * 60 * 10);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Royal 8-Ball Club server running on http://localhost:${PORT}`);
  });
}

startServer();
