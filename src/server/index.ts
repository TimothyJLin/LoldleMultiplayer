import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server, Socket } from 'socket.io';
import {
  AVATAR_COLORS,
  ChatMessage,
  DEFAULT_SETTINGS,
  EmoteBurst,
  ManagerState,
  PlayerCard,
  ROLES,
  Role,
  RoomSettings,
  RoomState,
} from '../shared/types.js';
import {
  checkPickValidity,
  createRng,
  drawOfferTeams,
  generateTournament,
  getTeamsByIds,
  pickBotChoice,
  Rng,
} from '../shared/engine.js';
import { expandTeamPlayers, getFilteredTeams, getTeamById } from '../shared/worldsTeams.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

interface InternalRoom {
  state: RoomState;
  rng: Rng;
  pendingPicks: Map<string, PlayerCard>; // for simultaneous draft masking
  botTimer?: NodeJS.Timeout;
}

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function generateRoomCode(rooms: Map<string, InternalRoom>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `W${Date.now().toString().slice(-3)}`;
}

function getLanUrls(port: number): string[] {
  const interfaces = os.networkInterfaces();
  const urls: string[] = [];
  for (const ifaceList of Object.values(interfaces)) {
    if (!ifaceList) continue;
    for (const iface of ifaceList) {
      if (iface.family === 'IPv4' && !iface.internal) {
        urls.push(`http://${iface.address}:${port}`);
      }
    }
  }
  return urls;
}

function maskCardIfBlind(card: PlayerCard, blind: boolean): PlayerCard {
  if (!blind) return card;
  return { ...card, rating: 0 };
}

function sanitizeRoomForViewer(
  room: InternalRoom,
  viewerId: string | null
): RoomState {
  const { state, pendingPicks } = room;
  const isDraft = state.phase === 'draft';
  const hideRatings = isDraft && state.settings.blindRatings;

  const managers: ManagerState[] = state.managers.map((m) => {
    const isSelf = m.id === viewerId;
    const maskedRoster: Partial<Record<Role, PlayerCard>> = {};
    for (const role of ROLES) {
      const card = m.roster[role];
      if (card) {
        maskedRoster[role] = maskCardIfBlind(card, hideRatings);
      }
    }

    // If simultaneous mode and viewer has locked in or is self, include own pending pick
    if (
      isDraft &&
      state.settings.draftMode === 'simultaneous' &&
      isSelf &&
      pendingPicks.has(m.id)
    ) {
      const pending = pendingPicks.get(m.id)!;
      maskedRoster[pending.role] = maskCardIfBlind(pending, hideRatings);
    }

    return {
      ...m,
      token: isSelf ? m.token : undefined,
      roster: maskedRoster,
      currentOfferIds:
        isSelf || state.settings.draftMode === 'snake' ? m.currentOfferIds : [],
      lastPick: m.lastPick ? maskCardIfBlind(m.lastPick, hideRatings) : undefined,
    };
  });

  return {
    ...state,
    managers,
  };
}

