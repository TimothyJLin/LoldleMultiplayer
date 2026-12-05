import assert from 'node:assert/strict';
import { io as createClient, Socket } from 'socket.io-client';
import { ROLES, Role, RoomState } from '../src/shared/types.js';
import {
  expandTeamPlayers,
  getFilteredTeams,
  WORLDS_TEAMS,
} from '../src/shared/worldsTeams.js';
import {
  checkPickValidity,
  createRng,
  drawOfferTeams,
  evaluateRoster,
  formatShareableRecap,
  generateTournament,
  getValidPicksForManager,
} from '../src/shared/engine.js';
import { createAppServer } from '../src/server/index.js';

function testDatabaseIntegrity() {
  assert.ok(
    WORLDS_TEAMS.length >= 45,
    `Expected at least 45 historical teams, got ${WORLDS_TEAMS.length}`
  );
  const seenIds = new Set<string>();
  for (const team of WORLDS_TEAMS) {
    assert.ok(!seenIds.has(team.id), `Duplicate team id: ${team.id}`);
    seenIds.add(team.id);
    assert.ok(team.year >= 2013 && team.year <= 2025, `Invalid year on ${team.id}`);
    for (const role of ROLES) {
      const p = team.players[role];
      assert.ok(p, `Missing role ${role} on ${team.id}`);
      assert.ok(p.name.trim().length > 0, `Empty name on ${team.id} ${role}`);
      assert.ok(
        p.rating >= 50 && p.rating <= 99,
        `Out-of-range rating ${p.rating} on ${team.id} ${role}`
      );
    }
  }
  assert.ok(
    getFilteredTeams('no_champions').every((t) => t.placement !== 'Champion'),
    'no_champions filter leaked a Champion team'
  );
  console.log(`✓ Database integrity passed (${WORLDS_TEAMS.length} Worlds teams)`);
}

function testDraftRulesAndEvaluation() {
  const faker2025 = expandTeamPlayers(
    WORLDS_TEAMS.find((t) => t.id === '2025-t1')!
  ).MID;
  const faker2016 = expandTeamPlayers(
    WORLDS_TEAMS.find((t) => t.id === '2016-skt')!
  ).MID;
  const fakerTopTest = { ...faker2016, role: 'TOP' as Role };

  // Same player cannot be drafted twice on one roster even in another role
  const ownDupCheck = checkPickValidity(
    fakerTopTest,
    { roster: { MID: faker2025 } },
    [],
    'simultaneous'
  );
  assert.equal(ownDupCheck.valid, false);
  assert.equal(ownDupCheck.reason, 'Already on roster');

  // Snake mode blocks canonical name taken by rival
  const snakeDupCheck = checkPickValidity(
    faker2016,
    { roster: {} },
    ['faker'],
    'snake'
  );
  assert.equal(snakeDupCheck.valid, false);
  assert.equal(snakeDupCheck.reason, 'Drafted by rival');

  // Draw offer guarantees at least 1 valid pick even when 4 roles are already filled
  const rng = createRng(42);
  const t1 = expandTeamPlayers(WORLDS_TEAMS.find((t) => t.id === '2025-t1')!);
  const almostFullRoster = {
    TOP: t1.TOP,
    JGL: t1.JGL,
    MID: t1.MID,
    BOT: t1.BOT,
  };
  const offer = drawOfferTeams(
    WORLDS_TEAMS,
    3,
    [],
    { roster: almostFullRoster },
    [],
    'simultaneous',
    rng
  );
  assert.equal(offer.length, 3);
  const totalValid = offer.reduce(
    (sum, team) =>
      sum +
      getValidPicksForManager(team, { roster: almostFullRoster }, [], 'simultaneous')
        .length,
    0
  );
  assert.ok(totalValid >= 1, 'Expected at least 1 valid pick in 3-team offer');

  // Evaluate full 2025 T1 roster -> pure LoLdle weighting + star carry bonus (zero synergy multipliers)
  const fullEval = evaluateRoster(t1);
  assert.ok(fullEval.totalPower >= 93, `Expected S+ power, got ${fullEval.totalPower}`);
  assert.equal(fullEval.grade, 'S+');
  assert.equal(fullEval.synergyBonus, 0);
  assert.equal(fullEval.synergies.length, 0);

  // Verify weak link disparity penalty triggers when a low-rated player sits 8+ below team avg
  const weakT1 = {
    ...t1,
    TOP: { ...t1.TOP, rating: 74 },
  };
  const weakEval = evaluateRoster(weakT1);
  assert.ok(weakEval.weakLinkPenalty > 0, 'Expected weakLinkPenalty > 0');
  assert.ok(
    weakEval.totalPower < fullEval.totalPower,
    'Expected weak link to reduce totalPower'
  );
  console.log('✓ Draft rules, offer guarantees & pure LoLdle roster evaluation passed');
}

