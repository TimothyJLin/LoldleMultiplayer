import {
  ChallengeFilter,
  CompetitorTeam,
  DraftMode,
  ManagerState,
  PlayerCard,
  ROLES,
  Role,
  RoomState,
  SeriesMatch,
  SimulatedGame,
  StandingRow,
  SynergyBonus,
  TeamEvaluation,
  TournamentFormat,
  TournamentState,
  WorldsTeam,
} from './types.js';
import {
  expandTeamPlayers,
  getFilteredTeams,
  getTeamById,
  WORLDS_TEAMS,
} from './worldsTeams.js';

export type Rng = () => number;

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickRandom<T>(items: T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}

export function shuffleArray<T>(items: T[], rng: Rng): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface PickValidity {
  valid: boolean;
  reason?: string;
}

export function checkPickValidity(
  player: { role: Role; canonicalName: string },
  manager: Pick<ManagerState, 'roster'>,
  globalTakenCanonicalNames: string[],
  draftMode: DraftMode
): PickValidity {
  if (manager.roster[player.role]) {
    return { valid: false, reason: `${player.role} filled` };
  }
  const takenOnOwnRoster = Object.values(manager.roster).some(
    (p) => p && p.canonicalName === player.canonicalName
  );
  if (takenOnOwnRoster) {
    return { valid: false, reason: 'Already on roster' };
  }
  if (
    draftMode === 'snake' &&
    globalTakenCanonicalNames.includes(player.canonicalName)
  ) {
    return { valid: false, reason: 'Drafted by rival' };
  }
  return { valid: true };
}

export function getValidPicksForManager(
  team: WorldsTeam,
  manager: Pick<ManagerState, 'roster'>,
  globalTakenCanonicalNames: string[],
  draftMode: DraftMode
): PlayerCard[] {
  const expanded = expandTeamPlayers(team);
  const valid: PlayerCard[] = [];
  for (const role of ROLES) {
    const card = expanded[role];
    if (
      checkPickValidity(card, manager, globalTakenCanonicalNames, draftMode)
        .valid
    ) {
      valid.push(card);
    }
  }
  return valid;
}

export function drawOfferTeams(
  pool: WorldsTeam[],
  count: number,
  excludeIds: string[],
  manager: Pick<ManagerState, 'roster'>,
  globalTakenCanonicalNames: string[],
  draftMode: DraftMode,
  rng: Rng
): WorldsTeam[] {
  const validTeams = pool.filter(
    (t) =>
      getValidPicksForManager(t, manager, globalTakenCanonicalNames, draftMode)
        .length > 0
  );
  const fallbackPool = validTeams.length > 0 ? validTeams : WORLDS_TEAMS;

  const freshValid = fallbackPool.filter((t) => !excludeIds.includes(t.id));
  const candidateValid = freshValid.length >= count ? freshValid : fallbackPool;

  const picked: WorldsTeam[] = [];
  const shuffledValid = shuffleArray(candidateValid, rng);
  if (shuffledValid.length > 0) {
    picked.push(shuffledValid[0]);
  }

  const remainingPool = shuffleArray(
    pool.filter(
      (t) => !picked.some((p) => p.id === t.id) && !excludeIds.includes(t.id)
    ),
    rng
  );
  const secondaryPool =
    remainingPool.length >= count - picked.length
      ? remainingPool
      : shuffleArray(
          pool.filter((t) => !picked.some((p) => p.id === t.id)),
          rng
        );

  for (const team of secondaryPool) {
    if (picked.length >= count) break;
    picked.push(team);
  }

  return shuffleArray(picked, rng);
}

const ROLE_WEIGHTS: Record<Role, number> = {
  MID: 0.24,
  BOT: 0.23,
  JGL: 0.19,
  TOP: 0.18,
  SUP: 0.16,
};

