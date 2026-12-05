import { useState } from 'react';
import {
  CheckCircle2,
  Dices,
  Eye,
  Lock,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  ROLE_LABELS,
  ROLES,
  Role,
  RoomState,
} from '../../shared/types.js';
import {
  checkPickValidity,
  evaluateRoster,
  getTeamsByIds,
} from '../../shared/engine.js';
import { expandTeamPlayers } from '../../shared/worldsTeams.js';
import { RoleIcon } from './RoleIcon.js';
import { TeamBadge } from './TeamBadge.js';

function ratingColor(rating: number): string {
  if (rating >= 94) return 'text-amber-300 bg-amber-500/20 border-amber-400/50';
  if (rating >= 89) return 'text-[#0AC8B9] bg-[#0AC8B9]/15 border-[#0AC8B9]/45';
  if (rating >= 84) return 'text-emerald-300 bg-emerald-500/15 border-emerald-400/40';
  if (rating >= 78) return 'text-slate-200 bg-slate-700/40 border-slate-600';
  return 'text-rose-300 bg-rose-500/15 border-rose-500/40';
}

export function DraftView({
  state,
  myPlayerId,
  passBannerPlayer,
  onDismissPassBanner,
  onPickPlayer,
  onReroll,
}: {
  state: RoomState;
  myPlayerId: string | null;
  passBannerPlayer: string | null;
  onDismissPassBanner: () => void;
  onPickPlayer: (teamId: string, role: Role) => void;
  onReroll: () => void;
}) {
  const [peekOpen, setPeekOpen] = useState(false);

  const me = state.managers.find((m) => m.id === myPlayerId);
  const isSnake = state.settings.draftMode === 'snake';
  const activeSnakeId = isSnake
    ? state.snakeTurnOrder[state.snakePickIndex]
    : null;
  const activeSnakeManager = isSnake
    ? state.managers.find((m) => m.id === activeSnakeId)
    : null;

  const isMyTurn = isSnake
    ? activeSnakeId === myPlayerId
    : Boolean(me && !me.hasLockedRound);

  const offerTeams = me ? getTeamsByIds(me.currentOfferIds) : [];
  const evalPreview = me ? evaluateRoster(me.roster) : null;
  const blind = state.settings.blindRatings;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      {/* Pass-and-Play Turn Handoff Overlay */}
      {passBannerPlayer && (
        <div className="fixed inset-0 z-50 bg-[#070B14]/95 backdrop-blur-md flex items-center justify-center p-4">
          <div className="hextech-panel hextech-gold-border rounded-2xl p-8 max-w-md w-full text-center space-y-4">
            <div className="text-xs font-tech uppercase tracking-widest text-[#0AC8B9]">
              Pass the Controls
            </div>
            <h2 className="font-display text-3xl font-extrabold text-[#F0E6D2]">
              {passBannerPlayer}&apos;s Turn
            </h2>
            <p className="text-xs text-slate-400">
              Round {state.round} of {state.maxRounds} — other players look away if
              picking secretly!
            </p>
            <button
              onClick={onDismissPassBanner}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C89B3C] to-[#A37B27] text-[#070B14] font-tech font-bold text-sm uppercase tracking-wider cursor-pointer"
            >
              I&apos;m {passBannerPlayer} — Show My Teams
            </button>
          </div>
        </div>
      )}

      {/* Draft Header Bar */}
      <div className="hextech-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-[#C89B3C]/20 border border-[#C89B3C]/40 text-[#C89B3C] font-tech font-bold text-xs uppercase tracking-wider">
              {isSnake
                ? `Pick ${state.snakePickIndex + 1} / ${state.snakeTurnOrder.length}`
                : `Round ${state.round} / ${state.maxRounds}`}
            </span>
            <span className="text-xs font-tech uppercase tracking-wider text-slate-400">
              {isSnake ? 'Snake Steal Draft' : 'Simultaneous Draft'}
            </span>
            {blind && (
              <span className="text-[11px] font-tech px-2 py-0.5 rounded bg-[#0AC8B9]/15 text-[#0AC8B9] border border-[#0AC8B9]/30">
                Blind Ratings
              </span>
            )}
          </div>

          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F0E6D2]">
            {isSnake
              ? isMyTurn
                ? 'Your Pick! Choose 1 Team & 1 Pro Player'
                : `Waiting on ${activeSnakeManager?.name ?? 'Rival'}...`
              : me?.hasLockedRound
                ? 'Pick Locked! Waiting for friends to lock in...'
                : 'Select 1 Player From These 3 Worlds Teams'}
          </h2>
          {state.roundNotice && (
            <p className="text-xs text-[#0AC8B9]">{state.roundNotice}</p>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setPeekOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-700 bg-[#070B14] hover:border-slate-500 text-xs font-tech font-semibold text-slate-300 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-[#0AC8B9]" />
            {peekOpen ? 'Hide Rivals' : 'Peek Rivals'}
          </button>

          {me && (
            <button
              onClick={onReroll}
              disabled={!isMyTurn || me.rerollsLeft <= 0}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-tech font-bold text-xs uppercase tracking-wider transition-all ${
                isMyTurn && me.rerollsLeft > 0
                  ? 'bg-gradient-to-r from-[#0AC8B9] to-[#0284C7] text-[#070B14] shadow-[0_0_20px_rgba(10,200,185,0.35)] hover:brightness-110 cursor-pointer'
                  : 'bg-slate-800/80 text-slate-500 border border-slate-700 cursor-not-allowed'
              }`}
            >
              <Dices className="w-4 h-4" />
              Reroll Teams ({me.rerollsLeft})
            </button>
          )}
        </div>
      </div>

      {/* Peek Rivals Drawer */}
      {peekOpen && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {state.managers.map((m) => (
            <div
              key={m.id}
              className="hextech-panel rounded-xl p-3 space-y-2 border-slate-700/70"
            >
              <div className="flex items-center justify-between text-xs font-tech font-bold">
                <span style={{ color: m.avatarColor }}>{m.name}</span>
                <span className="text-slate-400">{m.rerollsLeft} rerolls</span>
              </div>
              <div className="space-y-1">
                {ROLES.map((r) => {
                  const p = m.roster[r];
                  return (
                    <div
                      key={r}
                      className="flex items-center justify-between text-[11px] bg-[#070B14]/70 rounded px-2 py-1"
                    >
                      <span className="text-slate-500 font-tech w-8">{r}</span>
                      {p ? (
                        <span className="text-[#F0E6D2] truncate flex-1 text-right">
                          {p.year} {p.name}{' '}
                          {!blind && (
                            <span className="text-[#C89B3C] font-bold">
                              ({p.rating})
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-slate-600 italic">Open</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 3 Offered Worlds Teams (or Snake Waiting View) */}
      {isSnake && !isMyTurn ? (
        <div className="hextech-panel rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-full mx-auto bg-[#0AC8B9]/15 border border-[#0AC8B9]/40 flex items-center justify-center text-[#0AC8B9]">
            <Eye className="w-6 h-6 animate-pulse" />
          </div>
          <h3 className="font-display text-xl font-bold text-[#F0E6D2]">
            {activeSnakeManager?.name} is on the clock...
          </h3>
          <p className="text-xs text-slate-400">
            In Snake Steal Draft, any pro they draft is permanently locked out for
            everyone else!
          </p>
        </div>
      ) : me?.hasLockedRound && !isSnake ? (
        <div className="hextech-panel hextech-cyan-border rounded-2xl p-10 text-center space-y-3">
          <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
          <h3 className="font-display text-xl font-bold text-[#F0E6D2]">
            Round {state.round} Locked In!
          </h3>
          <p className="text-xs text-slate-400">
            Waiting for{' '}
            {state.managers
              .filter((m) => !m.hasLockedRound)
              .map((m) => m.name)
              .join(', ') || 'friends'}{' '}
            to finish picking...
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {offerTeams.map((team) => {
            const expanded = expandTeamPlayers(team);
            return (
              <div
                key={team.id}
                className="hextech-panel rounded-2xl overflow-hidden flex flex-col transition-transform hover:-translate-y-0.5"
              >
                {/* Team Banner */}
                <div
                  className="p-4 border-b border-slate-800 flex items-center justify-between gap-3"
                  style={{
                    background: `linear-gradient(120deg, ${team.primaryColor}33 0%, rgba(11,18,32,0.95) 75%)`,
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <TeamBadge
                      tag={team.tag}
                      primaryColor={team.primaryColor}
                      accentColor={team.accentColor}
                    />
                    <div className="min-w-0">
                      <div className="font-display font-bold text-base text-[#F0E6D2] truncate">
                        {team.year} {team.name}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-tech text-slate-300 mt-0.5">
                        <span className="px-1.5 py-0.5 rounded bg-black/40 border border-white/10">
                          {team.region}
                        </span>
                        <span
                          className={
                            team.placement === 'Champion'
                              ? 'text-[#C89B3C] font-bold'
                              : 'text-slate-300'
                          }
                        >
                          {team.placement === 'Champion'
                            ? '🏆 Champion'
                            : team.placement}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 5 Draftable Players */}
                <div className="p-3 space-y-2 flex-1">
                  {ROLES.map((role) => {
                    const card = expanded[role];
                    const validity = me
                      ? checkPickValidity(
                          card,
                          me,
                          state.globalTakenCanonicalNames,
                          state.settings.draftMode
                        )
                      : { valid: false, reason: 'Unavailable' };

                    return (
                      <button
                        key={card.id}
                        disabled={!validity.valid || !isMyTurn}
                        onClick={() => onPickPlayer(team.id, role)}
                        title={card.signatureNote}
                        className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 ${
                          validity.valid && isMyTurn
                            ? 'bg-[#080E1B] border-slate-700/80 hover:border-[#C89B3C] hover:bg-[#131E35] cursor-pointer group'
                            : 'bg-[#070B14]/40 border-slate-800/60 opacity-45 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-slate-800/90 text-[#C89B3C] flex items-center justify-center shrink-0 group-hover:bg-[#C89B3C]/20">
                            <RoleIcon role={role} className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-tech font-bold text-sm text-[#F0E6D2] truncate">
                                {card.name}
                              </span>
                              <span className="text-[10px] font-tech uppercase text-slate-400">
                                {role}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {!validity.valid ? (
                                <span className="text-rose-400 inline-flex items-center gap-1">
                                  <Lock className="w-3 h-3" />
                                  {validity.reason}
                                </span>
                              ) : (
                                card.traits.slice(0, 2).join(' • ')
                              )}
                            </div>
                          </div>
                        </div>

                        <div
                          className={`px-2.5 py-1 rounded-lg border font-tech font-bold text-xs shrink-0 ${
                            blind
                              ? 'text-slate-300 bg-slate-800 border-slate-600'
                              : ratingColor(card.rating)
                          }`}
                        >
                          {blind ? '???' : card.rating}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom: Your 5-Man Roster Slot Dock */}
      {me && (
        <div className="hextech-panel rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C89B3C]" />
              <span className="font-tech font-bold text-sm uppercase tracking-wider text-[#F0E6D2]">
                {me.name}&apos;s Worlds Roster
              </span>
            </div>

            {!blind && evalPreview && Object.keys(me.roster).length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs font-tech">
                {evalPreview.synergies.map((s) => (
                  <span
                    key={s.label}
                    title={s.detail}
                    className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-emerald-300"
                  >
                    {s.label} (+{s.bonus})
                  </span>
                ))}
                <span className="px-2.5 py-0.5 rounded-md bg-[#C89B3C]/20 border border-[#C89B3C]/50 text-[#F0E6D2] font-bold">
                  Projected Power: {evalPreview.totalPower} ({evalPreview.grade})
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {ROLES.map((role) => {
              const card = me.roster[role];
              return (
                <div
                  key={role}
                  className={`rounded-xl border p-3 transition-all ${
                    card
                      ? 'border-[#C89B3C]/50 bg-[#0D1628]'
                      : 'border-dashed border-slate-700 bg-[#070B14]/60'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-tech text-slate-400 mb-1.5">
                    <span className="inline-flex items-center gap-1 uppercase">
                      <RoleIcon role={role} className="w-3.5 h-3.5 text-[#C89B3C]" />
                      {ROLE_LABELS[role]}
                    </span>
                    {card && !blind && (
                      <span className="font-bold text-[#0AC8B9]">{card.rating}</span>
                    )}
                  </div>

                  {card ? (
                    <div className="flex items-center gap-2">
                      <TeamBadge
                        tag={card.teamTag}
                        primaryColor={card.primaryColor}
                        accentColor={card.accentColor}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="font-tech font-bold text-sm text-[#F0E6D2] truncate">
                          {card.name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {card.year} {card.teamTag} • {card.region}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="h-9 flex items-center text-xs text-slate-600 italic">
                      Open {role} slot
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
