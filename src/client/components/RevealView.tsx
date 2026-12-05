import { ArrowRight, Sparkles } from 'lucide-react';
import { ROLES, RoomState } from '../../shared/types.js';
import { evaluateRoster } from '../../shared/engine.js';
import { RoleIcon } from './RoleIcon.js';
import { TeamBadge } from './TeamBadge.js';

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

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="hextech-panel rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-tech uppercase tracking-widest text-[#0AC8B9]">
            Draft Complete • Rosters Locked
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F0E6D2] mt-1">
            Final 5-Man Worlds Lineups
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            No power ratings spoiled — settle it on the Rift in Best-of-5s!
          </p>
        </div>

        {isHost ? (
          <button
            onClick={onContinue}
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#C89B3C] to-[#A37B27] hover:from-[#dfb251] hover:to-[#bc9032] text-[#070B14] font-tech font-extrabold text-sm uppercase tracking-wider shadow-lg cursor-pointer"
          >
            Launch Friends Tournament
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <div className="px-4 py-2.5 rounded-xl border border-slate-700 bg-[#070B14] text-xs font-tech text-slate-300">
            Waiting for Host to launch the tournament...
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {state.managers.map((manager, idx) => {
          const { synergies } = evaluateRoster(manager.roster);
          return (
            <div
              key={manager.id}
              className={`hextech-panel rounded-2xl p-4 flex flex-col justify-between space-y-4 ${
                manager.id === myPlayerId ? 'hextech-gold-border' : ''
              }`}
            >
              <div className="space-y-3">
                {/* Manager Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-tech uppercase tracking-wider text-slate-400">
                      Seat #{idx + 1}
                    </div>
                    <div
                      className="font-display font-bold text-lg truncate"
                      style={{ color: manager.avatarColor }}
                    >
                      {manager.name}
                    </div>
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
                              {card.year} {card.teamTag} • {card.region}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-tech text-slate-400 shrink-0">
                          {card.placement === 'Champion' ? '🏆' : card.placement}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Active Chemistry Pills (No numeric scores) */}
              <div className="border-t border-slate-800 pt-3 flex flex-wrap gap-1.5">
                {synergies.length > 0 ? (
                  synergies.map((s) => (
                    <span
                      key={s.label}
                      title={s.detail}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-tech"
                    >
                      <Sparkles className="w-2.5 h-2.5 shrink-0" />
                      {s.label}
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-slate-500 font-tech">
                    Mixed Era &amp; Region Squad
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
