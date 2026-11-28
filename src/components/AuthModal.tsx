import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Lock, LogOut, ShieldCheck, Trophy, User, UserMinus, Users, X } from 'lucide-react';
import { TRANSLATIONS, type LanguageCode } from '../i18n/translations';
import type { FriendSummary, UserProfile } from '../types/game';

interface AuthModalProps {
  mode: 'AUTH' | 'PROFILE';
  user: UserProfile | null;
  authToken?: string | null;
  language?: LanguageCode;
  onClose: () => void;
  onAuthSuccess: (user: UserProfile, token: string) => void;
  onUserUpdated?: (user: UserProfile) => void;
  onInspectPlayer?: (userId: string) => void;
  onLogout: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  mode,
  user,
  authToken,
  language = 'id',
  onClose,
  onAuthSuccess,
  onUserUpdated,
  onInspectPlayer,
  onLogout,
}) => {
  const t = TRANSLATIONS[language];
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [friends, setFriends] = useState<FriendSummary[]>([]);

  useEffect(() => {
    if (!user) {
      setFriends([]);
      return;
    }
    const headers: Record<string, string> = {};
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    fetch('/api/friends', { headers })
      .then((r) => (r.ok ? r.json() : { friends: [] }))
      .then((data) => {
        if (Array.isArray(data.friends)) setFriends(data.friends);
      })
      .catch(() => {});
  }, [user, authToken]);

  async function handleRemoveFriend(targetId: string) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/friends/remove', {
        method: 'POST',
        headers,
        body: JSON.stringify({ targetId }),
      });
      const data = await res.json();
      if (res.ok) {
        if (Array.isArray(data.friends)) setFriends(data.friends);
        if (data.user && onUserUpdated) onUserUpdated(data.user);
      }
    } catch {
      // ignore
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const cleanUsername = username.trim().replace(/^@/, '');
      const cleanDisplay = displayName.trim();
      const endpoint = tab === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        tab === 'login'
          ? { username: cleanUsername, password }
          : { username: cleanUsername, displayName: cleanDisplay || cleanUsername, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Terjadi kesalahan autentikasi.');
      } else {
        onAuthSuccess(data.user, data.token);
        onClose();
      }
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
      <div className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#17191E] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/8 px-6 py-4">
          <div className="flex items-center gap-3">
            <User className="h-5 w-5 text-[#7BC09D]" />
            <h2 className="font-display text-xl font-semibold text-[#F2EDE6]">
              {user && mode === 'PROFILE' ? 'Profil & Statistik Pemain' : 'Akun Royal 8-Ball Club'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg p-1.5 text-[#A69F95] hover:bg-white/10 hover:text-[#F2EDE6] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {user ? (
          <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/8 pb-5">
              <div>
                <h3 className="font-sans text-2xl font-bold text-[#F2EDE6]">{user.displayName}</h3>
                <div className="mt-1 flex items-center gap-2 text-xs text-[#A69F95]">
                  <span>@{user.username}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#D8B878] font-medium">{user.rankTitle}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-nums">Level {user.level}</span>
                </div>
              </div>
              <button
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-[#F2EDE6] hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                <LogOut className="h-4 w-4" />
                Keluar Akun
              </button>
            </div>

            {/* Level XP Bar */}
            <div>
              <div className="flex items-center justify-between text-xs text-[#CFC8BE] mb-2">
                <span className="font-medium">Progres Level Akun {user.level}</span>
                <span className="font-mono-nums text-[#A69F95]">
                  {user.currentLevelXp} / {user.nextLevelXp} XP
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#5C9E7E] transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.round((user.currentLevelXp / Math.max(1, user.nextLevelXp)) * 100))}%`,
                  }}
                />
              </div>
              <p className="mt-1.5 text-xs text-[#A69F95]">
                Setiap kenaikan level memberikan bonus 150 Koin dan membuka item baru di Toko.
              </p>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-white/8 bg-[#121418] p-3">
                <div className="text-xs text-[#A69F95]">Rating ELO</div>
                <div className="mt-1 font-mono-nums text-lg font-bold text-[#F2EDE6]">{user.elo}</div>
              </div>
              <div className="rounded-xl border border-white/8 bg-[#121418] p-3">
                <div className="text-xs text-[#A69F95]">Menang / Kalah</div>
                <div className="mt-1 font-mono-nums text-lg font-bold text-[#7BC09D]">
                  {user.wins} / {user.losses}
                </div>
              </div>
              <div className="rounded-xl border border-white/8 bg-[#121418] p-3">
                <div className="text-xs text-[#A69F95]">Win Streak</div>
                <div className="mt-1 font-mono-nums text-lg font-bold text-[#D8B878]">
                  {user.winStreak} <span className="text-xs font-normal text-[#6E685F]">(Best {user.bestStreak})</span>
                </div>
              </div>
              <div className="rounded-xl border border-white/8 bg-[#121418] p-3">
                <div className="text-xs text-[#A69F95]">Poin Mingguan</div>
                <div className="mt-1 font-mono-nums text-lg font-bold text-sky-300">{user.weeklyPoints}</div>
              </div>
            </div>

            {/* Friends List */}
            <div>
              <h4 className="text-sm font-semibold text-[#F2EDE6] mb-3 flex items-center gap-2">
                <Users className="h-4 w-4 text-[#7BC09D]" />
                {t.friendsTitle} ({friends.length})
              </h4>
              {friends.length === 0 ? (
                <p className="text-xs text-[#A69F95] py-3.5 px-4 text-center border border-white/8 bg-[#121418] rounded-xl">
                  Belum ada teman ditambahkan. Klik nama pemain di Papan Peringkat atau saat bertanding untuk berteman.
                </p>
              ) : (
                <div className="divide-y divide-white/5 border border-white/8 rounded-xl overflow-hidden bg-[#121418]">
                  {friends.map((f) => (
                    <div key={f.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                      <button
                        type="button"
                        onClick={() => onInspectPlayer?.(f.id)}
                        className="text-left hover:text-[#D8B878] transition-colors"
                      >
                        <div className="font-semibold text-[#F2EDE6]">{f.displayName}</div>
                        <div className="text-[11px] text-[#A69F95]">
                          @{f.username} · Lv.{f.level} · ELO {f.elo}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveFriend(f.id)}
                        title={t.removeFriend}
                        className="rounded-lg p-1.5 text-[#A69F95] hover:bg-rose-950/40 hover:text-rose-300 transition-colors"
                      >
                        <UserMinus className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Anti-Cheat Fair Play Status */}
            <div className="rounded-xl border border-[#5C9E7E]/25 bg-[#5C9E7E]/8 p-4 flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-[#7BC09D] shrink-0 mt-0.5" />
              <div className="text-xs text-[#CFC8BE] space-y-1">
                <div className="font-semibold text-[#A5D6BE] flex items-center gap-2">
                  <span>Perlindungan Anti-Cheat Server Aktif</span>
                  <span className="font-mono-nums text-[#A69F95]">
                    ({user.antiCheatCleanMatches} laga terverifikasi · {user.antiCheatFlags} pelanggaran)
                  </span>
                </div>
                <p className="text-[#A69F95] leading-relaxed">
                  Setiap pukulan, giliran, fisika benturan bola, dan hadiah koin/XP dihitung ulang secara deterministik di server untuk mencegah manipulasi kecepatan atau skor.
                </p>
              </div>
            </div>

            {/* Recent Match History */}
            <div>
              <h4 className="text-sm font-semibold text-[#F2EDE6] mb-3 flex items-center gap-2">
                <Trophy className="h-4 w-4 text-[#D8B878]" />
                Riwayat Pertandingan Terbaru
              </h4>
              {user.matchHistory.length === 0 ? (
                <p className="text-xs text-[#A69F95] py-4 text-center border border-white/8 bg-[#121418] rounded-xl">
                  Belum ada pertandingan tercatat. Mulai bermain untuk mencatat statistik Anda.
                </p>
              ) : (
                <div className="divide-y divide-white/5 border border-white/8 rounded-xl overflow-hidden bg-[#121418]">
                  {user.matchHistory.slice(0, 6).map((m) => (
                    <div key={m.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CheckCircle2 className={`h-4 w-4 shrink-0 ${m.won ? 'text-[#7BC09D]' : 'text-rose-400'}`} />
                        <div className="truncate">
                          <span className="font-medium text-[#F2EDE6]">{m.won ? 'Menang' : 'Kalah'} vs {m.opponentName}</span>
                          <div className="text-[#A69F95]">
                            {m.mode === 'TOURNAMENT'
                              ? 'Turnamen'
                              : m.mode === 'FRIEND'
                                ? 'Lawan Teman'
                                : m.mode === 'PRACTICE'
                                  ? 'Latihan'
                                  : 'Club AI'}{' '}
                            · {m.verifiedShots} pukulan sah
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono-nums shrink-0 ml-3">
                        <div className={m.eloDelta >= 0 ? 'text-[#7BC09D]' : 'text-rose-400'}>
                          {m.mode === 'PRACTICE'
                            ? `+${m.xpEarned} XP`
                            : m.eloDelta >= 0
                              ? `+${m.eloDelta} ELO`
                              : `${m.eloDelta} ELO`}
                        </div>
                        <div className="text-[#D8B878]">
                          +{m.coinsEarned} Koin{m.mode !== 'PRACTICE' ? ` · +${m.xpEarned} XP` : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div className="flex items-center gap-1 p-1 bg-[#121418] rounded-xl border border-white/8">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  tab === 'login' ? 'bg-[#5C9E7E] text-[#111216]' : 'text-[#A69F95] hover:text-[#F2EDE6]'
                }`}
              >
                Masuk Akun
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  tab === 'register' ? 'bg-[#5C9E7E] text-[#111216]' : 'text-[#A69F95] hover:text-[#F2EDE6]'
                }`}
              >
                Daftar Baru (+800 Koin)
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-400/35 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#CFC8BE] mb-1.5">
                  {tab === 'login' ? 'Username atau Nama Tampilan' : 'Username (tanpa spasi, untuk login)'}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="contoh: budi_pool88"
                  className="w-full rounded-xl border border-white/10 bg-[#111216] px-3.5 py-2.5 text-sm text-[#F2EDE6] placeholder:text-[#6E685F] focus:border-[#5C9E7E] focus:outline-none"
                />
              </div>

              {tab === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-[#CFC8BE] mb-1.5">Nama Tampilan</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={24}
                    autoComplete="nickname"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Nama Anda di papan peringkat"
                    className="w-full rounded-xl border border-white/10 bg-[#111216] px-3.5 py-2.5 text-sm text-[#F2EDE6] placeholder:text-[#6E685F] focus:border-[#5C9E7E] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#CFC8BE] mb-1.5">Kata Sandi</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#A69F95]" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    maxLength={72}
                    autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-xl border border-white/10 bg-[#111216] pl-10 pr-3.5 py-2.5 text-sm text-[#F2EDE6] placeholder:text-[#6E685F] focus:border-[#5C9E7E] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/8 bg-[#121418] p-3 text-xs text-[#A69F95] flex items-center gap-2.5">
              <Award className="h-4 w-4 text-[#D8B878] shrink-0" />
              <span>Simpan statistik ELO, level akun, teman, skin cue, efek visual, dan poin turnamen secara permanen.</span>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#5C9E7E] py-2.5 text-sm font-semibold text-[#111216] hover:bg-[#6DB08F] disabled:opacity-50 transition-colors"
            >
              {loading ? 'Memproses...' : tab === 'login' ? 'Masuk & Simpan Statistik' : 'Buat Akun Sekarang'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
