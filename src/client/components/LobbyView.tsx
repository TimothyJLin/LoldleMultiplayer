import { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Pencil,
  Play,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  ChallengeFilter,
  DraftMode,
  RoomSettings,
  RoomState,
  TournamentFormat,
} from '../../shared/types.js';

export function LobbyView({
  state,
  myPlayerId,
  isHotseat,
  error,
  onAddBot,
  onRemovePlayer,
  onRenameSelf,
  onUpdateSettings,
  onStartGame,
}: {
  state: RoomState;
  myPlayerId: string | null;
  isHotseat: boolean;
  error: string | null;
  onAddBot: () => void;
  onRemovePlayer: (id: string) => void;
  onRenameSelf: (name: string) => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onStartGame: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  const me = state.managers.find((m) => m.id === myPlayerId);
  const isHost = Boolean(me?.isHost) || isHotseat;

  useEffect(() => {
    if (isHotseat) return;
    fetch('/api/network')
      .then((r) => r.json())
      .then((data: { lanUrls?: string[] }) => {
        if (data.lanUrls) setLanUrls(data.lanUrls);
      })
      .catch(() => {});
  }, [isHotseat]);

  const inviteUrl = `${window.location.origin}?room=${state.roomCode}`;

  const copyInvite = () => {
    navigator.clipboard.writeText(inviteUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const emptySlots = Math.max(0, 4 - state.managers.length);

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      {/* Top Invite Banner */}
      <div className="hextech-panel rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-tech uppercase tracking-widest text-[#0AC8B9]">
            {isHotseat ? 'Local Pass-and-Play Lobby' : 'Multiplayer Staging Lobby'}
          </div>
          <h2 className="font-display text-2xl font-bold text-[#F0E6D2] mt-0.5">
            {isHotseat
              ? 'Gather Around & Configure Rules'
              : `Room Code: ${state.roomCode}`}
          </h2>
          {!isHotseat && lanUrls.length > 0 && (
            <p className="text-xs text-slate-400 mt-1">
              Friends on same Wi-Fi can open{' '}
              <code className="text-[#0AC8B9] bg-[#070B14] px-1.5 py-0.5 rounded">
                {lanUrls[0]}?room={state.roomCode}
              </code>
            </p>
          )}
        </div>

        {!isHotseat && (
          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="flex-1 md:flex-initial px-3.5 py-2 rounded-xl bg-[#070B14] border border-slate-700 font-tech text-xs text-slate-300 truncate max-w-xs">
              {inviteUrl}
            </div>
            <button
              onClick={copyInvite}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0AC8B9]/15 border border-[#0AC8B9]/50 hover:bg-[#0AC8B9]/25 text-[#0AC8B9] text-xs font-tech font-bold uppercase cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied!' : 'Copy Link'}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/50 text-rose-200 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 4 Seats */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-tech font-bold text-sm uppercase tracking-wider text-[#C89B3C]">
              Manager Seats ({state.managers.length}/4)
            </h3>
            {isHost && state.managers.length < 4 && (
              <button
                onClick={onAddBot}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C89B3C]/50 bg-[#C89B3C]/10 hover:bg-[#C89B3C]/20 text-[#F0E6D2] text-xs font-tech font-semibold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#C89B3C]" />
                Add AI Rival
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {state.managers.map((m, idx) => {
              const isSelf = m.id === myPlayerId && !m.isBot;
              return (
                <div
                  key={m.id}
                  className={`hextech-panel rounded-xl p-4 flex items-center justify-between gap-3 ${
                    m.id === myPlayerId ? 'hextech-gold-border' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-[#070B14] font-display font-extrabold text-base shrink-0 shadow"
                      style={{ backgroundColor: m.avatarColor }}
                    >
                      {m.isBot ? <Bot className="w-5 h-5" /> : m.name[0]?.toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      {isSelf && editingName ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (nameDraft.trim()) onRenameSelf(nameDraft.trim());
                            setEditingName(false);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            autoFocus
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            maxLength={18}
                            className="w-full bg-[#070B14] border border-[#C89B3C] rounded-lg px-2 py-1 text-xs text-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="p-1.5 rounded-lg bg-[#C89B3C] text-[#070B14] cursor-pointer"
                            title="Save username"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center gap-1.5 font-semibold text-[#F0E6D2] truncate">
                          {m.isHost && (
                            <Crown className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                          )}
                          <span className="truncate">{m.name}</span>
                          {isSelf && (
                            <button
                              onClick={() => {
                                setNameDraft(m.name);
                                setEditingName(true);
                              }}
                              className="p-1 rounded text-slate-400 hover:text-[#0AC8B9] cursor-pointer shrink-0"
                              title="Edit username"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                      <div className="text-xs text-slate-400 font-tech mt-0.5">
                        Seat {idx + 1} • {m.isBot ? 'AI Coach' : m.isHost ? 'Host' : 'Friend'}
                      </div>
                    </div>
                  </div>

                  {isHost && !m.isHost && (
                    <button
                      onClick={() => onRemovePlayer(m.id)}
                      className="p-2 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer transition-colors"
                      title="Remove from seat"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}

            {Array.from({ length: emptySlots }).map((_, idx) => (
              <div
                key={`empty-${idx}`}
                className="rounded-xl border border-dashed border-slate-700/80 bg-[#0B1220]/50 p-4 flex items-center justify-between"
              >
                <div className="text-xs text-slate-500">
                  Waiting for friend to join...
                </div>
                {isHost && (
                  <button
                    onClick={onAddBot}
                    className="text-xs font-tech text-[#0AC8B9] hover:underline cursor-pointer"
                  >
                    + Fill w/ AI
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Game Rules Configurator */}
        <div className="lg:col-span-5 hextech-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-tech font-bold uppercase tracking-wider text-[#C89B3C]">
            <Sliders className="w-4 h-4" />
            Tournament Rules
          </div>

          {/* Draft Mode */}
          <div className="space-y-1.5">
            <label className="text-xs font-tech uppercase tracking-wider text-slate-400">
              Draft Format
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    id: 'simultaneous',
                    title: 'Simultaneous',
                    desc: 'Shared 3-team seed, hidden picks',
                  },
                  {
                    id: 'snake',
                    title: 'Snake Steal',
                    desc: 'Turn order, pro players exclusive',
                  },
                ] as { id: DraftMode; title: string; desc: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  disabled={!isHost}
                  onClick={() => onUpdateSettings({ draftMode: opt.id })}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    state.settings.draftMode === opt.id
                      ? 'border-[#0AC8B9] bg-[#0AC8B9]/10 text-[#F0E6D2]'
                      : 'border-slate-700/70 bg-[#070B14]/70 text-slate-400'
                  } ${isHost ? 'cursor-pointer hover:border-slate-500' : 'opacity-80'}`}
                >
                  <div className="font-tech font-bold text-xs">{opt.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 leading-tight">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Tournament Format */}
          <div className="space-y-1.5">
            <label className="text-xs font-tech uppercase tracking-wider text-slate-400">
              Playoff Bracket (Friends Only)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    id: 'round_robin',
                    title: 'Friends League',
                    desc: 'Everyone plays everyone + Bo5 Playoffs',
                  },
                  {
                    id: 'friends_knockout',
                    title: 'Direct Playoffs',
                    desc: 'Straight to Friend vs Friend Bo5 Bracket',
                  },
                ] as { id: TournamentFormat; title: string; desc: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  disabled={!isHost}
                  onClick={() => onUpdateSettings({ tournamentFormat: opt.id })}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    state.settings.tournamentFormat === opt.id
                      ? 'border-[#C89B3C] bg-[#C89B3C]/10 text-[#F0E6D2]'
                      : 'border-slate-700/70 bg-[#070B14]/70 text-slate-400'
                  } ${isHost ? 'cursor-pointer hover:border-slate-500' : 'opacity-80'}`}
                >
                  <div className="font-tech font-bold text-xs">{opt.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 leading-tight">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Challenge Filter */}
          <div className="space-y-1.5">
            <label className="text-xs font-tech uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#C89B3C]" />
              Era / Challenge Pool
            </label>
            <select
              disabled={!isHost}
              value={state.settings.challenge}
              onChange={(e) =>
                onUpdateSettings({
                  challenge: e.target.value as ChallengeFilter,
                })
              }
              className="w-full bg-[#070B14] border border-slate-700 rounded-xl px-3 py-2 text-xs text-[#F0E6D2] focus:outline-none focus:border-[#C89B3C]"
            >
              <option value="all">All Worlds History (2013–2025)</option>
              <option value="no_champions">
                Uncrowned Challenge (No Worlds Champions)
              </option>
              <option value="modern_2020_2025">Modern Era Only (2020–2025)</option>
              <option value="classic_2013_2019">Golden Classic Era (2013–2019)</option>
            </select>
          </div>

          {/* Rerolls */}
          <div className="pt-1">
            <label className="text-xs font-tech uppercase tracking-wider text-slate-400 block mb-1">
              Rerolls / Player
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 3, 5].map((n) => (
                <button
                  key={n}
                  disabled={!isHost}
                  onClick={() => onUpdateSettings({ rerollsPerPlayer: n })}
                  className={`flex-1 py-1.5 rounded-lg border text-xs font-tech font-bold ${
                    state.settings.rerollsPerPlayer === n
                      ? 'border-[#C89B3C] bg-[#C89B3C]/20 text-[#F0E6D2]'
                      : 'border-slate-700 bg-[#070B14] text-slate-400'
                  } ${isHost ? 'cursor-pointer' : ''}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2">
            {isHost ? (
              <button
                onClick={onStartGame}
                disabled={state.managers.length < 2}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#C89B3C] to-[#A37B27] hover:from-[#dfb251] hover:to-[#bc9032] disabled:opacity-40 text-[#070B14] font-tech font-extrabold text-sm tracking-wider uppercase flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Worlds Mayhem Draft
              </button>
            ) : (
              <div className="w-full py-3 rounded-xl border border-slate-700 bg-[#070B14]/70 text-center text-xs font-tech text-slate-300 flex items-center justify-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                Waiting for host to launch draft...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
