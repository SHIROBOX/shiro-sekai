export type MatchOutcome = 'pending' | 'p1_win' | 'p2_win' | 'draw' | 'bye';

export interface Player {
  id: string;
  name: string;
  note?: string;
  seed: number;
  dropped: boolean;
}

export interface SwissMatch {
  id: string;
  tableNumber: number;
  player1Id: string;
  player2Id: string | null;
  score1: number | null;
  score2: number | null;
  outcome: MatchOutcome;
  isRematch: boolean;
}

export interface SwissRoundData {
  roundNumber: number;
  durationMinutes: number;
  matches: SwissMatch[];
  status: 'paired' | 'running' | 'completed';
}

export interface PlayerStanding {
  rank: number;
  player: Player;
  matchPoints: number;
  wins: number;
  draws: number;
  losses: number;
  byes: number;
  playedCount: number;
  matchWinPct: number;
  omwPct: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
  pointWinPct: number;
}

export interface PairingOptions {
  roundNumber: number;
  shuffleRound1?: boolean;
  randomFn?: () => number;
}

const EPS = 1e-9;

export function recommendedRounds(playerCount: number): number {
  if (playerCount <= 2) return 1;
  return Math.max(1, Math.ceil(Math.log2(playerCount)));
}

export function determineOutcomeFromScores(score1: number, score2: number): MatchOutcome {
  if (score1 > score2) return 'p1_win';
  if (score2 > score1) return 'p2_win';
  return 'draw';
}