export function evaluateRoster(
  roster: Partial<Record<Role, PlayerCard>>
): TeamEvaluation {
  let weightedSum = 0;
  let weightTotal = 0;
  let carryBonus = 0;
  let weakLinkPenalty = 0;

  const cards: PlayerCard[] = [];
  for (const role of ROLES) {
    const card = roster[role];
    if (!card) continue;
    cards.push(card);
    const weight = ROLE_WEIGHTS[role];
    weightedSum += card.rating * weight;
    weightTotal += weight;

    if (card.rating >= 90) {
      carryBonus += 0.7;
      if (card.rating >= 92 && (role === 'MID' || role === 'BOT')) {
        carryBonus += 0.5;
      }
    }
    if (card.rating < 78) {
      weakLinkPenalty += (78 - card.rating) * 0.22;
    }
  }

  const baseWeightedRating =
    weightTotal > 0 ? Number((weightedSum / weightTotal).toFixed(1)) : 0;

  const synergies: SynergyBonus[] = [];

  // 1. Same Team & Year Teammate Pairs
  const byTeamId = new Map<string, PlayerCard[]>();
  for (const card of cards) {
    const list = byTeamId.get(card.teamId) ?? [];
    list.push(card);
    byTeamId.set(card.teamId, list);
  }
  let teammatePairs = 0;
  const teammateTags: string[] = [];
  for (const [, members] of byTeamId.entries()) {
    if (members.length >= 2) {
      const pairs = (members.length * (members.length - 1)) / 2;
      teammatePairs += pairs;
      teammateTags.push(
        `${members[0].year} ${members[0].teamTag} (${members.length})`
      );
    }
  }
  if (teammatePairs > 0) {
    const bonus = Number(Math.min(3.6, teammatePairs * 1.1).toFixed(1));
    synergies.push({
      label: 'Roster Chemistry',
      bonus,
      detail: teammateTags.join(', '),
    });
  }

  // 2. Region Stack
  const regionCounts = new Map<string, number>();
  for (const card of cards) {
    regionCounts.set(card.region, (regionCounts.get(card.region) ?? 0) + 1);
  }
  let topRegion = '';
  let topRegionCount = 0;
  for (const [region, count] of regionCounts.entries()) {
    if (count > topRegionCount) {
      topRegion = region;
      topRegionCount = count;
    }
  }
  if (topRegionCount >= 5) {
    synergies.push({
      label: `${topRegion} Superteam`,
      bonus: 2.2,
      detail: `All 5 starters from ${topRegion}`,
    });
  } else if (topRegionCount >= 3) {
    synergies.push({
      label: `${topRegion} Core`,
      bonus: 1.0,
      detail: `${topRegionCount} ${topRegion} players`,
    });
  }

  // 3. Championship Pedigree
  const champCount = cards.filter((c) => c.placement === 'Champion').length;
  if (champCount >= 3) {
    synergies.push({
      label: 'Champions Aura',
      bonus: 1.0,
      detail: `${champCount} World Champions`,
    });
  }

  // 4. Era Chemistry
  if (cards.length >= 3) {
    const years = cards.map((c) => c.year);
    const span = Math.max(...years) - Math.min(...years);
    if (span <= 2 && cards.length === 5) {
      synergies.push({
        label: 'Same Meta Era',
        bonus: 0.6,
        detail: `${Math.min(...years)}–${Math.max(...years)} patch synergy`,
      });
    }
  }

  const synergyBonus = Number(
    synergies.reduce((sum, s) => sum + s.bonus, 0).toFixed(1)
  );
  const roundedCarry = Number(carryBonus.toFixed(1));
  const roundedPenalty = Number(weakLinkPenalty.toFixed(1));

  const totalPower = Number(
    Math.max(
      50,
      baseWeightedRating + roundedCarry + synergyBonus - roundedPenalty
    ).toFixed(1)
  );

  let grade: TeamEvaluation['grade'] = 'C';
  if (totalPower >= 93) grade = 'S+';
  else if (totalPower >= 90) grade = 'S';
  else if (totalPower >= 87) grade = 'A+';
  else if (totalPower >= 84) grade = 'A';
  else if (totalPower >= 80) grade = 'B+';
  else if (totalPower >= 76) grade = 'B';

  return {
    baseWeightedRating,
    carryBonus: roundedCarry,
    weakLinkPenalty: roundedPenalty,
    synergyBonus,
    synergies,
    totalPower,
    grade,
  };
}