function testTournamentSimulation() {
  const rng = createRng(1337);
  const teams = WORLDS_TEAMS.slice(0, 4);
  const managers = teams.map((t, idx) => ({
    id: `m_${idx}`,
    name: `Friend ${idx + 1}`,
    avatarColor: '#0AC8B9',
    isHost: idx === 0,
    isBot: false,
    connected: true,
    ready: true,
    roster: expandTeamPlayers(t),
    rerollsLeft: 3,
    currentOfferIds: [],
    hasLockedRound: false,
  }));

  const bracket = generateTournament(managers, 'friends_knockout', 'all', rng);
  assert.equal(bracket.competitors.length, 4);
  assert.equal(bracket.competitors.every((c) => !c.isBossTeam), true);
  assert.equal(bracket.matches.length, 4); // 2 SF + 3rd Place + GF
  assert.ok(bracket.championId);
  assert.ok(bracket.tournamentMvp.player.name);

  const rr = generateTournament(managers, 'round_robin', 'all', rng);
  assert.equal(rr.competitors.length, 4);
  assert.equal(rr.competitors.every((c) => !c.isBossTeam), true);
  assert.equal(rr.matches.length, 9); // 6 group Bo1 + 2 SF + 1 GF
  assert.equal(rr.standings?.length, 4);
  console.log('✓ Friends-only tournament simulation (Friends League & Direct Playoffs) passed');
}

function emitAck<T>(socket: Socket, event: string, payload?: unknown): Promise<T> {
  return new Promise((resolve) => {
    socket.emit(event, payload ?? {}, (res: T) => resolve(res));
  });
}

