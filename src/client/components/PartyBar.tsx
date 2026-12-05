import { useState } from 'react';
import {
  Bot,
  Crown,
  LogOut,
  MessageSquare,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { EmoteBurst, ROLES, RoomState } from '../../shared/types.js';
import { RoleIcon } from './RoleIcon.js';

const QUICK_EMOTES = ['🔥', '💀', '🏆', '🤡', '🐐', '😱'];

export function PartyBar({
  state,
  myPlayerId,
  muted,
  emotes,
  onToggleMute,
  onSendEmote,
  onSendChat,
  onLeave,
}: {
  state: RoomState;
  myPlayerId: string | null;
  muted: boolean;
  emotes: EmoteBurst[];
  onToggleMute: () => void;
  onSendEmote: (emote: string) => void;
  onSendChat: (text: string) => void;
  onLeave: () => void;
}) {
  const [chatOpen, setChatOpen] = useState(false);
  const [draftText, setDraftText] = useState('');

  const activeSnakeId =
    state.phase === 'draft' && state.settings.draftMode === 'snake'
      ? state.snakeTurnOrder[state.snakePickIndex]
      : null;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#C89B3C]/20 bg-[#070B14]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Brand + Room Badge */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#C89B3C] to-[#785A28] flex items-center justify-center text-[#070B14] font-display font-extrabold text-sm shadow">
                W
              </div>
              <div>
                <div className="font-display font-bold text-sm tracking-wider text-[#F0E6D2] leading-none">
                  WORLDS MAYHEM
                </div>
                <div className="text-[11px] font-tech text-[#0AC8B9] tracking-widest mt-0.5">
                  ROOM {state.roomCode}
                </div>
              </div>
            </div>
          </div>

          {/* 4-Player Party Strip */}
          <div className="flex items-center gap-2 flex-wrap">
            {state.managers.map((m) => {
              const isMe = m.id === myPlayerId;
              const isTurn = activeSnakeId === m.id;
              const filledCount = ROLES.filter((r) => Boolean(m.roster[r])).length;

              return (
                <div
                  key={m.id}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-all ${
                    isTurn
                      ? 'border-[#0AC8B9] bg-[#0AC8B9]/10 shadow-[0_0_15px_rgba(10,200,185,0.25)]'
                      : isMe
                        ? 'border-[#C89B3C]/60 bg-[#10192B]'
                        : 'border-slate-700/70 bg-[#0D1525]'
                  }`}
                >
                  <div
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold text-[#070B14] shrink-0"
                    style={{ backgroundColor: m.avatarColor }}
                  >
                    {m.isBot ? <Bot className="w-3.5 h-3.5" /> : m.name[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 font-medium text-[#F0E6D2] max-w-[92px] truncate">
                      {m.isHost && <Crown className="w-3 h-3 text-[#C89B3C] shrink-0" />}
                      <span className="truncate">{m.name}</span>
                    </div>
                    {state.phase === 'draft' ? (
                      <div className="flex items-center gap-1 mt-0.5">
                        {ROLES.map((r) => (
                          <span
                            key={r}
                            title={r}
                            className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-sm ${
                              m.roster[r]
                                ? 'bg-[#C89B3C]/25 text-[#F0E6D2]'
                                : 'bg-slate-800 text-slate-600'
                            }`}
                          >
                            <RoleIcon role={r} className="w-2.5 h-2.5" />
                          </span>
                        ))}
                        {state.settings.draftMode === 'simultaneous' && (
                          <span
                            className={`ml-1 text-[10px] font-tech ${
                              m.hasLockedRound ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {m.hasLockedRound ? '✓' : '…'}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="text-[10px] text-slate-400 font-tech">
                        {state.phase === 'lobby'
                          ? m.isBot
                            ? 'AI Rival'
                            : m.connected
                              ? 'Ready'
                              : 'Offline'
                          : `${filledCount}/5 drafted`}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Emotes + Chat + Mute + Leave */}
          <div className="flex items-center gap-1.5">
            <div className="hidden md:flex items-center gap-1 bg-[#0D1525] border border-slate-800 rounded-lg px-1.5 py-1">
              {QUICK_EMOTES.map((em) => (
                <button
                  key={em}
                  onClick={() => onSendEmote(em)}
                  className="hover:scale-125 active:scale-95 transition-transform px-1 text-sm cursor-pointer"
                  title={`Send ${em}`}
                >
                  {em}
                </button>
              ))}
            </div>

            <button
              onClick={() => setChatOpen((v) => !v)}
              className="relative p-2 rounded-lg border border-slate-700/80 bg-[#0D1525] hover:border-[#C89B3C]/60 text-slate-300 hover:text-[#F0E6D2] transition-colors cursor-pointer"
              title="Toggle Party Chat"
            >
              <MessageSquare className="w-4 h-4" />
              {state.chat.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#0AC8B9] text-[#070B14] text-[10px] font-bold flex items-center justify-center">
                  {Math.min(9, state.chat.length)}
                </span>
              )}
            </button>

            <button
              onClick={onToggleMute}
              className="p-2 rounded-lg border border-slate-700/80 bg-[#0D1525] hover:border-[#C89B3C]/60 text-slate-300 hover:text-[#F0E6D2] transition-colors cursor-pointer"
              title={muted ? 'Unmute Sound' : 'Mute Sound'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              onClick={onLeave}
              className="p-2 rounded-lg border border-slate-700/80 bg-[#0D1525] hover:border-rose-500/60 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
              title="Leave Room"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Floating Emotes Overlay */}
      <div className="fixed bottom-20 right-6 z-50 pointer-events-none flex flex-col items-end gap-2">
        {emotes.map((e) => (
          <div
            key={e.id}
            className="animate-emote-float flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#10192B]/95 border border-[#C89B3C]/50 shadow-xl"
          >
            <span className="text-xl">{e.emote}</span>
            <span className="text-xs font-tech text-[#F0E6D2]">{e.senderName}</span>
          </div>
        ))}
      </div>

      {/* Collapsible Party Chat Drawer */}
      {chatOpen && (
        <aside className="fixed bottom-4 right-4 z-40 w-80 max-w-[calc(100vw-2rem)] hextech-panel rounded-xl overflow-hidden shadow-2xl">
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800 bg-[#0B1220]">
            <span className="font-tech font-semibold text-xs tracking-wider uppercase text-[#C89B3C]">
              Party Comms
            </span>
            <button
              onClick={() => setChatOpen(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex md:hidden items-center justify-around py-1.5 border-b border-slate-800/70 bg-[#090F1C]">
            {QUICK_EMOTES.map((em) => (
              <button
                key={em}
                onClick={() => onSendEmote(em)}
                className="text-base hover:scale-125 transition-transform cursor-pointer"
              >
                {em}
              </button>
            ))}
          </div>

          <div className="h-56 overflow-y-auto p-3 space-y-2 text-xs">
            {state.chat.map((msg) => (
              <div
                key={msg.id}
                className={
                  msg.isSystem
                    ? 'text-amber-300/90 italic bg-amber-500/5 border border-amber-500/20 rounded-md px-2 py-1'
                    : 'text-slate-200'
                }
              >
                {!msg.isSystem && (
                  <span
                    className="font-semibold mr-1.5"
                    style={{ color: msg.avatarColor }}
                  >
                    {msg.senderName}:
                  </span>
                )}
                <span>{msg.text}</span>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!draftText.trim()) return;
              onSendChat(draftText);
              setDraftText('');
            }}
            className="flex items-center gap-1.5 p-2 border-t border-slate-800 bg-[#0B1220]"
          >
            <input
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="Trash talk your friends..."
              className="flex-1 bg-[#070B14] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#0AC8B9]"
            />
            <button
              type="submit"
              className="p-1.5 rounded-lg bg-[#C89B3C] text-[#070B14] hover:bg-[#dcae4a] cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </aside>
      )}
    </>
  );
}