export function computeStandings(
  players: readonly Player[],
  rounds: readonly SwissRoundData[]
): PlayerStanding[] {
  interface Accumulator {
    player: Player;
    matchPoints: number;
    nonByePoints: number;
    wins: number;
    draws: number;
    losses: number;
    byes: number;
    nonByePlayed: number;
    pointsFor: number;
    pointsAgainst: number;
    opponents: string[];
    h2hDelta: Map<string, number>;
  }

  const map = new Map<string, Accumulator>();
  for (const player of players) {
    map.set(player.id, {
      player,
      matchPoints: 0,
      nonByePoints: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      byes: 0,
      nonByePlayed: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      opponents: [],
      h2hDelta: new Map()
    });
  }

  for (const round of rounds) {
    for (const m of round.matches) {
      if (m.outcome === 'pending') continue;

      const acc1 = map.get(m.player1Id);
      if (!acc1) continue;

      if (m.outcome === 'bye' || m.player2Id === null) {
        acc1.matchPoints += 3;
        acc1.byes += 1;
        acc1.wins += 1;
        acc1.pointsFor += m.score1 ?? 0;
        continue;
      }

      const acc2 = map.get(m.player2Id);
      if (!acc2) continue;

      const s1 = m.score1 ?? 0;
      const s2 = m.score2 ?? 0;

      acc1.nonByePlayed += 1;
      acc2.nonByePlayed += 1;
      acc1.opponents.push(acc2.player.id);
      acc2.opponents.push(acc1.player.id);

      acc1.pointsFor += s1;
      acc1.pointsAgainst += s2;
      acc2.pointsFor += s2;
      acc2.pointsAgainst += s1;

      if (m.outcome === 'p1_win') {
        acc1.matchPoints += 3;
        acc1.nonByePoints += 3;
        acc1.wins += 1;
        acc2.losses += 1;
        acc1.h2hDelta.set(acc2.player.id, (acc1.h2hDelta.get(acc2.player.id) ?? 0) + 1);
        acc2.h2hDelta.set(acc1.player.id, (acc2.h2hDelta.get(acc1.player.id) ?? 0) - 1);
      } else if (m.outcome === 'p2_win') {
        acc2.matchPoints += 3;
        acc2.nonByePoints += 3;
        acc2.wins += 1;
        acc1.losses += 1;
        acc2.h2hDelta.set(acc1.player.id, (acc2.h2hDelta.get(acc1.player.id) ?? 0) + 1);
        acc1.h2hDelta.set(acc2.player.id, (acc1.h2hDelta.get(acc2.player.id) ?? 0) - 1);
      } else {
        acc1.matchPoints += 1;
        acc1.nonByePoints += 1;
        acc1.draws += 1;
        acc2.matchPoints += 1;
        acc2.nonByePoints += 1;
        acc2.draws += 1;
      }
    }
  }

  // Opponent Match Win % uses 33.33% floor per standard Swiss rules (excluding BYEs).
  const oppStrength = new Map<string, number>();
  for (const [id, acc] of map) {
    if (acc.nonByePlayed === 0) {
      oppStrength.set(id, 1 / 3);
    } else {
      const raw = acc.nonByePoints / (3 * acc.nonByePlayed);
      oppStrength.set(id, Math.max(1 / 3, raw));
    }
  }

  const list: PlayerStanding[] = [];
  for (const acc of map.values()) {
    const playedCount = acc.nonByePlayed + acc.byes;
    const matchWinPct = playedCount > 0 ? acc.matchPoints / (3 * playedCount) : 0;
    const omwPct = acc.opponents.length > 0
      ? acc.opponents.reduce((sum, oppId) => sum + (oppStrength.get(oppId) ?? 1 / 3), 0) / acc.opponents.length
      : 0;
    const totalPts = acc.pointsFor + acc.pointsAgainst;
    const pointWinPct = totalPts > 0
      ? acc.pointsFor / totalPts
      : (acc.wins > 0 && acc.losses === 0 ? 1 : 0);

    list.push({
      rank: 0,
      player: acc.player,
      matchPoints: acc.matchPoints,
      wins: acc.wins,
      draws: acc.draws,
      losses: acc.losses,
      byes: acc.byes,
      playedCount,
      matchWinPct,
      omwPct,
      pointsFor: acc.pointsFor,
      pointsAgainst: acc.pointsAgainst,
      pointDiff: acc.pointsFor - acc.pointsAgainst,
      pointWinPct
    });
  }

  list.sort((a, b) => {
    if (b.matchPoints !== a.matchPoints) return b.matchPoints - a.matchPoints;
    if (Math.abs(b.omwPct - a.omwPct) > EPS) return b.omwPct - a.omwPct;
    if (Math.abs(b.pointWinPct - a.pointWinPct) > EPS) return b.pointWinPct - a.pointWinPct;
    if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;
    if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
    const h2h = map.get(b.player.id)?.h2hDelta.get(a.player.id) ?? 0;
    if (h2h !== 0) return h2h;
    return a.player.seed - b.player.seed;
  });

  list.forEach((row, idx) => {
    row.rank = idx + 1;
  });
  return list;
}

