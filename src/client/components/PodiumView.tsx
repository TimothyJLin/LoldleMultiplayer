import { useState } from 'react';
import { Award, Check, Copy, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { ROLES, RoomState } from '../../shared/types.js';
import {
  evaluateRoster,
  formatShareableRecap,
  getPlacementForCompetitor,
} from '../../shared/engine.js';

export function PodiumView({
  state,
  myPlayerId,
  isHotseat,
  onRematch,
}: {
  state: RoomState;
  myPlayerId: string | null;
  isHotseat: boolean;
  onRematch: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const t = state.tournament;
  const me = state.managers.find((m) => m.id === myPlayerId);
  const isHost = Boolean(me?.isHost) || isHotseat;

  if (!t) return null;

  const champion = t.competitors.find((c) => c.id === t.championId);

  const rankedFriends = [...state.managers]
    .map((m) => {
      const evaluation = evaluateRoster(m.roster);
      const placement = getPlacementForCompetitor(m.id, t);
      const rankScore =
        placement.includes('Champion')
          ? 4
          : placement.includes('Finalist')
            ? 3
            : placement.includes('Semifinalist')
              ? 2
              : 1;
      return { manager: m, evaluation, placement, rankScore };
    })
    .sort(
      (a, b) =>
        b.rankScore - a.rankScore ||
        b.evaluation.totalPower - a.evaluation.totalPower
    );

  const copyRecap = () => {
    const text = formatShareableRecap(state);
    navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Champion Spotlight */}
      <div className="hextech-panel hextech-gold-border rounded-3xl p-8 text-center space-y-4 relative overflow-hidden">
        <div className="w-16 h-16 rounded-2xl mx-auto bg-gradient-to-br from-[#C89B3C] to-[#785A28] flex items-center justify-center text-[#070B14] shadow-[0_0_30px_rgba(200,155,60,0.5)]">
          <Trophy className="w-9 h-9" />
        </div>

        <div className="text-xs font-tech uppercase tracking-[0.25em] text-[#C89B3C]">
          Summoner&apos;s Cup Champions
        </div>

        <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#F0E6D2]">
          {champion?.name ?? 'World Champion'}
        </h1>

        {champion && (
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-tech">
            <span className="px-3 py-1 rounded-full bg-[#C89B3C]/20 border border-[#C89B3C]/50 text-[#F0E6D2]">
              Team Power: {champion.evaluation.totalPower} ({champion.evaluation.grade})
            </span>
            {champion.isBossTeam && (
              <span className="px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-200">
                Historical Boss Squad Prevailed!
              </span>
            )}
          </div>
        )}

        {/* Tournament MVP Pill */}
        <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-[#070B14]/85 border border-[#0AC8B9]/40 text-xs">
          <Award className="w-4 h-4 text-[#0AC8B9]" />
          <span className="text-slate-300">
            Tournament MVP:{' '}
            <strong className="text-[#F0E6D2]">
              {t.tournamentMvp.player.year} {t.tournamentMvp.player.name}
            </strong>{' '}
            ({t.tournamentMvp.managerName} • {t.tournamentMvp.mvpCount} Game MVPs)
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={copyRecap}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#0AC8B9]/60 bg-[#0AC8B9]/15 hover:bg-[#0AC8B9]/25 text-[#0AC8B9] font-tech font-bold text-xs uppercase tracking-wider cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied Discord Recap!' : 'Copy LoLdle Recap'}
          </button>

          {isHost && (
            <button
              onClick={onRematch}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#C89B3C] to-[#A37B27] hover:from-[#dfb251] hover:to-[#bc9032] text-[#070B14] font-tech font-extrabold text-xs uppercase tracking-wider shadow-lg cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again (Rematch)
            </button>
          )}
        </div>
      </div>

      {/* Friends Final Standings */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {rankedFriends.map(({ manager, evaluation, placement }, idx) => (
          <div
            key={manager.id}
            className={`hextech-panel rounded-2xl p-4 space-y-3 ${
              placement.includes('Champion') ? 'hextech-gold-border' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-tech text-[#0AC8B9]">
                  {placement}
                </div>
                <div
                  className="font-display font-bold text-lg"
                  style={{ color: manager.avatarColor }}
                >
                  #{idx + 1} {manager.name}
                </div>
              </div>
              <div className="text-right font-tech">
                <div className="text-lg font-extrabold text-[#C89B3C]">
                  {evaluation.grade}
                </div>
                <div className="text-[11px] text-slate-400">
                  {evaluation.totalPower} OVR
                </div>
              </div>
            </div>

            <div className="space-y-1">
              {ROLES.map((role) => {
                const card = manager.roster[role];
                if (!card) return null;
                return (
                  <div
                    key={role}
                    className="flex items-center justify-between text-xs bg-[#070B14]/80 rounded px-2.5 py-1.5"
                  >
                    <span className="text-slate-400 font-tech w-8">{role}</span>
                    <span className="text-[#F0E6D2] flex-1 truncate">
                      {card.year} {card.name}
                    </span>
                    <span className="font-tech font-bold text-[#0AC8B9]">
                      {card.rating}
                    </span>
                  </div>
                );
              })}
            </div>

            {evaluation.synergies.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {evaluation.synergies.map((s) => (
                  <span
                    key={s.label}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-tech"
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    {s.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