export function createAppServer(options?: { serveStatic?: boolean }) {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: '*' },
  });

  const rooms = new Map<string, InternalRoom>();
  const socketIndex = new Map<
    string,
    { roomCode: string; playerId: string }
  >();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/network', (_req, res) => {
    const addr = server.address();
    const port =
      typeof addr === 'object' && addr ? addr.port : Number(process.env.PORT || 3000);
    res.json({
      port,
      lanUrls: getLanUrls(port),
    });
  });

  if (options?.serveStatic !== false && fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  function emitRoomState(room: InternalRoom) {
    const sockets = io.sockets.adapter.rooms.get(room.state.roomCode);
    if (!sockets) return;
    for (const socketId of sockets) {
      const info = socketIndex.get(socketId);
      const viewerId = info?.playerId ?? null;
      io.to(socketId).emit('room:state', sanitizeRoomForViewer(room, viewerId));
    }
  }

  function addSystemChat(room: InternalRoom, text: string) {
    const msg: ChatMessage = {
      id: makeId('sys'),
      senderId: 'system',
      senderName: 'Referee',
      avatarColor: '#C89B3C',
      text,
      timestamp: Date.now(),
      isSystem: true,
    };
    room.state.chat = [...room.state.chat.slice(-49), msg];
  }

  function clearBotTimer(room: InternalRoom) {
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = undefined;
    }
  }

  function buildSnakeOrder(managers: ManagerState[]): string[] {
    const ids = managers.map((m) => m.id);
    const order: string[] = [];
    for (let r = 0; r < 5; r++) {
      const roundIds = r % 2 === 0 ? ids : [...ids].reverse();
      order.push(...roundIds);
    }
    return order;
  }

  function dealSimultaneousRound(room: InternalRoom) {
    const pool = getFilteredTeams(room.state.settings.challenge);
    const sharedOffer = drawOfferTeams(
      pool,
      3,
      [],
      { roster: {} },
      [],
      'simultaneous',
      room.rng
    );
    const sharedIds = sharedOffer.map((t) => t.id);

    for (const m of room.state.managers) {
      // Ensure each manager actually has at least 1 valid pick in their offer
      const hasValid = sharedOffer.some(
        (t) =>
          checkPickValidityForAnyRole(
            t.id,
            m,
            room.state.globalTakenCanonicalNames,
            'simultaneous'
          )
      );
      if (hasValid) {
        m.currentOfferIds = [...sharedIds];
      } else {
        const personalOffer = drawOfferTeams(
          pool,
          3,
          [],
          m,
          room.state.globalTakenCanonicalNames,
          'simultaneous',
          room.rng
        );
        m.currentOfferIds = personalOffer.map((t) => t.id);
      }
      m.hasLockedRound = false;
    }
  }

  function checkPickValidityForAnyRole(
    teamId: string,
    manager: ManagerState,
    taken: string[],
    mode: 'simultaneous' | 'snake'
  ): boolean {
    const team = getTeamById(teamId);
    if (!team) return false;
    const expanded = expandTeamPlayers(team);
    return ROLES.some(
      (role) => checkPickValidity(expanded[role], manager, taken, mode).valid
    );
  }

  function dealCurrentSnakeTurn(room: InternalRoom) {
    const { state } = room;
    const activeId = state.snakeTurnOrder[state.snakePickIndex];
    const activeManager = state.managers.find((m) => m.id === activeId);
    if (!activeManager) return;
    const pool = getFilteredTeams(state.settings.challenge);
    const offer = drawOfferTeams(
      pool,
      3,
      [],
      activeManager,
      state.globalTakenCanonicalNames,
      'snake',
      room.rng
    );
    for (const m of state.managers) {
      m.currentOfferIds = m.id === activeId ? offer.map((t) => t.id) : [];
      m.hasLockedRound = m.id !== activeId;
    }
  }

  function finishDraftToReveal(room: InternalRoom) {
    clearBotTimer(room);
    room.state.phase = 'reveal';
    room.state.roundNotice = 'All 5-man rosters locked! Compare Grades & Synergies.';
    addSystemChat(room, 'Draft complete! Revealing all 5-man Worlds rosters.');
    emitRoomState(room);
  }

  function resolveSimultaneousRoundIfReady(room: InternalRoom) {
    const allLocked = room.state.managers.every((m) => m.hasLockedRound);
    if (!allLocked) return;

    // Commit pending picks
    const summaryParts: string[] = [];
    for (const m of room.state.managers) {
      const picked = room.pendingPicks.get(m.id);
      if (picked) {
        m.roster[picked.role] = picked;
        m.lastPick = picked;
        summaryParts.push(`${m.name}: ${picked.year} ${picked.name}`);
      }
    }
    room.pendingPicks.clear();

    if (room.state.round >= room.state.maxRounds) {
      finishDraftToReveal(room);
      return;
    }

    room.state.round += 1;
    room.state.roundNotice = `Round ${room.state.round - 1} locked: ${summaryParts.join(' • ')}`;
    dealSimultaneousRound(room);
    emitRoomState(room);
    scheduleBotsIfNeeded(room);
  }

  function executeBotPickForManager(room: InternalRoom, bot: ManagerState) {
    if (room.state.phase !== 'draft') return;
    const mode = room.state.settings.draftMode;
    const pool = getFilteredTeams(room.state.settings.challenge);

    let attempts = 0;
    while (attempts < 4) {
      attempts++;
      const offerTeams = getTeamsByIds(bot.currentOfferIds);
      const decision = pickBotChoice(
        offerTeams,
        bot,
        room.state.globalTakenCanonicalNames,
        mode,
        room.rng
      );

      if (decision.action === 'reroll' && bot.rerollsLeft > 0) {
        bot.rerollsLeft -= 1;
        const fresh = drawOfferTeams(
          pool,
          3,
          bot.currentOfferIds,
          bot,
          room.state.globalTakenCanonicalNames,
          mode,
          room.rng
        );
        bot.currentOfferIds = fresh.map((t) => t.id);
        continue;
      }

      if (decision.action === 'pick') {
        applyPlayerPick(room, bot.id, decision.player);
        return;
      }

      // Fallback: pick any valid player from offer
      const fallback = offerTeams
        .flatMap((t) => Object.values(expandTeamPlayers(t)))
        .find(
          (p) =>
            checkPickValidity(
              p,
              bot,
              room.state.globalTakenCanonicalNames,
              mode
            ).valid
        );
      if (fallback) {
        applyPlayerPick(room, bot.id, fallback);
        return;
      }
      break;
    }
  }

  function scheduleBotsIfNeeded(room: InternalRoom) {
    clearBotTimer(room);
    if (room.state.phase !== 'draft') return;

    if (room.state.settings.draftMode === 'simultaneous') {
      const pendingBots = room.state.managers.filter(
        (m) => m.isBot && !m.hasLockedRound
      );
      if (pendingBots.length === 0) return;
      room.botTimer = setTimeout(() => {
        for (const bot of pendingBots) {
          executeBotPickForManager(room, bot);
        }
      }, 350);
    } else {
      const activeId = room.state.snakeTurnOrder[room.state.snakePickIndex];
      const active = room.state.managers.find((m) => m.id === activeId);
      if (active?.isBot) {
        room.botTimer = setTimeout(() => {
          executeBotPickForManager(room, active);
        }, 450);
      }
    }
  }

  function applyPlayerPick(
    room: InternalRoom,
    managerId: string,
    card: PlayerCard
  ): { ok: boolean; error?: string } {
    const { state } = room;
    if (state.phase !== 'draft') {
      return { ok: false, error: 'Not in draft phase' };
    }
    const manager = state.managers.find((m) => m.id === managerId);
    if (!manager) return { ok: false, error: 'Manager not found' };

    const mode = state.settings.draftMode;

    if (mode === 'simultaneous') {
      if (manager.hasLockedRound) {
        return { ok: false, error: 'Already locked in this round' };
      }
      if (!manager.currentOfferIds.includes(card.teamId)) {
        return { ok: false, error: 'Player not in current offer' };
      }
      const validity = checkPickValidity(
        card,
        manager,
        state.globalTakenCanonicalNames,
        mode
      );
      if (!validity.valid) {
        return { ok: false, error: validity.reason ?? 'Invalid pick' };
      }
      room.pendingPicks.set(manager.id, card);
      manager.hasLockedRound = true;
      emitRoomState(room);
      resolveSimultaneousRoundIfReady(room);
      return { ok: true };
    } else {
      // Snake mode
      const activeId = state.snakeTurnOrder[state.snakePickIndex];
      if (manager.id !== activeId) {
        return { ok: false, error: 'Not your turn' };
      }
      if (!manager.currentOfferIds.includes(card.teamId)) {
        return { ok: false, error: 'Player not in current offer' };
      }
      const validity = checkPickValidity(
        card,
        manager,
        state.globalTakenCanonicalNames,
        mode
      );
      if (!validity.valid) {
        return { ok: false, error: validity.reason ?? 'Invalid pick' };
      }

      manager.roster[card.role] = card;
      manager.lastPick = card;
      state.globalTakenCanonicalNames.push(card.canonicalName);
      state.roundNotice = `${manager.name} drafted ${card.year} ${card.name} (${card.role})`;

      state.snakePickIndex += 1;
      if (state.snakePickIndex >= state.snakeTurnOrder.length) {
        finishDraftToReveal(room);
        return { ok: true };
      }

      state.round = Math.floor(state.snakePickIndex / state.managers.length) + 1;
      dealCurrentSnakeTurn(room);
      emitRoomState(room);
      scheduleBotsIfNeeded(room);
      return { ok: true };
    }
  }

  function getSocketContext(socket: Socket) {
    const info = socketIndex.get(socket.id);
    if (!info) return null;
    const room = rooms.get(info.roomCode);
    if (!room) return null;
    const manager = room.state.managers.find((m) => m.id === info.playerId);
    if (!manager) return null;
    return { room, manager };
  }

  io.on('connection', (socket) => {
    socket.on(
      'room:create',
      (
        payload: { playerName?: string; avatarColor?: string },
        ack?: (res: unknown) => void
      ) => {
        const roomCode = generateRoomCode(rooms);
        const playerId = makeId('p');
        const token = makeId('tok');
        const playerName =
          (payload?.playerName ?? 'Host').trim().slice(0, 18) || 'Host';
        const avatarColor = payload?.avatarColor || AVATAR_COLORS[0];

        const host: ManagerState = {
          id: playerId,
          token,
          name: playerName,
          avatarColor,
          isHost: true,
          isBot: false,
          connected: true,
          ready: true,
          roster: {},
          rerollsLeft: DEFAULT_SETTINGS.rerollsPerPlayer,
          currentOfferIds: [],
          hasLockedRound: false,
        };

        const room: InternalRoom = {
          state: {
            roomCode,
            phase: 'lobby',
            round: 1,
            maxRounds: 5,
            snakeTurnOrder: [],
            snakePickIndex: 0,
            globalTakenCanonicalNames: [],
            managers: [host],
            settings: { ...DEFAULT_SETTINGS },
            chat: [],
          },
          rng: createRng(Date.now() ^ Math.floor(Math.random() * 1e9)),
          pendingPicks: new Map(),
        };

        addSystemChat(
          room,
          `${playerName} opened room ${roomCode}. Invite up to 3 friends!`
        );
        rooms.set(roomCode, room);
        socketIndex.set(socket.id, { roomCode, playerId });
        socket.join(roomCode);

        const sanitized = sanitizeRoomForViewer(room, playerId);
        ack?.({ ok: true, roomCode, playerId, token, state: sanitized });
        emitRoomState(room);
      }
    );

    socket.on(
      'room:join',
      (
        payload: {
          roomCode?: string;
          playerName?: string;
          avatarColor?: string;
          token?: string;
        },
        ack?: (res: unknown) => void
      ) => {
        const code = (payload?.roomCode ?? '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          ack?.({ ok: false, error: `Room "${code}" not found.` });
          return;
        }

        // Reconnect check via token
        if (payload?.token) {
          const existing = room.state.managers.find(
            (m) => m.token === payload.token
          );
          if (existing) {
            for (const [sid, info] of socketIndex.entries()) {
              if (info.roomCode === code && info.playerId === existing.id) {
                socketIndex.delete(sid);
              }
            }
            if (!existing.name && payload.playerName?.trim()) {
              existing.name = payload.playerName.trim().slice(0, 18);
            }
            existing.connected = true;
            socketIndex.set(socket.id, {
              roomCode: code,
              playerId: existing.id,
            });
            socket.join(code);
            const sanitized = sanitizeRoomForViewer(room, existing.id);
            ack?.({
              ok: true,
              roomCode: code,
              playerId: existing.id,
              token: existing.token,
              state: sanitized,
            });
            emitRoomState(room);
            return;
          }
        }

        if (room.state.phase !== 'lobby') {
          ack?.({
            ok: false,
            error: 'Draft has already started in this room.',
          });
          return;
        }

        if (room.state.managers.length >= 4) {
          ack?.({ ok: false, error: 'Room is full (4/4 managers).' });
          return;
        }

        const playerId = makeId('p');
        const token = makeId('tok');
        const seatIndex = room.state.managers.length;
        const playerName =
          (payload?.playerName ?? `Player ${seatIndex + 1}`)
            .trim()
            .slice(0, 18) || `Player ${seatIndex + 1}`;
        const avatarColor =
          payload?.avatarColor || AVATAR_COLORS[seatIndex % AVATAR_COLORS.length];

        const newPlayer: ManagerState = {
          id: playerId,
          token,
          name: playerName,
          avatarColor,
          isHost: false,
          isBot: false,
          connected: true,
          ready: true,
          roster: {},
          rerollsLeft: room.state.settings.rerollsPerPlayer,
          currentOfferIds: [],
          hasLockedRound: false,
        };

        room.state.managers.push(newPlayer);
        addSystemChat(room, `${playerName} joined the party!`);
        socketIndex.set(socket.id, { roomCode: code, playerId });
        socket.join(code);

        const sanitized = sanitizeRoomForViewer(room, playerId);
        ack?.({ ok: true, roomCode: code, playerId, token, state: sanitized });
        emitRoomState(room);
      }
    );

    socket.on('room:add_bot', (_payload, ack?: (res: unknown) => void) => {
      const ctx = getSocketContext(socket);
      if (!ctx || !ctx.manager.isHost || ctx.room.state.phase !== 'lobby') {
        ack?.({ ok: false, error: 'Only host in lobby can add bots.' });
        return;
      }
      if (ctx.room.state.managers.length >= 4) {
        ack?.({ ok: false, error: 'All 4 seats are filled.' });
        return;
      }
      const botNames = ['kkOma Bot', 'CvMax Bot', 'Homme Bot', 'Yamato Bot'];
      const used = new Set(ctx.room.state.managers.map((m) => m.name));
      const botName =
        botNames.find((n) => !used.has(n)) ??
        `AI Coach ${ctx.room.state.managers.length + 1}`;
      const seatIdx = ctx.room.state.managers.length;

      ctx.room.state.managers.push({
        id: makeId('bot'),
        name: botName,
        avatarColor: AVATAR_COLORS[seatIdx % AVATAR_COLORS.length],
        isHost: false,
        isBot: true,
        connected: true,
        ready: true,
        roster: {},
        rerollsLeft: ctx.room.state.settings.rerollsPerPlayer,
        currentOfferIds: [],
        hasLockedRound: false,
      });
      addSystemChat(ctx.room, `${botName} entered the draft room.`);
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on(
      'room:remove_player',
      (payload: { targetId: string }, ack?: (res: unknown) => void) => {
        const ctx = getSocketContext(socket);
        if (!ctx || !ctx.manager.isHost || ctx.room.state.phase !== 'lobby') {
          ack?.({ ok: false });
          return;
        }
        if (payload.targetId === ctx.manager.id) {
          ack?.({ ok: false, error: 'Host cannot kick themselves.' });
          return;
        }
        const idx = ctx.room.state.managers.findIndex(
          (m) => m.id === payload.targetId
        );
        if (idx === -1) return;
        const [removed] = ctx.room.state.managers.splice(idx, 1);
        addSystemChat(ctx.room, `${removed.name} left the seat.`);
        emitRoomState(ctx.room);
        ack?.({ ok: true });
      }
    );

    socket.on(
      'room:update_settings',
      (payload: Partial<RoomSettings>, ack?: (res: unknown) => void) => {
        const ctx = getSocketContext(socket);
        if (!ctx || !ctx.manager.isHost || ctx.room.state.phase !== 'lobby') {
          ack?.({ ok: false });
          return;
        }
        ctx.room.state.settings = {
          ...ctx.room.state.settings,
          ...payload,
        };
        for (const m of ctx.room.state.managers) {
          m.rerollsLeft = ctx.room.state.settings.rerollsPerPlayer;
        }
        emitRoomState(ctx.room);
        ack?.({ ok: true });
      }
    );

    socket.on('room:toggle_ready', () => {
      const ctx = getSocketContext(socket);
      if (!ctx || ctx.room.state.phase !== 'lobby') return;
      ctx.manager.ready = !ctx.manager.ready;
      emitRoomState(ctx.room);
    });

    socket.on(
      'room:rename',
      (payload: { playerName?: string }, ack?: (res: unknown) => void) => {
        const ctx = getSocketContext(socket);
        if (!ctx || ctx.room.state.phase !== 'lobby') {
          ack?.({ ok: false, error: 'Can only rename in lobby.' });
          return;
        }
        const nextName = (payload?.playerName ?? '').trim().slice(0, 18);
        if (!nextName) {
          ack?.({ ok: false, error: 'Username cannot be empty.' });
          return;
        }
        const prevName = ctx.manager.name;
        if (prevName !== nextName) {
          ctx.manager.name = nextName;
          addSystemChat(ctx.room, `${prevName} renamed to ${nextName}.`);
          emitRoomState(ctx.room);
        }
        ack?.({ ok: true, playerName: nextName });
      }
    );

    socket.on('room:start_game', (_payload, ack?: (res: unknown) => void) => {
      const ctx = getSocketContext(socket);
      if (!ctx || !ctx.manager.isHost || ctx.room.state.phase !== 'lobby') {
        ack?.({ ok: false, error: 'Only host can start.' });
        return;
      }
      const { room } = ctx;
      if (room.state.managers.length < 2) {
        ack?.({
          ok: false,
          error: 'Need at least 2 players (invite friends or add an AI Rival).',
        });
        return;
      }

      room.pendingPicks.clear();
      room.state.phase = 'draft';
      room.state.round = 1;
      room.state.maxRounds = 5;
      room.state.globalTakenCanonicalNames = [];
      room.state.tournament = undefined;
      room.state.roundNotice = undefined;

      for (const m of room.state.managers) {
        m.roster = {};
        m.lastPick = undefined;
        m.rerollsLeft = room.state.settings.rerollsPerPlayer;
        m.hasLockedRound = false;
      }

      if (room.state.settings.draftMode === 'snake') {
        room.state.snakeTurnOrder = buildSnakeOrder(room.state.managers);
        room.state.snakePickIndex = 0;
        dealCurrentSnakeTurn(room);
        addSystemChat(
          room,
          'Snake Steal Draft started! No pro player can be drafted twice across the lobby.'
        );
      } else {
        room.state.snakeTurnOrder = [];
        room.state.snakePickIndex = 0;
        dealSimultaneousRound(room);
        addSystemChat(
          room,
          'Simultaneous Draft started! Everyone gets the same 3 teams in Round 1.'
        );
      }

      emitRoomState(room);
      scheduleBotsIfNeeded(room);
      ack?.({ ok: true });
    });

    socket.on('draft:reroll', (_payload, ack?: (res: unknown) => void) => {
      const ctx = getSocketContext(socket);
      if (!ctx || ctx.room.state.phase !== 'draft') {
        ack?.({ ok: false, error: 'Cannot reroll now.' });
        return;
      }
      const { room, manager } = ctx;
      const mode = room.state.settings.draftMode;

      if (mode === 'simultaneous' && manager.hasLockedRound) {
        ack?.({ ok: false, error: 'Already locked in.' });
        return;
      }
      if (
        mode === 'snake' &&
        room.state.snakeTurnOrder[room.state.snakePickIndex] !== manager.id
      ) {
        ack?.({ ok: false, error: 'Not your turn.' });
        return;
      }
      if (manager.rerollsLeft <= 0) {
        ack?.({ ok: false, error: 'No rerolls remaining.' });
        return;
      }

      manager.rerollsLeft -= 1;
      const pool = getFilteredTeams(room.state.settings.challenge);
      const fresh = drawOfferTeams(
        pool,
        3,
        manager.currentOfferIds,
        manager,
        room.state.globalTakenCanonicalNames,
        mode,
        room.rng
      );
      manager.currentOfferIds = fresh.map((t) => t.id);
      emitRoomState(room);
      ack?.({ ok: true });
    });

    socket.on(
      'draft:pick',
      (
        payload: { teamId: string; role: Role },
        ack?: (res: unknown) => void
      ) => {
        const ctx = getSocketContext(socket);
        if (!ctx) {
          ack?.({ ok: false, error: 'Not in room' });
          return;
        }
        const team = getTeamById(payload.teamId);
        if (!team) {
          ack?.({ ok: false, error: 'Team not found' });
          return;
        }
        const card = expandTeamPlayers(team)[payload.role];
        if (!card) {
          ack?.({ ok: false, error: 'Role not found' });
          return;
        }
        const result = applyPlayerPick(ctx.room, ctx.manager.id, card);
        ack?.(result);
      }
    );

    socket.on('reveal:continue', (_payload, ack?: (res: unknown) => void) => {
      const ctx = getSocketContext(socket);
      if (!ctx || !ctx.manager.isHost || ctx.room.state.phase !== 'reveal') {
        ack?.({ ok: false });
        return;
      }
      const { room } = ctx;
      room.state.tournament = generateTournament(
        room.state.managers,
        room.state.settings.tournamentFormat,
        room.state.settings.challenge,
        room.rng
      );
      room.state.phase = 'tournament';
      addSystemChat(
        room,
        'The Worlds Mayhem Championship Bracket is live! Let the games begin!'
      );
      emitRoomState(room);
      ack?.({ ok: true });
    });

    socket.on(
      'tournament:advance',
      (
        payload: {
          action: 'next_game' | 'finish_series' | 'skip_to_finals' | 'finish_all';
        },
        ack?: (res: unknown) => void
      ) => {
        const ctx = getSocketContext(socket);
        if (!ctx || !ctx.manager.isHost || ctx.room.state.phase !== 'tournament') {
          ack?.({ ok: false });
          return;
        }
        const t = ctx.room.state.tournament;
        if (!t) return;

        const currentMatch = t.matches[t.activeMatchIndex];
        const action = payload?.action ?? 'next_game';

        if (action === 'finish_all') {
          t.activeMatchIndex = t.matches.length - 1;
          t.revealedGameCount = t.matches[t.activeMatchIndex].games.length;
          ctx.room.state.phase = 'podium';
        } else if (action === 'skip_to_finals') {
          t.activeMatchIndex = t.matches.length - 1;
          t.revealedGameCount = 0;
        } else if (action === 'finish_series') {
          if (t.revealedGameCount < currentMatch.games.length) {
            t.revealedGameCount = currentMatch.games.length;
          } else if (t.activeMatchIndex < t.matches.length - 1) {
            t.activeMatchIndex += 1;
            t.revealedGameCount = t.matches[t.activeMatchIndex].games.length;
          } else {
            ctx.room.state.phase = 'podium';
          }
        } else {
          // next_game
          if (t.revealedGameCount < currentMatch.games.length) {
            t.revealedGameCount += 1;
          } else if (t.activeMatchIndex < t.matches.length - 1) {
            t.activeMatchIndex += 1;
            t.revealedGameCount = 1;
          } else {
            ctx.room.state.phase = 'podium';
          }
        }

        emitRoomState(ctx.room);
        ack?.({ ok: true });
      }
    );

    socket.on('room:rematch', (_payload, ack?: (res: unknown) => void) => {
      const ctx = getSocketContext(socket);
      if (!ctx || !ctx.manager.isHost) {
        ack?.({ ok: false });
        return;
      }
      clearBotTimer(ctx.room);
      ctx.room.pendingPicks.clear();
      ctx.room.state.phase = 'lobby';
      ctx.room.state.round = 1;
      ctx.room.state.snakeTurnOrder = [];
      ctx.room.state.snakePickIndex = 0;
      ctx.room.state.globalTakenCanonicalNames = [];
      ctx.room.state.tournament = undefined;
      ctx.room.state.roundNotice = undefined;
      for (const m of ctx.room.state.managers) {
        m.roster = {};
        m.lastPick = undefined;
        m.hasLockedRound = false;
        m.currentOfferIds = [];
        m.rerollsLeft = ctx.room.state.settings.rerollsPerPlayer;
      }
      addSystemChat(ctx.room, 'Host started a rematch lobby!');
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('chat:send', (payload: { text?: string }) => {
      const ctx = getSocketContext(socket);
      if (!ctx) return;
      const text = (payload?.text ?? '').trim().slice(0, 200);
      if (!text) return;
      const msg: ChatMessage = {
        id: makeId('msg'),
        senderId: ctx.manager.id,
        senderName: ctx.manager.name,
        avatarColor: ctx.manager.avatarColor,
        text,
        timestamp: Date.now(),
      };
      ctx.room.state.chat = [...ctx.room.state.chat.slice(-49), msg];
      emitRoomState(ctx.room);
    });

    socket.on('emote:send', (payload: { emote?: string }) => {
      const ctx = getSocketContext(socket);
      if (!ctx) return;
      const emote = (payload?.emote ?? '🔥').slice(0, 4);
      const burst: EmoteBurst = {
        id: makeId('em'),
        senderId: ctx.manager.id,
        senderName: ctx.manager.name,
        emote,
        timestamp: Date.now(),
      };
      io.to(ctx.room.state.roomCode).emit('emote:burst', burst);
    });

    socket.on('disconnect', () => {
      const info = socketIndex.get(socket.id);
      if (!info) return;
      socketIndex.delete(socket.id);
      const room = rooms.get(info.roomCode);
      if (!room) return;
      const manager = room.state.managers.find((m) => m.id === info.playerId);
      if (manager) {
        manager.connected = false;
        emitRoomState(room);
      }
    });
  });

  return { app, server, io, rooms };
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntrypoint) {
  const port = Number(process.env.PORT || 3000);
  const { server } = createAppServer({ serveStatic: true });
  server.listen(port, '0.0.0.0', () => {
    console.log(`\n🏆 Worlds Mayhem — 4-Player Party Edition`);
    console.log(`   Local:   http://localhost:${port}`);
    for (const lan of getLanUrls(port)) {
      console.log(`   Network: ${lan}`);
    }
    console.log('');
  });
}
