import React, { useState } from 'react';
import { Car, Check, Coins, Cpu, Globe2, LayoutPanelLeft, Lock, Music, Palette, ShoppingBag, Sliders, Sparkles, Trophy, Volume2, X } from 'lucide-react';
import { CUE_SKINS, HIT_FX_SKINS, TABLE_THEMES, type CueSkin } from '../shared/billiard';
import { LANGUAGES, TRANSLATIONS } from '../i18n/translations';
import type { PowerBarPosition, UserProfile, VisualSettings } from '../types/game';
import { MUSIC_TRACKS, soundEngine } from '../utils/audio';

interface ShopModalProps {
  initialTab?: 'cues' | 'fx' | 'tables' | 'settings';
  user: UserProfile | null;
  authToken: string | null;
  visualSettings: VisualSettings;
  serverAimGuideLength: 'short' | 'standard' | 'extended';
  onUpdateVisualSettings: (next: VisualSettings) => void;
  onUserUpdated: (user: UserProfile) => void;
  onOpenAuth: () => void;
  onClose: () => void;
}

const CuePreviewSvg: React.FC<{ cue: CueSkin }> = ({ cue }) => {
  if (cue.id === 'svb_carbon_premium') {
    return (
      <svg viewBox="0 0 320 28" className="w-full h-7" aria-hidden="true">
        <defs>
          <linearGradient id="svbBlueGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#123258" />
            <stop offset="38%" stopColor="#3B82C4" />
            <stop offset="68%" stopColor="#1D518A" />
            <stop offset="100%" stopColor="#0E2542" />
          </linearGradient>
          <linearGradient id="svbChromeGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#64748B" />
            <stop offset="35%" stopColor="#F8FAFC" />
            <stop offset="65%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <linearGradient id="svbCarbonGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0F1218" />
            <stop offset="35%" stopColor="#323846" />
            <stop offset="70%" stopColor="#171A21" />
            <stop offset="100%" stopColor="#0A0C10" />
          </linearGradient>
        </defs>
        {/* Black rubber bumper */}
        <rect x="3" y="10" width="4" height="8" rx="1.5" fill="#090B0F" />
        {/* Polished stainless butt cap */}
        <rect x="7" y="8.8" width="9" height="10.4" rx="1" fill="url(#svbChromeGrad)" />
        {/* Sapphire blue butt sleeve */}
        <rect x="16" y="8.8" width="17" height="10.4" fill="url(#svbBlueGrad)" />
        {/* Lower segmented chrome check ring */}
        <rect x="33" y="8.9" width="5" height="10.2" fill="url(#svbChromeGrad)" />
        <rect x="34.5" y="10.2" width="2" height="2" fill="#1E293B" />
        <rect x="34.5" y="15.8" width="2" height="2" fill="#1E293B" />
        {/* Textured black linen wrap */}
        <rect x="38" y="9" width="54" height="10" fill="#13161C" />
        <line x1="40" y1="11.5" x2="90" y2="11.5" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        {/* Upper segmented chrome check ring */}
        <rect x="92" y="9.1" width="5" height="9.8" fill="url(#svbChromeGrad)" />
        <rect x="93.5" y="10.4" width="2" height="2" fill="#1E293B" />
        <rect x="93.5" y="15.6" width="2" height="2" fill="#1E293B" />
        {/* Sapphire blue forearm with subtle signature accent */}
        <polygon points="97,9.1 152,10 152,18 97,18.9" fill="url(#svbBlueGrad)" />
        <line x1="115" y1="14" x2="134" y2="13.6" stroke="rgba(255,255,255,0.72)" strokeWidth="0.9" strokeLinecap="round" />
        {/* Chrome joint collar */}
        <rect x="152" y="10" width="8" height="8" fill="url(#svbChromeGrad)" />
        <rect x="155" y="10" width="1.2" height="8" fill="#0F172A" />
        {/* Matte carbon shaft */}
        <polygon points="160,10.1 294,11.6 294,16.4 160,17.9" fill="url(#svbCarbonGrad)" />
        {/* Thin white low-deflection ferrule & tip */}
        <rect x="294" y="11.6" width="9" height="4.8" fill="#F8FAFC" />
        <rect x="303" y="11.6" width="6" height="4.8" rx="1" fill="#1E3A8A" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 320 28" className="w-full h-7" aria-hidden="true">
      <rect x="4" y="9" width="76" height="10" rx="2" fill={cue.colors.butt} />
      <rect x="4" y="9" width="8" height="10" rx="1" fill={cue.colors.inlay} />
      <rect x="80" y="9.5" width="64" height="9" fill={cue.colors.wrap} />
      <rect x="144" y="9.5" width="7" height="9" fill={cue.colors.inlay} />
      <polygon points="151,10 292,11.5 292,16.5 151,18" fill={cue.colors.shaft} />
      <rect x="292" y="11.5" width="12" height="5" fill={cue.colors.ferrule} />
      <rect x="304" y="11.5" width="6" height="5" rx="1" fill={cue.colors.tip} />
    </svg>
  );
};

export const ShopModal: React.FC<ShopModalProps> = ({
  initialTab = 'cues',
  user,
  authToken,
  visualSettings,
  serverAimGuideLength,
  onUpdateVisualSettings,
  onUserUpdated,
  onOpenAuth,
  onClose,
}) => {
  const [tab, setTab] = useState<'cues' | 'fx' | 'tables' | 'settings'>(initialTab);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const t = TRANSLATIONS[visualSettings.language];

  async function callShopApi(endpoint: string, payload: Record<string, string>, itemId: string, okText: string) {
    if (!user) {
      onOpenAuth();
      return;
    }
    setBusyId(itemId);
    setNotice(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Transaksi gagal.' });
      } else if (data.user) {
        onUserUpdated(data.user);
        setNotice({ type: 'ok', text: okText });
      }
    } catch {
      setNotice({ type: 'err', text: 'Gagal menghubungi server toko.' });
    } finally {
      setBusyId(null);
    }
  }

  async function selectTableTheme(tableId: string, tableName: string) {
    onUpdateVisualSettings({ ...visualSettings, tableThemeId: tableId });
    setNotice({ type: 'ok', text: `${tableName} diterapkan ke meja!` });
    if (user) {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch('/api/shop/equip-table', {
          method: 'POST',
          headers,
          body: JSON.stringify({ tableId }),
        });
        const data = await res.json();
        if (res.ok && data.user) {
          onUserUpdated(data.user);
        }
      } catch {
        // Local table theme already applied seamlessly
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-white/10 bg-[#17191E] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/8 px-6 py-4">
          <div className="flex items-center gap-3">
            <ShoppingBag className="h-5 w-5 text-[#D8B878]" />
            <h2 className="font-display text-xl font-semibold text-[#F2EDE6]">{t.navShop}</h2>
          </div>
          <div className="flex items-center gap-4">
            {user ? (
              <div className="flex items-center gap-3 text-xs text-[#CFC8BE]">
                <span className="flex items-center gap-1.5 font-mono-nums font-bold text-[#D8B878]">
                  <Coins className="h-4 w-4" />
                  {user.coins.toLocaleString()} Koin
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-nums text-[#A69F95]">Level {user.level}</span>
              </div>
            ) : (
              <button
                onClick={onOpenAuth}
                className="rounded-xl bg-[#5C9E7E] px-3.5 py-1.5 text-xs font-semibold text-[#111216] hover:bg-[#6DB08F] transition-colors whitespace-nowrap"
              >
                {t.navLogin}
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Tutup"
              className="rounded-lg p-1.5 text-[#A69F95] hover:bg-white/10 hover:text-[#F2EDE6] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Segmented Navigation */}
        <div className="border-b border-white/8 px-6 py-3 bg-[#121418] flex items-center gap-2 overflow-x-auto">
          <button
            onClick={() => setTab('cues')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'cues' ? 'bg-[#5C9E7E] text-[#111216]' : 'text-[#A69F95] hover:text-[#F2EDE6] hover:bg-white/5'
            }`}
          >
            {t.tabCues}
          </button>
          <button
            onClick={() => setTab('fx')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              tab === 'fx' ? 'bg-[#5C9E7E] text-[#111216]' : 'text-[#A69F95] hover:text-[#F2EDE6] hover:bg-white/5'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {t.tabFx}
          </button>
          <button
            onClick={() => setTab('tables')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              tab === 'tables' ? 'bg-[#5C9E7E] text-[#111216]' : 'text-[#A69F95] hover:text-[#F2EDE6] hover:bg-white/5'
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            {t.tabTables}
          </button>
          <button
            onClick={() => setTab('settings')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              tab === 'settings' ? 'bg-[#5C9E7E] text-[#111216]' : 'text-[#A69F95] hover:text-[#F2EDE6] hover:bg-white/5'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            {t.tabPerf}
          </button>
        </div>

        {notice && (
          <div
            className={`mx-6 mt-4 rounded-xl border px-4 py-2.5 text-xs ${
              notice.type === 'ok'
                ? 'border-[#5C9E7E]/35 bg-[#5C9E7E]/10 text-[#E3EFE8]'
                : 'border-rose-400/35 bg-rose-950/30 text-rose-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'cues' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {CUE_SKINS.map((cue) => {
                const owned = user ? user.ownedCueIds.includes(cue.id) : cue.id === 'classic_maple';
                const equipped = user ? user.equippedCueId === cue.id : cue.id === 'classic_maple';
                const levelLocked = user ? user.level < cue.minLevel : cue.minLevel > 1;
                const isExclusive = cue.exclusive === 'TOURNAMENT';

                return (
                  <div
                    key={cue.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                      equipped
                        ? 'border-[#5C9E7E]/55 bg-[#5C9E7E]/10'
                        : 'border-white/8 bg-[#121418]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display text-lg font-semibold text-[#F2EDE6]">{cue.name}</h3>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-[#A69F95]">
                            {isExclusive ? (
                              <span className="text-[#D8B878] flex items-center gap-1 font-medium">
                                <Trophy className="h-3.5 w-3.5" />
                                Eksklusif Juara 1 Mingguan
                              </span>
                            ) : (
                              <>
                                <span>Minimal Level {cue.minLevel}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-nums text-[#D8B878]">
                                  {cue.price === 0 ? 'Gratis' : `${cue.price.toLocaleString()} Koin`}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        {equipped && (
                          <span className="text-xs font-semibold text-[#7BC09D] flex items-center gap-1 whitespace-nowrap">
                            <Check className="h-3.5 w-3.5" />
                            Dipakai
                          </span>
                        )}
                      </div>

                      <div className="rounded-lg bg-[#0D0F13] border border-white/5 px-3 py-2">
                        <CuePreviewSvg cue={cue} />
                      </div>

                      <p className="text-xs text-[#A69F95] leading-relaxed">{cue.description}</p>

                      {/* Stat bars */}
                      <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                        <div>
                          <div className="flex justify-between text-[#A69F95] mb-1">
                            <span>Power</span>
                            <span className="font-mono-nums text-[#F2EDE6]">{cue.powerStat}/10</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full bg-[#D8B878]" style={{ width: `${cue.powerStat * 10}%` }} />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-[#A69F95] mb-1">
                            <span>Bidik</span>
                            <span className="font-mono-nums text-[#F2EDE6]">{cue.aimStat}/10</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full bg-[#5C9E7E]" style={{ width: `${cue.aimStat * 10}%` }} />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-[#A69F95] mb-1">
                            <span>Spin</span>
                            <span className="font-mono-nums text-[#F2EDE6]">{cue.spinStat}/10</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full bg-sky-300" style={{ width: `${cue.spinStat * 10}%` }} />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div>
                      {equipped ? (
                        <button
                          disabled
                          className="w-full rounded-xl border border-[#5C9E7E]/35 bg-[#5C9E7E]/15 py-2 text-xs font-semibold text-[#A5D6BE]"
                        >
                          Sedang Digunakan
                        </button>
                      ) : owned ? (
                        <button
                          disabled={busyId === cue.id}
                          onClick={() => callShopApi('/api/shop/equip-cue', { cueId: cue.id }, cue.id, `${cue.name} dipasang!`)}
                          className="w-full rounded-xl bg-white/10 py-2 text-xs font-semibold text-[#F2EDE6] hover:bg-white/15 transition-colors"
                        >
                          Pasang Cue Ini
                        </button>
                      ) : isExclusive ? (
                        <button
                          disabled
                          className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-[#D8B878]/25 bg-[#D8B878]/10 py-2 text-xs font-medium text-[#D8B878]"
                        >
                          <Trophy className="h-3.5 w-3.5" />
                          Menangkan Turnamen Mingguan
                        </button>
                      ) : (
                        <button
                          disabled={busyId === cue.id || (user !== null && (levelLocked || user.coins < cue.price))}
                          onClick={() => callShopApi('/api/shop/buy-cue', { cueId: cue.id }, cue.id, `Berhasil membeli ${cue.name}!`)}
                          className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-[#5C9E7E] py-2 text-xs font-semibold text-[#111216] hover:bg-[#6DB08F] disabled:bg-white/5 disabled:text-[#6E685F] transition-colors"
                        >
                          {levelLocked && user ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              Butuh Level {cue.minLevel}
                            </>
                          ) : (
                            <>Beli · {cue.price.toLocaleString()} Koin</>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'fx' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#D8B878]/20 bg-[#D8B878]/8 px-4 py-2.5 text-xs text-[#E8DEC8]">
                Tips: Saat bertanding, Anda dapat langsung menekan tombol keyboard <strong className="font-mono-nums text-[#D8B878]">R</strong> untuk mengganti efek visual pukulan yang sudah dimiliki!
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {HIT_FX_SKINS.map((fx) => {
                  const owned = user ? user.ownedFxIds.includes(fx.id) : fx.id === 'classic_chalk';
                  const equipped = user ? user.equippedFxId === fx.id : fx.id === 'classic_chalk';
                  const levelLocked = user ? user.level < fx.minLevel : fx.minLevel > 1;
                  const isExclusive = fx.exclusive === 'TOURNAMENT';

                  return (
                    <div
                      key={fx.id}
                      className={`rounded-xl border p-4 flex flex-col justify-between gap-4 ${
                        equipped
                          ? 'border-[#5C9E7E]/55 bg-[#5C9E7E]/10'
                          : 'border-white/8 bg-[#121418]'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display text-lg font-semibold text-[#F2EDE6]">{fx.name}</h3>
                            <div className="mt-0.5 flex items-center gap-2 text-xs text-[#A69F95]">
                              {isExclusive ? (
                                <span className="text-[#D8B878] font-medium">Eksklusif Top 3 Turnamen</span>
                              ) : (
                                <>
                                  <span>Minimal Level {fx.minLevel}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-nums text-[#D8B878]">
                                    {fx.price === 0 ? 'Gratis' : `${fx.price.toLocaleString()} Koin`}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-4 w-4 rounded-full border border-white/20"
                              style={{ backgroundColor: fx.primaryColor }}
                            />
                            <span
                              className="h-4 w-4 rounded-full border border-white/20"
                              style={{ backgroundColor: fx.secondaryColor }}
                            />
                          </div>
                        </div>
                        <p className="text-xs text-[#A69F95] leading-relaxed">{fx.description}</p>
                      </div>

                      <div>
                        {equipped ? (
                          <button
                            disabled
                            className="w-full rounded-xl border border-[#5C9E7E]/35 bg-[#5C9E7E]/15 py-2 text-xs font-semibold text-[#A5D6BE]"
                          >
                            Efek Aktif
                          </button>
                        ) : owned ? (
                          <button
                            disabled={busyId === fx.id}
                            onClick={() => callShopApi('/api/shop/equip-fx', { fxId: fx.id }, fx.id, `Efek ${fx.name} diaktifkan!`)}
                            className="w-full rounded-xl bg-white/10 py-2 text-xs font-semibold text-[#F2EDE6] hover:bg-white/15 transition-colors"
                          >
                            Gunakan Efek Ini
                          </button>
                        ) : isExclusive ? (
                          <button
                            disabled
                            className="w-full rounded-xl border border-[#D8B878]/25 bg-[#D8B878]/10 py-2 text-xs font-medium text-[#D8B878]"
                          >
                            Hadiah Top 3 Turnamen Mingguan
                          </button>
                        ) : (
                          <button
                            disabled={busyId === fx.id || (user !== null && (levelLocked || user.coins < fx.price))}
                            onClick={() => callShopApi('/api/shop/buy-fx', { fxId: fx.id }, fx.id, `Berhasil membeli ${fx.name}!`)}
                            className="w-full rounded-xl bg-[#5C9E7E] py-2 text-xs font-semibold text-[#111216] hover:bg-[#6DB08F] disabled:bg-white/5 disabled:text-[#6E685F] transition-colors"
                          >
                            {levelLocked && user ? `Butuh Level ${fx.minLevel}` : `Beli · ${fx.price.toLocaleString()} Koin`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'tables' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {TABLE_THEMES.map((theme) => {
                const active = visualSettings.tableThemeId === theme.id;
                return (
                  <div
                    key={theme.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                      active ? 'border-[#5C9E7E]/55 bg-[#5C9E7E]/10' : 'border-white/8 bg-[#121418]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-lg font-semibold text-[#F2EDE6]">{theme.name}</h3>
                        {active && (
                          <span className="text-xs font-semibold text-[#7BC09D] flex items-center gap-1">
                            <Check className="h-3.5 w-3.5" />
                            Dipakai
                          </span>
                        )}
                      </div>

                      {/* Mini Table Visual Preview */}
                      <div
                        className="h-24 w-full rounded-xl p-2.5 flex items-center justify-center border"
                        style={{
                          background: `linear-gradient(180deg, ${theme.railTop}, ${theme.railBottom})`,
                          borderColor: theme.trimColor,
                        }}
                      >
                        <div
                          className="w-full h-full rounded-md relative border flex items-center justify-center"
                          style={{
                            background: `radial-gradient(circle, ${theme.feltCenter}, ${theme.feltEdge})`,
                            borderColor: theme.cushionFill,
                          }}
                        >
                          <div className="h-3.5 w-3.5 rounded-full bg-[#F8FAFC] shadow" />
                          <div className="h-3.5 w-3.5 rounded-full bg-[#111827] ml-6 shadow flex items-center justify-center text-[7px] text-white font-bold">
                            8
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => selectTableTheme(theme.id, theme.name)}
                      className={`w-full rounded-xl py-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'border border-[#5C9E7E]/35 bg-[#5C9E7E]/15 text-[#A5D6BE]'
                          : 'bg-white/10 text-[#F2EDE6] hover:bg-white/15'
                      }`}
                    >
                      {active ? 'Tema Meja Aktif' : 'Pilih Tema Meja'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-6 max-w-2xl">
              {/* Power Bar Position Selector (Left / Right / Top / Bottom outside the table) */}
              <div className="rounded-xl border border-white/8 bg-[#121418] p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                  <LayoutPanelLeft className="h-5 w-5 text-[#FACC15]" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#F2EDE6]">Posisi Tuas Tenaga (Power)</h3>
                    <p className="text-xs text-[#A69F95]">
                      Pilih posisi tuas sodok di kiri, kanan, atas, atau bawah agar tidak menutupi meja biliar.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {([
                    { id: 'left', label: 'Kiri', desc: 'Tepi kiri arena' },
                    { id: 'right', label: 'Kanan', desc: 'Tepi kanan arena' },
                    { id: 'top', label: 'Atas', desc: 'Di bawah header atas' },
                    { id: 'bottom', label: 'Bawah', desc: 'Panel bawah arena' },
                  ] as const satisfies readonly { id: PowerBarPosition; label: string; desc: string }[]).map((opt) => {
                    const active = visualSettings.powerBarPosition === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateVisualSettings({ ...visualSettings, powerBarPosition: opt.id })}
                        className={`rounded-xl border p-3 text-left transition-colors flex flex-col gap-2 ${
                          active
                            ? 'border-[#FACC15] bg-[#FACC15]/12 text-[#F2EDE6]'
                            : 'border-white/10 bg-[#17191E] text-[#A69F95] hover:text-[#F2EDE6]'
                        }`}
                      >
                        {/* Mini layout diagram proving bar sits outside table */}
                        <div className="relative h-10 w-full rounded-lg border border-white/10 bg-[#0B0D11] overflow-hidden p-1 flex items-center justify-center">
                          <div className="h-6 w-12 rounded-xs bg-[#3F454D] border border-white/20 opacity-85" />
                          <span
                            className={`absolute rounded-full ${
                              active ? 'bg-[#FACC15]' : 'bg-[#D8B878]/75'
                            } ${
                              opt.id === 'left'
                                ? 'left-1 top-1.5 bottom-1.5 w-1.5'
                                : opt.id === 'right'
                                  ? 'right-1 top-1.5 bottom-1.5 w-1.5'
                                  : opt.id === 'top'
                                    ? 'top-1 left-3 right-3 h-1.5'
                                    : 'bottom-1 left-3 right-3 h-1.5'
                            }`}
                          />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-[#F2EDE6]">{opt.label}</div>
                          <div className="text-[10px] text-[#A69F95]">{opt.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3D Arena Selector: Car Garage vs Luxury Club */}
              <div className="rounded-xl border border-white/8 bg-[#121418] p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Car className="h-5 w-5 text-[#38BDF8]" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#F2EDE6]">Lokasi Arena 3D</h3>
                    <p className="text-xs text-[#A69F95]">
                      Pilih suasana tempat bermain biliar antara Garasi Mobil Sport atau Klub Biliar Mewah.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {([
                    { id: 'garage', label: 'Garasi Mobil Sport', desc: 'Garasi showroom epoksi + supercar 3D & lampu LED' },
                    { id: 'lounge', label: 'Klub Biliar Mewah', desc: 'Ruang lounge klasik dengan sofa kulit & lampu gantung' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => onUpdateVisualSettings({ ...visualSettings, arenaScene: opt.id })}
                      className={`rounded-xl border p-3.5 text-left transition-colors ${
                        visualSettings.arenaScene === opt.id
                          ? 'border-[#D8B878] bg-[#D8B878]/15 text-[#F2EDE6]'
                          : 'border-white/10 bg-[#17191E] text-[#A69F95] hover:text-[#F2EDE6]'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#F2EDE6]">{opt.label}</div>
                      <div className="text-[11px] text-[#A69F95] mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Music Playlist Jukebox */}
              <div className="rounded-xl border border-white/8 bg-[#121418] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Music className="h-5 w-5 text-[#D8B878]" />
                    <div>
                      <h3 className="font-display text-base font-semibold text-[#F2EDE6]">Pemutar Musik Latar</h3>
                      <p className="text-xs text-[#A69F95]">
                        Putar lagu pilihan untuk menemani permainan 8-Ball & 9-Ball Anda.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.unlock();
                      onUpdateVisualSettings({ ...visualSettings, musicEnabled: !visualSettings.musicEnabled });
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      visualSettings.musicEnabled
                        ? 'bg-[#5C9E7E] text-[#111216]'
                        : 'border border-white/15 bg-[#17191E] text-[#A69F95]'
                    }`}
                  >
                    {visualSettings.musicEnabled ? 'Musik: Aktif' : 'Musik: Nonaktif'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MUSIC_TRACKS.map((track, idx) => {
                    const active = visualSettings.musicTrackId === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => {
                          soundEngine.unlock();
                          onUpdateVisualSettings({
                            ...visualSettings,
                            musicEnabled: true,
                            musicTrackId: track.id,
                          });
                        }}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#D8B878] bg-[#D8B878]/15 text-[#F2EDE6]'
                            : 'border-white/10 bg-[#17191E] text-[#A69F95] hover:text-[#F2EDE6]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#F2EDE6]">
                            {idx + 1}. {track.title}
                          </span>
                          <span className="font-mono-nums text-[10px] text-[#D8B878]">{track.bpm} BPM</span>
                        </div>
                        <div className="text-[11px] text-[#A69F95] mt-0.5">{track.genre}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <Volume2 className="h-4 w-4 text-[#D8B878] shrink-0" />
                  <span className="text-xs text-[#CFC8BE] shrink-0">Volume Musik</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(visualSettings.musicVolume * 100)}
                    onChange={(e) =>
                      onUpdateVisualSettings({
                        ...visualSettings,
                        musicVolume: Number(e.target.value) / 100,
                      })
                    }
                    className="w-full accent-[#D8B878] cursor-pointer"
                  />
                  <span className="font-mono-nums text-xs text-[#F2EDE6] w-9 text-right">
                    {Math.round(visualSettings.musicVolume * 100)}%
                  </span>
                </div>
              </div>

              {/* Language Selector */}
              <div className="rounded-xl border border-white/8 bg-[#121418] p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Globe2 className="h-5 w-5 text-[#D8B878]" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#F2EDE6]">Bahasa / Language / اللغة / भाषा</h3>
                    <p className="text-xs text-[#A69F95]">
                      Pilih bahasa tampilan utama di seluruh lobi dan arena biliar.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => onUpdateVisualSettings({ ...visualSettings, language: lang.code })}
                      className={`rounded-xl border py-2.5 px-3 text-xs font-semibold transition-colors ${
                        visualSettings.language === lang.code
                          ? 'border-[#5C9E7E] bg-[#5C9E7E]/20 text-[#F2EDE6]'
                          : 'border-white/10 bg-[#17191E] text-[#A69F95] hover:text-[#F2EDE6]'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/8 bg-[#121418] p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Cpu className="h-5 w-5 text-[#7BC09D]" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#F2EDE6]">Optimasi Performa Laptop</h3>
                    <p className="text-xs text-[#A69F95]">
                      Sesuaikan resolusi canvas dan partikel agar tetap mulus 60fps di berbagai perangkat laptop.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'eco', label: 'Hemat Daya (Eco)', desc: 'DPR 1x · Hemat baterai' },
                    { id: 'auto', label: 'Seimbang (Auto)', desc: 'DPR 1.5x · Rekomendasi' },
                    { id: 'ultra', label: 'Retina Tajam', desc: 'DPR 2x · GPU diskrit' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => onUpdateVisualSettings({ ...visualSettings, performanceMode: opt.id })}
                      className={`rounded-xl border p-3 text-left transition-colors ${
                        visualSettings.performanceMode === opt.id
                          ? 'border-[#5C9E7E] bg-[#5C9E7E]/20 text-[#F2EDE6]'
                          : 'border-white/10 bg-[#17191E] text-[#A69F95] hover:text-[#F2EDE6]'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[11px] text-[#A69F95] mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/8 bg-[#121418] p-5 space-y-4">
                <h3 className="font-display text-base font-semibold text-[#F2EDE6]">Intensitas Efek Visual Pukulan</h3>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'low', label: 'Ringan' },
                    { id: 'medium', label: 'Normal' },
                    { id: 'high', label: 'Meriah' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => onUpdateVisualSettings({ ...visualSettings, fxIntensity: opt.id })}
                      className={`rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                        visualSettings.fxIntensity === opt.id
                          ? 'border-[#5C9E7E] bg-[#5C9E7E]/20 text-[#F2EDE6]'
                          : 'border-white/10 bg-[#17191E] text-[#A69F95] hover:text-[#F2EDE6]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/8 bg-[#121418] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-[#F2EDE6]">Panjang Garis Bidik (Aim Guide)</h3>
                  <span className="flex items-center gap-1 text-xs font-medium text-[#D8B878]">
                    <Lock className="h-3.5 w-3.5" />
                    Khusus Owner
                  </span>
                </div>
                <p className="text-xs text-[#A69F95] leading-relaxed">
                  Semua pemain memakai garis bidik mode Pro (aktif:{' '}
                  <strong className="text-[#F2EDE6]">
                    {serverAimGuideLength === 'short'
                      ? 'Pendek (Pro)'
                      : serverAimGuideLength === 'extended'
                        ? 'Panjang (Owner)'
                        : 'Normal (8-Ball Pool)'}
                  </strong>
                  ) dan hanya dapat diubah oleh Owner di Panel Owner.
                </p>

                <label className="flex items-center justify-between pt-2 cursor-pointer border-t border-white/6">
                  <span className="text-xs font-medium text-[#CFC8BE]">Getaran Kamera saat Break / Benturan Keras</span>
                  <input
                    type="checkbox"
                    checked={visualSettings.screenShake}
                    onChange={(e) => onUpdateVisualSettings({ ...visualSettings, screenShake: e.target.checked })}
                    className="h-4 w-4 accent-[#5C9E7E]"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
