import type { MatchOutcome, Player, PlayerStanding, SwissMatch, SwissRoundData } from './swiss-engine';

export type TournamentPhase = 'setup' | 'active' | 'summary';
export type ActiveTab = 'current' | 'standings' | 'history' | 'roster';

export interface QrShareInfo {
  roundNumber: number;
  url: string;
  dataUrl: string;
}

export interface PersistedSwissState {
  sessionId?: string;
  phase: TournamentPhase;
  tournamentName: string;
  totalRounds: number;
  roundMinutes: number;
  shuffleRound1: boolean;
  allowSelfReport?: boolean;
  allowSelfRegister?: boolean;
  paymentQrImage?: string | null;
  players: Player[];
  rounds: SwissRoundData[];
  activeTab: ActiveTab;
  remainingSeconds: number;
  timerRunning: boolean;
  deadlineMs: number | null;
  soundAlert: boolean;
  qrShare?: QrShareInfo | null;
}

export interface BoardSnapshotData {
  tournamentName: string;
  roundNumber: number;
  totalRounds: number;
  players: Player[];
  round: SwissRoundData;
  standings: PlayerStanding[];
}

export const SWISS_STORAGE_PREFIX = 'shiro-sekai-swiss-round-v1:';
export const SWISS_CHANNEL_PREFIX = 'shiro-sekai-swiss-round:';
export const SWISS_LATEST_SESSION_KEY = 'shiro-sekai-swiss-round-latest';

const SESSION_ID_PATTERN = /^[a-zA-Z0-9_-]{3,32}$/;
const SESSION_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

const OUTCOME_TO_CODE: Record<MatchOutcome, number> = {
  pending: 0,
  p1_win: 1,
  p2_win: 2,
  draw: 3,
  bye: 4
};
const CODE_TO_OUTCOME: MatchOutcome[] = ['pending', 'p1_win', 'p2_win', 'draw', 'bye'];

export function isValidSessionId(value: string | null | undefined): value is string {
  return typeof value === 'string' && SESSION_ID_PATTERN.test(value.trim());
}

export function generateSessionId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += SESSION_ALPHABET[bytes[i] % SESSION_ALPHABET.length];
  }
  return out;
}

export function storageKeyForSession(sessionId: string): string {
  return `${SWISS_STORAGE_PREFIX}${sessionId.trim()}`;
}

export function broadcastChannelForSession(sessionId: string): string {
  return `${SWISS_CHANNEL_PREFIX}${sessionId.trim()}`;
}

