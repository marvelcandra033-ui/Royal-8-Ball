import type { LanguageCode } from '../i18n/translations';
import type { BallGroup, BallState, GameType } from '../shared/billiard';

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

export interface FriendSummary {
  id: string;
  username: string;
  displayName: string;
  level: number;
  rankTitle: string;
  elo: number;
  wins: number;
  losses: number;
}

export interface UserProfile {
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

export interface InspectedPlayerProfile {
  id: string;
  username: string;
  displayName: string;
  level: number;
  rankTitle: string;
  elo: number;
  wins: number;
  losses: number;
  winStreak: number;
  bestStreak: number;
  weeklyPoints: number;
  equippedCueId: string;
  equippedFxId: string;
  equippedTableId: string;
  isVerifiedClean: boolean;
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

export interface LeaderboardSnapshot {
  globalTop: LeaderboardEntry[];
  weeklyTop: LeaderboardEntry[];
  currentWeekId: string;
  weekEndsAt: number;
  pastTournaments: TournamentWinnerRecord[];
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  kind: 'TEXT' | 'SYSTEM';
  createdAt: number;
}

export interface RoomPlayerView {
  slot: 1 | 2;
  userId: string | null;
  displayName: string;
  level: number;
  elo: number;
  cueId: string;
  fxId: string;
  isBot: boolean;
}

export interface RoomSnapshot {
  id: string;
  mode: 'BOT' | 'FRIEND' | 'TOURNAMENT' | 'PRACTICE';
  gameType: GameType;
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  players: { 1: RoomPlayerView | null; 2: RoomPlayerView | null };
  balls: BallState[];
  currentPlayer: 1 | 2;
  player1Group: BallGroup | null;
  player2Group: BallGroup | null;
  isBreakShot: boolean;
  ballInHand: boolean;
  winner: 1 | 2 | null;
  winReason: string | null;
  verifiedShots: number;
  chat: ChatMessage[];
}

export type ArenaScene = 'lounge' | 'garage';
export type MusicTrackId = 'lounge_jazz' | 'garage_synth' | 'lofi_focus' | 'funk_club';
export type PowerBarPosition = 'left' | 'right' | 'top' | 'bottom';

export interface VisualSettings {
  fxIntensity: 'low' | 'medium' | 'high';
  performanceMode: 'auto' | 'eco' | 'ultra';
  screenShake: boolean;
  muted: boolean;
  tableThemeId: string;
  language: LanguageCode;
  arenaScene: ArenaScene;
  musicEnabled: boolean;
  musicTrackId: MusicTrackId;
  musicVolume: number;
  powerBarPosition: PowerBarPosition;
}

export interface ServerStatus {
  gameEnabled: boolean;
  aimGuideLength: 'short' | 'standard' | 'extended';
  hasOwner: boolean;
  hasOwnerPasscode: boolean;
  hasOwner2fa: boolean;
  maintenanceMessage: string;
}

export type ActiveModal =
  | null
  | 'AUTH'
  | 'SHOP'
  | 'LEADERBOARD'
  | 'FRIEND_ROOM'
  | 'PROFILE'
  | 'INSPECT_PLAYER'
  | 'OWNER';
