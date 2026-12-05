import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Monitor,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { AVATAR_COLORS } from '../../shared/types.js';

export function LandingView({
  error,
  onCreateRoom,
  onJoinRoom,
  onStartHotseat,
}: {
  error: string | null;
  onCreateRoom: (playerName: string, avatarColor: string) => void;
  onJoinRoom: (roomCode: string, playerName: string, avatarColor: string) => void;
  onStartHotseat: (names: string[]) => void;
}) {
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('wm_username') || '';
    } catch {
      return '';
    }
  });
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);
  const [roomCode, setRoomCode] = useState('');
  const [showHotseat, setShowHotseat] = useState(false);
  const [hotseatNames, setHotseatNames] = useState([
    'Player 1',
    'Player 2',
    'Player 3',
    'Player 4',
  ]);
  const [showRules, setShowRules] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) {
      setRoomCode(code.toUpperCase().slice(0, 4));
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-4xl space-y-6">
        {/* Hero Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C89B3C]/10 border border-[#C89B3C]/35 text-[#C89B3C] text-xs font-tech tracking-widest uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            LoLdle Inspired • 2013–2025 Worlds History
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-wide text-transparent bg-clip-text bg-gradient-to-b from-[#F0E6D2] via-[#F0E6D2] to-[#C89B3C]">
            WORLDS MAYHEM
          </h1>
          <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto">
            Draft a 5-player League of Legends Worlds dream roster against{' '}
            <span className="text-[#0AC8B9] font-semibold">3 friends</span>, manage
            your 3 rerolls, and clash in a live Best-of-5 Worlds simulation for the
            Summoner&apos;s Cup.
          </p>
        </div>

        {error && (
          <div className="max-w-lg mx-auto px-4 py-2.5 rounded-lg bg-rose-500/15 border border-rose-500/50 text-rose-200 text-sm text-center">
            {error}
          </div>
        )}

        {/* Identity Card + Online / Local Choices */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Online / LAN Room Card */}
          <div className="hextech-panel rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#0AC8B9]/15 border border-[#0AC8B9]/40 flex items-center justify-center text-[#0AC8B9]">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-tech font-bold text-lg text-[#F0E6D2]">
                  Online / LAN Party
                </h2>
                <p className="text-xs text-slate-400">
                  Play across 4 tabs, devices, or friends on your network
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-tech uppercase tracking-wider text-slate-400 mb-1">
                  Your Manager Name
                </label>
                <input
                  value={playerName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPlayerName(val);
                    try {
                      localStorage.setItem('wm_username', val);
                    } catch {
                      // ignore
                    }
                  }}
                  maxLength={18}
                  placeholder="Enter your username..."
                  className="w-full bg-[#070B14] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#C89B3C]"
                />
              </div>

              <div>
                <label className="block text-xs font-tech uppercase tracking-wider text-slate-400 mb-1.5">
                  Crest Color
                </label>
                <div className="flex items-center gap-2">
                  {AVATAR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAvatarColor(c)}
                      className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                        avatarColor === c
                          ? 'ring-2 ring-white scale-110'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <button
              disabled={!playerName.trim()}
              onClick={() => onCreateRoom(playerName.trim(), avatarColor)}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C89B3C] to-[#A37B27] hover:from-[#d9ad4e] hover:to-[#b88d32] disabled:opacity-40 disabled:cursor-not-allowed text-[#070B14] font-tech font-bold text-sm tracking-wide uppercase shadow-lg cursor-pointer transition-all"
            >
              Create 4-Player Lobby
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-slate-800" />
              <span className="shrink mx-3 text-[11px] font-tech uppercase text-slate-500">
                or join with code
              </span>
              <div className="flex-grow border-t border-slate-800" />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!playerName.trim() || roomCode.trim().length < 2) return;
                onJoinRoom(roomCode.trim().toUpperCase(), playerName.trim(), avatarColor);
              }}
              className="flex gap-2"
            >
              <input
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                maxLength={4}
                placeholder="CODE"
                className="w-28 bg-[#070B14] border border-slate-700 rounded-xl px-3 py-2.5 text-center font-tech font-bold tracking-[0.25em] text-sm uppercase text-[#0AC8B9] focus:outline-none focus:border-[#0AC8B9]"
              />
              <button
                type="submit"
                disabled={!playerName.trim() || roomCode.trim().length < 2}
                className="flex-1 py-2.5 rounded-xl border border-[#0AC8B9]/60 bg-[#0AC8B9]/15 hover:bg-[#0AC8B9]/25 disabled:opacity-40 disabled:cursor-not-allowed text-[#0AC8B9] font-tech font-bold text-sm uppercase tracking-wide cursor-pointer transition-colors"
              >
                Join Friend&apos;s Room
              </button>
            </form>
          </div>

          {/* Local Pass & Play Card */}
          <div className="hextech-panel rounded-2xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#C89B3C]/15 border border-[#C89B3C]/40 flex items-center justify-center text-[#C89B3C]">
                  <Monitor className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-tech font-bold text-lg text-[#F0E6D2]">
                    Couch / Discord Pass &amp; Play
                  </h2>
                  <p className="text-xs text-slate-400">
                    Share one screen with up to 4 friends (or test solo vs AI)
                  </p>
                </div>
              </div>

              {!showHotseat ? (
                <div className="rounded-xl bg-[#070B14]/80 border border-slate-800 p-4 space-y-2.5 text-xs text-slate-300">
                  <div className="flex items-center gap-2 text-[#F0E6D2] font-semibold">
                    <Trophy className="w-4 h-4 text-[#C89B3C]" />
                    2 Multiplayer Draft Styles Included:
                  </div>
                  <ul className="space-y-1.5 text-slate-400 list-disc pl-4">
                    <li>
                      <strong className="text-slate-200">Simultaneous Seed:</strong>{' '}
                      All 4 friends start from the same 3 Worlds teams each round
                      with hidden picks &amp; 3 personal rerolls.
                    </li>
                    <li>
                      <strong className="text-slate-200">Snake Steal Draft:</strong>{' '}
                      Pick in 1-2-3-4-4-3-2-1 order — once a pro (like Faker) is
                      drafted, nobody else can take him!
                    </li>
                  </ul>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs font-tech uppercase tracking-wider text-slate-400">
                    Enter 2–4 Player Names (leave blank to omit)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {hotseatNames.map((name, idx) => (
                      <input
                        key={idx}
                        value={name}
                        onChange={(e) => {
                          const next = [...hotseatNames];
                          next[idx] = e.target.value;
                          setHotseatNames(next);
                        }}
                        placeholder={`Seat ${idx + 1}`}
                        maxLength={18}
                        className="bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C89B3C]"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {!showHotseat ? (
              <button
                onClick={() => setShowHotseat(true)}
                className="w-full py-3 rounded-xl border border-[#C89B3C]/60 bg-[#C89B3C]/10 hover:bg-[#C89B3C]/20 text-[#F0E6D2] font-tech font-bold text-sm tracking-wide uppercase cursor-pointer transition-colors"
              >
                Setup Local 4-Player Match
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={() => setShowHotseat(false)}
                  className="px-4 py-3 rounded-xl border border-slate-700 text-slate-300 hover:text-white text-xs font-tech uppercase cursor-pointer"
                >
                  Back
                </button>
                <button
                  onClick={() => {
                    const active = hotseatNames
                      .map((n) => n.trim())
                      .filter(Boolean);
                    onStartHotseat(
                      active.length >= 2 ? active : ['Player 1', 'Player 2']
                    );
                  }}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#0AC8B9] to-[#0284C7] text-[#070B14] font-tech font-bold text-sm tracking-wide uppercase cursor-pointer"
                >
                  Open Local Lobby
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Rules */}
        <div className="hextech-panel rounded-xl overflow-hidden">
          <button
            onClick={() => setShowRules((v) => !v)}
            className="w-full px-5 py-3 flex items-center justify-between text-xs font-tech uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer"
          >
            <span>How Worlds Mayhem Works (LoLdle Rules)</span>
            {showRules ? (
              <ChevronUp className="w-4 h-4 text-[#C89B3C]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#C89B3C]" />
            )}
          </button>
          {showRules && (
            <div className="px-5 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-slate-300 border-t border-slate-800/80">
              <div>
                <div className="font-semibold text-[#C89B3C] mb-1">
                  1. Draft 5 Roles in Any Order
                </div>
                Each round you&apos;re offered 3 iconic Worlds rosters (2013–2025).
                Pick 1 player to fill an open Top, Jungle, Mid, Bot, or Support slot.
                You cannot draft the same pro player twice!
              </div>
              <div>
                <div className="font-semibold text-[#0AC8B9] mb-1">
                  2. Manage 3 Rerolls &amp; Synergies
                </div>
                Don&apos;t like your 3 teams? Burn one of your 3 rerolls for a fresh
                pool. Mid &amp; ADC ratings carry extra weight, plus bonuses for
                teammates, same region, and World Champions.
              </div>
              <div>
                <div className="font-semibold text-emerald-400 mb-1">
                  3. Best-of-5 Bracket Simulation
                </div>
                All 4 friends enter an 8-team Worlds Knockout Bracket (with iconic
                boss squads) or a 4-Player Round Robin. Watch every game, upsets,
                and Game 5 Silver Scrapes!
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