export function generateRoundPairings(
  players: readonly Player[],
  priorRounds: readonly SwissRoundData[],
  options: PairingOptions
): SwissMatch[] {
  const active = players.filter(p => !p.dropped);
  if (active.length < 2) {
    throw new Error('At least 2 active players are required to generate pairings.');
  }

  const playedOpponents = new Map<string, Set<string>>();
  const byeHistory = new Set<string>();
  for (const p of active) {
    playedOpponents.set(p.id, new Set());
  }

  for (const r of priorRounds) {
    for (const m of r.matches) {
      if (m.player2Id === null || m.outcome === 'bye') {
        byeHistory.add(m.player1Id);
        continue;
      }
      playedOpponents.get(m.player1Id)?.add(m.player2Id);
      playedOpponents.get(m.player2Id)?.add(m.player1Id);
    }
  }

  const rand = options.randomFn ?? Math.random;
  let ordered: Player[];

  if (options.roundNumber === 1) {
    ordered = active.slice().sort((a, b) => a.seed - b.seed);
    if (options.shuffleRound1 !== false) {
      for (let i = ordered.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
      }
    }
  } else {
    const standings = computeStandings(active, priorRounds);
    ordered = standings.map(s => s.player);
  }

  let byePlayer: Player | null = null;
  if (ordered.length % 2 === 1) {
    let byeIndex = ordered.length - 1;
    for (let i = ordered.length - 1; i >= 0; i--) {
      if (!byeHistory.has(ordered[i].id)) {
        byeIndex = i;
        break;
      }
    }
    byePlayer = ordered[byeIndex];
    ordered = ordered.filter((_, idx) => idx !== byeIndex);
  }

  const pointsByPlayer = new Map<string, number>();
  if (options.roundNumber > 1) {
    for (const s of computeStandings(active, priorRounds)) {
      pointsByPlayer.set(s.player.id, s.matchPoints);
    }
  }

  const pairs = solveSwissPairs(ordered, playedOpponents, pointsByPlayer);
  const matches: SwissMatch[] = pairs.map(([p1, p2], idx) => ({
    id: `r${options.roundNumber}-t${idx + 1}`,
    tableNumber: idx + 1,
    player1Id: p1.id,
    player2Id: p2.id,
    score1: null,
    score2: null,
    outcome: 'pending',
    isRematch: playedOpponents.get(p1.id)?.has(p2.id) ?? false
  }));

  if (byePlayer) {
    matches.push({
      id: `r${options.roundNumber}-t${matches.length + 1}`,
      tableNumber: matches.length + 1,
      player1Id: byePlayer.id,
      player2Id: null,
      score1: 0,
      score2: 0,
      outcome: 'bye',
      isRematch: false
    });
  }

  return matches;
}

function solveSwissPairs(
  ordered: readonly Player[],
  playedOpponents: Map<string, Set<string>>,
  pointsByPlayer: Map<string, number>
): Array<[Player, Player]> {
  const n = ordered.length;
  const used = new Array<boolean>(n).fill(false);
  const result: Array<[Player, Player]> = [];

  // Exact backtracking up to 36 active players finds a valid zero-rematch pairing across brackets.
  const canBacktrack = n <= 36;
  let steps = 0;
  const maxSteps = 40_000;

  function backtrack(idx: number): boolean {
    if (steps++ > maxSteps) return false;
    while (idx < n && used[idx]) idx++;
    if (idx >= n) return true;

    used[idx] = true;
    const p1 = ordered[idx];
    const seen = playedOpponents.get(p1.id);

    for (let j = idx + 1; j < n; j++) {
      if (used[j]) continue;
      if (seen?.has(ordered[j].id)) continue;

      used[j] = true;
      result.push([p1, ordered[j]]);
      if (backtrack(idx + 1)) return true;
      result.pop();
      used[j] = false;
    }

    used[idx] = false;
    return false;
  }

  if (canBacktrack && backtrack(0)) {
    return result;
  }

  // Fallback greedy pairing minimizing rematches and point gap if no zero-rematch pairing exists.
  used.fill(false);
  const fallback: Array<[Player, Player]> = [];
  for (let i = 0; i < n; i++) {
    if (used[i]) continue;
    used[i] = true;
    const p1 = ordered[i];
    const p1Pts = pointsByPlayer.get(p1.id) ?? 0;
    const seen = playedOpponents.get(p1.id);

    let bestIdx = -1;
    let bestCost = Number.POSITIVE_INFINITY;
    for (let j = i + 1; j < n; j++) {
      if (used[j]) continue;
      const rematchPenalty = seen?.has(ordered[j].id) ? 10_000 : 0;
      const ptDiff = Math.abs(p1Pts - (pointsByPlayer.get(ordered[j].id) ?? 0));
      const cost = rematchPenalty + ptDiff * 10 + (j - i);
      if (cost < bestCost) {
        bestCost = cost;
        bestIdx = j;
      }
    }
    if (bestIdx >= 0) {
      used[bestIdx] = true;
      fallback.push([p1, ordered[bestIdx]]);
    }
  }
  return fallback;
}