export function pickBotChoice(
  offerTeams: WorldsTeam[],
  manager: ManagerState,
  globalTakenCanonicalNames: string[],
  draftMode: DraftMode,
  rng: Rng
): { action: 'reroll' } | { action: 'pick'; player: PlayerCard } {
  const candidates: PlayerCard[] = [];
  for (const team of offerTeams) {
    candidates.push(
      ...getValidPicksForManager(
        team,
        manager,
        globalTakenCanonicalNames,
        draftMode
      )
    );
  }

  if (candidates.length === 0) {
    return { action: 'reroll' };
  }

  // Score each candidate by resulting roster evaluation + role weight tiebreaker
  let bestPlayer = candidates[0];
  let bestScore = -Infinity;
  for (const candidate of candidates) {
    const testRoster = { ...manager.roster, [candidate.role]: candidate };
    const evalScore = evaluateRoster(testRoster).totalPower;
    const score =
      evalScore +
      candidate.rating * 0.08 +
      ROLE_WEIGHTS[candidate.role] * 3 +
      (rng() - 0.5) * 0.4;
    if (score > bestScore) {
      bestScore = score;
      bestPlayer = candidate;
    }
  }

  // Reroll if best available player is underwhelming and bot still has rerolls
  if (
    manager.rerollsLeft > 0 &&
    bestPlayer.rating < 84 &&
    Object.keys(manager.roster).length < 4
  ) {
    return { action: 'reroll' };
  }

  return { action: 'pick', player: bestPlayer };
}

function buildHighlight(
  winner: CompetitorTeam,
  loser: CompetitorTeam,
  mvp: PlayerCard,
  gameNum: number,
  isClose: boolean,
  rng: Rng
): string {
  const mvpLabel = `${mvp.year} ${mvp.name}`;
  const loserMid = loser.roster.MID;
  const templates = [
    `${mvpLabel} steals Elder Dragon and wipes ${loser.name} in a decisive 34-minute teamfight!`,
    `${mvpLabel} finds a 4-man engage at Baron pit — ${winner.name} snowballs out of control.`,
    `Massive carry diff: ${mvpLabel} outplays ${loserMid.year} ${loserMid.name} in back-to-back skirmishes!`,
    isClose
      ? `Game ${gameNum} nail-biter! ${mvpLabel} survives on 40 HP to end the Nexus race for ${winner.name}!`
      : `Clean macro clinic led by ${mvpLabel} — ${winner.name} concedes zero outer turrets.`,
    `${mvpLabel} delivers a highlight-reel mechanical outplay to lock Game ${gameNum} for ${winner.name}.`,
  ];
  return pickRandom(templates, rng);
}

function pickGameMvp(winner: CompetitorTeam, rng: Rng): PlayerCard {
  const weighted = ROLES.map((role) => {
    const card = winner.roster[role];
    const carryBias =
      role === 'MID' || role === 'BOT' ? 1.25 : role === 'JGL' ? 1.15 : 1.0;
    const score = Math.pow(Math.max(1, card.rating - 68), 2) * carryBias;
    return { card, score };
  });
  const total = weighted.reduce((acc, item) => acc + item.score, 0);
  let roll = rng() * total;
  for (const item of weighted) {
    roll -= item.score;
    if (roll <= 0) return item.card;
  }
  return weighted[0].card;
}