export function readSwissState(sessionId: string): PersistedSwissState | null {
  try {
    const raw = localStorage.getItem(storageKeyForSession(sessionId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSwissState>;
    return parsed && typeof parsed === 'object' ? (parsed as PersistedSwissState) : null;
  } catch {
    return null;
  }
}

export function writeSwissState(sessionId: string, state: PersistedSwissState): void {
  try {
    localStorage.setItem(storageKeyForSession(sessionId), JSON.stringify(state));
    localStorage.setItem(SWISS_LATEST_SESSION_KEY, sessionId.trim());
  } catch {
    // Ignore storage quota or private mode restrictions.
  }
}

export function readLatestSessionId(): string | null {
  try {
    const id = localStorage.getItem(SWISS_LATEST_SESSION_KEY);
    return isValidSessionId(id) ? id.trim() : null;
  } catch {
    return null;
  }
}

export function computeRemainingSeconds(
  remainingSeconds: number,
  timerRunning: boolean,
  deadlineMs: number | null,
  nowMs = Date.now()
): number {
  if (timerRunning && typeof deadlineMs === 'number') {
    return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
  }
  return Math.max(0, remainingSeconds);
}

export function formatClockSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function encodeSwissBoardSnapshot(data: BoardSnapshotData): string {
  const idxMap = new Map<string, number>();
  data.players.forEach((p, idx) => idxMap.set(p.id, idx));

  const payload = {
    v: 1,
    n: data.tournamentName,
    r: data.roundNumber,
    tr: data.totalRounds,
    p: data.players.map(p => (p.dropped ? [p.name, 1] : p.name)),
    m: data.round.matches.map(m => [
      m.tableNumber,
      idxMap.get(m.player1Id) ?? 0,
      m.player2Id !== null ? (idxMap.get(m.player2Id) ?? -1) : -1,
      m.score1,
      m.score2,
      OUTCOME_TO_CODE[m.outcome] ?? 0,
      m.isRematch ? 1 : 0
    ]),
    s: data.standings.map(st => [
      idxMap.get(st.player.id) ?? 0,
      st.rank,
      st.matchPoints,
      st.wins,
      st.draws,
      st.losses,
      st.byes,
      Math.round(st.omwPct * 10000),
      Math.round(st.pointWinPct * 10000),
      st.pointsFor,
      st.pointsAgainst
    ])
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  return bytesToBase64Url(jsonBytes);
}

export function decodeSwissBoardSnapshot(encoded: string): BoardSnapshotData | null {
  try {
    const json = new TextDecoder().decode(base64UrlToBytes(encoded));
    const parsed = JSON.parse(json) as {
      v?: number;
      n?: string;
      r?: number;
      tr?: number;
      p?: Array<string | [string, number]>;
      m?: Array<[number, number, number, number | null, number | null, number, number?]>;
      s?: Array<[number, number, number, number, number, number, number, number, number, number, number]>;
    };
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.p) || !Array.isArray(parsed.m) || !Array.isArray(parsed.s)) {
      return null;
    }

    const players: Player[] = parsed.p.map((entry, idx) => {
      const isArr = Array.isArray(entry);
      return {
        id: `p${idx + 1}`,
        name: String(isArr ? entry[0] : entry),
        seed: idx + 1,
        dropped: isArr ? entry[1] === 1 : false
      };
    });

    const roundNumber = Number(parsed.r) || 1;
    const matches: SwissMatch[] = parsed.m.map((row, idx) => {
      const p1 = players[row[1]]?.id ?? `p${row[1] + 1}`;
      const p2 = row[2] >= 0 ? (players[row[2]]?.id ?? `p${row[2] + 1}`) : null;
      return {
        id: `r${roundNumber}-t${idx + 1}`,
        tableNumber: Number(row[0]) || idx + 1,
        player1Id: p1,
        player2Id: p2,
        score1: row[3] ?? null,
        score2: row[4] ?? null,
        outcome: CODE_TO_OUTCOME[row[5]] ?? 'pending',
        isRematch: row[6] === 1
      };
    });

    const standings: PlayerStanding[] = parsed.s
      .map(row => {
        const player = players[row[0]];
        if (!player) return null;
        const pf = Number(row[9]) || 0;
        const pa = Number(row[10]) || 0;
        const w = Number(row[3]) || 0;
        const d = Number(row[4]) || 0;
        const l = Number(row[5]) || 0;
        const b = Number(row[6]) || 0;
        const played = w + d + l;
        return {
          rank: Number(row[1]) || 1,
          player,
          matchPoints: Number(row[2]) || 0,
          wins: w,
          draws: d,
          losses: l,
          byes: b,
          playedCount: played,
          matchWinPct: played > 0 ? (Number(row[2]) || 0) / (3 * played) : 0,
          omwPct: (Number(row[7]) || 0) / 10000,
          pointWinPct: (Number(row[8]) || 0) / 10000,
          pointsFor: pf,
          pointsAgainst: pa,
          pointDiff: pf - pa
        };
      })
      .filter((row): row is PlayerStanding => row !== null);

    return {
      tournamentName: parsed.n || 'Swiss Round',
      roundNumber,
      totalRounds: Number(parsed.tr) || roundNumber,
      players,
      round: {
        roundNumber,
        durationMinutes: 45,
        matches,
        status: 'paired'
      },
      standings
    };
  } catch {
    return null;
  }
}
