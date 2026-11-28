import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import type { ChatMessage } from '../types/game';

interface MatchChatDrawerProps {
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onClose?: () => void;
}

const QUICK_PHRASES = ['Mantap!', 'Pukulan bagus!', 'GG!', 'Hati-hati!', 'Semoga beruntung!'];

export const MatchChatDrawer: React.FC<MatchChatDrawerProps> = ({
  messages,
  onSendMessage,
  onClose,
}) => {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setText('');
  }

  return (
    <aside className="flex flex-col h-full rounded-2xl border border-white/10 bg-[#17191E] overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#7BC09D]" />
          <h3 className="font-display text-base font-semibold text-[#F2EDE6]">Obrolan Pertandingan</h3>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            aria-label="Tutup Obrolan"
            className="rounded p-1 text-[#A69F95] hover:bg-white/10 hover:text-[#F2EDE6] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto p-3.5 space-y-2.5 min-h-[160px]">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`text-xs leading-relaxed ${
              m.kind === 'SYSTEM'
                ? 'text-[#E8DEC8] bg-[#D8B878]/10 border border-[#D8B878]/20 rounded-xl px-3 py-2'
                : 'text-[#F2EDE6] bg-[#121418] border border-white/6 rounded-xl px-3 py-2'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <span className={`font-semibold ${m.kind === 'SYSTEM' ? 'text-[#D8B878]' : 'text-[#7BC09D]'}`}>
                {m.senderName}
              </span>
              <span className="font-mono-nums text-[10px] text-[#6E685F]">
                {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            <p className="break-words">{m.text}</p>
          </div>
        ))}
      </div>

      {/* Quick chat buttons */}
      <div className="border-t border-white/6 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
        {QUICK_PHRASES.map((phrase) => (
          <button
            key={phrase}
            type="button"
            onClick={() => onSendMessage(phrase)}
            className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-[#CFC8BE] hover:bg-white/10 hover:text-[#F2EDE6] transition-colors whitespace-nowrap"
          >
            {phrase}
          </button>
        ))}
      </div>

      <form onSubmit={handleSend} className="border-t border-white/8 p-2.5 flex items-center gap-2 bg-[#121418]">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={180}
          placeholder="Tulis pesan ke lawan..."
          className="flex-1 rounded-xl border border-white/10 bg-[#17191E] px-3 py-2 text-xs text-[#F2EDE6] placeholder:text-[#6E685F] focus:border-[#5C9E7E] focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Kirim pesan"
          className="rounded-xl bg-[#5C9E7E] p-2 text-[#111216] hover:bg-[#6DB08F] transition-colors shrink-0"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
};