export function simulateSeries(
  id: string,
  stage: SeriesMatch['stage'],
  bestOf: 1 | 5,
  teamA: CompetitorTeam,
  teamB: CompetitorTeam,
  rng: Rng
): SeriesMatch {
  const winsNeeded = bestOf === 5 ? 3 : 1;
  let scoreA = 0;
  let scoreB = 0;
  const games: SimulatedGame[] = [];

  const powerDelta = teamA.evaluation.totalPower - teamB.evaluation.totalPower;
  const baseProbA = 1 / (1 + Math.exp(-powerDelta / 5.4));

  let trailed02A = false;
  let trailed02B = false;

  while (scoreA < winsNeeded && scoreB < winsNeeded) {
    const gameNumber = games.length + 1;
    // Slight momentum / draft adaptation swing per game
    const momentum = (scoreA - scoreB) * 0.02;
    const gameProbA = Math.min(0.88, Math.max(0.12, baseProbA + momentum));
    const aWins = rng() < gameProbA;

    const winner = aWins ? teamA : teamB;
    const loser = aWins ? teamB : teamA;
    if (aWins) scoreA++;
    else scoreB++;

    if (scoreA === 0 && scoreB === 2) trailed02A = true;
    if (scoreB === 0 && scoreA === 2) trailed02B = true;

    const isClose = Math.abs(powerDelta) < 3.5 || rng() < 0.35;
    const winKills = isClose
      ? 14 + Math.floor(rng() * 11)
      : 16 + Math.floor(rng() * 10);
    const loseKills = isClose
      ? Math.max(5, winKills - 2 - Math.floor(rng() * 6))
      : Math.max(2, winKills - 8 - Math.floor(rng() * 6));

    const blueKills = aWins ? winKills : loseKills;
    const redKills = aWins ? loseKills : winKills;
    const minutes = isClose
      ? 33 + Math.floor(rng() * 11)
      : 25 + Math.floor(rng() * 8);
    const seconds = String(Math.floor(rng() * 60)).padStart(2, '0');
    const goldK = isClose
      ? (2.1 + rng() * 4.4).toFixed(1)
      : (7.5 + rng() * 6.5).toFixed(1);

    const mvp = pickGameMvp(winner, rng);
    const kdaKills = 4 + Math.floor(rng() * 6);
    const kdaDeaths = isClose ? 1 + Math.floor(rng() * 3) : Math.floor(rng() * 2);
    const kdaAssists =
      mvp.role === 'SUP' || mvp.role === 'JGL'
        ? 9 + Math.floor(rng() * 9)
        : 5 + Math.floor(rng() * 7);

    games.push({
      gameNumber,
      winnerId: winner.id,
      blueKills,
      redKills,
      duration: `${minutes}:${seconds}`,
      goldDiff: `${winner.tag} +${goldK}k`,
      mvpName: `${mvp.year} ${mvp.name}`,
      mvpRole: mvp.role,
      mvpKda: `${kdaKills}/${kdaDeaths}/${kdaAssists}`,
      highlight: buildHighlight(winner, loser, mvp, gameNumber, isClose, rng),
    });
  }

  const winnerId = scoreA > scoreB ? teamA.id : teamB.id;
  const isReverseSweep =
    bestOf === 5 &&
    ((winnerId === teamA.id && trailed02A) ||
      (winnerId === teamB.id && trailed02B));
  const isUpset =
    (winnerId === teamA.id &&
      teamA.evaluation.totalPower + 2.0 < teamB.evaluation.totalPower) ||
    (winnerId === teamB.id &&
      teamB.evaluation.totalPower + 2.0 < teamA.evaluation.totalPower);

  return {
    id,
    stage,
    bestOf,
    teamA,
    teamB,
    games,
    winnerId,
    scoreA,
    scoreB,
    isReverseSweep,
    isUpset,
  };
}

