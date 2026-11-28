import React, { useEffect, useState } from 'react';
import { Flame, ShieldCheck, Sparkles, Trophy, UserCheck, UserMinus, UserPlus, X } from 'lucide-react';
import { getCueSkin, getHitFxSkin, getTableTheme } from '../shared/billiard';
import type { InspectedPlayerProfile, UserProfile } from '../types/game';
import { TRANSLATIONS, type LanguageCode } from '../i18n/translations';

interface PlayerProfileModalProps {
  targetId: string | null;
  fallbackBot?: {
    displayName: string;
    level: number;
    elo: number;
    cueId: string;
    fxId: string;
  } | null;
  currentUser: UserProfile | null;
  authToken: string | null;
  language: LanguageCode;
  onUserUpdated: (user: UserProfile) => void;
  onOpenAuth: () => void;
  onClose: () => void;
}

export const PlayerProfileModal: React.FC<PlayerProfileModalProps> = ({
  targetId,
  fallbackBot,
  currentUser,
  authToken,
  language,
  onUserUpdated,
  onOpenAuth,
  onClose,
}) => {
  const t = TRANSLATIONS[language];
  const [profile, setProfile] = useState<InspectedPlayerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!targetId) {
      setLoading(false);
      setProfile(null);
      return;
    }
    setLoading(true);
    setNotice(null);
    fetch(`/api/players/${encodeURIComponent(targetId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Not found');
        const data = await res.json();
        if (!cancelled) setProfile(data.player ?? null);
      })
      .catch(() => {
        if (!cancelled) setProfile(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [targetId]);

  const isFriend = Boolean(profile && currentUser?.friends?.includes(profile.id));
  const isSelf = Boolean(profile && currentUser?.id === profile.id);

  async function toggleFriend(action: 'add' | 'remove') {
    if (!profile) return;
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`/api/friends/${action}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ targetId: profile.id }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        onUserUpdated(data.user);
        setNotice(action === 'add' ? `${profile.displayName} ditambahkan ke daftar teman.` : `${profile.displayName} dihapus dari daftar teman.`);
      } else {
        setNotice(data.error || 'Gagal memperbarui daftar teman.');
      }
    } catch {
      setNotice('Gagal menghubungi server.');
    } finally {
      setBusy(false);
    }
  }

  const cue = getCueSkin(profile?.equippedCueId ?? fallbackBot?.cueId ?? 'classic_maple');
  const fx = getHitFxSkin(profile?.equippedFxId ?? fallbackBot?.fxId ?? 'classic_chalk');
  const table = getTableTheme(profile?.equippedTableId ?? 'slate_ash_grey');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#17191E] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/8 px-6 py-4">
          <h2 className="font-display text-xl font-semibold text-[#F2EDE6]">{t.viewProfile}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-[#A69F95] hover:bg-white/10 hover:text-[#F2EDE6] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {loading ? (
            <div className="py-10 text-center text-xs text-[#A69F95]">Memuat profil pemain...</div>
          ) : profile ? (
            <>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-sans text-2xl font-bold text-[#F2EDE6]">{profile.displayName}</h3>
                    {profile.isVerifiedClean && (
                      <ShieldCheck className="h-4 w-4 text-[#5C9E7E] shrink-0" />
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-[#A69F95]">
                    <span>@{profile.username}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#D8B878] font-medium">{profile.rankTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-nums">Lv.{profile.level}</span>
                  </div>
                </div>

                {!isSelf && (
                  isFriend ? (
                    <button
                      disabled={busy}
                      onClick={() => toggleFriend('remove')}
                      className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#F2EDE6] hover:bg-rose-950/40 hover:border-rose-400/30 transition-colors whitespace-nowrap"
                    >
                      <UserMinus className="h-3.5 w-3.5 text-rose-300" />
                      {t.removeFriend}
                    </button>
                  ) : (
                    <button
                      disabled={busy}
                      onClick={() => toggleFriend('add')}
                      className="flex items-center gap-1.5 rounded-lg bg-[#5C9E7E] px-3.5 py-1.5 text-xs font-semibold text-[#111216] hover:bg-[#6DB08F] transition-colors whitespace-nowrap"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      {t.addFriend}
                    </button>
                  )
                )}
              </div>

              {notice && (
                <div className="rounded-lg border border-[#5C9E7E]/30 bg-[#5C9E7E]/10 px-3.5 py-2 text-xs text-[#E3EFE8]">
                  {notice}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/8 bg-[#121418] p-3">
                  <div className="text-[11px] text-[#A69F95]">Rating ELO</div>
                  <div className="mt-1 font-mono-nums text-lg font-bold text-[#F2EDE6]">{profile.elo}</div>
                </div>
                <div className="rounded-xl border border-white/8 bg-[#121418] p-3">
                  <div className="text-[11px] text-[#A69F95]">Menang / Kalah</div>
                  <div className="mt-1 font-mono-nums text-lg font-bold text-[#7BC09D]">
                    {profile.wins} / {profile.losses}
                  </div>
                </div>
                <div className="rounded-xl border border-white/8 bg-[#121418] p-3">
                  <div className="text-[11px] text-[#A69F95]">Win Streak</div>
                  <div className="mt-1 font-mono-nums text-base font-bold text-[#D8B878] flex items-center gap-1.5">
                    <Flame className="h-4 w-4" />
                    {profile.winStreak} <span className="text-xs font-normal text-[#A69F95]">(Best {profile.bestStreak})</span>
                  </div>
                </div>
                <div className="rounded-xl border border-white/8 bg-[#121418] p-3">
                  <div className="text-[11px] text-[#A69F95]">Turnamen Pekan Ini</div>
                  <div className="mt-1 font-mono-nums text-base font-bold text-[#F2EDE6] flex items-center gap-1.5">
                    <Trophy className="h-4 w-4 text-[#D8B878]" />
                    {profile.weeklyPoints} pts
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-white/8 bg-[#121418] p-4 space-y-2 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-[#A69F95]">{t.activeCue}</span>
                  <span className="font-medium text-[#F2EDE6]">{cue.name}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#A69F95]">{t.activeFx}</span>
                  <span className="font-medium text-[#D8B878] flex items-center gap-1">
                    <Sparkles className="h-3 w-3" />
                    {fx.name}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#A69F95]">{t.activeTable}</span>
                  <span className="font-medium text-[#F2EDE6]">{table.name}</span>
                </div>
              </div>

              {isFriend && (
                <div className="flex items-center gap-2 text-xs text-[#7BC09D]">
                  <UserCheck className="h-4 w-4" />
                  <span>{t.alreadyFriend}</span>
                </div>
              )}
            </>
          ) : fallbackBot ? (
            <div className="space-y-4">
              <div>
                <h3 className="font-sans text-2xl font-bold text-[#F2EDE6]">{fallbackBot.displayName}</h3>
                <p className="text-xs text-[#A69F95] mt-1">
                  Club AI Sparring · Lv.{fallbackBot.level} · ELO {fallbackBot.elo}
                </p>
              </div>
              <div className="rounded-xl border border-white/8 bg-[#121418] p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#A69F95]">{t.activeCue}</span>
                  <span className="font-medium text-[#F2EDE6]">{cue.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#A69F95]">{t.activeFx}</span>
                  <span className="font-medium text-[#D8B878]">{fx.name}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-[#A69F95]">
              Pemain tamu belum mendaftarkan akun permanen.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
