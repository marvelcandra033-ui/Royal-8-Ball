import React, { useState } from 'react';
import { Check, Copy, Link2, Users, X } from 'lucide-react';

interface FriendRoomModalProps {
  activeRoomId: string | null;
  onClose: () => void;
  onCreateFriendRoom: () => void;
  onJoinFriendRoom: (code: string) => void;
}

export const FriendRoomModal: React.FC<FriendRoomModalProps> = ({
  activeRoomId,
  onClose,
  onCreateFriendRoom,
  onJoinFriendRoom,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const shareUrl =
    activeRoomId && typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${activeRoomId}`
      : '';

  function copyShareLink() {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    onJoinFriendRoom(cleaned);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#17191E] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/8 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-[#7BC09D]" />
            <h2 className="font-display text-xl font-semibold text-[#F2EDE6]">Tanding Bersama Teman</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg p-1.5 text-[#A69F95] hover:bg-white/10 hover:text-[#F2EDE6] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {activeRoomId ? (
            <div className="space-y-3 rounded-xl border border-[#5C9E7E]/30 bg-[#5C9E7E]/10 p-4">
              <div className="text-xs font-medium text-[#A5D6BE]">Tautan Undangan Ruang Aktif</div>
              <div className="font-mono-nums text-2xl font-bold tracking-wider text-[#F2EDE6]">{activeRoomId}</div>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={shareUrl}
                  className="flex-1 rounded-xl border border-white/10 bg-[#111216] px-3 py-2 text-xs text-[#CFC8BE] font-mono-nums"
                />
                <button
                  onClick={copyShareLink}
                  className="flex items-center gap-1.5 rounded-xl bg-[#5C9E7E] px-3.5 py-2 text-xs font-semibold text-[#111216] hover:bg-[#6DB08F] transition-colors whitespace-nowrap"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Tersalin' : 'Salin Link'}
                </button>
              </div>
              <p className="text-xs text-[#A69F95]">
                Kirim tautan permanen di atas ke teman Anda via WhatsApp/Discord atau minta mereka memasukkan kode ruang.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="text-sm font-semibold text-[#F2EDE6]">Buat Meja Tanding Privat</div>
              <p className="text-xs text-[#A69F95] leading-relaxed">
                Buat ruang pertandingan baru dan dapatkan tautan website langsung untuk mengundang teman Anda bermain 1v1 secara real-time dengan fitur chat.
              </p>
              <button
                onClick={() => {
                  onCreateFriendRoom();
                  onClose();
                }}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#5C9E7E] py-2.5 text-sm font-semibold text-[#111216] hover:bg-[#6DB08F] transition-colors"
              >
                <Link2 className="h-4 w-4" />
                Buat Ruang & Dapatkan Tautan
              </button>
            </div>
          )}

          <div className="border-t border-white/8 pt-5">
            <form onSubmit={handleJoin} className="space-y-3">
              <label className="block text-sm font-semibold text-[#F2EDE6]">Gabung Meja Teman</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Masukkan kode (mis. A7K9P2)"
                  maxLength={10}
                  className="flex-1 rounded-xl border border-white/10 bg-[#111216] px-3.5 py-2.5 text-sm font-mono-nums uppercase text-[#F2EDE6] placeholder:text-[#6E685F] focus:border-[#5C9E7E] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-[#F2EDE6] hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  Gabung
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
