import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  AVATAR_COLORS,
  DEFAULT_SETTINGS,
  EmoteBurst,
  ManagerState,
  PlayerCard,
  Role,
  RoomSettings,
  RoomState,
} from '../../shared/types.js';
import {
  checkPickValidity,
  createRng,
  drawOfferTeams,
  generateTournament,
  getTeamsByIds,
  pickBotChoice,
  Rng,
} from '../../shared/engine.js';
import { expandTeamPlayers, getFilteredTeams, getTeamById } from '../../shared/worldsTeams.js';

export type SessionMode = 'none' | 'online' | 'hotseat';

interface StoredAuth {
  roomCode: string;
  playerId: string;
  token: string;
  playerName: string;
}

const AUTH_STORAGE_KEY = 'wm_party_auth';

function saveAuth(auth: StoredAuth | null) {
  try {
    if (!auth) sessionStorage.removeItem(AUTH_STORAGE_KEY);
    else sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
  } catch {
    // ignore
  }
}

function loadAuth(): StoredAuth | null {
  try {
    const raw = sessionStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredAuth) : null;
  } catch {
    return null;
  }
}

export function useGameSession() {
  const [mode, setMode] = useState<SessionMode>('none');
  const [state, setState] = useState<RoomState | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [connected, setConnected] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [emotes, setEmotes] = useState<EmoteBurst[]>([]);
  const [passBannerPlayer, setPassBannerPlayer] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const activeAuthRef = useRef<StoredAuth | null>(null);
  const hotseatRngRef = useRef<Rng>(createRng(Date.now()));
  const hotseatPendingRef = useRef<Map<string, PlayerCard>>(new Map());

  const pushEmote = useCallback((burst: EmoteBurst) => {
    setEmotes((prev) => [...prev.slice(-14), burst]);
    setTimeout(() => {
      setEmotes((prev) => prev.filter((e) => e.id !== burst.id));
    }, 2300);
  }, []);

  const ensureSocket = useCallback((): Socket => {
    if (socketRef.current) return socketRef.current;
    const socket = io({
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      const active = activeAuthRef.current;
      if (active) {
        socket.emit(
          'room:join',
          {
            roomCode: active.roomCode,
            playerName: active.playerName,
            token: active.token,
          },
          (res: {
            ok?: boolean;
            playerId?: string;
            state?: RoomState;
          }) => {
            if (res?.ok && res.state && res.playerId) {
              setMyPlayerId(res.playerId);
              setState(res.state);
            }
          }
        );
      }
    });
    socket.on('disconnect', () => {
      setConnected(false);
    });
    socket.on('room:state', (nextState: RoomState) => {
      setState(nextState);
    });
    socket.on('emote:burst', (burst: EmoteBurst) => {
      pushEmote(burst);
    });

    return socket;
  }, [pushEmote]);

  // Attempt auto-reconnect from sessionStorage only on actual browser reload
  useEffect(() => {
    const navEntry = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (navEntry?.type !== 'reload') return;

    const saved = loadAuth();
    if (!saved) return;
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room')?.toUpperCase();
    if (urlRoom && urlRoom !== saved.roomCode) return;

    activeAuthRef.current = saved;
    const socket = ensureSocket();
    socket.emit(
      'room:join',
      {
        roomCode: saved.roomCode,
        playerName: saved.playerName,
        token: saved.token,
      },
      (res: {
        ok?: boolean;
        playerId?: string;
        token?: string;
        state?: RoomState;
      }) => {
        if (res?.ok && res.state && res.playerId) {
          setMode('online');
          setMyPlayerId(res.playerId);
          setState(res.state);
        } else {
          activeAuthRef.current = null;
          saveAuth(null);
        }
      }
    );
  }, [ensureSocket]);

  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const createRoom = useCallback(
    (playerName: string, avatarColor: string) => {
      setError(null);
      const socket = ensureSocket();
      socket.emit(
        'room:create',
        { playerName, avatarColor },
        (res: {
          ok?: boolean;
          error?: string;
          roomCode?: string;
          playerId?: string;
          token?: string;
          state?: RoomState;
        }) => {
          if (!res?.ok || !res.state || !res.playerId || !res.token) {
            setError(res?.error ?? 'Failed to create room.');
            return;
          }
          const auth: StoredAuth = {
            roomCode: res.roomCode!,
            playerId: res.playerId,
            token: res.token,
            playerName,
          };
          activeAuthRef.current = auth;
          saveAuth(auth);
          setMode('online');
          setMyPlayerId(res.playerId);
          setState(res.state);
        }
      );
    },
    [ensureSocket]
  );

  const joinRoom = useCallback(
    (roomCode: string, playerName: string, avatarColor: string) => {
      setError(null);
      const socket = ensureSocket();
      socket.emit(
        'room:join',
        { roomCode, playerName, avatarColor },
        (res: {
          ok?: boolean;
          error?: string;
          roomCode?: string;
          playerId?: string;
          token?: string;
          state?: RoomState;
        }) => {
          if (!res?.ok || !res.state || !res.playerId || !res.token) {
            setError(res?.error ?? 'Failed to join room.');
            return;
          }
          const auth: StoredAuth = {
            roomCode: res.roomCode!,
            playerId: res.playerId,
            token: res.token,
            playerName,
          };
          activeAuthRef.current = auth;
          saveAuth(auth);
          setMode('online');
          setMyPlayerId(res.playerId);
          setState(res.state);
        }
      );
    },
    [ensureSocket]
  );

  // ================= HOTSEAT (LOCAL PASS & PLAY) =================
  const startHotseat = useCallback((playerNames: string[]) => {
    setError(null);
    hotseatRngRef.current = createRng(Date.now());
    hotseatPendingRef.current.clear();

    const managers: ManagerState[] = playerNames.map((rawName, idx) => ({
      id: `hs_${idx + 1}`,
      name: rawName.trim() || `Player ${idx + 1}`,
      avatarColor: AVATAR_COLORS[idx % AVATAR_COLORS.length],
      isHost: idx === 0,
      isBot: false,
      connected: true,
      ready: true,
      roster: {},
      rerollsLeft: DEFAULT_SETTINGS.rerollsPerPlayer,
      currentOfferIds: [],
      hasLockedRound: false,
    }));

    const room: RoomState = {
      roomCode: 'LOCAL',
      phase: 'lobby',
      round: 1,
      maxRounds: 5,
      snakeTurnOrder: [],
      snakePickIndex: 0,
      globalTakenCanonicalNames: [],
      managers,
      settings: { ...DEFAULT_SETTINGS },
      chat: [
        {
          id: 'hs_sys_1',
          senderId: 'system',
          senderName: 'Referee',
          avatarColor: '#C89B3C',
          text: 'Local Pass-and-Play ready! Customize rules or start the draft.',
          timestamp: Date.now(),
          isSystem: true,
        },
      ],
    };

    setMode('hotseat');
    setMyPlayerId(managers[0].id);
    setState(room);
  }, []);

  const hotseatRunBotsSimultaneous = useCallback((draftRoom: RoomState) => {
    const rng = hotseatRngRef.current;
    const pool = getFilteredTeams(draftRoom.settings.challenge);
    for (const m of draftRoom.managers) {
      if (!m.isBot || m.hasLockedRound) continue;
      let offerTeams = getTeamsByIds(m.currentOfferIds);
      const choice = pickBotChoice(
        offerTeams,
        m,
        draftRoom.globalTakenCanonicalNames,
        'simultaneous',
        rng
      );
      if (choice.action === 'reroll' && m.rerollsLeft > 0) {
        m.rerollsLeft -= 1;
        offerTeams = drawOfferTeams(
          pool,
          3,
          m.currentOfferIds,
          m,
          draftRoom.globalTakenCanonicalNames,
          'simultaneous',
          rng
        );
        m.currentOfferIds = offerTeams.map((t) => t.id);
      }
      const second = pickBotChoice(
        offerTeams,
        m,
        draftRoom.globalTakenCanonicalNames,
        'simultaneous',
        rng
      );
      const card =
        second.action === 'pick'
          ? second.player
          : offerTeams
              .flatMap((t) => Object.values(expandTeamPlayers(t)))
              .find(
                (p) =>
                  checkPickValidity(
                    p,
                    m,
                    draftRoom.globalTakenCanonicalNames,
                    'simultaneous'
                  ).valid
              );
      if (card) {
        hotseatPendingRef.current.set(m.id, card);
        m.hasLockedRound = true;
      }
    }
  }, []);

  const hotseatResolveSnakeBots = useCallback((draftRoom: RoomState) => {
    const rng = hotseatRngRef.current;
    const pool = getFilteredTeams(draftRoom.settings.challenge);
    while (draftRoom.snakePickIndex < draftRoom.snakeTurnOrder.length) {
      const activeId = draftRoom.snakeTurnOrder[draftRoom.snakePickIndex];
      const active = draftRoom.managers.find((m) => m.id === activeId);
      if (!active || !active.isBot) break;

      let offerTeams = drawOfferTeams(
        pool,
        3,
        [],
        active,
        draftRoom.globalTakenCanonicalNames,
        'snake',
        rng
      );
      const choice = pickBotChoice(
        offerTeams,
        active,
        draftRoom.globalTakenCanonicalNames,
        'snake',
        rng
      );
      if (choice.action === 'reroll' && active.rerollsLeft > 0) {
        active.rerollsLeft -= 1;
        offerTeams = drawOfferTeams(
          pool,
          3,
          offerTeams.map((t) => t.id),
          active,
          draftRoom.globalTakenCanonicalNames,
          'snake',
          rng
        );
      }
      const pick = pickBotChoice(
        offerTeams,
        active,
        draftRoom.globalTakenCanonicalNames,
        'snake',
        rng
      );
      const card =
        pick.action === 'pick'
          ? pick.player
          : offerTeams
              .flatMap((t) => Object.values(expandTeamPlayers(t)))
              .find(
                (p) =>
                  checkPickValidity(
                    p,
                    active,
                    draftRoom.globalTakenCanonicalNames,
                    'snake'
                  ).valid
              );
      if (card) {
        active.roster[card.role] = card;
        active.lastPick = card;
        draftRoom.globalTakenCanonicalNames.push(card.canonicalName);
      }
      draftRoom.snakePickIndex += 1;
    }

    if (draftRoom.snakePickIndex >= draftRoom.snakeTurnOrder.length) {
      draftRoom.phase = 'reveal';
      setMyPlayerId(draftRoom.managers[0].id);
      return;
    }

    const nextId = draftRoom.snakeTurnOrder[draftRoom.snakePickIndex];
    const nextManager = draftRoom.managers.find((m) => m.id === nextId)!;
    draftRoom.round =
      Math.floor(draftRoom.snakePickIndex / draftRoom.managers.length) + 1;
    const nextOffer = drawOfferTeams(
      pool,
      3,
      [],
      nextManager,
      draftRoom.globalTakenCanonicalNames,
      'snake',
      rng
    );
    for (const m of draftRoom.managers) {
      m.currentOfferIds = m.id === nextId ? nextOffer.map((t) => t.id) : [];
      m.hasLockedRound = m.id !== nextId;
    }
    setMyPlayerId(nextId);
    setPassBannerPlayer(nextManager.name);
  }, []);

  // ================= UNIFIED ACTIONS =================
  const addBot = useCallback(() => {
    if (mode === 'online') {
      socketRef.current?.emit('room:add_bot');
      return;
    }
    setState((prev) => {
      if (!prev || prev.managers.length >= 4) return prev;
      const idx = prev.managers.length;
      const bot: ManagerState = {
        id: `hs_bot_${idx + 1}`,
        name: ['kkOma Bot', 'CvMax Bot', 'Homme Bot', 'Yamato Bot'][idx] ?? `AI Coach ${idx + 1}`,
        avatarColor: AVATAR_COLORS[idx % AVATAR_COLORS.length],
        isHost: false,
        isBot: true,
        connected: true,
        ready: true,
        roster: {},
        rerollsLeft: prev.settings.rerollsPerPlayer,
        currentOfferIds: [],
        hasLockedRound: false,
      };
      return { ...prev, managers: [...prev.managers, bot] };
    });
  }, [mode]);

  const removePlayer = useCallback(
    (targetId: string) => {
      if (mode === 'online') {
        socketRef.current?.emit('room:remove_player', { targetId });
        return;
      }
      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          managers: prev.managers.filter((m) => m.id !== targetId || m.isHost),
        };
      });
    },
    [mode]
  );

  const updateSettings = useCallback(
    (patch: Partial<RoomSettings>) => {
      if (mode === 'online') {
        socketRef.current?.emit('room:update_settings', patch);
        return;
      }
      setState((prev) => {
        if (!prev) return prev;
        const nextSettings = { ...prev.settings, ...patch };
        return {
          ...prev,
          settings: nextSettings,
          managers: prev.managers.map((m) => ({
            ...m,
            rerollsLeft: nextSettings.rerollsPerPlayer,
          })),
        };
      });
    },
    [mode]
  );

  const toggleReady = useCallback(() => {
    if (mode === 'online') {
      socketRef.current?.emit('room:toggle_ready');
    }
  }, [mode]);

  const renameSelf = useCallback(
    (newName: string) => {
      const trimmed = newName.trim().slice(0, 18);
      if (!trimmed) return;
      try {
        localStorage.setItem('wm_username', trimmed);
      } catch {
        // ignore
      }
      if (mode === 'online') {
        socketRef.current?.emit(
          'room:rename',
          { playerName: trimmed },
          (res: { ok?: boolean; error?: string }) => {
            if (res?.ok && activeAuthRef.current) {
              activeAuthRef.current = {
                ...activeAuthRef.current,
                playerName: trimmed,
              };
              saveAuth(activeAuthRef.current);
            } else if (res?.error) {
              setError(res.error);
            }
          }
        );
        return;
      }
      setState((prev) => {
        if (!prev || !myPlayerId) return prev;
        return {
          ...prev,
          managers: prev.managers.map((m) =>
            m.id === myPlayerId ? { ...m, name: trimmed } : m
          ),
        };
      });
    },
    [mode, myPlayerId]
  );

  const startGame = useCallback(() => {
    setError(null);
    if (mode === 'online') {
      socketRef.current?.emit(
        'room:start_game',
        {},
        (res: { ok?: boolean; error?: string }) => {
          if (!res?.ok && res?.error) setError(res.error);
        }
      );
      return;
    }

    setState((prev) => {
      if (!prev || prev.managers.length < 2) {
        setError('Need at least 2 players.');
        return prev;
      }
      const rng = hotseatRngRef.current;
      hotseatPendingRef.current.clear();
      const pool = getFilteredTeams(prev.settings.challenge);

      const managers: ManagerState[] = prev.managers.map((m) => ({
        ...m,
        roster: {},
        lastPick: undefined,
        rerollsLeft: prev.settings.rerollsPerPlayer,
        hasLockedRound: false,
        currentOfferIds: [],
      }));

      const next: RoomState = {
        ...prev,
        phase: 'draft',
        round: 1,
        maxRounds: 5,
        globalTakenCanonicalNames: [],
        tournament: undefined,
        roundNotice: undefined,
        managers,
      };

      if (next.settings.draftMode === 'snake') {
        const order: string[] = [];
        const ids = managers.map((m) => m.id);
        for (let r = 0; r < 5; r++) {
          order.push(...(r % 2 === 0 ? ids : [...ids].reverse()));
        }
        next.snakeTurnOrder = order;
        next.snakePickIndex = 0;
        hotseatResolveSnakeBots(next);
      } else {
        const shared = drawOfferTeams(
          pool,
          3,
          [],
          { roster: {} },
          [],
          'simultaneous',
          rng
        );
        const sharedIds = shared.map((t) => t.id);
        for (const m of next.managers) {
          m.currentOfferIds = [...sharedIds];
        }
        hotseatRunBotsSimultaneous(next);
        const firstHuman = next.managers.find((m) => !m.isBot) ?? next.managers[0];
        setMyPlayerId(firstHuman.id);
        setPassBannerPlayer(firstHuman.name);
      }

      return next;
    });
  }, [mode, hotseatResolveSnakeBots, hotseatRunBotsSimultaneous]);

  const rerollOffer = useCallback(() => {
    setError(null);
    if (mode === 'online') {
      socketRef.current?.emit(
        'draft:reroll',
        {},
        (res: { ok?: boolean; error?: string }) => {
          if (!res?.ok && res?.error) setError(res.error);
        }
      );
      return;
    }

    setState((prev) => {
      if (!prev || prev.phase !== 'draft' || !myPlayerId) return prev;
      const next = structuredClone(prev);
      const manager = next.managers.find((m) => m.id === myPlayerId);
      if (!manager || manager.rerollsLeft <= 0) return prev;
      manager.rerollsLeft -= 1;
      const pool = getFilteredTeams(next.settings.challenge);
      const fresh = drawOfferTeams(
        pool,
        3,
        manager.currentOfferIds,
        manager,
        next.globalTakenCanonicalNames,
        next.settings.draftMode,
        hotseatRngRef.current
      );
      manager.currentOfferIds = fresh.map((t) => t.id);
      return next;
    });
  }, [mode, myPlayerId]);

  const pickPlayer = useCallback(
    (teamId: string, role: Role) => {
      setError(null);
      if (mode === 'online') {
        socketRef.current?.emit(
          'draft:pick',
          { teamId, role },
          (res: { ok?: boolean; error?: string }) => {
            if (!res?.ok && res?.error) setError(res.error);
          }
        );
        return;
      }

      setState((prev) => {
        if (!prev || prev.phase !== 'draft' || !myPlayerId) return prev;
        const team = getTeamById(teamId);
        if (!team) return prev;
        const card = expandTeamPlayers(team)[role];
        const next = structuredClone(prev);
        const manager = next.managers.find((m) => m.id === myPlayerId);
        if (!manager) return prev;

        const validity = checkPickValidity(
          card,
          manager,
          next.globalTakenCanonicalNames,
          next.settings.draftMode
        );
        if (!validity.valid) {
          setError(validity.reason ?? 'Invalid pick');
          return prev;
        }

        if (next.settings.draftMode === 'snake') {
          manager.roster[card.role] = card;
          manager.lastPick = card;
          next.globalTakenCanonicalNames.push(card.canonicalName);
          next.roundNotice = `${manager.name} drafted ${card.year} ${card.name} (${card.role})`;
          next.snakePickIndex += 1;
          hotseatResolveSnakeBots(next);
          return next;
        } else {
          hotseatPendingRef.current.set(manager.id, card);
          manager.hasLockedRound = true;
          hotseatRunBotsSimultaneous(next);

          const nextHuman = next.managers.find(
            (m) => !m.isBot && !m.hasLockedRound
          );
          if (nextHuman) {
            setMyPlayerId(nextHuman.id);
            setPassBannerPlayer(nextHuman.name);
            return next;
          }

          // Everyone locked in! Commit pending picks
          for (const m of next.managers) {
            const committed = hotseatPendingRef.current.get(m.id);
            if (committed) {
              m.roster[committed.role] = committed;
              m.lastPick = committed;
            }
          }
          hotseatPendingRef.current.clear();

          if (next.round >= next.maxRounds) {
            next.phase = 'reveal';
            setMyPlayerId(next.managers[0].id);
            setPassBannerPlayer(null);
            return next;
          }

          next.round += 1;
          const pool = getFilteredTeams(next.settings.challenge);
          const shared = drawOfferTeams(
            pool,
            3,
            [],
            { roster: {} },
            [],
            'simultaneous',
            hotseatRngRef.current
          );
          const sharedIds = shared.map((t) => t.id);
          for (const m of next.managers) {
            m.hasLockedRound = false;
            const hasValid = shared.some((t) =>
              Object.values(expandTeamPlayers(t)).some(
                (p) => checkPickValidity(p, m, [], 'simultaneous').valid
              )
            );
            m.currentOfferIds = hasValid
              ? [...sharedIds]
              : drawOfferTeams(
                  pool,
                  3,
                  [],
                  m,
                  [],
                  'simultaneous',
                  hotseatRngRef.current
                ).map((t) => t.id);
          }
          hotseatRunBotsSimultaneous(next);
          const firstHuman =
            next.managers.find((m) => !m.isBot && !m.hasLockedRound) ??
            next.managers[0];
          setMyPlayerId(firstHuman.id);
          setPassBannerPlayer(firstHuman.name);
          return next;
        }
      });
    },
    [mode, myPlayerId, hotseatResolveSnakeBots, hotseatRunBotsSimultaneous]
  );

  const continueToTournament = useCallback(() => {
    if (mode === 'online') {
      socketRef.current?.emit('reveal:continue');
      return;
    }
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        phase: 'tournament',
        tournament: generateTournament(
          prev.managers,
          prev.settings.tournamentFormat,
          prev.settings.challenge,
          hotseatRngRef.current
        ),
      };
    });
  }, [mode]);

  const advanceTournament = useCallback(
    (
      action: 'next_game' | 'finish_series' | 'skip_to_finals' | 'finish_all'
    ) => {
      if (mode === 'online') {
        socketRef.current?.emit('tournament:advance', { action });
        return;
      }
      setState((prev) => {
        if (!prev?.tournament) return prev;
        const next = structuredClone(prev);
        const t = next.tournament!;
        const currentMatch = t.matches[t.activeMatchIndex];
        if (action === 'finish_all') {
          t.activeMatchIndex = t.matches.length - 1;
          t.revealedGameCount = t.matches[t.activeMatchIndex].games.length;
          next.phase = 'podium';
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
            next.phase = 'podium';
          }
        } else {
          if (t.revealedGameCount < currentMatch.games.length) {
            t.revealedGameCount += 1;
          } else if (t.activeMatchIndex < t.matches.length - 1) {
            t.activeMatchIndex += 1;
            t.revealedGameCount = 1;
          } else {
            next.phase = 'podium';
          }
        }
        return next;
      });
    },
    [mode]
  );

  const rematch = useCallback(() => {
    if (mode === 'online') {
      socketRef.current?.emit('room:rematch');
      return;
    }
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        phase: 'lobby',
        round: 1,
        snakeTurnOrder: [],
        snakePickIndex: 0,
        globalTakenCanonicalNames: [],
        tournament: undefined,
        roundNotice: undefined,
        managers: prev.managers.map((m) => ({
          ...m,
          roster: {},
          lastPick: undefined,
          hasLockedRound: false,
          currentOfferIds: [],
          rerollsLeft: prev.settings.rerollsPerPlayer,
        })),
      };
    });
  }, [mode]);

  const sendChat = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      if (mode === 'online') {
        socketRef.current?.emit('chat:send', { text });
        return;
      }
      setState((prev) => {
        if (!prev || !myPlayerId) return prev;
        const sender = prev.managers.find((m) => m.id === myPlayerId);
        if (!sender) return prev;
        return {
          ...prev,
          chat: [
            ...prev.chat.slice(-49),
            {
              id: `msg_${Date.now()}`,
              senderId: sender.id,
              senderName: sender.name,
              avatarColor: sender.avatarColor,
              text: text.trim().slice(0, 200),
              timestamp: Date.now(),
            },
          ],
        };
      });
    },
    [mode, myPlayerId]
  );

  const sendEmote = useCallback(
    (emote: string) => {
      if (mode === 'online') {
        socketRef.current?.emit('emote:send', { emote });
        return;
      }
      const sender = state?.managers.find((m) => m.id === myPlayerId);
      pushEmote({
        id: `em_${Date.now()}_${Math.random()}`,
        senderId: sender?.id ?? 'local',
        senderName: sender?.name ?? 'Player',
        emote,
        timestamp: Date.now(),
      });
    },
    [mode, state, myPlayerId, pushEmote]
  );

  const leaveRoom = useCallback(() => {
    activeAuthRef.current = null;
    saveAuth(null);
    socketRef.current?.disconnect();
    socketRef.current = null;
    setMode('none');
    setState(null);
    setMyPlayerId(null);
    setError(null);
    setPassBannerPlayer(null);
  }, []);

  const dismissPassBanner = useCallback(() => setPassBannerPlayer(null), []);

  return {
    mode,
    state,
    myPlayerId,
    connected,
    error,
    emotes,
    passBannerPlayer,
    clearError,
    dismissPassBanner,
    createRoom,
    joinRoom,
    startHotseat,
    addBot,
    removePlayer,
    updateSettings,
    toggleReady,
    renameSelf,
    startGame,
    rerollOffer,
    pickPlayer,
    continueToTournament,
    advanceTournament,
    rematch,
    sendChat,
    sendEmote,
    leaveRoom,
  };
}
