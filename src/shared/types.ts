export type Role = 'TOP' | 'JGL' | 'MID' | 'BOT' | 'SUP';

export const ROLES: Role[] = ['TOP', 'JGL', 'MID', 'BOT', 'SUP'];

export const ROLE_LABELS: Record<Role, string> = {
  TOP: 'Top',
  JGL: 'Jungle',
  MID: 'Mid',
  BOT: 'Bot / ADC',
  SUP: 'Support',
};

export type Region = 'LCK' | 'LPL' | 'LEC' | 'LCS' | 'PCS';

export type Placement =
  | 'Champion'
  | 'Finalist'
  | 'Semifinalist'
  | 'Quarterfinalist'
  | 'Group Stage';

export interface PlayerCard {
  id: string;
  name: string;
  canonicalName: string;
  role: Role;
  rating: number;
  teamId: string;
  teamName: string;
  teamTag: string;
  year: number;
  region: Region;
  placement: Placement;
  primaryColor: string;
  accentColor: string;
  traits: string[];
  signatureNote: string;
}

export interface TeamPlayerSeed {
  id: string;
  name: string;
  canonicalName: string;
  role: Role;
  rating: number;
  traits: string[];
  signatureNote: string;
}

export interface WorldsTeam {
  id: string;
  name: string;
  tag: string;
  year: number;
  region: Region;
  placement: Placement;
  primaryColor: string;
  accentColor: string;
  players: Record<Role, TeamPlayerSeed>;
}

export type DraftMode = 'simultaneous' | 'snake';
export type TournamentFormat = 'worlds_bracket' | 'round_robin';
export type ChallengeFilter =
  | 'all'
  | 'no_champions'
  | 'modern_2020_2025'
  | 'classic_2013_2019';

export interface RoomSettings {
  draftMode: DraftMode;
  tournamentFormat: TournamentFormat;
  challenge: ChallengeFilter;
  blindRatings: boolean;
  rerollsPerPlayer: number;
  turnSeconds: number;
}

export interface ManagerState {
  id: string;
  token?: string;
  name: string;
  avatarColor: string;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  ready: boolean;
  roster: Partial<Record<Role, PlayerCard>>;
  rerollsLeft: number;
  currentOfferIds: string[];
  hasLockedRound: boolean;
  lastPick?: PlayerCard;
}

export interface SynergyBonus {
  label: string;
  bonus: number;
  detail: string;
}

export interface TeamEvaluation {
  baseWeightedRating: number;
  carryBonus: number;
  weakLinkPenalty: number;
  synergyBonus: number;
  synergies: SynergyBonus[];
  totalPower: number;
  grade: 'S+' | 'S' | 'A+' | 'A' | 'B+' | 'B' | 'C';
}

export interface CompetitorTeam {
  id: string;
  name: string;
  tag: string;
  avatarColor: string;
  isHumanOrBotManager: boolean;
  isBossTeam: boolean;
  roster: Record<Role, PlayerCard>;
  evaluation: TeamEvaluation;
  seed: number;
}

export interface SimulatedGame {
  gameNumber: number;
  winnerId: string;
  blueKills: number;
  redKills: number;
  duration: string;
  goldDiff: string;
  mvpName: string;
  mvpRole: Role;
  mvpKda: string;
  highlight: string;
}

export interface SeriesMatch {
  id: string;
  stage: 'Quarterfinal' | 'Semifinal' | 'Grand Final' | 'Group Stage';
  bestOf: 1 | 5;
  teamA: CompetitorTeam;
  teamB: CompetitorTeam;
  games: SimulatedGame[];
  winnerId: string;
  scoreA: number;
  scoreB: number;
  isReverseSweep: boolean;
  isUpset: boolean;
}

export interface StandingRow {
  competitorId: string;
  name: string;
  avatarColor: string;
  wins: number;
  losses: number;
  totalPower: number;
  killDiff: number;
}

export interface TournamentState {
  format: TournamentFormat;
  competitors: CompetitorTeam[];
  matches: SeriesMatch[];
  activeMatchIndex: number;
  revealedGameCount: number;
  championId: string;
  standings?: StandingRow[];
  tournamentMvp: {
    player: PlayerCard;
    managerName: string;
    mvpCount: number;
  };
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  avatarColor: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface EmoteBurst {
  id: string;
  senderId: string;
  senderName: string;
  emote: string;
  timestamp: number;
}

export type GamePhase = 'lobby' | 'draft' | 'reveal' | 'tournament' | 'podium';

export interface RoomState {
  roomCode: string;
  phase: GamePhase;
  round: number;
  maxRounds: number;
  snakeTurnOrder: string[];
  snakePickIndex: number;
  globalTakenCanonicalNames: string[];
  managers: ManagerState[];
  settings: RoomSettings;
  tournament?: TournamentState;
  chat: ChatMessage[];
  roundNotice?: string;
}

export const AVATAR_COLORS = [
  '#0AC8B9', // Hextech Cyan
  '#C89B3C', // Hextech Gold
  '#FF4D6D', // Crimson Noxus
  '#A855F7', // Void Purple
  '#3B82F6', // Demacia Blue
  '#10B981', // Ionia Emerald
];

export const DEFAULT_SETTINGS: RoomSettings = {
  draftMode: 'simultaneous',
  tournamentFormat: 'worlds_bracket',
  challenge: 'all',
  blindRatings: false,
  rerollsPerPlayer: 3,
  turnSeconds: 45,
};
