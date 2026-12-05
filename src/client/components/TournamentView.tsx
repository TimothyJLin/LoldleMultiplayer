import { useEffect, useState } from 'react';
import {
  FastForward,
  Flame,
  Pause,
  Play,
  SkipForward,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { ROLES, RoomState, SeriesMatch, TournamentState } from '../../shared/types.js';
import { RoleIcon } from './RoleIcon.js';

function isMatchTeamsRevealed(
  match: SeriesMatch,
  idx: number,
  t: TournamentState
): boolean {
  if (idx <= t.activeMatchIndex) return true;
  if (match.stage === 'Group Stage') return true;

  if (match.stage === 'Semifinal') {
    if (t.format === 'friends_knockout') return true;
    const lastGroupIdx = t.matches.reduce(
      (last, m, i) => (m.stage === 'Group Stage' ? i : last),
      -1
    );
    if (lastGroupIdx === -1) return true;
    const lastGroup = t.matches[lastGroupIdx];
    return (
      t.activeMatchIndex > lastGroupIdx ||
      (t.activeMatchIndex === lastGroupIdx &&
        t.revealedGameCount >= lastGroup.games.length)
    );
  }

  if (match.stage === '3rd Place' || match.stage === 'Grand Final') {
    const lastSemiIdx = t.matches.reduce(
      (last, m, i) => (m.stage === 'Semifinal' ? i : last),
      -1
    );
    if (lastSemiIdx === -1) return true;
    const lastSemi = t.matches[lastSemiIdx];
    return (
      t.activeMatchIndex > lastSemiIdx ||
      (t.activeMatchIndex === lastSemiIdx &&
        t.revealedGameCount >= lastSemi.games.length)
    );
  }

  return false;
}

function MatchSlotCard({
  match,
  isActive,
  revealedCount,
  isCompleted,
  teamsRevealed,
}: {
  match: SeriesMatch;
  isActive: boolean;
  revealedCount: number;
  isCompleted: boolean;
  teamsRevealed: boolean;
}) {
  const shownGames = isCompleted
    ? match.games
    : isActive
      ? match.games.slice(0, revealedCount)
      : [];

  const liveA = shownGames.filter((g) => g.winnerId === match.teamA.id).length;
  const liveB = shownGames.filter((g) => g.winnerId === match.teamB.id).length;

  return (
    <div
      className={`rounded-xl border p-2.5 text-xs transition-all ${
        isActive
          ? 'border-[#0AC8B9] bg-[#0D1B2E] shadow-[0_0_16px_rgba(10,200,185,0.25)]'
          : isCompleted
            ? 'border-slate-700/80 bg-[#0B1220]/90'
            : 'border-slate-800/70 bg-[#070B14]/60 opacity-65'
      }`}
    >
      <div className="flex items-center justify-between text-[10px] font-tech uppercase text-slate-400 mb-1.5">
        <span>{match.stage}</span>
        <span>Bo{match.bestOf}</span>
      </div>
      {teamsRevealed ? (
        [
          { team: match.teamA, score: liveA },
          { team: match.teamB, score: liveB },
        ].map(({ team, score }) => {
          const isWinner = isCompleted && match.winnerId === team.id;
          return (
            <div
              key={team.id}
              className={`flex items-center justify-between gap-2 py-1 px-1.5 rounded ${
                isWinner
                  ? 'bg-[#C89B3C]/15 text-[#F0E6D2] font-bold'
                  : 'text-slate-300'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: team.avatarColor }}
                />
                <span className="truncate">{team.name}</span>
              </div>
              <span className="font-tech font-bold shrink-0">
                {isActive || isCompleted ? score : '-'}
              </span>
            </div>
          );
        })
      ) : (
        <div className="space-y-1 text-slate-500 italic">
          <div className="py-1 px-1.5">TBD</div>
          <div className="py-1 px-1.5">TBD</div>
        </div>
      )}
    </div>
  );
}

export function TournamentView({
  state,
  myPlayerId,
  isHotseat,
  onAdvance,
}: {
  state: RoomState;
  myPlayerId: string | null;
  isHotseat: boolean;
  onAdvance: (
    action: 'next_game' | 'finish_series' | 'skip_to_finals' | 'finish_all'
  ) => void;
}) {
  const [autoPlay, setAutoPlay] = useState(false);

  const t = state.tournament;
  const me = state.managers.find((m) => m.id === myPlayerId);
  const isHost = Boolean(me?.isHost) || isHotseat;

  useEffect(() => {
    if (!autoPlay || !isHost) return;
    const timer = setInterval(() => {
      onAdvance('next_game');
    }, 1450);
    return () => clearInterval(timer);
  }, [autoPlay, isHost, onAdvance]);

  if (!t) return null;

  const activeMatch = t.matches[t.activeMatchIndex];
  const visibleGames = activeMatch.games.slice(0, t.revealedGameCount);
  const liveScoreA = visibleGames.filter(
    (g) => g.winnerId === activeMatch.teamA.id
  ).length;
  const liveScoreB = visibleGames.filter(
    (g) => g.winnerId === activeMatch.teamB.id
  ).length;
  const seriesDone = t.revealedGameCount >= activeMatch.games.length;
  const isSilverScrapes =
    activeMatch.bestOf === 5 &&
    ((liveScoreA === 2 && liveScoreB === 2) ||
      (seriesDone && activeMatch.games.length === 5));

  const isFinalMatch = t.activeMatchIndex === t.matches.length - 1;

  // Compute live standings strictly from Group Stage games revealed so far
  const hasGroupStage = t.matches.some((m) => m.stage === 'Group Stage');
  const liveStandings = hasGroupStage
    ? t.competitors
        .map((c) => {
          let wins = 0;
          let losses = 0;
          let killDiff = 0;
          t.matches.forEach((m, idx) => {
            if (m.stage !== 'Group Stage') return;
            const revealed =
              idx < t.activeMatchIndex ||
              (idx === t.activeMatchIndex &&
                t.revealedGameCount >= m.games.length);
            if (!revealed) return;
            if (m.teamA.id === c.id) {
              if (m.winnerId === c.id) wins++;
              else losses++;
              killDiff += m.games[0].blueKills - m.games[0].redKills;
            } else if (m.teamB.id === c.id) {
              if (m.winnerId === c.id) wins++;
              else losses++;
              killDiff += m.games[0].redKills - m.games[0].blueKills;
            }
          });
          return {
            competitorId: c.id,
            name: c.name,
            avatarColor: c.avatarColor,
            wins,
            losses,
            killDiff,
          };
        })
        .sort((a, b) => b.wins - a.wins || b.killDiff - a.killDiff)
    : null;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      {/* Control Bar */}
      <div className="hextech-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-tech uppercase tracking-widest text-[#C89B3C]">
            Worlds Mayhem • Friends Championship
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F0E6D2]">
            {activeMatch.stage} — Series {t.activeMatchIndex + 1} of{' '}
            {t.matches.length}
          </h2>
        </div>

        {isHost ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setAutoPlay((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-tech font-bold uppercase cursor-pointer ${
                autoPlay
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                  : 'border-slate-700 bg-[#070B14] text-slate-300 hover:border-slate-500'
              }`}
            >
              {autoPlay ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              {autoPlay ? 'Auto-Playing' : 'Auto-Play'}
            </button>

            <button
              onClick={() => {
                setAutoPlay(false);
                onAdvance('next_game');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0AC8B9] to-[#0284C7] text-[#070B14] font-tech font-extrabold text-xs uppercase cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {seriesDone
                ? isFinalMatch
                  ? 'Crown Champion →'
                  : 'Next Series →'
                : `Play Game ${t.revealedGameCount + 1}`}
            </button>

            <button
              onClick={() => {
                setAutoPlay(false);
                onAdvance('finish_series');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#C89B3C]/50 bg-[#C89B3C]/10 hover:bg-[#C89B3C]/20 text-[#F0E6D2] font-tech font-bold text-xs uppercase cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5 text-[#C89B3C]" />
              Sim Series
            </button>

            {!isFinalMatch && (
              <button
                onClick={() => {
                  setAutoPlay(false);
                  onAdvance('skip_to_finals');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 bg-[#070B14] hover:border-slate-500 text-slate-300 font-tech font-bold text-xs uppercase cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                Skip to Finals
              </button>
            )}

            <button
              onClick={() => {
                setAutoPlay(false);
                onAdvance('finish_all');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-tech font-bold text-xs uppercase cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5" />
              Podium
            </button>
          </div>
        ) : (
          <div className="text-xs font-tech text-slate-400">
            Host controls broadcast playback
          </div>
        )}
      </div>

      {/* Main Split: Bracket/Standings + Live Match Theater */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Bracket / Standings */}
        <div className="lg:col-span-4 space-y-3">
          {liveStandings && (
            <div className="hextech-panel rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-tech uppercase tracking-wider text-[#C89B3C] font-bold">
                Live Group Standings
              </div>
              <div className="space-y-1.5">
                {liveStandings.map((row, idx) => (
                  <div
                    key={row.competitorId}
                    className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-[#070B14]/80 border border-slate-800"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-slate-500 font-tech w-4">
                        #{idx + 1}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: row.avatarColor }}
                      />
                      <span className="truncate font-semibold text-[#F0E6D2]">
                        {row.name}
                      </span>
                    </div>
                    <span className="font-tech font-bold text-[#0AC8B9]">
                      {row.wins}W-{row.losses}L
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="hextech-panel rounded-2xl p-4 space-y-2.5">
            <div className="text-xs font-tech uppercase tracking-wider text-[#0AC8B9] font-bold">
              {t.format === 'round_robin'
                ? 'Schedule & Playoffs'
                : 'Friends Playoff Bracket'}
            </div>
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {t.matches.map((m, idx) => (
                <MatchSlotCard
                  key={m.id}
                  match={m}
                  isActive={idx === t.activeMatchIndex}
                  revealedCount={t.revealedGameCount}
                  isCompleted={
                    idx < t.activeMatchIndex ||
                    (idx === t.activeMatchIndex && seriesDone)
                  }
                  teamsRevealed={isMatchTeamsRevealed(m, idx, t)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Right: Live Series Broadcast Theater */}
        <div className="lg:col-span-8 space-y-4">
          <div
            className={`hextech-panel rounded-2xl p-5 space-y-5 ${
              isSilverScrapes ? 'silver-scrapes-glow border-[#0AC8B9]' : ''
            }`}
          >
            {isSilverScrapes && (
              <div className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0AC8B9]/20 via-[#C89B3C]/20 to-[#0AC8B9]/20 border border-[#0AC8B9]/60 text-center text-xs font-tech font-extrabold uppercase tracking-[0.2em] text-[#F0E6D2] flex items-center justify-center gap-2">
                <Zap className="w-4 h-4 text-[#0AC8B9]" />
                SILVER SCRAPES — GAME 5 DECIDER!
                <Zap className="w-4 h-4 text-[#C89B3C]" />
              </div>
            )}

            {/* Scoreboard */}
            <div className="grid grid-cols-3 items-center gap-3 text-center">
              <div className="text-left space-y-1">
                <div className="text-[11px] font-tech uppercase text-sky-400">
                  Blue Side
                </div>
                <div
                  className="font-display font-extrabold text-lg sm:text-2xl truncate"
                  style={{ color: activeMatch.teamA.avatarColor }}
                >
                  {activeMatch.teamA.name}
                </div>
              </div>

              <div className="flex flex-col items-center justify-center">
                <div className="text-[10px] font-tech uppercase tracking-widest text-slate-400 mb-1">
                  {activeMatch.stage} • Bo{activeMatch.bestOf}
                </div>
                <div className="px-5 py-2 rounded-2xl bg-[#070B14] border border-[#C89B3C]/50 font-display text-3xl sm:text-4xl font-extrabold text-[#F0E6D2] tracking-widest">
                  {liveScoreA} <span className="text-[#C89B3C]">:</span> {liveScoreB}
                </div>
                {seriesDone && activeMatch.isReverseSweep && (
                  <span className="mt-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400 text-amber-300 text-[10px] font-tech font-bold uppercase">
                    🔥 Reverse Sweep!
                  </span>
                )}
                {seriesDone && activeMatch.isUpset && !activeMatch.isReverseSweep && (
                  <span className="mt-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400 text-rose-300 text-[10px] font-tech font-bold uppercase">
                    😱 Massive Upset!
                  </span>
                )}
              </div>

              <div className="text-right space-y-1">
                <div className="text-[11px] font-tech uppercase text-rose-400">
                  Red Side
                </div>
                <div
                  className="font-display font-extrabold text-lg sm:text-2xl truncate"
                  style={{ color: activeMatch.teamB.avatarColor }}
                >
                  {activeMatch.teamB.name}
                </div>
              </div>
            </div>

            {/* Lane-by-lane Matchup Comparison (no ratings) */}
            <div className="space-y-1.5 bg-[#070B14]/70 rounded-xl p-3 border border-slate-800/80">
              {ROLES.map((role) => {
                const pA = activeMatch.teamA.roster[role];
                const pB = activeMatch.teamB.roster[role];
                return (
                  <div
                    key={role}
                    className="grid grid-cols-11 items-center gap-2 text-xs py-1"
                  >
                    <div className="col-span-5 flex items-center justify-end gap-2 min-w-0">
                      <span className="truncate text-[#F0E6D2] font-medium">
                        {pA.year} {pA.name}
                      </span>
                      <span className="text-[10px] font-tech px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 shrink-0">
                        {pA.teamTag}
                      </span>
                    </div>
                    <div className="col-span-1 flex justify-center text-[#C89B3C]">
                      <RoleIcon role={role} className="w-4 h-4" />
                    </div>
                    <div className="col-span-5 flex items-center justify-start gap-2 min-w-0">
                      <span className="text-[10px] font-tech px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 shrink-0">
                        {pB.teamTag}
                      </span>
                      <span className="truncate text-[#F0E6D2] font-medium">
                        {pB.year} {pB.name}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Game-by-Game Play-by-Play Feed */}
            <div className="space-y-2.5">
              <div className="text-xs font-tech uppercase tracking-wider text-slate-400 flex items-center justify-between">
                <span>Match Timeline</span>
                <span>
                  {visibleGames.length} / {activeMatch.games.length} Games Played
                </span>
              </div>

              {visibleGames.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">
                  Press <strong className="text-[#0AC8B9]">Play Game 1</strong> to
                  kick off this series!
                </div>
              ) : (
                <div className="space-y-2">
                  {visibleGames.map((g) => {
                    const winner =
                      g.winnerId === activeMatch.teamA.id
                        ? activeMatch.teamA
                        : activeMatch.teamB;
                    return (
                      <div
                        key={g.gameNumber}
                        className="rounded-xl bg-[#091121] border border-slate-800 p-3 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-[#C89B3C]/20 text-[#C89B3C] font-tech font-bold">
                              GAME {g.gameNumber}
                            </span>
                            <span
                              className="font-tech font-bold"
                              style={{ color: winner.avatarColor }}
                            >
                              {winner.name} Wins
                            </span>
                            <span className="text-slate-500">• {g.duration}</span>
                          </div>
                          <div className="flex items-center gap-3 font-tech text-[11px] text-slate-300">
                            <span>
                              Kills: {g.blueKills} - {g.redKills}
                            </span>
                            <span className="text-amber-300">{g.goldDiff}</span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-300">{g.highlight}</p>

                        <div className="flex items-center gap-1.5 text-[11px] font-tech text-[#0AC8B9]">
                          <Sparkles className="w-3 h-3" />
                          Game MVP: <strong>{g.mvpName}</strong> ({g.mvpRole}) •{' '}
                          {g.mvpKda}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {seriesDone && (
                <div className="rounded-xl bg-gradient-to-r from-[#C89B3C]/20 via-[#C89B3C]/10 to-transparent border border-[#C89B3C]/50 p-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-display font-bold text-[#F0E6D2]">
                    <Flame className="w-4 h-4 text-[#C89B3C]" />
                    {activeMatch.winnerId === activeMatch.teamA.id
                      ? activeMatch.teamA.name
                      : activeMatch.teamB.name}{' '}
                    takes the {activeMatch.stage} ({liveScoreA}-{liveScoreB})!
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
