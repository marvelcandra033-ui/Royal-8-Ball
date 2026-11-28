import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Car,
  Check,
  ChevronRight,
  Coins,
  Copy,
  Crown,
  Eye,
  Globe2,
  Link2,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Move,
  Music,
  Palette,
  Pause,
  Play,
  Power,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Unlock,
  User,
  UserPlus,
  Users,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { BilliardCanvas, type CameraPreset, type PendingShotAnimation } from './components/Billiard3DCanvas';
import { FriendRoomModal } from './components/FriendRoomModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { MatchChatDrawer } from './components/MatchChatDrawer';
import { OwnerControlModal } from './components/OwnerControlModal';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { ShopModal } from './components/ShopModal';
import { LANGUAGES, TRANSLATIONS, type LanguageCode } from './i18n/translations';
import {
  type BallGroup,
  type BallState,
  type GameType,
  HIT_FX_SKINS,
  type ShotPayload,
  type ShotPrediction,
  getBallColor,
  getCueSkin,
  getHitFxSkin,
  getLowestActiveBallId,
  getTableTheme,
} from './shared/billiard';
import type {
  ActiveModal,
  ChatMessage,
  LeaderboardSnapshot,
  MusicTrackId,
  PowerBarPosition,
  RoomSnapshot,
  ServerStatus,
  UserProfile,
  VisualSettings,
} from './types/game';
import { MUSIC_TRACKS, soundEngine } from './utils/audio';

const PREFS_STORAGE_KEY = 'r8bc_visual_prefs_v5';
const AUTH_TOKEN_STORAGE_KEY = 'r8bc_auth_token_v1';

const DEFAULT_PREFS: VisualSettings = {
  fxIntensity: 'medium',
  performanceMode: 'auto',
  screenShake: true,
  muted: false,
  tableThemeId: 'slate_ash_grey',
  language: 'id',
  arenaScene: 'garage',
  musicEnabled: true,
  musicTrackId: 'lounge_jazz',
  musicVolume: 0.42,
  powerBarPosition: 'right',
};