function managerToCompetitor(
  manager: ManagerState,
  seed: number
): CompetitorTeam {
  const fullRoster = {} as Record<Role, PlayerCard>;
  for (const role of ROLES) {
    const picked = manager.roster[role];
    if (picked) {
      fullRoster[role] = picked;
    } else {
      // Safety fallback if somehow incomplete
      fullRoster[role] = expandTeamPlayers(WORLDS_TEAMS[0])[role];
    }
  }
  return {
    id: manager.id,
    name: manager.name,
    tag: manager.name
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'P',
    avatarColor: manager.avatarColor,
    isHumanOrBotManager: true,
    isBossTeam: false,
    roster: fullRoster,
    evaluation: evaluateRoster(fullRoster),
    seed,
  };
}

function worldsTeamToCompetitor(
  team: WorldsTeam,
  seed: number
): CompetitorTeam {
  const roster = expandTeamPlayers(team);
  return {
    id: `boss_${team.id}`,
    name: `${team.year} ${team.name}`,
    tag: team.tag,
    avatarColor: team.primaryColor,
    isHumanOrBotManager: false,
    isBossTeam: true,
    roster,
    evaluation: evaluateRoster(roster),
    seed,
  };
}

const BOSS_POOL_IDS = [
  '2025-t1',
  '2015-skt',
  '2014-ssw',
  '2020-dwg',
  '2018-ig',
  '2023-t1',
  '2019-fpx',
  '2021-edg',
  '2022-drx',
  '2024-blg',
  '2025-kt',
];

function selectBossTeams(
  needed: number,
  challenge: ChallengeFilter,
  rng: Rng
): CompetitorTeam[] {
  const filtered = getFilteredTeams(challenge);
  const preferred = filtered.filter((t) => BOSS_POOL_IDS.includes(t.id));
  const pool =
    preferred.length >= needed
      ? preferred
      : filtered.length >= needed
        ? filtered
        : WORLDS_TEAMS;
  const chosen = shuffleArray(pool, rng).slice(0, needed);
  return chosen.map((t, i) => worldsTeamToCompetitor(t, 5 + i));
}

function computeTournamentMvp(
  competitors: CompetitorTeam[],
  matches: SeriesMatch[]
): TournamentState['tournamentMvp'] {
  const counts = new Map<
    string,
    { player: PlayerCard; managerName: string; count: number }
  >();
  const compMap = new Map(competitors.map((c) => [c.id, c]));

  for (const match of matches) {
    for (const game of match.games) {
      const winner = compMap.get(game.winnerId);
      if (!winner) continue;
      const card = winner.roster[game.mvpRole];
      const key = `${winner.id}:${card.id}`;
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, {
          player: card,
          managerName: winner.name,
          count: 1,
        });
      }
    }
  }

  let best: { player: PlayerCard; managerName: string; count: number } | null =
    null;
  for (const entry of counts.values()) {
    if (
      !best ||
      entry.count > best.count ||
      (entry.count === best.count && entry.player.rating > best.player.rating)
    ) {
      best = entry;
    }
  }

  if (!best) {
    const fallbackComp = competitors[0];
    return {
      player: fallbackComp.roster.MID,
      managerName: fallbackComp.name,
      mvpCount: 1,
    };
  }

  return {
    player: best.player,
    managerName: best.managerName,
    mvpCount: best.count,
  };
}

