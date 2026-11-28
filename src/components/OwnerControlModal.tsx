import React, { useState } from 'react';
import { Award, Coins, Crosshair, Crown, Eye, KeyRound, Lock, Power, ShieldCheck, UserCheck, X } from 'lucide-react';
import { TRANSLATIONS, type LanguageCode } from '../i18n/translations';
import type { ServerStatus, UserProfile } from '../types/game';

const QUICK_COIN_PRESETS = [1000, 10000, 50000, 250000, 1000000] as const;
const QUICK_LEVEL_PRESETS = [5, 10, 15, 25, 50] as const;

interface OwnerControlModalProps {
  user: UserProfile | null;
  authToken: string | null;
  ownerToken: string | null;
  ownerAssistEnabled: boolean;
  serverStatus: ServerStatus;
  language: LanguageCode;
  onUserUpdated: (user: UserProfile) => void;
  onServerStatusUpdated: (status: ServerStatus) => void;
  onOwnerTokenReceived: (token: string, enableAssist?: boolean) => void;
  onToggleOwnerAssist: (enabled: boolean) => void;
  onOwnerLock: () => void;
  onClose: () => void;
}

export const OwnerControlModal: React.FC<OwnerControlModalProps> = ({
  user,
  authToken,
  ownerToken,
  ownerAssistEnabled,
  serverStatus,
  language,
  onUserUpdated,
  onServerStatusUpdated,
  onOwnerTokenReceived,
  onToggleOwnerAssist,
  onOwnerLock,
  onClose,
}) => {
  const t = TRANSLATIONS[language];

  // First-run setup fields
  const [setupPin, setSetupPin] = useState('');
  const [setupTwoFactorPin, setSetupTwoFactorPin] = useState('');

  // 2-Step verification fields
  const [ownerPassword, setOwnerPassword] = useState('');
  const [step1Token, setStep1Token] = useState<string | null>(null);
  const [needsSetup2fa, setNeedsSetup2fa] = useState(false);
  const [twoFactorPin, setTwoFactorPin] = useState('');

  // Owner controls fields
  const [coinAmountInput, setCoinAmountInput] = useState('10000');
  const [coinTargetUsername, setCoinTargetUsername] = useState(user?.username ?? '');
  const [levelInput, setLevelInput] = useState(String(user?.level ?? 15));
  const [levelTargetUsername, setLevelTargetUsername] = useState(user?.username ?? '');
  const [selectedGuide, setSelectedGuide] = useState<'short' | 'standard' | 'extended'>(
    serverStatus.aimGuideLength
  );
  const [maintenanceMessage, setMaintenanceMessage] = useState(
    serverStatus.maintenanceMessage || ''
  );

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...extra,
    };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    if (ownerToken) headers['x-owner-token'] = ownerToken;
    return headers;
  }

  async function handleClaimOwner(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/owner/claim', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({ pin: setupPin, twoFactorPin: setupTwoFactorPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: data.error || 'Gagal menyimpan kredensial Owner.' });
      } else {
        if (data.user) onUserUpdated(data.user);
        if (data.status) onServerStatusUpdated(data.status);
        if (data.ownerToken) onOwnerTokenReceived(data.ownerToken, false);
        setSetupPin('');
        setSetupTwoFactorPin('');
        setFeedback({
          kind: 'ok',
          text: 'Password Owner & Verifikasi 2 Langkah aktif! Panel kontrol Owner siap digunakan.',
        });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyStep1(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/owner/verify-step1', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({ password: ownerPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: data.error || 'Password Owner salah.' });
      } else {
        setStep1Token(data.step1Token);
        setNeedsSetup2fa(Boolean(data.needsSetup2fa));
        setOwnerPassword('');
        setTwoFactorPin('');
        setFeedback({
          kind: 'ok',
          text: data.needsSetup2fa
            ? 'Langkah 1 lolos. Silakan buat PIN Verifikasi 2 Langkah untuk mengamankan akun Owner.'
            : 'Langkah 1 berhasil. Lanjutkan dengan memasukkan PIN Verifikasi 2 Langkah.',
        });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Gagal menghubungi server.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyStep2(e: React.FormEvent) {
    e.preventDefault();
    if (!step1Token) return;
    setBusy(true);
    setFeedback(null);
    try {
      const endpoint = needsSetup2fa ? '/api/owner/setup-2fa' : '/api/owner/verify-step2';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({ step1Token, twoFactorPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403 && String(data.error || '').includes('berakhir')) {
          setStep1Token(null);
        }
        setFeedback({ kind: 'err', text: data.error || 'PIN Verifikasi 2 Langkah salah.' });
      } else if (data.ownerToken) {
        if (data.status) onServerStatusUpdated(data.status);
        onOwnerTokenReceived(data.ownerToken, false);
        setStep1Token(null);
        setNeedsSetup2fa(false);
        setTwoFactorPin('');
        setFeedback({ kind: 'ok', text: 'Verifikasi 2 Langkah berhasil! Semua kontrol Owner terbuka.' });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Gagal menghubungi server.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleGrantCoins(e: React.FormEvent) {
    e.preventDefault();
    const parsedAmount = Math.floor(Number(coinAmountInput));
    if (!Number.isFinite(parsedAmount) || parsedAmount < 1 || parsedAmount > 10_000_000) {
      setFeedback({ kind: 'err', text: 'Masukkan nominal koin antara 1 hingga 10.000.000.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/owner/grant-coins', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          amount: parsedAmount,
          targetUsername: coinTargetUsername.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403) onOwnerLock();
        setFeedback({ kind: 'err', text: data.error || 'Gagal menambahkan koin.' });
      } else if (data.targetUser) {
        if (data.isSelf || (user && data.targetUser.id === user.id)) {
          onUserUpdated(data.targetUser);
        }
        setFeedback({
          kind: 'ok',
          text: `+${Number(data.addedAmount).toLocaleString()} Koin berhasil ditambahkan ke @${data.targetUser.username} (Saldo baru: ${Number(data.targetUser.coins).toLocaleString()} Koin).`,
        });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Gagal menghubungi server.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSetLevel(e: React.FormEvent) {
    e.preventDefault();
    const parsedLevel = Math.floor(Number(levelInput));
    if (!Number.isFinite(parsedLevel) || parsedLevel < 1 || parsedLevel > 99) {
      setFeedback({ kind: 'err', text: 'Masukkan level antara 1 hingga 99.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/owner/set-level', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          level: parsedLevel,
          targetUsername: levelTargetUsername.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403) onOwnerLock();
        setFeedback({ kind: 'err', text: data.error || 'Gagal mengatur level.' });
      } else if (data.targetUser) {
        if (data.isSelf || (user && data.targetUser.id === user.id)) {
          onUserUpdated(data.targetUser);
        }
        setFeedback({
          kind: 'ok',
          text: `Level akun @${data.targetUser.username} berhasil diatur ke Lv.${data.newLevel}!`,
        });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Gagal menghubungi server.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAimGuide(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/owner/aim-guide', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({ aimGuideLength: selectedGuide }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403) onOwnerLock();
        setFeedback({ kind: 'err', text: data.error || 'Akses Owner ditolak.' });
      } else if (data.status) {
        onServerStatusUpdated(data.status);
        setFeedback({ kind: 'ok', text: 'Panjang garis bidik Owner berhasil diperbarui!' });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Gagal menghubungi server.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(nextEnabled: boolean) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/owner/toggle', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          enabled: nextEnabled,
          maintenanceMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403) onOwnerLock();
        setFeedback({ kind: 'err', text: data.error || 'Gagal mengubah status game.' });
      } else if (data.status) {
        onServerStatusUpdated(data.status);
        setFeedback({
          kind: 'ok',
          text: nextEnabled
            ? 'Game berhasil dinyalakan kembali untuk publik!'
            : 'Game dimatikan sementara untuk semua pemain lain.',
        });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Gagal menghubungi server.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#17191E] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-white/8 px-6 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <Crown className="h-5 w-5 text-[#D8B878]" />
            <h2 className="font-display text-xl font-bold text-[#F2EDE6]">{t.ownerTitle}</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-[#A69F95] hover:bg-white/10 hover:text-[#F2EDE6] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Current Status Card */}
          <div className="rounded-xl border border-white/10 bg-[#121418] p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] text-[#A69F95]">Status Meja Publik</div>
              <div className={`mt-0.5 text-sm font-semibold ${serverStatus.gameEnabled ? 'text-[#7BC09D]' : 'text-rose-300'}`}>
                {serverStatus.gameEnabled ? t.ownerGameOn : t.ownerGameOff}
              </div>
            </div>
            <Power className={`h-5 w-5 ${serverStatus.gameEnabled ? 'text-[#5C9E7E]' : 'text-rose-400'}`} />
          </div>

          {feedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                feedback.kind === 'ok'
                  ? 'border-[#5C9E7E]/35 bg-[#5C9E7E]/10 text-[#E3EFE8]'
                  : 'border-rose-400/35 bg-rose-950/30 text-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {!serverStatus.hasOwnerPasscode ? (
            /* ==================== FIRST-RUN OWNER SETUP ==================== */
            <div className="space-y-4">
              <div className="rounded-xl border border-[#D8B878]/25 bg-[#D8B878]/8 p-4 text-xs text-[#E8DEC8] leading-relaxed">
                Atur <strong>Password Owner</strong> dan <strong>PIN Verifikasi 2 Langkah</strong> terlebih dahulu (satu kali saja). Dengan perlindungan 2 lapis ini, orang lain tetap tidak bisa membuka panel Owner meskipun berhasil menebak password utama.
              </div>
              <form onSubmit={handleClaimOwner} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#CFC8BE] mb-1.5">
                    1. Password Owner Utama
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#A69F95]" />
                    <input
                      type="password"
                      required
                      minLength={4}
                      maxLength={72}
                      value={setupPin}
                      onChange={(e) => setSetupPin(e.target.value)}
                      placeholder="Masukkan password owner utama"
                      className="w-full rounded-xl border border-white/10 bg-[#111216] pl-10 pr-3.5 py-2.5 text-sm text-[#F2EDE6] placeholder:text-[#6E685F] focus:border-[#D8B878] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#CFC8BE] mb-1.5">
                    2. PIN Verifikasi 2 Langkah
                  </label>
                  <div className="relative">
                    <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-[#D8B878]" />
                    <input
                      type="password"
                      required
                      minLength={4}
                      maxLength={72}
                      value={setupTwoFactorPin}
                      onChange={(e) => setSetupTwoFactorPin(e.target.value)}
                      placeholder="Masukkan PIN verifikasi 2 langkah"
                      className="w-full rounded-xl border border-white/10 bg-[#111216] pl-10 pr-3.5 py-2.5 text-sm text-[#F2EDE6] placeholder:text-[#6E685F] focus:border-[#D8B878] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#D8B878] py-2.5 text-xs font-bold text-[#111216] hover:bg-[#E4C78D] disabled:opacity-50 transition-colors"
                >
                  {busy ? 'Menyimpan...' : 'Simpan Password & Aktifkan 2FA Owner'}
                </button>
              </form>
            </div>
          ) : !ownerToken ? (
            /* ==================== 2-STEP OWNER VERIFICATION GATE ==================== */
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D8B878]">
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {step1Token
                    ? 'Langkah 2 dari 2 · Verifikasi Keamanan Ganda'
                    : 'Langkah 1 dari 2 · Verifikasi Password Owner'}
                </span>
              </div>

              {!step1Token ? (
                <form onSubmit={handleVerifyStep1} className="space-y-3 rounded-xl border border-white/10 bg-[#121418] p-4">
                  <label className="block text-xs font-medium text-[#CFC8BE]">
                    Masukkan Password Owner Utama
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#A69F95]" />
                    <input
                      type="password"
                      required
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      placeholder="Password Owner..."
                      className="w-full rounded-xl border border-white/10 bg-[#111216] pl-10 pr-3.5 py-2.5 text-sm text-[#F2EDE6] placeholder:text-[#6E685F] focus:border-[#D8B878] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !ownerPassword}
                    className="w-full rounded-xl bg-[#D8B878] py-2.5 text-xs font-bold text-[#111216] hover:bg-[#E4C78D] disabled:opacity-45 transition-colors"
                  >
                    {busy ? 'Memeriksa...' : 'Lanjut ke Verifikasi 2 Langkah'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyStep2} className="space-y-3 rounded-xl border border-[#D8B878]/35 bg-[#D8B878]/8 p-4">
                  <div className="text-xs text-[#E8DEC8] leading-relaxed">
                    {needsSetup2fa
                      ? 'Password utama cocok. Buat PIN Verifikasi 2 Langkah Anda sekarang agar panel Owner selalu terlindungi 2 lapis.'
                      : 'Password utama cocok. Untuk mencegah pembobolan, masukkan PIN Verifikasi 2 Langkah Owner.'}
                  </div>
                  <div className="relative">
                    <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-[#D8B878]" />
                    <input
                      type="password"
                      required
                      autoFocus
                      minLength={4}
                      maxLength={72}
                      value={twoFactorPin}
                      onChange={(e) => setTwoFactorPin(e.target.value)}
                      placeholder={needsSetup2fa ? 'Buat PIN 2 Langkah baru...' : 'Masukkan PIN Verifikasi 2 Langkah...'}
                      className="w-full rounded-xl border border-white/15 bg-[#111216] pl-10 pr-3.5 py-2.5 text-sm text-[#F2EDE6] placeholder:text-[#6E685F] focus:border-[#D8B878] focus:outline-none"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setStep1Token(null);
                        setTwoFactorPin('');
                        setFeedback(null);
                      }}
                      className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-[#CFC8BE] hover:bg-white/10 transition-colors"
                    >
                      Ulangi
                    </button>
                    <button
                      type="submit"
                      disabled={busy || twoFactorPin.length < 4}
                      className="flex-1 rounded-xl bg-[#5C9E7E] py-2.5 text-xs font-bold text-[#111216] hover:bg-[#6DB08F] disabled:opacity-45 transition-colors"
                    >
                      {busy
                        ? 'Memverifikasi...'
                        : needsSetup2fa
                          ? 'Simpan PIN 2FA & Buka Panel'
                          : 'Verifikasi & Buka Panel Owner'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* ==================== UNLOCKED OWNER CONTROLS ==================== */
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#5C9E7E]/35 bg-[#5C9E7E]/10 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-[#CBEAD9] font-semibold">
                  <ShieldCheck className="h-4 w-4 text-[#7BC09D]" />
                  <span>Verifikasi 2 Langkah Lolos · Akses Owner Aktif</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOwnerLock();
                    setFeedback({ kind: 'ok', text: 'Panel Owner dikunci kembali.' });
                  }}
                  className="text-[11px] font-semibold text-[#F2EDE6] hover:text-[#D8B878] underline underline-offset-2"
                >
                  Kunci Panel
                </button>
              </div>

              {/* 1. Owner Money / Coins Generator (Custom Nominal) */}
              <form onSubmit={handleGrantCoins} className="rounded-xl border border-[#D8B878]/35 bg-[#D8B878]/8 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#F2EDE6]">
                    <Coins className="h-4 w-4 text-[#D8B878]" />
                    <span>Tambah Uang / Koin (Nominal Bebas)</span>
                  </div>
                  {user && (
                    <span className="font-mono-nums text-[11px] text-[#D8B878]">
                      Saldo: {user.coins.toLocaleString()}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {QUICK_COIN_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCoinAmountInput(String(preset))}
                      className={`rounded-lg border py-1.5 text-[10px] font-mono-nums font-bold transition-colors ${
                        Number(coinAmountInput) === preset
                          ? 'border-[#D8B878] bg-[#D8B878]/25 text-[#FEF08A]'
                          : 'border-white/10 bg-[#121418] text-[#CFC8BE] hover:border-white/25'
                      }`}
                    >
                      +{preset >= 1000000 ? '1Jt' : `${preset / 1000}rb`}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[#CFC8BE] mb-1">
                      Nominal Koin yang Ditambah
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10000000}
                      required
                      value={coinAmountInput}
                      onChange={(e) => setCoinAmountInput(e.target.value)}
                      placeholder="Contoh: 50000"
                      className="w-full rounded-xl border border-white/10 bg-[#111216] px-3 py-2 text-xs font-mono-nums text-[#F2EDE6] focus:border-[#D8B878] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#CFC8BE] mb-1">
                      Username Tujuan
                    </label>
                    <input
                      type="text"
                      value={coinTargetUsername}
                      onChange={(e) => setCoinTargetUsername(e.target.value)}
                      placeholder={user ? user.username : 'Username akun pemain'}
                      className="w-full rounded-xl border border-white/10 bg-[#111216] px-3 py-2 text-xs text-[#F2EDE6] placeholder:text-[#6E685F] focus:border-[#D8B878] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#D8B878] py-2.5 text-xs font-bold text-[#111216] hover:bg-[#E4C78D] disabled:opacity-45 transition-colors"
                >
                  {busy ? 'Memproses...' : 'Tambahkan Uang / Koin Sekarang'}
                </button>
              </form>

              {/* 2. Owner Level Control */}
              <form onSubmit={handleSetLevel} className="rounded-xl border border-[#5C9E7E]/35 bg-[#5C9E7E]/8 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#F2EDE6]">
                    <Award className="h-4 w-4 text-[#7BC09D]" />
                    <span>Atur Level Pemain (Owner Only)</span>
                  </div>
                  {user && (
                    <span className="font-mono-nums text-[11px] text-[#7BC09D]">
                      Level Saat Ini: Lv.{user.level}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {QUICK_LEVEL_PRESETS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLevelInput(String(lvl))}
                      className={`rounded-lg border py-1.5 text-[10px] font-mono-nums font-bold transition-colors ${
                        Number(levelInput) === lvl
                          ? 'border-[#7BC09D] bg-[#5C9E7E]/25 text-[#CBEAD9]'
                          : 'border-white/10 bg-[#121418] text-[#CFC8BE] hover:border-white/25'
                      }`}
                    >
                      Lv.{lvl}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[#CFC8BE] mb-1">
                      Target Level (1–99)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      required
                      value={levelInput}
                      onChange={(e) => setLevelInput(e.target.value)}
                      placeholder="Contoh: 15"
                      className="w-full rounded-xl border border-white/10 bg-[#111216] px-3 py-2 text-xs font-mono-nums text-[#F2EDE6] focus:border-[#7BC09D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#CFC8BE] mb-1">
                      Username Tujuan
                    </label>
                    <input
                      type="text"
                      value={levelTargetUsername}
                      onChange={(e) => setLevelTargetUsername(e.target.value)}
                      placeholder={user ? user.username : 'Username akun pemain'}
                      className="w-full rounded-xl border border-white/10 bg-[#111216] px-3 py-2 text-xs text-[#F2EDE6] placeholder:text-[#6E685F] focus:border-[#7BC09D] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#5C9E7E] py-2.5 text-xs font-bold text-[#111216] hover:bg-[#6DB08F] disabled:opacity-45 transition-colors"
                >
                  {busy ? 'Menyimpan...' : 'Terapkan Level Sekarang'}
                </button>
              </form>

              {/* 3. Owner Exclusive Cheat: Next Ball Position Predictor */}
              <div className="rounded-xl border border-white/10 bg-[#121418] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#F2EDE6]">
                    <Eye className="h-4 w-4 text-[#D8B878]" />
                    <span>Prediksi Posisi Bola Selanjutnya</span>
                  </div>
                  <span className={`text-[11px] font-semibold ${ownerAssistEnabled ? 'text-[#7BC09D]' : 'text-[#A69F95]'}`}>
                    {ownerAssistEnabled ? 'AKTIF' : 'NONAKTIF'}
                  </span>
                </div>
                <p className="text-[11px] text-[#A69F95] leading-relaxed">
                  Menampilkan lintasan pantulan bola putih dan titik berhenti semua bola secara real-time saat Anda membidik.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    onToggleOwnerAssist(!ownerAssistEnabled);
                    setFeedback({
                      kind: 'ok',
                      text: !ownerAssistEnabled
                        ? 'Prediksi Posisi Bola diaktifkan!'
                        : 'Prediksi Posisi Bola dimatikan.',
                    });
                  }}
                  className={`w-full rounded-xl py-2.5 text-xs font-bold transition-colors ${
                    ownerAssistEnabled
                      ? 'border border-rose-400/35 bg-rose-950/35 text-rose-200 hover:bg-rose-900/45'
                      : 'bg-[#5C9E7E] text-[#111216] hover:bg-[#6DB08F]'
                  }`}
                >
                  {ownerAssistEnabled ? 'Matikan Prediksi Posisi Bola' : 'Aktifkan Prediksi Posisi Bola'}
                </button>
              </div>

              {/* 4. Aim Guide Length Control (Owner Only) */}
              <form onSubmit={handleSaveAimGuide} className="rounded-xl border border-white/8 bg-[#121418] p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F2EDE6]">
                  <Crosshair className="h-4 w-4 text-[#D8B878]" />
                  <span>Panjang Garis Bidik (Khusus Owner · Semua Player Pro)</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'short', label: 'Pendek (Pro)' },
                    { id: 'standard', label: 'Normal 8-Ball' },
                    { id: 'extended', label: 'Panjang' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedGuide(opt.id)}
                      className={`rounded-xl border py-2 px-2 text-[11px] font-semibold transition-colors ${
                        selectedGuide === opt.id
                          ? 'border-[#D8B878] bg-[#D8B878]/20 text-[#F2EDE6]'
                          : 'border-white/10 bg-[#17191E] text-[#A69F95] hover:text-[#F2EDE6]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-white/10 py-2 text-xs font-semibold text-[#F2EDE6] hover:bg-white/15 disabled:opacity-40 transition-colors"
                >
                  Simpan Panjang Garis Bidik
                </button>
              </form>

              {/* 4. Kill Switch ON/OFF */}
              <div className="rounded-xl border border-white/8 bg-[#121418] p-4 space-y-3">
                {user?.isOwner && (
                  <div className="flex items-center gap-2 text-xs text-[#7BC09D]">
                    <UserCheck className="h-4 w-4" />
                    <span>Akun Owner Aktif ({user.displayName})</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#CFC8BE] mb-1.5">
                    Pesan Saat Game Dimatikan (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={180}
                    value={maintenanceMessage}
                    onChange={(e) => setMaintenanceMessage(e.target.value)}
                    placeholder="Contoh: Owner sedang istirahat"
                    className="w-full rounded-xl border border-white/10 bg-[#111216] px-3.5 py-2 text-xs text-[#F2EDE6] placeholder:text-[#6E685F] focus:border-[#D8B878] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy || serverStatus.gameEnabled}
                    onClick={() => handleToggle(true)}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#5C9E7E] py-2.5 text-xs font-bold text-[#111216] hover:bg-[#6DB08F] disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    <Power className="h-3.5 w-3.5" />
                    Nyalakan Game
                  </button>
                  <button
                    type="button"
                    disabled={busy || !serverStatus.gameEnabled}
                    onClick={() => handleToggle(false)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-950/35 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-900/45 disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    <Power className="h-3.5 w-3.5" />
                    Matikan Game
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