async function testFourPlayerMultiplayerFlow() {
  const { server, io } = createAppServer({ serveStatic: false });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  const clients: Socket[] = [];
  const latestStates = new Map<number, RoomState>();

  try {
    for (let i = 0; i < 4; i++) {
      const c = createClient(baseUrl, { transports: ['websocket'] });
      clients.push(c);
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Client ${i} connect timeout`)), 5000);
        c.on('connect', () => {
          clearTimeout(timer);
          resolve();
        });
        c.on('connect_error', (err) => {
          clearTimeout(timer);
          reject(err);
        });
      });
      c.on('room:state', (s: RoomState) => {
        latestStates.set(i, s);
      });
    }

    const createRes = await emitAck<{
      ok: boolean;
      roomCode: string;
      playerId: string;
    }>(clients[0], 'room:create', { playerName: 'HostFriend' });
    assert.equal(createRes.ok, true);
    const roomCode = createRes.roomCode;

    for (let i = 1; i < 4; i++) {
      const joinRes = await emitAck<{
        ok: boolean;
        playerId: string;
        token: string;
      }>(clients[i], 'room:join', { roomCode, playerName: `Friend${i + 1}` });
      assert.equal(joinRes.ok, true);

      // Reconnect with token + different fallback name should preserve original username
      if (i === 1) {
        const reconnectRes = await emitAck<{
          ok: boolean;
          state: RoomState;
        }>(clients[1], 'room:join', {
          roomCode,
          playerName: 'ShouldNotOverwrite',
          token: joinRes.token,
        });
        assert.equal(reconnectRes.ok, true);
        assert.equal(reconnectRes.state.managers[1].name, 'Friend2');

        // Explicit lobby rename updates username cleanly
        const renameRes = await emitAck<{ ok: boolean }>(clients[1], 'room:rename', {
          playerName: 'RenamedFriend2',
        });
        assert.equal(renameRes.ok, true);
        const revertRes = await emitAck<{ ok: boolean }>(clients[1], 'room:rename', {
          playerName: 'Friend2',
        });
        assert.equal(revertRes.ok, true);
      }
    }

    // Wait briefly for state sync
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(latestStates.get(0)?.managers.length, 4);

    // Start simultaneous draft
    const startRes = await emitAck<{ ok: boolean }>(clients[0], 'room:start_game');
    assert.equal(startRes.ok, true);
    await new Promise((r) => setTimeout(r, 60));

    // Player 1 uses 1 reroll in Round 1
    const rerollRes = await emitAck<{ ok: boolean }>(clients[1], 'draft:reroll');
    assert.equal(rerollRes.ok, true);
    await new Promise((r) => setTimeout(r, 40));

    // Play all 5 rounds for all 4 clients
    for (let round = 1; round <= 5; round++) {
      for (let i = 0; i < 4; i++) {
        const s = latestStates.get(i)!;
        assert.equal(s.phase, 'draft');
        assert.equal(s.round, round);
        const me = s.managers.find((m) => m.name === (i === 0 ? 'HostFriend' : `Friend${i + 1}`))!;
        const offerTeams = me.currentOfferIds
          .map((id) => WORLDS_TEAMS.find((t) => t.id === id)!)
          .filter(Boolean);
        let pickedCard = null;
        for (const t of offerTeams) {
          const valid = getValidPicksForManager(t, me, s.globalTakenCanonicalNames, 'simultaneous');
          if (valid.length > 0) {
            pickedCard = valid[0];
            break;
          }
        }
        assert.ok(pickedCard, `No valid pick found for player ${i} in round ${round}`);
        const pickRes = await emitAck<{ ok: boolean; error?: string }>(
          clients[i],
          'draft:pick',
          { teamId: pickedCard.teamId, role: pickedCard.role }
        );
        assert.equal(pickRes.ok, true, pickRes.error);
      }
      await new Promise((r) => setTimeout(r, 60));
    }

    // Should now be in 'reveal'
    assert.equal(latestStates.get(0)?.phase, 'reveal');
    for (const m of latestStates.get(0)!.managers) {
      assert.equal(Object.keys(m.roster).length, 5);
    }

    // Host advances to tournament & finishes to podium
    await emitAck(clients[0], 'reveal:continue');
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(latestStates.get(0)?.phase, 'tournament');

    await emitAck(clients[0], 'tournament:advance', { action: 'finish_all' });
    await new Promise((r) => setTimeout(r, 50));
    const podiumState = latestStates.get(0)!;
    assert.equal(podiumState.phase, 'podium');
    assert.ok(podiumState.tournament?.championId);
    assert.equal(podiumState.tournament?.competitors.length, 4);
    assert.equal(
      podiumState.tournament?.competitors.every((c) => !c.isBossTeam),
      true
    );
    const recap = formatShareableRecap(podiumState);
    assert.equal(recap.includes('OVR'), false);

    // Rematch resets cleanly to lobby with all 4 friends still in
    await emitAck(clients[0], 'room:rematch');
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(latestStates.get(0)?.phase, 'lobby');
    assert.equal(latestStates.get(0)?.managers.length, 4);

    // Test Snake Steal Draft mode too!
    await emitAck(clients[0], 'room:update_settings', { draftMode: 'snake' });
    await emitAck(clients[0], 'room:start_game');
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(latestStates.get(0)?.phase, 'draft');
    assert.equal(latestStates.get(0)?.snakeTurnOrder.length, 20);

    for (let pickIdx = 0; pickIdx < 20; pickIdx++) {
      const s0 = latestStates.get(0)!;
      const activeId = s0.snakeTurnOrder[s0.snakePickIndex];
      const activeClientIdx = s0.managers.findIndex((m) => m.id === activeId);
      assert.ok(activeClientIdx >= 0);

      const sActive = latestStates.get(activeClientIdx)!;
      const me = sActive.managers[activeClientIdx];
      const offerTeams = me.currentOfferIds
        .map((id) => WORLDS_TEAMS.find((t) => t.id === id)!)
        .filter(Boolean);
      const valid = offerTeams.flatMap((t) =>
        getValidPicksForManager(t, me, sActive.globalTakenCanonicalNames, 'snake')
      );
      assert.ok(valid.length > 0, `Snake pick ${pickIdx} had no valid card`);
      const res = await emitAck<{ ok: boolean }>(
        clients[activeClientIdx],
        'draft:pick',
        { teamId: valid[0].teamId, role: valid[0].role }
      );
      assert.equal(res.ok, true);
      await new Promise((r) => setTimeout(r, 25));
    }

    await new Promise((r) => setTimeout(r, 60));
    assert.equal(latestStates.get(0)?.phase, 'reveal');
    console.log('✓ 4-client real-time Socket.IO integration test (Simultaneous + Snake) passed');
  } finally {
    for (const c of clients) c.disconnect();
    await new Promise<void>((resolve) => io.close(() => resolve()));
  }
}

async function main() {
  testDatabaseIntegrity();
  testDraftRulesAndEvaluation();
  testTournamentSimulation();
  await testFourPlayerMultiplayerFlow();
  console.log('\nAll Worlds Mayhem tests passed!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
