import { ArrowRight, Flame, ShieldAlert, Sparkles } from 'lucide-react';
import { ROLES, RoomState } from '../../shared/types.js';
import { evaluateRoster } from '../../shared/engine.js';
import { RoleIcon } from './RoleIcon.js';
import { TeamBadge } from './TeamBadge.js';

function gradeBadgeStyle(grade: string): string {
  if (grade.startsWith('S')) {
    return 'bg-gradient-to-br from-[#C89B3C] to-[#F59E0B] text-[#070B14] shadow-[0_0_20px_rgba(200,155,60,0.5)]';
  }
  if (grade.startsWith('A')) {
    return 'bg-gradient-to-br from-[#0AC8B9] to-[#0284C7] text-[#070B14]';
  }
  return 'bg-slate-700 text-slate-100';
}

export function RevealView({
  state,
  myPlayerId,
  isHotseat,
  onContinue,
}: {
  state: RoomState;
  myPlayerId: string | null;
  isHotseat: boolean;
  onContinue: () => void;
}) {
  const me = state.managers.find((m) => m.id === myPlayerId);
  const isHost = Boolean(me?.isHost) || isHotseat;

  const ranked = [...state.managers]
    .map((m) => ({
      manager: m,
      evaluation: evaluateRoster(m.roster),
    }))
    .sort((a, b) => b.evaluation.totalPower - a.evaluation.totalPower);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="hextech-panel rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-tech uppercase tracking-widest text-[#0AC8B9]">
            Draft Complete • Scouting Report
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F0E6D2] mt-1">
            Final 5-Man Worlds Rosters Revealed
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Mid &amp; Bot carry weights, Star Carries, Weak Links, and Roster
            Synergies are tallied before the Bracket begins.
          </p>
        </div>

        {isHost ? (
          <button
            onClick={onContinue}
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#C89B3C] to-[#A37B27] hover:from-[#dfb251] hover:to-[#bc9032] text-[#070B14] font-tech font-extrabold text-sm uppercase tracking-wider shadow-lg cursor-pointer"
          >
            Enter Worlds Bracket
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <div className="px-4 py-2.5 rounded-xl border border-slate-700 bg-[#070B14] text-xs font-tech text-slate-300">
            Waiting for Host to launch the tournament...
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {ranked.map(({ manager, evaluation }, idx) => (
          <div
            key={manager.id}
            className={`hextech-panel rounded-2xl p-4 flex flex-col justify-between space-y-4 ${
              idx === 0 ? 'hextech-gold-border' : ''
            }`}
          >
            <div className="space-y-3">
              {/* Manager Header & Grade */}
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-tech uppercase tracking-wider text-slate-400">
                    #{idx + 1} Pre-Tourney Seed
                  </div>
                  <div
                    className="font-display font-bold text-lg truncate"
                    style={{ color: manager.avatarColor }}
                  >
                    {manager.name}
                  </div>
                </div>

                <div
                  className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center font-tech font-extrabold shrink-0 ${gradeBadgeStyle(
                    evaluation.grade
                  )}`}
                >
                  <span className="text-base leading-none">{evaluation.grade}</span>
                  <span className="text-[10px] leading-none mt-0.5">
                    {evaluation.totalPower}
                  </span>
                </div>
              </div>

              {/* 5 Players */}
              <div className="space-y-1.5">
                {ROLES.map((role) => {
                  const card = manager.roster[role];
                  if (!card) return null;
                  return (
                    <div
                      key={role}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#070B14]/80 border border-slate-800"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <RoleIcon
                          role={role}
                          className="w-3.5 h-3.5 text-[#C89B3C] shrink-0"
                        />
                        <TeamBadge
                          tag={card.teamTag}
                          primaryColor={card.primaryColor}
                          accentColor={card.accentColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="font-tech font-bold text-xs text-[#F0E6D2] truncate">
                            {card.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {card.year} {card.teamTag}
                          </div>
                        </div>
                      </div>
                      <span className="font-tech font-bold text-xs text-[#0AC8B9] shrink-0">
                        {card.rating}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Power Breakdown */}
            <div className="border-t border-slate-800 pt-3 space-y-2 text-[11px]">
              <div className="flex items-center justify-between text-slate-300">
                <span>Role-Weighted Avg</span>
                <span className="font-tech font-bold">
                  {evaluation.baseWeightedRating}
                </span>
              </div>
              {evaluation.carryBonus > 0 && (
                <div className="flex items-center justify-between text-amber-300">
                  <span className="inline-flex items-center gap-1">
                    <Flame className="w-3 h-3" /> Star Carry Bonus
                  </span>
                  <span className="font-tech font-bold">
                    +{evaluation.carryBonus}
                  </span>
                </div>
              )}
              {evaluation.weakLinkPenalty > 0 && (
                <div className="flex items-center justify-between text-rose-400">
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert className="w-3 h-3" /> Weak Link Penalty
                  </span>
                  <span className="font-tech font-bold">
                    -{evaluation.weakLinkPenalty}
                  </span>
                </div>
              )}
              {evaluation.synergies.map((s) => (
                <div
                  key={s.label}
                  className="flex items-center justify-between text-emerald-300"
                  title={s.detail}
                >
                  <span className="inline-flex items-center gap-1 truncate">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span className="truncate">{s.label}</span>
                  </span>
                  <span className="font-tech font-bold shrink-0">+{s.bonus}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