export function generateTournament(
  managers: ManagerState[],
  format: TournamentFormat,
  challenge: ChallengeFilter,
  rng: Rng
): TournamentState {
  const friendTeams = managers.map((m, i) => managerToCompetitor(m, i + 1));

  if (format === 'round_robin') {
    const matches: SeriesMatch[] = [];
    const stats = new Map<
      string,
      { wins: number; losses: number; killDiff: number }
    >();
    for (const c of friendTeams) {
      stats.set(c.id, { wins: 0, losses: 0, killDiff: 0 });
    }

    // Group stage Bo1 Round Robin
    let rrIdx = 1;
    for (let i = 0; i < friendTeams.length; i++) {
      for (let j = i + 1; j < friendTeams.length; j++) {
        const match = simulateSeries(
          `rr_${rrIdx++}`,
          'Group Stage',
          1,
          friendTeams[i],
          friendTeams[j],
          rng
        );
        matches.push(match);
        const game = match.games[0];
        const sA = stats.get(friendTeams[i].id)!;
        const sB = stats.get(friendTeams[j].id)!;
        if (match.winnerId === friendTeams[i].id) {
          sA.wins++;
          sB.losses++;
        } else {
          sB.wins++;
          sA.losses++;
        }
        sA.killDiff += game.blueKills - game.redKills;
        sB.killDiff += game.redKills - game.blueKills;
      }
    }

    const standings: StandingRow[] = friendTeams
      .map((c) => {
        const s = stats.get(c.id)!;
        return {
          competitorId: c.id,
          name: c.name,
          avatarColor: c.avatarColor,
          wins: s.wins,
          losses: s.losses,
          totalPower: c.evaluation.totalPower,
          killDiff: s.killDiff,
        };
      })
      .sort(
        (a, b) =>
          b.wins - a.wins ||
          b.killDiff - a.killDiff ||
          b.totalPower - a.totalPower
      );

    const byId = new Map(friendTeams.map((c) => [c.id, c]));
    let finalistA: CompetitorTeam;
    let finalistB: CompetitorTeam;

    if (standings.length >= 4) {
      const sf1 = simulateSeries(
        'sf_1',
        'Semifinal',
        5,
        byId.get(standings[0].competitorId)!,
        byId.get(standings[3].competitorId)!,
        rng
      );
      const sf2 = simulateSeries(
        'sf_2',
        'Semifinal',
        5,
        byId.get(standings[1].competitorId)!,
        byId.get(standings[2].competitorId)!,
        rng
      );
      matches.push(sf1, sf2);
      finalistA = byId.get(sf1.winnerId)!;
      finalistB = byId.get(sf2.winnerId)!;
    } else if (standings.length === 3) {
      const sf1 = simulateSeries(
        'sf_1',
        'Semifinal',
        5,
        byId.get(standings[1].competitorId)!,
        byId.get(standings[2].competitorId)!,
        rng
      );
      matches.push(sf1);
      finalistA = byId.get(standings[0].competitorId)!;
      finalistB = byId.get(sf1.winnerId)!;
    } else {
      finalistA = byId.get(standings[0].competitorId)!;
      finalistB = byId.get(standings[1].competitorId)!;
    }

    const finals = simulateSeries(
      'gf_1',
      'Grand Final',
      5,
      finalistA,
      finalistB,
      rng
    );
    matches.push(finals);

    return {
      format,
      competitors: friendTeams,
      matches,
      activeMatchIndex: 0,
      revealedGameCount: 0,
      championId: finals.winnerId,
      standings,
      tournamentMvp: computeTournamentMvp(friendTeams, matches),
    };
  }

  // Default: 8-Team Worlds Knockout Bracket (friends + iconic historical boss teams)
  const bossesNeeded = Math.max(0, 8 - friendTeams.length);
  const bossTeams = selectBossTeams(bossesNeeded, challenge, rng);
  const allCompetitors = [...friendTeams, ...bossTeams];
  const compById = new Map(allCompetitors.map((c) => [c.id, c]));

  // Interleave friends across separate Quarterfinal pods so they meet in Semis/Finals
  const shuffledFriends = shuffleArray(friendTeams, rng);
  const shuffledBosses = shuffleArray(bossTeams, rng);
  const slots: CompetitorTeam[] = [];

  for (let i = 0; i < 4; i++) {
    const f = shuffledFriends[i];
    const b = shuffledBosses[i];
    if (f && b) {
      slots.push(f, b);
    } else if (f) {
      slots.push(f);
    } else if (b) {
      slots.push(b);
    }
  }
  while (slots.length < 8 && shuffledBosses.length > 0) {
    const extra = shuffledBosses.find(
      (b) => !slots.some((s) => s.id === b.id)
    );
    if (!extra) break;
    slots.push(extra);
  }

  const qf1 = simulateSeries('qf_1', 'Quarterfinal', 5, slots[0], slots[1], rng);
  const qf2 = simulateSeries('qf_2', 'Quarterfinal', 5, slots[2], slots[3], rng);
  const qf3 = simulateSeries('qf_3', 'Quarterfinal', 5, slots[4], slots[5], rng);
  const qf4 = simulateSeries('qf_4', 'Quarterfinal', 5, slots[6], slots[7], rng);

  const sf1 = simulateSeries(
    'sf_1',
    'Semifinal',
    5,
    compById.get(qf1.winnerId)!,
    compById.get(qf2.winnerId)!,
    rng
  );
  const sf2 = simulateSeries(
    'sf_2',
    'Semifinal',
    5,
    compById.get(qf3.winnerId)!,
    compById.get(qf4.winnerId)!,
    rng
  );
  const finals = simulateSeries(
    'gf_1',
    'Grand Final',
    5,
    compById.get(sf1.winnerId)!,
    compById.get(sf2.winnerId)!,
    rng
  );

  const matches = [qf1, qf2, qf3, qf4, sf1, sf2, finals];

  return {
    format,
    competitors: allCompetitors,
    matches,
    activeMatchIndex: 0,
    revealedGameCount: 0,
    championId: finals.winnerId,
    tournamentMvp: computeTournamentMvp(allCompetitors, matches),
  };
}