function loadInitialPrefs(): VisualSettings {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<VisualSettings>;
    const validTracks: MusicTrackId[] = ['lounge_jazz', 'garage_synth', 'lofi_focus', 'funk_club'];
    const validPowerPos: PowerBarPosition[] = ['left', 'right', 'top', 'bottom'];
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      language:
        parsed.language === 'id' || parsed.language === 'en' || parsed.language === 'ar' || parsed.language === 'hi'
          ? parsed.language
          : 'id',
      tableThemeId: typeof parsed.tableThemeId === 'string' ? parsed.tableThemeId : 'slate_ash_grey',
      arenaScene: parsed.arenaScene === 'lounge' ? 'lounge' : 'garage',
      musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : true,
      musicTrackId: validTracks.includes(parsed.musicTrackId as MusicTrackId)
        ? (parsed.musicTrackId as MusicTrackId)
        : 'lounge_jazz',
      musicVolume: typeof parsed.musicVolume === 'number' ? Math.max(0, Math.min(1, parsed.musicVolume)) : 0.42,
      powerBarPosition: validPowerPos.includes(parsed.powerBarPosition as PowerBarPosition)
        ? (parsed.powerBarPosition as PowerBarPosition)
        : 'right',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardSnapshot | null>(null);
  const [serverStatus, setServerStatus] = useState<ServerStatus>({
    gameEnabled: true,
    aimGuideLength: 'short',
    hasOwner: false,
    hasOwnerPasscode: false,
    hasOwner2fa: false,
    maintenanceMessage: '',
  });

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [shopInitialTab, setShopInitialTab] = useState<'cues' | 'fx' | 'tables' | 'settings'>('cues');
  const [leaderboardInitialTab, setLeaderboardInitialTab] = useState<'global' | 'tournament'>('global');
  const [inspectedTarget, setInspectedTarget] = useState<{
    id: string | null;
    fallbackBot?: { displayName: string; level: number; elo: number; cueId: string; fxId: string } | null;
  }>({ id: null, fallbackBot: null });

  const [visualSettings, setVisualSettings] = useState<VisualSettings>(loadInitialPrefs);
  const [guestFxId, setGuestFxId] = useState<string>('classic_chalk');
  const [selectedGameType, setSelectedGameType] = useState<GameType>('8BALL');
  const [lobbySoloMode, setLobbySoloMode] = useState<'BOT' | 'PRACTICE'>('BOT');

  // Match & WebSocket state
  const wsRef = useRef<WebSocket | null>(null);
  const authTokenRef = useRef<string | null>(null);
  authTokenRef.current = authToken;

  const [wsConnected, setWsConnected] = useState(false);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [yourSlot, setYourSlot] = useState<1 | 2>(1);
  const [pendingAnimation, setPendingAnimation] = useState<PendingShotAnimation | null>(null);
  const [isAnimatingShot, setIsAnimatingShot] = useState(false);
  const [remoteAim, setRemoteAim] = useState<{ angle: number; power: number } | null>(null);
  const [spin, setSpin] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [powerPreview, setPowerPreview] = useState(0);
  const [externalPower, setExternalPower] = useState(0);
  const [isExternalPulling, setIsExternalPulling] = useState(false);
  const [aimLocked, setAimLocked] = useState(false);
  const [jumpMode, setJumpMode] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('cue');
  const [shotCallout, setShotCallout] = useState<{ text: string; tone: 'gold' | 'emerald' | 'cyan' } | null>(null);
  const [isSpinControlActive, setIsSpinControlActive] = useState(false);
  const [showChatMobile, setShowChatMobile] = useState(false);
  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const isDraggingSpinPadRef = useRef(false);
  const powerSliderRef = useRef<HTMLDivElement | null>(null);
  const powerTrackDragRef = useRef<{ active: boolean; lastPct: number }>({ active: false, lastPct: 0 });
  const lastCursorRef = useRef<{ x: number; y: number } | null>(null);
  const rSpinSessionRef = useRef<{
    downAt: number;
    anchorX: number | null;
    anchorY: number | null;
    baseSpin: { x: number; y: number };
    moved: boolean;
    toggledStayOpen: boolean;
  } | null>(null);
  const [toast, setToast] = useState<{ kind: 'info' | 'warn'; text: string } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedPermanent, setCopiedPermanent] = useState(false);
  const animCounterRef = useRef(0);
  const pendingRoomJoinRef = useRef<string | null>(null);
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [ownerAssistEnabled, setOwnerAssistEnabled] = useState(false);
  const [ownerPrediction, setOwnerPrediction] = useState<ShotPrediction | null>(null);
  const [lastMatchSummary, setLastMatchSummary] = useState<{
    prevLevel: number;
    newLevel: number;
    xpEarned: number;
    coinsEarned: number;
  } | null>(null);
  const lastPredictAtRef = useRef(0);
  const predictSeqRef = useRef(0);
  const predictTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const langObj = LANGUAGES.find((l) => l.code === visualSettings.language) ?? LANGUAGES[0];
  const t = TRANSLATIONS[visualSettings.language];

  const triggerCallout = useCallback((text: string, tone: 'gold' | 'emerald' | 'cyan') => {
    setShotCallout({ text, tone });
    setTimeout(() => {
      setShotCallout((prev) => (prev?.text === text ? null : prev));
    }, 2200);
  }, []);

  const handlePowerPreviewChange = useCallback((val: number) => {
    setPowerPreview((prev) => (Math.abs(prev - val) < 0.015 && val !== 0 ? prev : val));
  }, []);

  // Persist non-sensitive UI preferences & keep music / audio engine synchronized
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(visualSettings));
    } catch {
      // ignore storage errors
    }
    soundEngine.setMuted(visualSettings.muted);
    soundEngine.setMusicConfig(
      visualSettings.musicEnabled,
      visualSettings.musicTrackId,
      visualSettings.musicVolume
    );
  }, [visualSettings]);

  // Unlock Web Audio context smoothly on first user interaction so music & SFX play immediately
  useEffect(() => {
    const onFirstGesture = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, []);

  const currentMusicTrack =
    MUSIC_TRACKS.find((tr) => tr.id === visualSettings.musicTrackId) ?? MUSIC_TRACKS[0];

  const cycleMusicTrack = useCallback((dir: 1 | -1) => {
    soundEngine.unlock();
    setVisualSettings((s) => {
      const idx = MUSIC_TRACKS.findIndex((tr) => tr.id === s.musicTrackId);
      const nextIdx = (idx + dir + MUSIC_TRACKS.length) % MUSIC_TRACKS.length;
      return {
        ...s,
        musicEnabled: true,
        musicTrackId: MUSIC_TRACKS[nextIdx].id,
      };
    });
  }, []);

  const toggleMusicPlay = useCallback(() => {
    soundEngine.unlock();
    setVisualSettings((s) => ({
      ...s,
      musicEnabled: !s.musicEnabled,
    }));
  }, []);

  const toggleArenaScene = useCallback(() => {
    setVisualSettings((s) => ({
      ...s,
      arenaScene: s.arenaScene === 'garage' ? 'lounge' : 'garage',
    }));
  }, []);

  const showToast = useCallback((text: string, kind: 'info' | 'warn' = 'info') => {
    setToast({ text, kind });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3800);
  }, []);

  // Load initial session, server status, & leaderboard, and inspect ?room= invite link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inviteRoom = params.get('room');
    if (inviteRoom) {
      pendingRoomJoinRef.current = inviteRoom.trim().toUpperCase();
    }

    fetch('/api/status')
      .then((r) => r.json())
      .then((data) => {
        if (typeof data?.gameEnabled === 'boolean') {
          setServerStatus(data);
        }
      })
      .catch(() => {});

    let savedToken: string | null = null;
    try {
      savedToken = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    } catch {
      savedToken = null;
    }

    fetch('/api/auth/me', {
      headers: savedToken ? { Authorization: `Bearer ${savedToken}` } : undefined,
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.user) {
          setUser(data.user);
          if (data.user.equippedTableId) {
            setVisualSettings((prev) => ({ ...prev, tableThemeId: data.user.equippedTableId }));
          }
          if (data.token) {
            setAuthToken(data.token);
            try {
              localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, data.token);
            } catch {
              // ignore storage errors
            }
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ type: 'auth:identify', token: data.token }));
            }
          }
        } else {
          try {
            localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});

    fetch('/api/leaderboard')
      .then((r) => r.json())
      .then((data) => setLeaderboard(data))
      .catch(() => {});
  }, []);

  // Persistent WebSocket connection with automatic reconnect
  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        if (authTokenRef.current) {
          ws.send(JSON.stringify({ type: 'auth:identify', token: authTokenRef.current }));
        }
        if (pendingRoomJoinRef.current) {
          const code = pendingRoomJoinRef.current;
          pendingRoomJoinRef.current = null;
          ws.send(JSON.stringify({ type: 'room:join', roomId: code }));
        }
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        const type = String(msg.type || '');

        if (type === 'leaderboard:update' && msg.data) {
          setLeaderboard(msg.data as LeaderboardSnapshot);
          return;
        }

        if (type === 'server:status' && msg.data) {
          setServerStatus(msg.data as ServerStatus);
          return;
        }

        if (type === 'room:state' && msg.room) {
          const nextRoom = msg.room as RoomSnapshot;
          setRoom(nextRoom);
          if (msg.yourSlot === 1 || msg.yourSlot === 2) {
            setYourSlot(msg.yourSlot);
          }
          setIsAnimatingShot(false);
          setPendingAnimation(null);
          setRemoteAim(null);
          setJumpMode(false);
          setAimLocked(false);
          setExternalPower(0);
          setIsExternalPulling(false);
          setPowerPreview(0);
          if (nextRoom.mode === 'FRIEND') {
            const url = new URL(window.location.href);
            url.searchParams.set('room', nextRoom.id);
            window.history.replaceState({}, '', url.toString());
          }
          return;
        }

        if (type === 'room:error' && typeof msg.error === 'string') {
          showToast(msg.error, 'warn');
          return;
        }

        if (type === 'anticheat:rejected' && typeof msg.reason === 'string') {
          showToast(msg.reason, 'warn');
          soundEngine.playFoul();
          return;
        }

        if (type === 'aim:update') {
          setRemoteAim({
            angle: Number(msg.angle || 0),
            power: Number(msg.power || 0),
          });
          return;
        }

        if (type === 'ball:placed') {
          const x = Number(msg.x);
          const y = Number(msg.y);
          setRoom((prev) => {
            if (!prev) return prev;
            const nextBalls = prev.balls.map((b) => (b.id === 0 ? { ...b, x, y } : b));
            return { ...prev, balls: nextBalls };
          });
          return;
        }

        if (type === 'shot:verified' && msg.room) {
          const nextRoom = msg.room as RoomSnapshot;
          const actorSlot = (msg.actorSlot === 2 ? 2 : 1) as 1 | 2;
          const cueId = String(msg.cueId || 'classic_maple');
          const fxId = String(msg.fxId || 'classic_chalk');
          const shot = msg.shot as ShotPayload;
          const initialBalls = Array.isArray(msg.ballsBefore) ? (msg.ballsBefore as BallState[]) : undefined;
          const outcome = msg.outcome as PendingShotAnimation['outcome'];

          animCounterRef.current += 1;
          setIsAnimatingShot(true);
          setRemoteAim(null);
          setPendingAnimation({
            key: animCounterRef.current,
            actorSlot,
            cueId,
            fxId,
            shot,
            initialBalls,
            finalBalls: nextRoom.balls,
            outcome,
          });
          setRoom(nextRoom);

          // Update logged-in user's profile if server returned updated stats
          const updatedProfiles = msg.updatedProfiles as Record<string, UserProfile | null> | undefined;
          if (updatedProfiles) {
            setUser((curr) => {
              if (!curr) return curr;
              const p1 = updatedProfiles['1'];
              const p2 = updatedProfiles['2'];
              const nextProfile = p1 && p1.id === curr.id ? p1 : p2 && p2.id === curr.id ? p2 : null;
              if (!nextProfile) return curr;

              const latestMatch = nextProfile.matchHistory[0];
              setLastMatchSummary({
                prevLevel: curr.level,
                newLevel: nextProfile.level,
                xpEarned: latestMatch?.xpEarned ?? 0,
                coinsEarned: latestMatch?.coinsEarned ?? 0,
              });
              if (nextProfile.level > curr.level) {
                showToast(`Selamat! Level naik ke Lv.${nextProfile.level}! (+150 Bonus Koin)`, 'info');
              }
              return nextProfile;
            });
          }

          if (outcome.foulReason) {
            showToast(outcome.foulReason, 'warn');
          }
          return;
        }

        if (type === 'chat:message' && msg.message) {
          const chatMsg = msg.message as ChatMessage;
          setRoom((prev) => {
            if (!prev) return prev;
            if (prev.chat.some((c) => c.id === chatMsg.id)) return prev;
            return { ...prev, chat: [...prev.chat, chatMsg] };
          });
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByUnmount) {
          reconnectTimer = setTimeout(connect, 1800);
        }
      };
    }

    connect();

    const handleWakeOrOnline = () => {
      if (document.visibilityState === 'hidden') return;
      const ws = wsRef.current;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        connect();
      }
    };
    document.addEventListener('visibilitychange', handleWakeOrOnline);
    window.addEventListener('online', handleWakeOrOnline);

    return () => {
      closedByUnmount = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      document.removeEventListener('visibilitychange', handleWakeOrOnline);
      window.removeEventListener('online', handleWakeOrOnline);
      wsRef.current?.close();
    };
  }, [showToast]);

  // Unlock Web Audio on first user touch/pointer gesture (required by iOS Safari)
  useEffect(() => {
    const unlockAudio = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
    window.addEventListener('touchstart', unlockAudio, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
  }, []);

  // Sync mute state
  useEffect(() => {
    soundEngine.setMuted(visualSettings.muted);
  }, [visualSettings.muted]);

  // Cycle Hit Visual Effects with Keyboard 'R' or quick button
  const cycleHitFx = useCallback(async () => {
    const poolIds = user
      ? user.ownedFxIds
      : HIT_FX_SKINS.filter((f) => f.exclusive !== 'TOURNAMENT').map((f) => f.id);
    if (poolIds.length === 0) return;

    const currentId = user ? user.equippedFxId : guestFxId;
    const idx = poolIds.indexOf(currentId);
    const nextId = poolIds[(idx + 1) % poolIds.length];
    const nextSkin = getHitFxSkin(nextId);

    if (user) {
      setUser((prev) => (prev ? { ...prev, equippedFxId: nextId } : prev));
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch('/api/shop/equip-fx', {
          method: 'POST',
          headers,
          body: JSON.stringify({ fxId: nextId }),
        });
        const data = await res.json();
        if (res.ok && data.user) setUser(data.user);
      } catch {
        // local state kept responsive
      }
    } else {
      setGuestFxId(nextId);
    }

    showToast(`${t.cycleFxHint}: ${nextSkin.name}`, 'info');
  }, [user, guestFxId, authToken, showToast, t.cycleFxHint]);

  // Track cursor position and drive R-key + cursor Ball Spin Control
  const spinRef = useRef(spin);
  spinRef.current = spin;

  useEffect(() => {
    const clampSpin = (nx: number, ny: number) => {
      const mag = Math.hypot(nx, ny);
      if (mag > 0.85) {
        return { x: (nx / mag) * 0.85, y: (ny / mag) * 0.85 };
      }
      return { x: nx, y: ny };
    };

    const onPointerMove = (e: PointerEvent) => {
      lastCursorRef.current = { x: e.clientX, y: e.clientY };
      const sess = rSpinSessionRef.current;
      if (!sess) return;

      if (sess.anchorX === null || sess.anchorY === null) {
        sess.anchorX = e.clientX;
        sess.anchorY = e.clientY;
        return;
      }

      const dxPx = e.clientX - sess.anchorX;
      const dyPx = e.clientY - sess.anchorY;
      if (Math.hypot(dxPx, dyPx) > 6) {
        sess.moved = true;
      }

      const nextX = sess.baseSpin.x + dxPx / 72;
      const nextY = sess.baseSpin.y - dyPx / 72;
      setSpin(clampSpin(nextX, nextY));
    };

    const onPointerDown = (e: PointerEvent) => {
      const sess = rSpinSessionRef.current;
      if (sess && sess.toggledStayOpen) {
        // Clicking anywhere on screen locks the spin and returns to table aiming
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-spin-pad="true"]')) return;
        rSpinSessionRef.current = null;
        setIsSpinControlActive(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.code === 'Escape' && rSpinSessionRef.current) {
        rSpinSessionRef.current = null;
        setIsSpinControlActive(false);
        return;
      }
      if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!room || room.status !== 'PLAYING' || isAnimatingShot) return;
        e.preventDefault();
        if (e.repeat) return;

        if (rSpinSessionRef.current?.toggledStayOpen) {
          rSpinSessionRef.current = null;
          setIsSpinControlActive(false);
          return;
        }

        rSpinSessionRef.current = {
          downAt: performance.now(),
          anchorX: lastCursorRef.current?.x ?? null,
          anchorY: lastCursorRef.current?.y ?? null,
          baseSpin: spinRef.current,
          moved: false,
          toggledStayOpen: false,
        };
        setIsSpinControlActive(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'KeyR') return;
      const sess = rSpinSessionRef.current;
      if (!sess) return;
      const heldMs = performance.now() - sess.downAt;
      if (heldMs >= 220 || sess.moved) {
        // User held R while dragging cursor -> lock spin on release
        rSpinSessionRef.current = null;
        setIsSpinControlActive(false);
      } else {
        // User tapped R quickly -> keep cursor spin mode active until click / second R / Esc
        sess.toggledStayOpen = true;
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [room, isAnimatingShot]);

  const sendWs = useCallback((payload: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const handleAuthSuccess = (loggedUser: UserProfile, token: string) => {
    setUser(loggedUser);
    setAuthToken(token);
    try {
      localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } catch {
      // ignore
    }
    if (loggedUser.equippedTableId) {
      setVisualSettings((prev) => ({ ...prev, tableThemeId: loggedUser.equippedTableId }));
    }
    sendWs({ type: 'auth:identify', token });
    showToast(`Selamat datang, ${loggedUser.displayName}!`, 'info');
  };

  const handleLogout = async () => {
    try {
      localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    } catch {
      // ignore
    }
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
    }).catch(() => {});
    setUser(null);
    setAuthToken(null);
    sendWs({ type: 'auth:identify', token: null });
  };

  const isLockedForMaintenance = !serverStatus.gameEnabled && !user?.isOwner;

  const startMatch = (mode: 'BOT' | 'FRIEND' | 'TOURNAMENT' | 'PRACTICE', gameTypeOverride?: GameType) => {
    if (isLockedForMaintenance) {
      showToast(serverStatus.maintenanceMessage || t.maintenanceTitle, 'warn');
      return;
    }
    if (!wsConnected) {
      showToast('Menghubungkan ke server pertandingan...', 'warn');
      return;
    }
    setLastMatchSummary(null);
    setJumpMode(false);
    setCameraPreset('cue');
    sendWs({ type: 'room:create', mode, gameType: gameTypeOverride ?? selectedGameType });
  };

  const joinFriendRoom = (code: string) => {
    if (isLockedForMaintenance) {
      showToast(serverStatus.maintenanceMessage || t.maintenanceTitle, 'warn');
      return;
    }
    if (!wsConnected) {
      pendingRoomJoinRef.current = code;
      showToast('Menghubungkan ke server pertandingan...', 'warn');
      return;
    }
    setJumpMode(false);
    setCameraPreset('cue');
    sendWs({ type: 'room:join', roomId: code });
  };

  const leaveMatch = () => {
    sendWs({ type: 'room:leave' });
    setRoom(null);
    setPendingAnimation(null);
    setIsAnimatingShot(false);
    setIsSpinControlActive(false);
    setShowQuickMenu(false);
    setJumpMode(false);
    rSpinSessionRef.current = null;
    setOwnerPrediction(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  };

  const copyTextWithFallback = useCallback((text: string): Promise<boolean> => {
    if (navigator.clipboard?.writeText) {
      return navigator.clipboard.writeText(text).then(
        () => true,
        () => false
      );
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return Promise.resolve(ok);
    } catch {
      return Promise.resolve(false);
    }
  }, []);

  const copyRoomInvite = () => {
    if (!room) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${room.id}`;
    void copyTextWithFallback(shareUrl).then((ok) => {
      if (ok) {
        setCopiedInvite(true);
        showToast('Tautan undangan disalin! Kirim ke teman untuk bermain.', 'info');
        setTimeout(() => setCopiedInvite(false), 2000);
      } else {
        showToast(`Kode Ruang: ${room.id}`, 'info');
      }
    });
  };

  const copyPermanentAppUrl = () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}`;
    void copyTextWithFallback(shareUrl).then((ok) => {
      if (ok) {
        setCopiedPermanent(true);
        showToast('Link permanen Royal 8-Ball Club disalin!', 'info');
        setTimeout(() => setCopiedPermanent(false), 2000);
      } else {
        showToast(shareUrl, 'info');
      }
    });
  };

  const openInspectPlayer = (targetId: string | null, fallbackBot?: { displayName: string; level: number; elo: number; cueId: string; fxId: string } | null) => {
    setInspectedTarget({ id: targetId, fallbackBot });
    setActiveModal('INSPECT_PLAYER');
  };

  // Arcade 7-slot recessed ball rack helper (matches Classic 8-Ball Pool HUD)
  const renderBallSlots = (balls: BallState[], group: BallGroup | null) => {
    const ids = group === 'SOLIDS' ? [1, 2, 3, 4, 5, 6, 7] : group === 'STRIPES' ? [9, 10, 11, 12, 13, 14, 15] : [];
    const remaining = ids.filter((id) => !balls.find((b) => b.id === id)?.pocketed);
    const eightRemaining = group !== null && remaining.length === 0 && !balls.find((b) => b.id === 8)?.pocketed;

    const slots: (number | null)[] = Array.from({ length: 7 }, (_, idx) => {
      if (eightRemaining) return idx === 0 ? 8 : null;
      return remaining[idx] ?? null;
    });

    return (
      <div className="inline-flex items-center gap-0.5 sm:gap-1 rounded-full bg-[#090D16] border border-white/10 px-1.5 py-0.5 shadow-inner">
        {slots.map((id, idx) => {
          if (id === null) {
            return (
              <span
                key={`empty_${idx}`}
                className="h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-full bg-[#131A29] border border-black/80 shadow-inner inline-block"
              />
            );
          }
          const { base, stripe } = getBallColor(id);
          return (
            <span
              key={id}
              title={`Bola ${id}`}
              className="h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-full inline-flex items-center justify-center text-[7px] sm:text-[8px] font-extrabold text-slate-950 border border-white/35 shadow-xs"
              style={{
                background:
                  id === 8
                    ? 'radial-gradient(circle at 35% 30%, #374151, #030712)'
                    : stripe
                      ? `linear-gradient(180deg, #f8fafc 22%, ${base} 22%, ${base} 78%, #f8fafc 78%)`
                      : `radial-gradient(circle at 35% 30%, #ffffff55, ${base})`,
                color: id === 8 ? '#ffffff' : '#0f172a',
              }}
            >
              {id}
            </span>
          );
        })}
      </div>
    );
  };

  const renderStarBadge = (level: number, variant: 'green' | 'red') => {
    const fill = variant === 'green' ? '#5DD329' : '#E11D48';
    const stroke = variant === 'green' ? '#BEF264' : '#FDA4AF';
    return (
      <div className="relative h-7 w-7 sm:h-8 sm:w-8 flex items-center justify-center shrink-0 select-none">
        <svg viewBox="0 0 32 32" className="h-full w-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]">
          <polygon
            points="16,2 20.2,10.5 29.6,11.9 22.8,18.5 24.4,27.9 16,23.5 7.6,27.9 9.2,18.5 2.4,11.9 11.8,10.5"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
        <span className="relative z-10 font-display text-[10px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          {level}
        </span>
      </div>
    );
  };

  const myGroup = useMemo(() => {
    if (!room) return null;
    return yourSlot === 1 ? room.player1Group : room.player2Group;
  }, [room, yourSlot]);

  const oppSlot: 1 | 2 = yourSlot === 1 ? 2 : 1;
  const isMyTurn = room ? room.status === 'PLAYING' && room.currentPlayer === yourSlot && !isAnimatingShot : false;

  const activeCueId = user?.equippedCueId ?? room?.players[yourSlot]?.cueId ?? 'classic_maple';
  const activeFxId = user?.equippedFxId ?? guestFxId;
  const activeCue = getCueSkin(activeCueId);
  const activeFx = getHitFxSkin(activeFxId);
  const activeTable = getTableTheme(visualSettings.tableThemeId);

  const displayedPower = isExternalPulling ? externalPower : powerPreview;

  const renderPowerCapsule = (orientation: 'vertical' | 'horizontal') => {
    const isHorizontal = orientation === 'horizontal';
    const computePct = (clientX: number, clientY: number, rect: DOMRect, minClamp: number) => {
      const raw = isHorizontal
        ? (clientX - rect.left) / Math.max(1, rect.width)
        : (clientY - rect.top) / Math.max(1, rect.height);
      return Math.max(minClamp, Math.min(1, raw));
    };

    return (
      <div
        className={`rounded-xl border-2 border-[#B6914F] bg-[#140F0C] shadow-[0_6px_18px_rgba(0,0,0,0.85)] flex items-center gap-2 ${
          isHorizontal ? 'flex-row px-2.5 py-1.5' : 'flex-col px-1.5 sm:px-2 py-2.5'
        }`}
      >
        <span className="font-arcade-custom text-[10px] sm:text-[11px] font-bold tracking-wider text-[#F6E2B3] shrink-0">
          POWER
        </span>

        <div
          ref={powerSliderRef}
          role="slider"
          aria-label="Power Shot Slider"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(displayedPower * 100)}
          aria-orientation={orientation}
          tabIndex={0}
          onPointerDown={(e) => {
            if (!isMyTurn) return;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = computePct(e.clientX, e.clientY, rect, 0.05);
            powerTrackDragRef.current = { active: true, lastPct: pct };
            setIsExternalPulling(true);
            setExternalPower(pct);
          }}
          onPointerMove={(e) => {
            if (!powerTrackDragRef.current.active || !isMyTurn) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = computePct(e.clientX, e.clientY, rect, 0);
            powerTrackDragRef.current.lastPct = pct;
            setExternalPower(pct);
          }}
          onPointerUp={(e) => {
            if (!powerTrackDragRef.current.active) return;
            powerTrackDragRef.current.active = false;
            setIsExternalPulling(false);
            if (powerTrackDragRef.current.lastPct < 0.045) {
              setExternalPower(0);
              setPowerPreview(0);
            }
            try {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            } catch {
              // ignore
            }
          }}
          onPointerCancel={() => {
            powerTrackDragRef.current.active = false;
            powerTrackDragRef.current.lastPct = 0;
            setIsExternalPulling(false);
            setExternalPower(0);
          }}
          className={`relative rounded-xl border border-white/15 bg-[#090705] overflow-hidden touch-none flex items-center justify-center ${
            isHorizontal
              ? `w-44 sm:w-72 md:w-84 h-7 sm:h-8 ${isMyTurn ? 'cursor-ew-resize' : 'opacity-45 cursor-not-allowed'}`
              : `h-48 sm:h-64 w-8 sm:w-10 ${isMyTurn ? 'cursor-ns-resize' : 'opacity-45 cursor-not-allowed'}`
          }`}
        >
          {/* Power scale tick marks */}
          {isHorizontal ? (
            <div className="pointer-events-none absolute inset-x-2 bottom-1 flex justify-between">
              {Array.from({ length: 9 }).map((_, idx) => (
                <span key={idx} className="h-1.5 w-px bg-white/30 block" />
              ))}
            </div>
          ) : (
            <div className="pointer-events-none absolute inset-y-2 right-1 flex flex-col justify-between">
              {Array.from({ length: 9 }).map((_, idx) => (
                <span key={idx} className="w-1.5 h-px bg-white/30 block" />
              ))}
            </div>
          )}

          {/* Power Fill Meter */}
          <div
            className={`pointer-events-none absolute transition-all duration-75 opacity-35 ${
              isHorizontal ? 'inset-y-0 left-0' : 'inset-x-0 top-0'
            }`}
            style={{
              ...(isHorizontal
                ? { width: `${Math.round(displayedPower * 100)}%` }
                : { height: `${Math.round(displayedPower * 100)}%` }),
              background: isHorizontal
                ? 'linear-gradient(90deg, #4ADE80 0%, #FACC15 55%, #EF4444 100%)'
                : 'linear-gradient(180deg, #4ADE80 0%, #FACC15 55%, #EF4444 100%)',
            }}
          />

          {/* 3D-styled Cue Graphic inside the Power Capsule */}
          {isHorizontal ? (
            <div
              className="pointer-events-none relative h-2.5 sm:h-3 rounded-full shadow-lg transition-transform duration-75"
              style={{
                width: '86%',
                transform: `translateX(${Math.round(-36 + displayedPower * 52)}%)`,
                background: `linear-gradient(90deg, ${activeCue.colors.inlay} 0%, ${activeCue.colors.butt} 18%, ${activeCue.colors.wrap} 42%, ${activeCue.colors.shaft} 42%, ${activeCue.colors.shaft} 91%, ${activeCue.colors.ferrule} 91%, ${activeCue.colors.ferrule} 96%, ${activeCue.colors.tip} 96%, ${activeCue.colors.tip} 100%)`,
              }}
            />
          ) : (
            <div
              className="pointer-events-none relative w-2.5 sm:w-3 rounded-full shadow-lg transition-transform duration-75"
              style={{
                height: '86%',
                transform: `translateY(${Math.round(6 + displayedPower * 52)}%)`,
                background: `linear-gradient(180deg, ${activeCue.colors.tip} 0%, ${activeCue.colors.tip} 4%, ${activeCue.colors.ferrule} 4%, ${activeCue.colors.ferrule} 9%, ${activeCue.colors.shaft} 9%, ${activeCue.colors.shaft} 58%, ${activeCue.colors.wrap} 58%, ${activeCue.colors.butt} 82%, ${activeCue.colors.inlay} 100%)`,
              }}
            />
          )}
        </div>

        <span className="font-mono-nums text-[11px] font-bold text-[#FACC15] min-w-[34px] text-center shrink-0">
          {Math.round(displayedPower * 100)}%
        </span>
      </div>
    );
  };

  useEffect(() => {
    if (!ownerAssistEnabled || !ownerToken || !room || isAnimatingShot || room.status !== 'PLAYING') {
      setOwnerPrediction(null);
      if (predictTimerRef.current) {
        clearTimeout(predictTimerRef.current);
        predictTimerRef.current = null;
      }
    }
  }, [ownerAssistEnabled, ownerToken, room, isAnimatingShot]);

  useEffect(() => {
    return () => {
      if (predictTimerRef.current) clearTimeout(predictTimerRef.current);
    };
  }, []);

  const executeOwnerPredictionFetch = useCallback(
    async (angle: number, power: number, cueBallPos?: { x: number; y: number }) => {
      if (!ownerAssistEnabled || !ownerToken || !room || isAnimatingShot) return;
      const seq = ++predictSeqRef.current;
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          'x-owner-token': ownerToken,
        };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch('/api/owner/predict-shot', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            balls: room.balls,
            shot: {
              angle,
              power,
              spinX: spin.x,
              spinY: spin.y,
              cueBallPos,
            },
            cueId: activeCueId,
          }),
        });
        if (res.status === 403) {
          setOwnerToken(null);
          setOwnerAssistEnabled(false);
          setOwnerPrediction(null);
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (seq === predictSeqRef.current && data?.prediction) {
          setOwnerPrediction(data.prediction as ShotPrediction);
        }
      } catch {
        // ignore transient network errors during live aiming
      }
    },
    [ownerAssistEnabled, ownerToken, room, isAnimatingShot, authToken, spin.x, spin.y, activeCueId]
  );

  const requestOwnerPrediction = useCallback(
    (angle: number, power: number, cueBallPos?: { x: number; y: number }) => {
      if (!ownerAssistEnabled || !ownerToken || !room || isAnimatingShot) return;
      const now = performance.now();
      const elapsed = now - lastPredictAtRef.current;
      if (predictTimerRef.current) {
        clearTimeout(predictTimerRef.current);
        predictTimerRef.current = null;
      }
      if (elapsed >= 70) {
        lastPredictAtRef.current = now;
        void executeOwnerPredictionFetch(angle, power, cueBallPos);
      } else {
        predictTimerRef.current = setTimeout(() => {
          lastPredictAtRef.current = performance.now();
          void executeOwnerPredictionFetch(angle, power, cueBallPos);
        }, Math.max(15, 70 - elapsed));
      }
    },
    [ownerAssistEnabled, ownerToken, room, isAnimatingShot, executeOwnerPredictionFetch]
  );

  return (
    <div dir={langObj.dir} className="min-h-[100dvh] w-full bg-[#0B101B] text-[#F2EDE6] flex flex-col overflow-x-hidden">
      {/* Global Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] rounded-xl border px-4 py-2.5 text-xs font-medium shadow-xl transition-all ${
            toast.kind === 'warn'
              ? 'border-[#D8B878]/40 bg-[#231D14] text-[#F4DDA8]'
              : 'border-[#5C9E7E]/40 bg-[#14201A] text-[#CBEAD9]'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.kind === 'warn' ? (
              <ShieldAlert className="h-4 w-4 text-[#D8B878] shrink-0" />
            ) : (
              <Check className="h-4 w-4 text-[#7BC09D] shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* ==================== LUXURY BILLIARD CLUB LOBBY (Matches Menu_Klub_Biliar_Mewah_0f1641c0.png) ==================== */}
      {!room ? (
        <div className="relative min-h-[100dvh] w-full flex flex-col justify-between overflow-hidden bg-[#090B09]">
          {/* Luxury Club Background */}
          <img
            src="/assets/aistudio/Menu_Klub_Biliar_Mewah_0f1641c0.png"
            alt="Klub Biliar Mewah"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-center scale-[1.01]"
          />
          {/* Rich Contrast Scrims (completely masks baked-in top bar badges including 12,500 coins, 50 diamond & gear while keeping lamps & parlor sofa visible) */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse 84% 58% at 50% 48%, rgba(8,10,9,0.92) 0%, rgba(10,12,11,0.72) 60%, rgba(8,9,8,0.42) 100%)',
            }}
          />
          <div
            className="absolute inset-x-0 top-0 h-32 sm:h-36 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, #080908 0%, #080908 42%, rgba(8,9,8,0.94) 68%, rgba(8,9,8,0) 100%)',
            }}
          />
          <div
            className="absolute top-0 right-0 w-[70%] sm:w-[52%] h-36 sm:h-40 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse 95% 85% at 88% 12%, #080908 55%, rgba(8,9,8,0.88) 78%, rgba(8,9,8,0) 100%)',
            }}
          />
          <div
            className="absolute top-0 left-0 w-[55%] sm:w-[40%] h-32 sm:h-36 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse 95% 85% at 12% 12%, #080908 52%, rgba(8,9,8,0.88) 76%, rgba(8,9,8,0) 100%)',
            }}
          />
          <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#080908] via-[#080908]/88 to-transparent pointer-events-none" />

          {/* TOP LUXURY CLUB HEADER BAR */}
          <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-8 lg:px-12 pt-4 pb-2">
            {/* TOP-LEFT: Circular Bronze/Gold Player Avatar + Name + Level Bar */}
            <button
              type="button"
              onClick={() => setActiveModal(user ? 'PROFILE' : 'AUTH')}
              className="flex items-center gap-3 rounded-xl border border-[#C8A45D]/40 bg-[#101311]/90 px-3 py-2 hover:border-[#FACC15] transition-colors text-left"
            >
              <div className="relative h-10 w-10 sm:h-11 sm:w-11 rounded-full border-2 border-[#C8A45D] bg-gradient-to-b from-[#2E2A22] to-[#13110D] flex items-center justify-center shrink-0">
                <User className="h-5 w-5 text-[#E5C98B]" />
              </div>
              <div className="min-w-0">
                <div className="font-sans text-sm font-bold text-[#F5EFE6] leading-tight truncate max-w-[140px]">
                  {user ? user.displayName : 'Player001 (Tamu)'}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="font-mono-nums text-[11px] font-bold text-[#D8B878]">
                    Lv. {user?.level ?? 1}
                  </span>
                  <div className="h-1.5 w-20 rounded-full bg-black/70 border border-[#C8A45D]/35 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#C8A45D] to-[#FACC15]"
                      style={{
                        width: user
                          ? `${Math.min(100, Math.max(12, Math.round((user.currentLevelXp / Math.max(1, user.nextLevelXp)) * 100)))}%`
                          : '18%',
                      }}
                    />
                  </div>
                </div>
              </div>
            </button>

            {/* TOP-RIGHT: Coins + ELO + Arena Switch + Language + Owner + Settings */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              {/* Coins Box */}
              <button
                type="button"
                onClick={() => {
                  setShopInitialTab('cues');
                  setActiveModal('SHOP');
                }}
                className="flex items-center gap-2 rounded-full border border-[#C8A45D]/55 bg-[#101311]/92 px-3 py-1.5 text-xs font-bold text-[#F6E2B3] hover:border-[#FACC15] transition-colors whitespace-nowrap"
              >
                <span className="h-5 w-5 rounded-full bg-gradient-to-b from-[#FACC15] to-[#B45309] text-[#111216] font-extrabold text-[10px] flex items-center justify-center shadow">
                  8
                </span>
                <span className="font-mono-nums">{(user?.coins ?? 1000).toLocaleString()}</span>
                <span className="text-[#D8B878] font-bold">+</span>
              </button>

              {/* ELO / Rank Box */}
              <button
                type="button"
                onClick={() => {
                  setLeaderboardInitialTab('global');
                  setActiveModal('LEADERBOARD');
                }}
                className="hidden sm:flex items-center gap-1.5 rounded-full border border-[#C8A45D]/45 bg-[#101311]/92 px-3 py-1.5 text-xs font-bold text-[#93C5FD] hover:border-[#FACC15] transition-colors whitespace-nowrap"
              >
                <Trophy className="h-3.5 w-3.5 text-[#38BDF8]" />
                <span className="font-mono-nums">{user?.elo ?? 1200} ELO</span>
              </button>

              {/* Arena Switcher (Car Garage vs Luxury Lounge) */}
              <button
                type="button"
                onClick={toggleArenaScene}
                title="Ganti Lokasi Arena 3D (Garasi Mobil / Klub Mewah)"
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  visualSettings.arenaScene === 'garage'
                    ? 'border-[#38BDF8]/65 bg-[#0F1E2E]/92 text-[#BAE6FD] hover:border-[#38BDF8]'
                    : 'border-[#C8A45D]/50 bg-[#101311]/92 text-[#E5C98B] hover:border-[#FACC15]'
                }`}
              >
                <Car className="h-3.5 w-3.5" />
                <span>{visualSettings.arenaScene === 'garage' ? 'Arena: Garasi Mobil' : 'Arena: Klub Mewah'}</span>
              </button>

              {/* 4-Language Switcher */}
              <div className="flex items-center gap-1 rounded-full border border-[#C8A45D]/40 bg-[#101311]/92 px-2.5 py-1.5 text-xs">
                <Globe2 className="h-3.5 w-3.5 text-[#D8B878] shrink-0" />
                <select
                  aria-label="Language"
                  value={visualSettings.language}
                  onChange={(e) => setVisualSettings((s) => ({ ...s, language: e.target.value as LanguageCode }))}
                  className="bg-transparent text-xs font-medium text-[#F2EDE6] focus:outline-none cursor-pointer"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code} className="bg-[#141715] text-[#F2EDE6]">
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Owner Button */}
              <button
                type="button"
                onClick={() => setActiveModal('OWNER')}
                title={t.ownerTitle}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  serverStatus.gameEnabled
                    ? 'border-[#C8A45D]/45 bg-[#101311]/92 text-[#D8B878] hover:border-[#FACC15]'
                    : 'border-rose-400/50 bg-rose-950/60 text-rose-200'
                }`}
              >
                <Crown className="h-3.5 w-3.5" />
                <span>Owner</span>
              </button>

              {/* Audio Mute & Settings Gear */}
              <button
                type="button"
                onClick={() => setVisualSettings((s) => ({ ...s, muted: !s.muted }))}
                aria-label={visualSettings.muted ? 'Aktifkan suara' : 'Bisukan suara'}
                className="rounded-full border border-[#C8A45D]/40 bg-[#101311]/92 p-2 text-[#E5C98B] hover:border-[#FACC15] transition-colors"
              >
                {visualSettings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShopInitialTab('settings');
                  setActiveModal('SHOP');
                }}
                aria-label={t.navSettings}
                className="rounded-full border border-[#C8A45D]/45 bg-[#101311]/92 p-2 text-[#E5C98B] hover:border-[#FACC15] transition-colors"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* CENTER HERO TITLE + 4 ORNATE LUXURY MODE CARDS */}
          <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-8 lg:px-12 py-4">
            <div className="w-full max-w-5xl flex flex-col items-center">
              {isLockedForMaintenance && (
                <div className="mb-4 w-full max-w-xl rounded-xl border border-rose-400/40 bg-rose-950/80 px-5 py-3 text-center">
                  <div className="flex items-center justify-center gap-2 text-xs font-bold text-rose-200">
                    <Power className="h-4 w-4 text-rose-400" />
                    <span>{t.maintenanceTitle}</span>
                  </div>
                  <p className="mt-1 text-xs text-rose-100/85">
                    {serverStatus.maintenanceMessage || t.maintenanceDefault}
                  </p>
                </div>
              )}

              {/* Crown Emblem + Ornamental Gold Title */}
              <div className="flex flex-col items-center text-center mb-5 sm:mb-6">
                <div className="flex items-center gap-3 mb-1">
                  <span className="h-px w-14 sm:w-24 bg-gradient-to-r from-transparent to-[#D8B878]" />
                  <Crown className="h-7 w-7 text-[#E5C27A] drop-shadow-[0_2px_8px_rgba(216,184,120,0.45)]" />
                  <span className="h-px w-14 sm:w-24 bg-gradient-to-l from-transparent to-[#D8B878]" />
                </div>
                <h1 className="font-arcade-custom text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[0.06em] text-transparent bg-clip-text bg-gradient-to-b from-[#FFF6DC] via-[#E5C27A] to-[#B08338] leading-none">
                  BILLIARD CLUB
                </h1>
                <div className="mt-1.5 flex items-center gap-3 text-[11px] sm:text-xs font-semibold tracking-[0.22em] text-[#D8B878] uppercase">
                  <span className="h-px w-8 bg-[#C8A45D]/70" />
                  <span>ROYAL 8 & 9-BALL · BY: MARVEL KEANU CANDRA</span>
                  <span className="h-px w-8 bg-[#C8A45D]/70" />
                </div>
              </div>

              {/* 4 LUXURY GOLD-RIMMED MODE CARDS */}
              <div className="grid w-full grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
                {/* Card 1: CLASSIC (8 Ball) */}
                <button
                  type="button"
                  disabled={isLockedForMaintenance}
                  onClick={() => {
                    setSelectedGameType('8BALL');
                    startMatch(lobbySoloMode, '8BALL');
                  }}
                  className={`group relative flex flex-col items-center justify-between rounded-xl border-2 p-4 sm:p-5 text-center transition-all duration-150 bg-[#101411]/95 hover:-translate-y-0.5 disabled:opacity-50 ${
                    selectedGameType === '8BALL'
                      ? 'border-[#FACC15] shadow-[0_0_24px_rgba(250,204,21,0.22)]'
                      : 'border-[#B6914F]/65 hover:border-[#E5C27A]'
                  }`}
                >
                  <div className="h-24 sm:h-28 flex items-center justify-center">
                    <svg viewBox="0 0 100 100" className="h-20 w-20 sm:h-24 sm:w-24 drop-shadow-[0_10px_14px_rgba(0,0,0,0.85)]" aria-hidden="true">
                      <defs>
                        <radialGradient id="menuBall8" cx="35%" cy="28%" r="68%">
                          <stop offset="0%" stopColor="#4B5563" />
                          <stop offset="38%" stopColor="#111827" />
                          <stop offset="100%" stopColor="#030712" />
                        </radialGradient>
                      </defs>
                      <ellipse cx="50" cy="88" rx="30" ry="6" fill="rgba(0,0,0,0.65)" />
                      <circle cx="50" cy="48" r="36" fill="url(#menuBall8)" stroke="#374151" strokeWidth="1" />
                      <ellipse cx="38" cy="30" rx="10" ry="6" fill="rgba(255,255,255,0.25)" transform="rotate(-25 38 30)" />
                      <circle cx="58" cy="44" r="14.5" fill="#F8FAFC" />
                      <text x="58" y="49.5" textAnchor="middle" fontSize="18" fontWeight="800" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif">8</text>
                    </svg>
                  </div>
                  <div className="mt-2 space-y-1">
                    <div className="font-display text-lg sm:text-xl font-bold tracking-wider text-[#F3E1B6] group-hover:text-[#FACC15] transition-colors">
                      CLASSIC
                    </div>
                    <div className="text-[11px] sm:text-xs text-[#A8A29E]">
                      Play 8 Ball · {lobbySoloMode === 'PRACTICE' ? 'Latihan' : 'Solo AI'}
                    </div>
                  </div>
                </button>

                {/* Card 2: 9 BALL */}
                <button
                  type="button"
                  disabled={isLockedForMaintenance}
                  onClick={() => {
                    setSelectedGameType('9BALL');
                    startMatch(lobbySoloMode, '9BALL');
                  }}
                  className={`group relative flex flex-col items-center justify-between rounded-xl border-2 p-4 sm:p-5 text-center transition-all duration-150 bg-[#101411]/95 hover:-translate-y-0.5 disabled:opacity-50 ${
                    selectedGameType === '9BALL'
                      ? 'border-[#FACC15] shadow-[0_0_24px_rgba(250,204,21,0.22)]'
                      : 'border-[#B6914F]/65 hover:border-[#E5C27A]'
                  }`}
                >
                  <div className="h-24 sm:h-28 flex items-center justify-center">
                    <svg viewBox="0 0 120 100" className="h-20 w-24 sm:h-24 sm:w-28 drop-shadow-[0_10px_14px_rgba(0,0,0,0.85)]" aria-hidden="true">
                      <ellipse cx="60" cy="88" rx="42" ry="6" fill="rgba(0,0,0,0.65)" />
                      <circle cx="32" cy="54" r="16" fill="#DC2626" />
                      <circle cx="88" cy="54" r="16" fill="#15803D" />
                      <circle cx="44" cy="40" r="17" fill="#1D4ED8" />
                      <circle cx="76" cy="40" r="17" fill="#7E22CE" />
                      <circle cx="60" cy="50" r="26" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1" />
                      <path d="M35,41 Q60,36 85,41 L85,59 Q60,64 35,59 Z" fill="#EAB308" />
                      <circle cx="60" cy="50" r="11" fill="#F8FAFC" />
                      <text x="60" y="54.5" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif">9</text>
                    </svg>
                  </div>
                  <div className="mt-2 space-y-1">
                    <div className="font-display text-lg sm:text-xl font-bold tracking-wider text-[#F3E1B6] group-hover:text-[#FACC15] transition-colors">
                      9 BALL
                    </div>
                    <div className="text-[11px] sm:text-xs text-[#A8A29E]">
                      Sink the 9 ball · Pro Guide
                    </div>
                  </div>
                </button>

                {/* Card 3: TOURNAMENT */}
                <button
                  type="button"
                  disabled={isLockedForMaintenance}
                  onClick={() => {
                    setLeaderboardInitialTab('tournament');
                    setActiveModal('LEADERBOARD');
                  }}
                  className="group relative flex flex-col items-center justify-between rounded-xl border-2 border-[#B6914F]/65 hover:border-[#FACC15] p-4 sm:p-5 text-center transition-all duration-150 bg-[#101411]/95 hover:-translate-y-0.5 disabled:opacity-50"
                >
                  <div className="h-24 sm:h-28 flex items-center justify-center">
                    <svg viewBox="0 0 100 100" className="h-20 w-20 sm:h-24 sm:w-24 drop-shadow-[0_10px_14px_rgba(0,0,0,0.85)]" aria-hidden="true">
                      <defs>
                        <linearGradient id="goldCupGrad" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#FEF08A" />
                          <stop offset="50%" stopColor="#D8B878" />
                          <stop offset="100%" stopColor="#854D0E" />
                        </linearGradient>
                      </defs>
                      <ellipse cx="50" cy="88" rx="26" ry="5" fill="rgba(0,0,0,0.65)" />
                      <path d="M32,26 H68 L63,53 Q50,65 37,53 Z" fill="url(#goldCupGrad)" />
                      <path d="M32,30 Q18,32 22,47 Q26,53 36,48" fill="none" stroke="#D8B878" strokeWidth="3.5" />
                      <path d="M68,30 Q82,32 78,47 Q74,53 64,48" fill="none" stroke="#D8B878" strokeWidth="3.5" />
                      <rect x="46" y="59" width="8" height="16" fill="url(#goldCupGrad)" />
                      <rect x="34" y="75" width="32" height="8" rx="2" fill="url(#goldCupGrad)" />
                    </svg>
                  </div>
                  <div className="mt-2 space-y-1">
                    <div className="font-display text-lg sm:text-xl font-bold tracking-wider text-[#F3E1B6] group-hover:text-[#FACC15] transition-colors">
                      TOURNAMENT
                    </div>
                    <div className="text-[11px] sm:text-xs text-[#A8A29E]">
                      Compete for the champion
                    </div>
                  </div>
                </button>

                {/* Card 4: 1 VS 1 (Challenge your friend) */}
                <button
                  type="button"
                  disabled={isLockedForMaintenance}
                  onClick={() => setActiveModal('FRIEND_ROOM')}
                  className="group relative flex flex-col items-center justify-between rounded-xl border-2 border-[#B6914F]/65 hover:border-[#FACC15] p-4 sm:p-5 text-center transition-all duration-150 bg-[#101411]/95 hover:-translate-y-0.5 disabled:opacity-50"
                >
                  <div className="h-24 sm:h-28 flex items-center justify-center">
                    <svg viewBox="0 0 100 100" className="h-20 w-20 sm:h-24 sm:w-24 drop-shadow-[0_10px_14px_rgba(0,0,0,0.85)]" aria-hidden="true">
                      <g transform="rotate(42 50 50)">
                        <rect x="47.5" y="10" width="5" height="44" rx="1.5" fill="#E7C893" />
                        <rect x="47" y="54" width="6" height="36" rx="1.5" fill="#3B2314" />
                        <rect x="47.5" y="7" width="5" height="4" fill="#F8FAFC" />
                      </g>
                      <g transform="rotate(-42 50 50)">
                        <rect x="47.5" y="10" width="5" height="44" rx="1.5" fill="#E7C893" />
                        <rect x="47" y="54" width="6" height="36" rx="1.5" fill="#1E3A8A" />
                        <rect x="47.5" y="7" width="5" height="4" fill="#F8FAFC" />
                      </g>
                    </svg>
                  </div>
                  <div className="mt-2 space-y-1">
                    <div className="font-display text-lg sm:text-xl font-bold tracking-wider text-[#F3E1B6] group-hover:text-[#FACC15] transition-colors">
                      1 VS 1
                    </div>
                    <div className="text-[11px] sm:text-xs text-[#A8A29E]">
                      Challenge your friend
                    </div>
                  </div>
                </button>
              </div>

              {/* Compact Sub-bar: Solo AI vs Latihan + Equipped Cue / Table / Arena summary */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-[#CFC8BE]">
                <div className="inline-flex items-center rounded-lg border border-[#C8A45D]/40 bg-[#101411]/92 p-0.5">
                  <button
                    type="button"
                    onClick={() => setLobbySoloMode('BOT')}
                    className={`rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                      lobbySoloMode === 'BOT'
                        ? 'bg-[#C8A45D] text-[#111216]'
                        : 'text-[#CFC8BE] hover:text-white'
                    }`}
                  >
                    Lawan AI
                  </button>
                  <button
                    type="button"
                    onClick={() => setLobbySoloMode('PRACTICE')}
                    className={`rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                      lobbySoloMode === 'PRACTICE'
                        ? 'bg-[#5C9E7E] text-[#111216]'
                        : 'text-[#CFC8BE] hover:text-white'
                    }`}
                  >
                    Latihan Sendiri
                  </button>
                </div>

                <span className="hidden sm:inline text-[#C8A45D]/40">|</span>

                <button
                  type="button"
                  onClick={() => {
                    setShopInitialTab('cues');
                    setActiveModal('SHOP');
                  }}
                  className="hover:text-[#FACC15] transition-colors"
                >
                  {t.activeCue}: <strong className="text-[#F5EFE6]">{activeCue.name}</strong>
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setShopInitialTab('tables');
                    setActiveModal('SHOP');
                  }}
                  className="hover:text-[#FACC15] transition-colors"
                >
                  {t.activeTable}: <strong className="text-[#F5EFE6]">{activeTable.name}</strong>
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={cycleHitFx}
                  className="hover:text-[#FACC15] transition-colors"
                >
                  {t.activeFx}: <strong className="text-[#D8B878]">{activeFx.name}</strong>
                </button>
              </div>
            </div>
          </main>

          {/* BOTTOM LUXURY ACTION & MUSIC JUKEBOX BAR */}
          <footer className="relative z-10 px-4 sm:px-8 lg:px-12 pb-4 pt-2 flex flex-wrap items-center justify-between gap-3">
            {/* Left Divided Utility Actions + Music Player */}
            <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-xs text-[#E5D5B5]">
              <button
                type="button"
                onClick={() => {
                  setShopInitialTab('cues');
                  setActiveModal('SHOP');
                }}
                className="flex items-center gap-1.5 hover:text-[#FACC15] transition-colors whitespace-nowrap"
              >
                <ShoppingBag className="h-4 w-4 text-[#D8B878]" />
                <span>{t.navShop}</span>
              </button>

              <span className="h-4 w-px bg-[#C8A45D]/35" aria-hidden="true" />

              <button
                type="button"
                onClick={() => {
                  setLeaderboardInitialTab('global');
                  setActiveModal('LEADERBOARD');
                }}
                className="flex items-center gap-1.5 hover:text-[#FACC15] transition-colors whitespace-nowrap"
              >
                <Trophy className="h-4 w-4 text-[#D8B878]" />
                <span>{t.navLeaderboard}</span>
              </button>

              <span className="h-4 w-px bg-[#C8A45D]/35" aria-hidden="true" />

              <button
                type="button"
                disabled={isLockedForMaintenance}
                onClick={() => startMatch('PRACTICE', selectedGameType)}
                className="flex items-center gap-1.5 hover:text-[#7BC09D] transition-colors whitespace-nowrap disabled:opacity-45"
              >
                <Target className="h-4 w-4 text-[#7BC09D]" />
                <span>{t.ctaPractice}</span>
              </button>

              <span className="h-4 w-px bg-[#C8A45D]/35 hidden sm:block" aria-hidden="true" />

              {/* Compact Multi-Track Music Player */}
              <div className="flex items-center gap-1.5 rounded-lg border border-[#C8A45D]/40 bg-[#101311]/92 px-2.5 py-1 text-[11px]">
                <Music className="h-3.5 w-3.5 text-[#D8B878] shrink-0" />
                <button
                  type="button"
                  onClick={() => cycleMusicTrack(-1)}
                  title="Lagu Sebelumnya"
                  className="p-0.5 text-[#CFC8BE] hover:text-white"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={toggleMusicPlay}
                  title={visualSettings.musicEnabled ? 'Jeda Musik' : 'Putar Musik'}
                  className="p-0.5 text-[#FACC15] hover:text-white"
                >
                  {visualSettings.musicEnabled && !visualSettings.muted ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => cycleMusicTrack(1)}
                  title="Lagu Berikutnya"
                  className="p-0.5 text-[#CFC8BE] hover:text-white"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
                <span className="max-w-[125px] truncate font-medium text-[#F5EFE6]">
                  {currentMusicTrack.title}
                </span>
              </div>

              <button
                type="button"
                onClick={copyPermanentAppUrl}
                className="hidden md:flex items-center gap-1.5 text-[#A8A29E] hover:text-[#F5EFE6] transition-colors whitespace-nowrap"
              >
                {copiedPermanent ? <Check className="h-3.5 w-3.5 text-[#7BC09D]" /> : <Link2 className="h-3.5 w-3.5 text-[#D8B878]" />}
                <span>{copiedPermanent ? t.linkCopied : t.ctaCopyPermanent}</span>
              </button>
            </div>

            {/* Right Primary Ornate Start Game Button */}
            <button
              type="button"
              disabled={isLockedForMaintenance}
              onClick={() => startMatch(lobbySoloMode, selectedGameType)}
              className="flex items-center gap-3 rounded-xl border-2 border-[#D8B878] bg-gradient-to-b from-[#2A2318] to-[#13100B] px-6 sm:px-8 py-2.5 sm:py-3 font-display text-base sm:text-lg font-bold tracking-wider text-[#F6E2B3] shadow-[0_8px_24px_rgba(0,0,0,0.8)] hover:border-[#FACC15] hover:text-[#FFF8DC] disabled:opacity-45 transition-all whitespace-nowrap"
            >
              <span>
                Start Game ({selectedGameType === '9BALL' ? '9-Ball' : '8-Ball'})
              </span>
              <ChevronRight className="h-5 w-5 text-[#FACC15]" />
            </button>
          </footer>
        </div>
      ) : (
        /* ==================== 3D ACTIVE MATCH ARENA (Edge-Docked Power & HUD — Never Covers Table) ==================== */
        <div className="relative h-[100dvh] w-full flex flex-col overflow-hidden bg-[#100C09] select-none">
          {/* TOP HUD BAR: Gold-Framed Player 1 Card | Center Brand Title | Gold-Framed Player 2 Card */}
          <header className="shrink-0 z-20 flex items-start justify-between gap-2 px-3 sm:px-6 py-2 bg-[#100C09] border-b border-[#B6914F]/25">
            {/* TOP-LEFT: Player 1 Gold-Framed Card */}
            <div className="pointer-events-auto flex flex-col gap-1.5 max-w-[38%] sm:max-w-xs">
              <div
                className={`flex items-center gap-2 rounded-2xl border-2 px-2.5 py-1.5 shadow-[0_6px_18px_rgba(0,0,0,0.72)] transition-colors ${
                  room.currentPlayer === 1 && room.status === 'PLAYING'
                    ? 'border-[#FACC15] bg-[#1D1510]/95'
                    : 'border-[#B6914F]/80 bg-[#17110D]/90'
                }`}
              >
                {/* Left Group / Target Ball Circle */}
                <button
                  type="button"
                  onClick={() =>
                    room.players[1] &&
                    openInspectPlayer(
                      room.players[1].userId,
                      room.players[1].isBot ? room.players[1] : undefined
                    )
                  }
                  title={t.viewProfile}
                  className="h-9 w-9 sm:h-10 sm:w-10 rounded-full border border-[#D8B878]/70 bg-[#0E0A08] flex items-center justify-center font-arcade-custom text-xs sm:text-sm font-bold text-[#F6E2B3] shrink-0"
                >
                  {room.gameType === '9BALL'
                    ? `#${getLowestActiveBallId(room.balls) ?? 9}`
                    : room.player1Group === 'SOLIDS'
                      ? '1-7'
                      : room.player1Group === 'STRIPES'
                        ? '9-15'
                        : '?'}
                </button>

                {/* Avatar Square */}
                <button
                  type="button"
                  onClick={() =>
                    room.players[1] &&
                    openInspectPlayer(
                      room.players[1].userId,
                      room.players[1].isBot ? room.players[1] : undefined
                    )
                  }
                  className="h-9 w-9 sm:h-11 sm:w-11 rounded-lg border border-[#D8B878]/65 bg-gradient-to-b from-[#2A2018] to-[#140F0B] flex items-center justify-center font-sans text-xs sm:text-sm font-bold text-white shrink-0"
                >
                  {room.players[1]?.displayName.slice(0, 2).toUpperCase() ?? 'P1'}
                </button>

                {/* Name + Table Status + Turn Bar */}
                <div className="min-w-0 pr-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-sans text-xs sm:text-sm font-bold text-[#F5EFE6] truncate">
                      {room.players[1]?.displayName ?? 'Player'}
                    </span>
                    <span className="font-mono-nums text-[10px] font-bold text-[#D8B878] shrink-0">
                      Lv.{room.players[1]?.level ?? 1}
                    </span>
                  </div>
                  <div className="text-[10px] font-bold tracking-wider uppercase text-[#D8B878]">
                    {room.mode === 'PRACTICE'
                      ? `${t.practicePocketed}: ${room.balls.filter((b) => b.id !== 0 && b.pocketed).length}/${room.gameType === '9BALL' ? 9 : 15}`
                      : room.gameType === '9BALL'
                        ? `9-BALL · TARGET #${getLowestActiveBallId(room.balls) ?? 9}`
                        : room.player1Group === 'SOLIDS'
                          ? 'SOLIDS (1-7)'
                          : room.player1Group === 'STRIPES'
                            ? 'STRIPES (9-15)'
                            : 'OPEN TABLE'}
                  </div>
                  <div className="mt-1 h-1 w-full rounded-full bg-black/60 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        room.currentPlayer === 1 && room.status === 'PLAYING'
                          ? 'w-full bg-gradient-to-r from-[#4ADE80] to-[#FACC15]'
                          : 'w-0'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {room.mode !== 'PRACTICE' && room.gameType === '8BALL' && (
                <div className="hidden sm:block">{renderBallSlots(room.balls, room.player1Group)}</div>
              )}
            </div>

            {/* TOP-CENTER: Royal Title & Attribution (matches unnamed (1).webp header) */}
            <div className="flex flex-col items-center text-center px-2 pt-0.5 select-none">
              <h1 className="font-arcade-custom text-lg sm:text-3xl font-bold tracking-wide text-[#F6F1E9] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] leading-none whitespace-nowrap">
                Royal {room.gameType === '9BALL' ? '9-Ball' : '8-Ball'} Club
              </h1>
              <div className="mt-1 flex items-center gap-2 text-[10px] sm:text-xs font-semibold text-[#D8B878] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                <span>{room.gameType === '9BALL' ? '9-Ball' : '8-Ball'}</span>
                <span>·</span>
                <span>By: Marvel Keanu Candra</span>
              </div>

              {/* Active Turn Status Chip */}
              <div className="pointer-events-auto mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
                <span
                  className={`rounded-md border px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold shadow ${
                    isAnimatingShot
                      ? 'border-white/20 bg-[#140F0C]/92 text-[#CBD5E1]'
                      : isMyTurn
                        ? 'border-[#4ADE80]/70 bg-[#11261A]/95 text-[#86EFAC]'
                        : 'border-[#D8B878]/50 bg-[#1B140E]/95 text-[#F6E2B3]'
                  }`}
                >
                  {room.mode === 'FRIEND' && room.status === 'WAITING'
                    ? t.waitingFriend
                    : isAnimatingShot
                      ? t.ballsMoving
                      : isMyTurn
                        ? `${t.yourTurn}${jumpMode ? ' · JUMP CUE' : room.ballInHand ? ` · ${t.ballInHand}` : room.isBreakShot ? ` · ${t.breakShot}` : ''}`
                        : `${t.opponentTurn} ${room.players[oppSlot]?.displayName ?? '...'}`}
                </span>

                {room.mode === 'FRIEND' && room.status === 'WAITING' && (
                  <button
                    type="button"
                    onClick={copyRoomInvite}
                    className="inline-flex items-center gap-1 rounded-md bg-[#D8B878] px-2.5 py-0.5 text-[10px] font-bold text-[#111216] hover:brightness-110"
                  >
                    {copiedInvite ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedInvite ? t.linkCopied : t.copyInvite}
                  </button>
                )}
              </div>
            </div>

            {/* TOP-RIGHT: Player 2 Gold-Framed Card (or Solo Practice Tools) */}
            <div className="pointer-events-auto flex flex-col items-end gap-1.5 max-w-[38%] sm:max-w-xs">
              {room.mode === 'PRACTICE' ? (
                <div className="flex items-center gap-1.5 rounded-2xl border-2 border-[#B6914F]/85 bg-[#17110D]/92 px-2.5 py-2 shadow-[0_6px_18px_rgba(0,0,0,0.72)]">
                  <button
                    type="button"
                    disabled={isAnimatingShot || room.status !== 'PLAYING'}
                    onClick={() => sendWs({ type: 'room:practice-freeball' })}
                    title={t.practiceFreeBall}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap disabled:opacity-45 ${
                      room.ballInHand
                        ? 'border-[#4ADE80] bg-[#16A34A]/30 text-[#BBF7D0]'
                        : 'border-white/15 bg-[#0F0B08] text-[#E2E8F0] hover:bg-white/10'
                    }`}
                  >
                    <Move className="h-3.5 w-3.5 text-[#4ADE80]" />
                    <span className="hidden sm:inline">
                      {room.ballInHand ? t.practiceFreeBallActive : t.practiceFreeBall}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isAnimatingShot}
                    onClick={() => sendWs({ type: 'room:rerack' })}
                    title={t.practiceRerack}
                    className="flex items-center gap-1.5 rounded-lg border border-[#D8B878]/55 bg-[#D8B878]/20 px-2.5 py-1.5 text-[11px] font-bold text-[#F6E2B3] hover:bg-[#D8B878]/30 transition-colors whitespace-nowrap disabled:opacity-45"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[#D8B878]" />
                    <span>{t.practiceRerack}</span>
                  </button>
                </div>
              ) : (
                <>
                  <div
                    className={`flex items-center gap-2 rounded-2xl border-2 px-2.5 py-1.5 shadow-[0_6px_18px_rgba(0,0,0,0.72)] transition-colors ${
                      room.currentPlayer === 2 && room.status === 'PLAYING'
                        ? 'border-[#FACC15] bg-[#1D1510]/95'
                        : 'border-[#B6914F]/80 bg-[#17110D]/90'
                    }`}
                  >
                    {/* Name + Table Status */}
                    <div className="min-w-0 text-right pl-1">
                      <div className="flex items-center justify-end gap-1.5">
                        <span className="font-mono-nums text-[10px] font-bold text-[#D8B878] shrink-0">
                          Lv.{room.players[2]?.level ?? 8}
                        </span>
                        <span className="font-sans text-xs sm:text-sm font-bold text-[#F5EFE6] truncate">
                          {room.players[2]?.displayName ?? '...'}
                        </span>
                        {room.players[2]?.userId && yourSlot !== 2 && (
                          <UserPlus className="h-3 w-3 text-[#4ADE80] shrink-0" />
                        )}
                      </div>
                      <div className="text-[10px] font-bold tracking-wider uppercase text-[#D8B878]">
                        {room.gameType === '9BALL'
                          ? `9-BALL · TARGET #${getLowestActiveBallId(room.balls) ?? 9}`
                          : room.player2Group === 'SOLIDS'
                            ? 'SOLIDS (1-7)'
                            : room.player2Group === 'STRIPES'
                              ? 'STRIPES (9-15)'
                              : 'OPEN TABLE'}
                      </div>
                      <div className="mt-1 h-1 w-full rounded-full bg-black/60 overflow-hidden flex justify-end">
                        <div
                          className={`h-full transition-all ${
                            room.currentPlayer === 2 && room.status === 'PLAYING'
                              ? 'w-full bg-gradient-to-l from-[#4ADE80] to-[#FACC15]'
                              : 'w-0'
                          }`}
                        />
                      </div>
                    </div>

                    {/* Avatar Square */}
                    <button
                      type="button"
                      disabled={!room.players[2]}
                      onClick={() =>
                        room.players[2] &&
                        openInspectPlayer(
                          room.players[2].userId,
                          room.players[2].isBot ? room.players[2] : undefined
                        )
                      }
                      title={t.viewProfile}
                      className="h-9 w-9 sm:h-11 sm:w-11 rounded-lg border border-[#D8B878]/65 overflow-hidden bg-[#140F0B] flex items-center justify-center font-sans text-xs sm:text-sm font-bold text-white shrink-0"
                    >
                      {room.players[2]?.isBot ? (
                        <img
                          src="/src/assets/images/avatar_club_master_1795754633839.jpg"
                          alt="Club Master AI"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span>{room.players[2]?.displayName.slice(0, 2).toUpperCase() ?? '?'}</span>
                      )}
                    </button>

                    {/* Right Group / Target Ball Circle */}
                    <button
                      type="button"
                      disabled={!room.players[2]}
                      onClick={() =>
                        room.players[2] &&
                        openInspectPlayer(
                          room.players[2].userId,
                          room.players[2].isBot ? room.players[2] : undefined
                        )
                      }
                      className="h-9 w-9 sm:h-10 sm:w-10 rounded-full border border-[#D8B878]/70 bg-[#0E0A08] flex items-center justify-center font-arcade-custom text-xs sm:text-sm font-bold text-[#F6E2B3] shrink-0"
                    >
                      {room.gameType === '9BALL'
                        ? `#${getLowestActiveBallId(room.balls) ?? 9}`
                        : room.player2Group === 'SOLIDS'
                          ? '1-7'
                          : room.player2Group === 'STRIPES'
                            ? '9-15'
                            : '?'}
                    </button>
                  </div>

                  {room.gameType === '8BALL' && (
                    <div className="hidden sm:block">{renderBallSlots(room.balls, room.player2Group)}</div>
                  )}
                </>
              )}
            </div>
          </header>

          {/* TOP POWER BAR DOCK (Strictly above 3D Table when position === 'top') */}
          {visualSettings.powerBarPosition === 'top' && (
            <div className="shrink-0 z-20 flex items-center justify-center py-1.5 px-3 bg-[#100C09] border-b border-[#B6914F]/30">
              {renderPowerCapsule('horizontal')}
            </div>
          )}

          {/* MIDDLE ROW: Optional Left Power Dock | Unobstructed 3D Table Viewport | Optional Right Power Dock */}
          <div className="flex-1 min-h-0 flex items-stretch relative overflow-hidden">
            {visualSettings.powerBarPosition === 'left' && (
              <div className="shrink-0 z-20 flex items-center justify-center px-1.5 sm:px-2.5 bg-[#100C09] border-r border-[#B6914F]/30">
                {renderPowerCapsule('vertical')}
              </div>
            )}

            <div className="relative flex-1 min-w-0 min-h-0">
              <div dir="ltr" className="absolute inset-0 z-0">
                <BilliardCanvas
                  balls={room.balls}
                  gameType={room.gameType}
                  isMyTurn={isMyTurn}
                  canShoot={room.status === 'PLAYING'}
                  myGroup={myGroup}
                  isBreakShot={room.isBreakShot}
                  ballInHand={room.ballInHand}
                  equippedCueId={activeCueId}
                  equippedFxId={activeFxId}
                  spin={spin}
                  externalPower={externalPower}
                  isExternalPulling={isExternalPulling}
                  aimGuideLength={user?.isOwner || ownerToken ? serverStatus.aimGuideLength : 'short'}
                  aimLocked={aimLocked}
                  spinControlActive={isSpinControlActive}
                  jumpMode={jumpMode}
                  cameraPreset={cameraPreset}
                  ownerAssistEnabled={ownerAssistEnabled && Boolean(ownerToken)}
                  ownerPrediction={ownerPrediction}
                  visualSettings={visualSettings}
                  pendingAnimation={pendingAnimation}
                  remoteAim={remoteAim}
                  onSubmitShot={(shot) => {
                    setExternalPower(0);
                    setAimLocked(false);
                    setIsSpinControlActive(false);
                    rSpinSessionRef.current = null;
                    setOwnerPrediction(null);
                    sendWs({ type: 'shot:submit', shot });
                  }}
                  onPlaceCueBall={(x, y) => sendWs({ type: 'ball:place', x, y })}
                  onAimSync={(angle, power) => sendWs({ type: 'aim:sync', angle, power })}
                  onPowerPreviewChange={handlePowerPreviewChange}
                  onToggleAimLock={() => setAimLocked((v) => !v)}
                  onToggleJumpMode={() => setJumpMode((v) => !v)}
                  onOwnerAimPreview={requestOwnerPrediction}
                  onShotCallout={triggerCallout}
                  onAnimationComplete={() => {
                    setIsAnimatingShot(false);
                    setPendingAnimation(null);
                  }}
                />
              </div>

              {/* DYNAMIC SHOT CALLOUT POPUP (JUMP SHOT! / BREAK KERAS! / KOMBO!) */}
              {shotCallout && (
                <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30">
                  <div
                    className={`rounded-xl border-2 px-4 py-1.5 font-arcade-custom text-sm sm:text-base font-bold tracking-wider shadow-2xl ${
                      shotCallout.tone === 'cyan'
                        ? 'border-[#38BDF8] bg-[#0B2236]/95 text-[#BAE6FD]'
                        : shotCallout.tone === 'emerald'
                          ? 'border-[#4ADE80] bg-[#0D2618]/95 text-[#BBF7D0]'
                          : 'border-[#FACC15] bg-[#261D0B]/95 text-[#FEF08A]'
                    }`}
                  >
                    {shotCallout.text}
                  </div>
                </div>
              )}

              {/* LEFT VERTICAL GOLD-FRAMED CONTROL STACK (CUE/JUMP | SPIN | VIEW | MENU) */}
              <div className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-1.5 sm:gap-2.5">
            {/* 1. Jump Shot Cue Toggle ([J]) */}
            <button
              type="button"
              disabled={!isMyTurn}
              onClick={() => setJumpMode((v) => !v)}
              title="Stik Jumpshot [J] — Lompati bola penghalang ke bola target sesuai tenaga"
              className="group flex flex-col items-center gap-0.5 sm:gap-1 disabled:opacity-50"
            >
              <div
                className={`h-9 w-9 sm:h-11 sm:w-11 rounded-xl border-2 flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.75)] transition-all ${
                  jumpMode
                    ? 'border-[#38BDF8] bg-[#0C2D48] text-[#7DD3FC] shadow-[0_0_16px_rgba(56,189,248,0.5)]'
                    : 'border-[#B6914F] bg-[#1B140E]/92 text-[#F6E2B3] hover:border-[#FACC15]'
                }`}
              >
                <ArrowUpRight className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2.3]" />
              </div>
              <span className={`font-arcade-custom text-[9px] sm:text-[10px] font-bold tracking-wider drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${jumpMode ? 'text-[#7DD3FC]' : 'text-[#D8B878]'}`}>
                {jumpMode ? t.jumpCueActive : t.jumpCueBtn}
              </span>
            </button>

            {/* 2. Spin Ball Selector ([R] + Drag) */}
            <div data-spin-pad="true" className="relative flex flex-col items-center gap-1">
              <div
                role="slider"
                aria-label={t.spinLabel}
                aria-valuetext={`${Math.round(spin.x * 10)}, ${Math.round(spin.y * 10)}`}
                tabIndex={0}
                title="Geser titik merah atau tekan R + gerakkan kursor untuk Spin Bola"
                onPointerDown={(e) => {
                  isDraggingSpinPadRef.current = true;
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
                  const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
                  const mag = Math.hypot(nx, ny);
                  if (mag > 0.85) {
                    setSpin({ x: (nx / mag) * 0.85, y: -(ny / mag) * 0.85 });
                  } else {
                    setSpin({ x: nx, y: -ny });
                  }
                }}
                onPointerMove={(e) => {
                  if (!isDraggingSpinPadRef.current) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
                  const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
                  const mag = Math.hypot(nx, ny);
                  if (mag > 0.85) {
                    setSpin({ x: (nx / mag) * 0.85, y: -(ny / mag) * 0.85 });
                  } else {
                    setSpin({ x: nx, y: -ny });
                  }
                }}
                onPointerUp={(e) => {
                  isDraggingSpinPadRef.current = false;
                  try {
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                  } catch {
                    // ignore
                  }
                }}
                onPointerCancel={() => {
                  isDraggingSpinPadRef.current = false;
                }}
                className={`h-11 w-11 sm:h-12 sm:w-12 rounded-xl border-2 flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.75)] cursor-crosshair touch-none ${
                  isSpinControlActive
                    ? 'border-[#FACC15] bg-[#261D0B]'
                    : 'border-[#B6914F] bg-[#1B140E]/92 hover:border-[#FACC15]'
                }`}
              >
                <div
                  className="relative h-7 w-7 sm:h-8 sm:w-8 rounded-full border border-white/40 shadow-inner"
                  style={{ background: 'radial-gradient(circle at 34% 30%, #FFFFFF 0%, #ECE7DE 58%, #B9B2A8 100%)' }}
                >
                  <span
                    className="absolute h-2 w-2 rounded-full bg-[#DC2626] border border-white shadow -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                    style={{
                      left: `${50 + spin.x * 36}%`,
                      top: `${50 - spin.y * 36}%`,
                    }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSpin({ x: 0, y: 0 })}
                className="font-arcade-custom text-[10px] font-bold tracking-wider text-[#D8B878] hover:text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
              >
                SPIN
              </button>
            </div>

            {/* 3. Camera View Switcher (Behind Cue 3D / Arena 3D / Top 3D) */}
            <button
              type="button"
              onClick={() =>
                setCameraPreset((prev) => (prev === 'cue' ? 'arena' : prev === 'arena' ? 'top' : 'cue'))
              }
              title="Ganti sudut kamera 3D"
              className="flex flex-col items-center gap-1"
            >
              <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-xl border-2 border-[#B6914F] bg-[#1B140E]/92 text-[#F6E2B3] hover:border-[#FACC15] flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.75)] transition-all">
                <Video className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <span className="font-arcade-custom text-[10px] font-bold tracking-wider text-[#D8B878] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] uppercase">
                {cameraPreset === 'cue' ? t.viewCamBtn : cameraPreset.toUpperCase()}
              </span>
            </button>

            {/* 4. Menu / Pause Button (No Leave allowed while PLAYING!) */}
            <div className="relative flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={() => setShowQuickMenu((v) => !v)}
                aria-label="Menu Permainan"
                className="h-11 w-11 sm:h-12 sm:w-12 rounded-xl border-2 border-[#B6914F] bg-[#1B140E]/92 text-[#F6E2B3] hover:border-[#FACC15] flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.75)] transition-all"
              >
                <Menu className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>
              <span className="font-arcade-custom text-[10px] font-bold tracking-wider text-[#D8B878] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                MENU
              </span>

              {showQuickMenu && (
                <div className="absolute left-14 top-0 z-50 w-60 rounded-xl border border-[#B6914F]/60 bg-[#140F0C] p-1.5 shadow-2xl space-y-1 text-xs">
                  <button
                    onClick={() => {
                      setShowQuickMenu(false);
                      setShopInitialTab('cues');
                      setActiveModal('SHOP');
                    }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[#F2EDE6] hover:bg-white/10"
                  >
                    <ShoppingBag className="h-4 w-4 text-[#FACC15]" />
                    <span>{t.navShop} ({activeCue.name})</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowQuickMenu(false);
                      setShopInitialTab('tables');
                      setActiveModal('SHOP');
                    }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[#F2EDE6] hover:bg-white/10"
                  >
                    <Palette className="h-4 w-4 text-[#38BDF8]" />
                    <span>{t.tabTables} ({activeTable.name})</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowQuickMenu(false);
                      void cycleHitFx();
                    }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[#F2EDE6] hover:bg-white/10"
                  >
                    <Sparkles className="h-4 w-4 text-[#FACC15]" />
                    <span>{t.fxBtn}: {activeFx.name.split(' ')[0]}</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowQuickMenu(false);
                      toggleArenaScene();
                    }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[#BAE6FD] hover:bg-white/10"
                  >
                    <Car className="h-4 w-4 text-[#38BDF8]" />
                    <span>Arena: {visualSettings.arenaScene === 'garage' ? 'Garasi Mobil' : 'Klub Mewah'}</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowQuickMenu(false);
                      setShopInitialTab('settings');
                      setActiveModal('SHOP');
                    }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[#F2EDE6] hover:bg-white/10"
                  >
                    <Music className="h-4 w-4 text-[#D8B878]" />
                    <span>Pilih Lagu ({currentMusicTrack.title.split(' ')[0]})</span>
                  </button>
                  <button
                    onClick={() => setAimLocked((v) => !v)}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[#F2EDE6] hover:bg-white/10"
                  >
                    {aimLocked ? <Lock className="h-4 w-4 text-[#FACC15]" /> : <Unlock className="h-4 w-4 text-[#94A3B8]" />}
                    <span>{aimLocked ? 'Bidikan Terkunci [L]' : 'Kunci Bidikan [L]'}</span>
                  </button>
                  <button
                    onClick={() => {
                      setVisualSettings((s) => ({ ...s, muted: !s.muted }));
                    }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[#F2EDE6] hover:bg-white/10"
                  >
                    {visualSettings.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#4ADE80]" />}
                    <span>{visualSettings.muted ? 'Suara: Mati' : 'Suara: Aktif'}</span>
                  </button>
                  {(user?.isOwner || ownerToken) && (
                    <button
                      onClick={() => {
                        setShowQuickMenu(false);
                        setActiveModal('OWNER');
                      }}
                      className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[#FACC15] hover:bg-white/10"
                    >
                      <Crown className="h-4 w-4" />
                      <span>{t.ownerTitle}</span>
                    </button>
                  )}
                  <div className="my-1 h-px bg-white/10" />
                  <button
                    onClick={() => {
                      setShowQuickMenu(false);
                      leaveMatch();
                    }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-rose-300 hover:bg-rose-950/50"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{t.lobbyBtn}</span>
                  </button>
                </div>
              )}
            </div>

            {/* 5. Direct Exit to Lobby Button (Allowed anytime once game starts) */}
            <button
              type="button"
              onClick={leaveMatch}
              title={t.lobbyBtn}
              className="flex flex-col items-center gap-1"
            >
              <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl border-2 border-rose-500/70 bg-[#261114]/92 text-rose-300 hover:border-rose-400 hover:text-white flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.75)] transition-all">
                <LogOut className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <span className="font-arcade-custom text-[10px] font-bold tracking-wider text-rose-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                KELUAR
              </span>
            </button>

            {/* 6. Quick Arena Switch (Garasi Mobil / Klub Mewah) */}
            <button
              type="button"
              onClick={toggleArenaScene}
              title="Ganti Arena (Garasi Mobil / Klub)"
              className="flex flex-col items-center gap-1"
            >
              <div
                className={`h-9 w-10 sm:w-11 rounded-xl border flex items-center justify-center shadow transition-all ${
                  visualSettings.arenaScene === 'garage'
                    ? 'border-[#38BDF8] bg-[#0F1E2E]/95 text-[#BAE6FD]'
                    : 'border-[#B6914F]/70 bg-[#1B140E]/92 text-[#F6E2B3]'
                }`}
              >
                <Car className="h-4 w-4" />
              </div>
              <span className="font-arcade-custom text-[9px] font-bold tracking-wider text-[#BAE6FD] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                {visualSettings.arenaScene === 'garage' ? 'GARASI' : 'KLUB'}
              </span>
            </button>

            {/* Extra compact utility buttons (Chat / Owner Predictor) */}
            {room.mode !== 'PRACTICE' && (
              <button
                type="button"
                onClick={() => setShowChatMobile((v) => !v)}
                title="Obrolan Pertandingan"
                className="h-9 w-11 rounded-xl border border-[#B6914F]/70 bg-[#1B140E]/92 text-[#FACC15] hover:border-[#FACC15] flex items-center justify-center shadow"
              >
                <MessageSquare className="h-4 w-4" />
              </button>
            )}

            {ownerToken && (
              <button
                type="button"
                onClick={() => {
                  const next = !ownerAssistEnabled;
                  setOwnerAssistEnabled(next);
                  if (!next) setOwnerPrediction(null);
                }}
                title="Prediksi Posisi Bola (Khusus Owner)"
                className={`h-9 w-11 rounded-xl border flex items-center justify-center transition-all ${
                  ownerAssistEnabled
                    ? 'border-[#FACC15] bg-[#FACC15]/25 text-[#FEF08A]'
                    : 'border-white/20 bg-[#1B140E]/92 text-[#94A3B8] hover:text-white'
                }`}
              >
                <Eye className="h-4 w-4" />
              </button>
            )}
          </div>

              {/* LIVE R-KEY SPIN OVERLAY (Solid non-blur surface for WebGL FPS safety) */}
              {isSpinControlActive && (
                <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 rounded-2xl border-2 border-[#FACC15] bg-[#140F0C] px-5 py-3.5 shadow-2xl">
                  <div className="text-[11px] font-semibold text-[#FACC15]">
                    Mode Spin Bola [R] · Geser Kursor
                  </div>
                  <div
                    className="relative h-20 w-20 rounded-full border-2 border-[#FACC15] shadow-inner"
                    style={{ background: 'radial-gradient(circle at 34% 30%, #FFFFFF 0%, #ECE7DE 60%, #B9B2A8 100%)' }}
                  >
                    <span
                      className="absolute h-4 w-4 rounded-full bg-[#DC2626] border-2 border-white shadow -translate-x-1/2 -translate-y-1/2"
                      style={{
                        left: `${50 + spin.x * 38}%`,
                        top: `${50 - spin.y * 38}%`,
                      }}
                    />
                  </div>
                  <div className="text-[10px] text-[#CBD5E1] font-mono-nums">
                    X: {Math.round(spin.x * 10)} · Y: {Math.round(spin.y * 10)} ·{' '}
                    <span className="text-[#94A3B8]">Lepas R / Klik untuk kunci</span>
                  </div>
                </div>
              )}
            </div>

            {visualSettings.powerBarPosition === 'right' && (
              <div className="shrink-0 z-20 flex items-center justify-center px-1.5 sm:px-2.5 bg-[#100C09] border-l border-[#B6914F]/30">
                {renderPowerCapsule('vertical')}
              </div>
            )}
          </div>

          {/* BOTTOM DOCK BAR: Music Jukebox | Bottom Power Bar (or Control Hints) | Settings Shortcut */}
          <div className="shrink-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-1.5 bg-[#100C09] border-t border-[#B6914F]/30">
            {/* Compact In-Game Music Jukebox */}
            <div className="flex items-center gap-1.5 rounded-xl border border-[#B6914F]/65 bg-[#140F0C] px-2.5 py-1 text-xs">
              <Music className="h-3.5 w-3.5 text-[#D8B878] shrink-0" />
              <button
                type="button"
                onClick={() => cycleMusicTrack(-1)}
                title="Lagu Sebelumnya"
                className="p-0.5 text-[#CFC8BE] hover:text-white"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleMusicPlay}
                title={visualSettings.musicEnabled ? 'Jeda Musik' : 'Putar Musik'}
                className="p-0.5 text-[#FACC15] hover:text-white"
              >
                {visualSettings.musicEnabled && !visualSettings.muted ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => cycleMusicTrack(1)}
                title="Lagu Berikutnya"
                className="p-0.5 text-[#CFC8BE] hover:text-white"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShopInitialTab('settings');
                  setActiveModal('SHOP');
                }}
                className="max-w-[100px] sm:max-w-[145px] truncate font-medium text-[#F5EFE6] hover:text-[#FACC15] transition-colors"
                title="Buka Daftar Lagu & Pengaturan"
              >
                {currentMusicTrack.title}
              </button>
            </div>

            {/* Bottom Power Dock OR Control Hints */}
            {visualSettings.powerBarPosition === 'bottom' ? (
              <div className="flex items-center justify-center mx-auto">
                {renderPowerCapsule('horizontal')}
              </div>
            ) : (
              <div className="pointer-events-none hidden lg:flex items-center gap-3 rounded-lg border border-[#B6914F]/30 bg-[#140F0C] px-3 py-1 text-[10px] text-[#CFC8BE] whitespace-nowrap">
                <span>Gerakkan kursor di meja untuk menggeser kamera & membidik · Klik bola untuk bidik cepat · Tarik POWER untuk menyodok</span>
                <span className="text-[#D8B878] font-bold">[J] Jump</span>
                <span className="text-[#D8B878] font-bold">[L] Kunci</span>
                <span className="text-[#D8B878] font-bold">[R] Spin</span>
              </div>
            )}

            {/* Quick Power Position & Settings Button */}
            <button
              type="button"
              onClick={() => {
                setShopInitialTab('settings');
                setActiveModal('SHOP');
              }}
              title="Atur Posisi Tuas Tenaga (Kiri / Kanan / Atas / Bawah)"
              className="flex items-center gap-1.5 rounded-xl border border-[#B6914F]/60 bg-[#140F0C] px-2.5 py-1 text-[11px] font-semibold text-[#F6E2B3] hover:border-[#FACC15] transition-colors whitespace-nowrap"
            >
              <Sliders className="h-3.5 w-3.5 text-[#D8B878]" />
              <span>
                Power:{' '}
                {visualSettings.powerBarPosition === 'left'
                  ? 'Kiri'
                  : visualSettings.powerBarPosition === 'top'
                    ? 'Atas'
                    : visualSettings.powerBarPosition === 'bottom'
                      ? 'Bawah'
                      : 'Kanan'}
              </span>
            </button>
          </div>

          {/* COLLAPSIBLE MATCH CHAT DRAWER */}
          {room.mode !== 'PRACTICE' && showChatMobile && (
            <div className="fixed bottom-16 left-3 right-3 sm:right-auto sm:left-5 sm:w-80 h-72 sm:h-80 z-40 shadow-2xl">
              <MatchChatDrawer
                messages={room.chat}
                onSendMessage={(text) => sendWs({ type: 'chat:send', text })}
                onClose={() => setShowChatMobile(false)}
              />
            </div>
          )}

          {/* Post-Match Victory / Game Over Modal (Unlock Lobby & Rematch once finished!) */}
          {room.status === 'FINISHED' && !isAnimatingShot && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
              <div className="w-full max-w-md rounded-2xl border-2 border-[#B6914F]/70 bg-[#16110D] p-6 shadow-2xl text-center space-y-5">
                <div className="mx-auto h-14 w-14 rounded-full bg-[#FACC15]/15 border border-[#FACC15]/40 flex items-center justify-center">
                  <Trophy className="h-7 w-7 text-[#FACC15]" />
                </div>

                <div>
                  <h2 className="font-arcade-custom text-3xl font-bold text-[#F2EDE6]">
                    {room.mode === 'PRACTICE'
                      ? t.practiceTitle
                      : room.winner === yourSlot
                        ? t.victoryTitle
                        : t.matchDoneTitle}
                  </h2>
                  <p className="mt-1.5 text-sm text-[#CFC8BE]">
                    {room.mode === 'PRACTICE'
                      ? `Latihan selesai dengan ${room.verifiedShots} pukulan!`
                      : room.winner === yourSlot
                        ? `Selamat! Anda mengalahkan ${room.players[oppSlot]?.displayName ?? 'Lawan'}.`
                        : `${room.players[room.winner ?? oppSlot]?.displayName ?? 'Lawan'} memenangkan meja ini.`}
                  </p>
                  {room.winReason && (
                    <p className="mt-1 text-xs text-[#94A3B8]">{room.winReason}</p>
                  )}
                </div>

                {user ? (
                  <div className="rounded-xl border border-[#4ADE80]/25 bg-[#4ADE80]/10 p-3.5 text-xs space-y-2.5">
                    {lastMatchSummary && lastMatchSummary.newLevel > lastMatchSummary.prevLevel && (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FACC15]/60 bg-[#FACC15]/20 px-3 py-1 text-[11px] font-bold text-[#FEF08A]">
                        <Sparkles className="h-3.5 w-3.5 text-[#FACC15]" />
                        <span>NAIK KE LEVEL {lastMatchSummary.newLevel}! (+150 Bonus Koin)</span>
                      </div>
                    )}
                    <div className="font-semibold text-[#BBF7D0]">
                      {room.mode === 'PRACTICE'
                        ? 'Hadiah Latihan Selesai Tersimpan!'
                        : 'Statistik Tersimpan & Terverifikasi Anti-Cheat'}
                    </div>
                    <div className="flex flex-wrap justify-center gap-3 font-mono-nums text-[#F2EDE6]">
                      {lastMatchSummary && lastMatchSummary.xpEarned > 0 && (
                        <>
                          <span className="text-[#7BC09D] font-bold">+{lastMatchSummary.xpEarned} XP</span>
                          <span>·</span>
                        </>
                      )}
                      {room.mode !== 'PRACTICE' && (
                        <>
                          <span>ELO {user.elo}</span>
                          <span>·</span>
                        </>
                      )}
                      <span className="text-[#FACC15]">{user.coins.toLocaleString()} Koin</span>
                      <span>·</span>
                      <span className="font-bold text-[#F5EFE6]">Lv.{user.level}</span>
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-[#CFC8BE] mb-1 font-mono-nums">
                        <span>Progres Lv.{user.level}</span>
                        <span>
                          {user.currentLevelXp} / {user.nextLevelXp} XP
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-black/50 overflow-hidden border border-white/10">
                        <div
                          className="h-full bg-gradient-to-r from-[#5C9E7E] to-[#FACC15] transition-all duration-500"
                          style={{
                            width: `${Math.min(100, Math.round((user.currentLevelXp / Math.max(1, user.nextLevelXp)) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#FACC15]/25 bg-[#FACC15]/10 p-3.5 text-xs text-[#FEF08A] space-y-2">
                    <p>Anda bermain sebagai Tamu. Masuk atau daftar akun agar koin, level, dan statistik masuk papan peringkat!</p>
                    <button
                      onClick={() => setActiveModal('AUTH')}
                      className="rounded-lg bg-[#FACC15] px-3 py-1.5 font-bold text-[#111216] hover:brightness-110 transition-all"
                    >
                      {t.navLogin}
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-3 pt-1">
                  <button
                    onClick={leaveMatch}
                    className="flex-1 rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-[#F2EDE6] hover:bg-white/10 transition-colors"
                  >
                    {t.backLobbyBtn}
                  </button>
                  <button
                    onClick={() => {
                      setLastMatchSummary(null);
                      sendWs({ type: 'room:rematch' });
                    }}
                    className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-[#22C55E] py-2.5 text-sm font-semibold text-[#09120C] hover:bg-[#4ADE80] transition-colors"
                  >
                    <RotateCcw className="h-4 w-4" />
                    {t.rematchBtn}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== MODALS ==================== */}
      {(activeModal === 'AUTH' || activeModal === 'PROFILE') && (
        <AuthModal
          mode={activeModal}
          user={user}
          authToken={authToken}
          language={visualSettings.language}
          onClose={() => setActiveModal(null)}
          onAuthSuccess={handleAuthSuccess}
          onUserUpdated={setUser}
          onInspectPlayer={(id) => openInspectPlayer(id)}
          onLogout={handleLogout}
        />
      )}

      {activeModal === 'SHOP' && (
        <ShopModal
          initialTab={shopInitialTab}
          user={user}
          authToken={authToken}
          visualSettings={visualSettings}
          serverAimGuideLength={user?.isOwner || ownerToken ? serverStatus.aimGuideLength : 'standard'}
          onUpdateVisualSettings={setVisualSettings}
          onUserUpdated={setUser}
          onOpenAuth={() => setActiveModal('AUTH')}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'LEADERBOARD' && (
        <LeaderboardModal
          initialTab={leaderboardInitialTab}
          snapshot={leaderboard}
          currentUser={user}
          onStartTournamentMatch={() => startMatch('TOURNAMENT')}
          onInspectPlayer={(id) => openInspectPlayer(id)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'FRIEND_ROOM' && (
        <FriendRoomModal
          activeRoomId={room?.mode === 'FRIEND' ? room.id : null}
          onClose={() => setActiveModal(null)}
          onCreateFriendRoom={() => startMatch('FRIEND')}
          onJoinFriendRoom={joinFriendRoom}
        />
      )}

      {activeModal === 'INSPECT_PLAYER' && (
        <PlayerProfileModal
          targetId={inspectedTarget.id}
          fallbackBot={inspectedTarget.fallbackBot}
          currentUser={user}
          authToken={authToken}
          language={visualSettings.language}
          onUserUpdated={setUser}
          onOpenAuth={() => setActiveModal('AUTH')}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'OWNER' && (
        <OwnerControlModal
          user={user}
          authToken={authToken}
          ownerToken={ownerToken}
          ownerAssistEnabled={ownerAssistEnabled}
          serverStatus={serverStatus}
          language={visualSettings.language}
          onUserUpdated={setUser}
          onServerStatusUpdated={setServerStatus}
          onOwnerTokenReceived={(token, enable) => {
            setOwnerToken(token);
            if (typeof enable === 'boolean') {
              setOwnerAssistEnabled(enable);
              if (!enable) setOwnerPrediction(null);
            }
          }}
          onToggleOwnerAssist={(en) => {
            setOwnerAssistEnabled(en);
            if (!en) setOwnerPrediction(null);
          }}
          onOwnerLock={() => {
            setOwnerToken(null);
            setOwnerAssistEnabled(false);
            setOwnerPrediction(null);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}
    </div>
  );
}
