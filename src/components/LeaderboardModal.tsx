import React, { useEffect, useState } from 'react';
import { Crown, Flame, ShieldCheck, Swords, Trophy, UserPlus, X } from 'lucide-react';
import { getCueSkin } from '../shared/billiard';
import type { LeaderboardSnapshot, UserProfile } from '../types/game';

interface LeaderboardModalProps {
  initialTab?: 'global' | 'tournament';
  snapshot: LeaderboardSnapshot | null;
  currentUser: UserProfile | null;
  onStartTournamentMatch: () => void;
  onInspectPlayer?: (userId: string) => void;
  onClose: () => void;
}

function formatCountdown(endsAt: number): string {
  const diff = Math.max(0, endsAt - Date.now());
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  return `${days}h ${hours}j ${mins}m`;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  initialTab = 'global',
  snapshot,
  currentUser,
  onStartTournamentMatch,
  onInspectPlayer,
  onClose,
}) => {
  const [tab, setTab] = useState<'global' | 'tournament'>(initialTab);
  const [countdown, setCountdown] = useState(() => (snapshot ? formatCountdown(snapshot.weekEndsAt) : '--'));

  useEffect(() => {
    if (!snapshot) return;
    setCountdown(formatCountdown(snapshot.weekEndsAt));
    const id = setInterval(() => {
      setCountdown(formatCountdown(snapshot.weekEndsAt));
    }, 30000);
    return () => clearInterval(id);
  }, [snapshot]);

  const rows = tab === 'global' ? snapshot?.globalTop ?? [] : snapshot?.weeklyTop ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-white/10 bg-[#17191E] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/8 px-6 py-4">
          <div className="flex items-center gap-3">
            <Trophy className="h-5 w-5 text-[#D8B878]" />
            <h2 className="font-display text-xl font-semibold text-[#F2EDE6]">Papan Peringkat Real-Time & Turnamen Mingguan</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg p-1.5 text-[#A69F95] hover:bg-white/10 hover:text-[#F2EDE6] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="border-b border-white/8 px-6 py-3 bg-[#121418] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('global')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'global' ? 'bg-[#5C9E7E] text-[#111216]' : 'text-[#A69F95] hover:text-[#F2EDE6] hover:bg-white/5'
              }`}
            >
              Peringkat Global (ELO)
            </button>
            <button
              onClick={() => setTab('tournament')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                tab === 'tournament' ? 'bg-[#D8B878] text-[#111216]' : 'text-[#A69F95] hover:text-[#F2EDE6] hover:bg-white/5'
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              Turnamen Mingguan ({snapshot?.currentWeekId ?? 'Aktif'})
            </button>
          </div>
          <div className="text-xs text-[#A69F95] font-mono-nums">
            Reset Mingguan: <span className="text-[#D8B878] font-semibold">{countdown}</span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Weekly Tournament Prize Banner */}
          {tab === 'tournament' && (
            <div className="rounded-xl border border-[#D8B878]/25 bg-[#121418] p-5 grid grid-cols-1 md:grid-cols-[140px_1fr] gap-5 items-center">
              <div className="w-32 h-32 mx-auto md:mx-0 rounded-xl overflow-hidden border border-[#D8B878]/20 bg-black shrink-0">
                <img
                  src="/src/assets/images/trophy_weekly_cup_1795754633536.jpg"
                  alt="Piala Turnamen Mingguan Royal 8-Ball"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#F2EDE6]">
                      Kejuaraan Mingguan — Hadiah Eksklusif Top 3
                    </h3>
                    <p className="text-xs text-[#A69F95] mt-0.5">
                      Kumpulkan Poin Mingguan dari setiap laga (+100 poin menang Turnamen, +45 poin menang reguler).
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      onStartTournamentMatch();
                      onClose();
                    }}
                    className="flex items-center gap-2 rounded-xl bg-[#D8B878] px-4 py-2 text-xs font-bold text-[#111216] hover:bg-[#E4C78D] transition-colors whitespace-nowrap"
                  >
                    <Swords className="h-4 w-4" />
                    Main Laga Turnamen
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[#D8B878]/30 bg-[#D8B878]/8 p-2.5">
                    <div className="font-semibold text-[#D8B878]">Juara 1</div>
                    <div className="text-[#CFC8BE] mt-0.5">Grandmaster Crown Cue + Aurora FX + 5.000 Koin</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#17191E] p-2.5">
                    <div className="font-semibold text-[#F2EDE6]">Juara 2</div>
                    <div className="text-[#A69F95] mt-0.5">Champion Aurora FX + 2.500 Koin</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#17191E] p-2.5">
                    <div className="font-semibold text-[#C89F74]">Juara 3</div>
                    <div className="text-[#A69F95] mt-0.5">1.200 Koin Eksklusif</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Standings Table */}
          <div className="rounded-xl border border-white/8 bg-[#121418] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/8 bg-[#14171C] text-[#A69F95]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">#</th>
                    <th className="px-4 py-3 font-semibold">Pemain (Klik untuk Profil / Teman)</th>
                    <th className="px-4 py-3 font-semibold">Level / Cue</th>
                    <th className="px-4 py-3 font-semibold text-right">
                      {tab === 'global' ? 'Rating ELO' : 'Poin Mingguan'}
                    </th>
                    <th className="px-4 py-3 font-semibold text-right">Menang / Kalah</th>
                    <th className="px-4 py-3 font-semibold text-right">Win Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center">
                        <div className="mx-auto max-w-sm space-y-1.5">
                          <div className="text-sm font-semibold text-[#F2EDE6]">
                            Papan Peringkat Masih Kosong
                          </div>
                          <p className="text-xs text-[#A69F95]">
                            Belum ada pemain yang menyelesaikan pertandingan. Daftar akun dan mainkan laga pertama untuk menempati posisi #1!
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    rows.map((entry, idx) => {
                      const rank = idx + 1;
                      const isSelf = currentUser?.id === entry.id;
                      const cue = getCueSkin(entry.equippedCueId);
                      return (
                        <tr
                          key={entry.id}
                          onClick={() => onInspectPlayer?.(entry.id)}
                          className={`transition-colors ${onInspectPlayer ? 'cursor-pointer' : ''} ${
                            isSelf ? 'bg-[#5C9E7E]/12' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <td className="px-4 py-3 font-mono-nums font-bold">
                            <span
                              className={
                                rank === 1
                                  ? 'text-[#D8B878]'
                                  : rank === 2
                                    ? 'text-[#F2EDE6]'
                                    : rank === 3
                                      ? 'text-[#C89F74]'
                                      : 'text-[#6E685F]'
                              }
                            >
                              {rank}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[#F2EDE6] hover:text-[#D8B878] transition-colors">
                                {entry.displayName} {isSelf ? '(Anda)' : ''}
                              </span>
                              {entry.isVerifiedClean && (
                                <span title="Terverifikasi Anti-Cheat" className="inline-flex shrink-0">
                                  <ShieldCheck className="h-3.5 w-3.5 text-[#5C9E7E]" />
                                </span>
                              )}
                              {entry.winStreak >= 3 && (
                                <span className="flex items-center gap-0.5 text-[11px] font-mono-nums text-[#D8B878]">
                                  <Flame className="h-3 w-3" />
                                  {entry.winStreak}
                                </span>
                              )}
                              {!isSelf && onInspectPlayer && (
                                <UserPlus className="h-3 w-3 text-[#6E685F] ml-1" />
                              )}
                            </div>
                            <div className="text-[11px] text-[#6E685F]">
                              @{entry.username} · {entry.rankTitle}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#CFC8BE]">
                            <div className="font-mono-nums">Lv. {entry.level}</div>
                            <div className="text-[11px] text-[#6E685F] truncate max-w-[150px]">{cue.name}</div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono-nums font-bold text-[#F2EDE6]">
                            {tab === 'global' ? entry.elo : `${entry.weeklyPoints} pts`}
                          </td>
                          <td className="px-4 py-3 text-right font-mono-nums text-[#CFC8BE]">
                            {entry.wins}W / {entry.losses}L
                          </td>
                          <td className="px-4 py-3 text-right font-mono-nums text-[#7BC09D]">
                            {entry.winRate}%
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {tab === 'tournament' && snapshot && snapshot.pastTournaments.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-[#CFC8BE]">Pemenang Pekan Sebelumnya</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {snapshot.pastTournaments.slice(0, 2).map((t) => (
                  <div key={t.weekId} className="rounded-xl border border-white/8 bg-[#121418] p-3.5 text-xs space-y-2">
                    <div className="font-mono-nums font-semibold text-[#D8B878]">{t.weekId}</div>
                    {t.winners.map((w) => (
                      <div key={w.userId} className="flex justify-between gap-2 text-[#CFC8BE]">
                        <span>#{w.rank} {w.displayName}</span>
                        <span className="font-mono-nums text-[#A69F95]">{w.weeklyPoints} pts</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