export function getPlacementForCompetitor(
  competitorId: string,
  tournament: TournamentState
): string {
  if (tournament.championId === competitorId) return '🏆 World Champion';
  const finals = tournament.matches[tournament.matches.length - 1];
  if (finals.teamA.id === competitorId || finals.teamB.id === competitorId) {
    return '🥈 Finalist';
  }
  const semis = tournament.matches.filter((m) => m.stage === 'Semifinal');
  if (
    semis.some(
      (m) => m.teamA.id === competitorId || m.teamB.id === competitorId
    )
  ) {
    return '🥉 Semifinalist';
  }
  const qfs = tournament.matches.filter((m) => m.stage === 'Quarterfinal');
  if (
    qfs.some((m) => m.teamA.id === competitorId || m.teamB.id === competitorId)
  ) {
    return 'Top 8 (Quarters)';
  }
  return 'Group Stage';
}

export function formatShareableRecap(room: RoomState): string {
  if (!room.tournament) return '';
  const t = room.tournament;
  const champion = t.competitors.find((c) => c.id === t.championId);
  const lines = [
    `🏆 WORLDS MAYHEM — 4-PLAYER PARTY (${room.settings.draftMode === 'snake' ? 'Snake Draft' : 'Simultaneous'})`,
    `Champion: ${champion?.name ?? 'Unknown'} (${champion?.evaluation.totalPower ?? 0} OVR • ${champion?.evaluation.grade ?? ''})`,
    `MVP: ${t.tournamentMvp.player.year} ${t.tournamentMvp.player.name} (${t.tournamentMvp.managerName})`,
    '',
  ];

  for (const m of room.managers) {
    const evalRes = evaluateRoster(m.roster);
    const placement = getPlacementForCompetitor(m.id, t);
    const names = ROLES.map((r) => {
      const c = m.roster[r];
      return c ? `${c.year} ${c.name}` : '—';
    }).join(' | ');
    lines.push(
      `${placement} • ${m.name} [${evalRes.totalPower} ${evalRes.grade}]: ${names}`
    );
  }

  return lines.join('\n');
}

export function getTeamsByIds(ids: string[]): WorldsTeam[] {
  return ids
    .map((id) => getTeamById(id))
    .filter((t): t is WorldsTeam => Boolean(t));
}
