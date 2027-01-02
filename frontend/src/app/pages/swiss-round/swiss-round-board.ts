import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { LanguageSelector } from '../../shared/language-selector/language-selector';
import {
  MatchOutcome,
  Player,
  PlayerStanding,
  SwissMatch,
  SwissRoundData,
  computeStandings,
  determineOutcomeFromScores
} from './swiss-engine';
import { registerSwissRoundTranslations } from './swiss-round.i18n';
import {
  PersistedSwissState,
  TournamentPhase,
  broadcastChannelForSession,
  computeRemainingSeconds,
  decodeSwissBoardSnapshot,
  formatClockSeconds,
  isValidSessionId,
  readLatestSessionId,
  readSwissState,
  storageKeyForSession
} from './swiss-round-storage';
import { PublicBoardDto, SwissTournamentApiService } from './swiss-tournament-api.service';

@Component({
  selector: 'app-swiss-round-board',
  imports: [FormsModule, RouterLink, TranslatePipe, LanguageSelector],
  templateUrl: './swiss-round-board.html',
  styleUrl: './swiss-round-board.scss',
})
export class SwissRoundBoardPage {
  private readonly i18n = inject(I18nService);
  private readonly doc = inject(DOCUMENT);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly tournamentApi = inject(SwissTournamentApiService);

  protected readonly sessionCode = signal<string | null>(null);
  protected readonly phase = signal<TournamentPhase>('active');
  protected readonly allowSelfReport = signal(false);
  protected readonly tournamentName = signal('SHIRO SEKAI Swiss Cup');
  protected readonly totalRounds = signal(1);
  protected readonly players = signal<Player[]>([]);
  protected readonly rounds = signal<SwissRoundData[]>([]);
  protected readonly snapshotStandings = signal<PlayerStanding[] | null>(null);
  protected readonly selectedRoundNumber = signal<number | null>(null);
  protected readonly boardTab = signal<'pairings' | 'standings' | 'podium'>('pairings');
  protected readonly roundMinutes = signal(45);
  protected readonly remainingSeconds = signal(45 * 60);
  protected readonly timerRunning = signal(false);
  protected readonly deadlineMs = signal<number | null>(null);
  protected readonly playerFilter = signal('');
  protected readonly hasData = signal(false);

  protected readonly refreshing = signal(false);
  protected readonly inspectedMatchId = signal<string | null>(null);
  protected readonly submittingMatchId = signal<string | null>(null);
  protected readonly reportError = signal<string | null>(null);
  protected readonly draftScores = signal<Record<string, { score1: number | null; score2: number | null }>>({});

  private channel: BroadcastChannel | null = null;
  private activeSessionId: string | null = null;
  private tickInterval: ReturnType<typeof setInterval> | null = null;

  protected readonly playerMap = computed(() => {
    const map = new Map<string, Player>();
    for (const p of this.players()) map.set(p.id, p);
    return map;
  });

  protected readonly formattedClock = computed(() =>
    formatClockSeconds(this.remainingSeconds())
  );

  protected readonly currentLiveRound = computed<SwissRoundData | null>(() => {
    const list = this.rounds();
    return list.length > 0 ? list[list.length - 1] : null;
  });

  protected readonly timerStatusKey = computed(() => {
    if (this.phase() === 'summary') return 'tools.swissRound.timerSummaryStatus';
    const round = this.currentLiveRound();
    if (!round) return 'tools.swissRound.roundStatus.paired';
    if (round.status === 'completed') return 'tools.swissRound.roundStatus.completed';
    if (this.remainingSeconds() === 0 && round.status === 'running') {
      return 'tools.swissRound.roundStatus.timeup';
    }
    if (this.timerRunning()) return 'tools.swissRound.roundStatus.running';
    if (round.status === 'running') return 'tools.swissRound.roundStatus.paused';
    return 'tools.swissRound.roundStatus.paired';
  });

  protected readonly activeRound = computed<SwissRoundData | null>(() => {
    const list = this.rounds();
    if (list.length === 0) return null;
    const picked = this.selectedRoundNumber();
    if (picked !== null) {
      const hit = list.find(r => r.roundNumber === picked);
      if (hit) return hit;
    }
    return list[list.length - 1];
  });

  protected readonly standings = computed<PlayerStanding[]>(() => {
    const snap = this.snapshotStandings();
    if (snap && this.rounds().length <= 1 && !this.allowSelfReport()) {
      return snap;
    }
    return computeStandings(this.players(), this.rounds());
  });

  protected readonly podiumTop3 = computed<PlayerStanding[]>(() =>
    this.standings().slice(0, 3)
  );

  protected readonly filteredMatches = computed<SwissMatch[]>(() => {
    const matches = this.activeRound()?.matches ?? [];
    const q = this.playerFilter().trim().toLowerCase();
    if (!q) return matches;

    return matches.filter(m => {
      const p1 = this.playerName(m.player1Id).toLowerCase();
      const p2 = this.playerName(m.player2Id).toLowerCase();
      return p1.includes(q) || p2.includes(q);
    });
  });

  protected readonly filteredStandings = computed<PlayerStanding[]>(() => {
    const list = this.standings();
    const q = this.playerFilter().trim().toLowerCase();
    if (!q) return list;
    return list.filter(row =>
      row.player.name.toLowerCase().includes(q)
      || (row.player.note?.toLowerCase().includes(q) ?? false)
    );
  });

  protected readonly inspectedMatch = computed<SwissMatch | null>(() => {
    const id = this.inspectedMatchId();
    if (!id) return null;
    return this.activeRound()?.matches.find(m => m.id === id) ?? null;
  });

  constructor() {
    registerSwissRoundTranslations(this.i18n);
    this.destroyRef.onDestroy(() => this.stopTick());

    const params = this.route.snapshot.queryParamMap;
    const sessionParam = params.get('session');
    const roundParam = Number(params.get('round'));
    const dataParam = params.get('d');

    if (Number.isFinite(roundParam) && roundParam > 0) {
      this.selectedRoundNumber.set(roundParam);
    }

    const sessionId = isValidSessionId(sessionParam)
      ? sessionParam.trim()
      : readLatestSessionId();
    this.activeSessionId = sessionId ?? null;
    if (isValidSessionId(sessionParam)) {
      this.sessionCode.set(sessionParam!.trim());
    }

    const local = sessionId ? readSwissState(sessionId) : null;
    if (local && (local.rounds?.length || local.players?.length)) {
      this.applyLiveState(local);
    } else if (dataParam) {
      const decoded = decodeSwissBoardSnapshot(dataParam);
      if (decoded) {
        this.hasData.set(true);
        this.tournamentName.set(decoded.tournamentName);
        this.totalRounds.set(decoded.totalRounds);
        this.players.set(decoded.players);
        this.rounds.set([decoded.round]);
        this.snapshotStandings.set(decoded.standings);
        this.selectedRoundNumber.set(decoded.roundNumber);
        const mins = decoded.round.durationMinutes || 45;
        this.roundMinutes.set(mins);
        this.syncClockState(mins * 60, false, null);
      }
    }

    if (sessionId) {
      this.setupSessionListeners(sessionId);
      if (this.tournamentApi.hasHttp) {
        this.fetchRemoteBoard(sessionId);
      }
    }
  }

  refreshBoard(): void {
    const sid = this.sessionCode();
    if (sid && this.tournamentApi.hasHttp) {
      this.fetchRemoteBoard(sid);
      return;
    }
    if (this.activeSessionId) {
      const local = readSwissState(this.activeSessionId);
      if (local && (local.rounds?.length || local.players?.length)) {
        this.applyLiveState(local);
      }
    }
  }

  refreshRemoteBoard(): void {
    this.refreshBoard();
  }

  openMatchModal(match: SwissMatch): void {
    this.reportError.set(null);
    this.inspectedMatchId.set(match.id);
  }

  closeMatchModal(): void {
    this.inspectedMatchId.set(null);
  }

  matchStatusKey(match: SwissMatch): string {
    if (match.outcome === 'bye') return 'tools.swissRound.boardStatusBye';
    if (match.outcome === 'pending') return 'tools.swissRound.boardStatusInProgress';
    return 'tools.swissRound.boardStatusReported';
  }

  canSelfReport(round: SwissRoundData, match: SwissMatch): boolean {
    return (
      Boolean(this.sessionCode())
      && this.tournamentApi.hasHttp
      && this.allowSelfReport()
      && this.phase() === 'active'
      && round.status !== 'completed'
      && match.outcome === 'pending'
      && match.player2Id !== null
    );
  }

  draftScore(matchId: string, side: 1 | 2): number | null {
    const entry = this.draftScores()[matchId];
    return side === 1 ? (entry?.score1 ?? null) : (entry?.score2 ?? null);
  }

  updateDraftScore(matchId: string, side: 1 | 2, rawValue: string | number | null): void {
    const parsed = rawValue === '' || rawValue === null || rawValue === undefined
      ? null
      : Math.max(0, Math.floor(Number(rawValue)));
    const safeNum = parsed !== null && Number.isFinite(parsed) ? parsed : null;
    this.draftScores.update(map => {
      const prev = map[matchId] ?? { score1: null, score2: null };
      return {
        ...map,
        [matchId]: {
          score1: side === 1 ? safeNum : prev.score1,
          score2: side === 2 ? safeNum : prev.score2
        }
      };
    });
  }

  hasCompleteDraftScores(matchId: string): boolean {
    const entry = this.draftScores()[matchId];
    return entry?.score1 !== null && entry?.score1 !== undefined
      && entry?.score2 !== null && entry?.score2 !== undefined;
  }

  submitDraftScores(roundNumber: number, match: SwissMatch): void {
    const entry = this.draftScores()[match.id];
    if (!entry || entry.score1 === null || entry.score2 === null) return;
    const outcome = determineOutcomeFromScores(entry.score1, entry.score2);
    if (outcome !== 'p1_win' && outcome !== 'p2_win' && outcome !== 'draw') return;
    this.sendMatchReport(roundNumber, match, entry.score1, entry.score2, outcome);
  }

  submitQuickOutcome(
    roundNumber: number,
    match: SwissMatch,
    outcome: Exclude<MatchOutcome, 'pending' | 'bye'>
  ): void {
    const entry = this.draftScores()[match.id];
    let score1 = entry?.score1 ?? null;
    let score2 = entry?.score2 ?? null;
    if (score1 === null || score2 === null) {
      if (outcome === 'p1_win') { score1 = 1; score2 = 0; }
      else if (outcome === 'p2_win') { score1 = 0; score2 = 1; }
      else { score1 = 0; score2 = 0; }
    }
    this.sendMatchReport(roundNumber, match, score1, score2, outcome);
  }

  playerName(id: string | null): string {
    if (!id) return 'BYE';
    return this.playerMap().get(id)?.name ?? id;
  }

  formatPercent(ratio: number): string {
    return `${(ratio * 100).toFixed(1)}%`;
  }

  matchSummaryLabel(match: SwissMatch): string {
    const p1 = this.playerName(match.player1Id);
    const p2 = this.playerName(match.player2Id);
    const s1 = match.score1 ?? 0;
    const s2 = match.score2 ?? 0;

    if (match.outcome === 'bye') return this.i18n.t('tools.swissRound.byeLabel');
    if (match.outcome === 'pending') return this.i18n.t('tools.swissRound.resultPending');
    if (match.outcome === 'p1_win') return this.i18n.t('tools.swissRound.resultP1Win', { name: p1, s1, s2 });
    if (match.outcome === 'p2_win') return this.i18n.t('tools.swissRound.resultP2Win', { name: p2, s1, s2 });
    return this.i18n.t('tools.swissRound.resultDraw', { s1, s2 });
  }

  private sendMatchReport(
    roundNumber: number,
    match: SwissMatch,
    score1: number,
    score2: number,
    outcome: Exclude<MatchOutcome, 'pending' | 'bye'>
  ): void {
    const sid = this.sessionCode();
    if (!sid || !this.tournamentApi.hasHttp || this.submittingMatchId()) return;

    this.reportError.set(null);
    this.submittingMatchId.set(match.id);
    this.tournamentApi.submitPublicMatchReport(sid, roundNumber, match.id, {
      score1,
      score2,
      outcome
    }).subscribe({
      next: board => {
        this.submittingMatchId.set(null);
        this.inspectedMatchId.set(null);
        this.applyRemoteBoard(board);
      },
      error: (err: { status?: number; error?: { detail?: string } }) => {
        this.submittingMatchId.set(null);
        if (err?.error?.detail === 'MATCH_ALREADY_REPORTED') {
          this.reportError.set(this.i18n.t('tools.swissRound.boardSelfReport.errAlreadyReported'));
          this.fetchRemoteBoard(sid);
        } else {
          this.reportError.set(this.i18n.t('tools.swissRound.boardSelfReport.errSubmit'));
        }
      }
    });
  }

  private fetchRemoteBoard(sessionCode: string): void {
    const prevRoundCount = this.rounds().length;
    this.refreshing.set(true);
    this.tournamentApi.getPublicBoard(sessionCode).subscribe({
      next: board => {
        this.refreshing.set(false);
        this.applyRemoteBoard(board, board.rounds.length > prevRoundCount);
      },
      error: () => {
        this.refreshing.set(false);
      }
    });
  }

  private applyRemoteBoard(board: PublicBoardDto, jumpToLatestRound = false): void {
    this.hasData.set(true);
    this.snapshotStandings.set(null);
    if (jumpToLatestRound) {
      this.selectedRoundNumber.set(null);
    }
    this.phase.set(board.phase);
    if (this.phase() !== 'summary' && this.boardTab() === 'podium') {
      this.boardTab.set('pairings');
    }
    this.allowSelfReport.set(Boolean(board.allowSelfReport));
    this.tournamentName.set(board.tournamentName);
    this.totalRounds.set(board.totalRounds);
    this.players.set(board.players);
    this.rounds.set(board.rounds);

    const fallbackMins = typeof board.roundMinutes === 'number'
      ? board.roundMinutes
      : (board.rounds.at(-1)?.durationMinutes ?? 45);
    this.roundMinutes.set(fallbackMins);
    const running = Boolean(board.timerRunning);
    const dl = typeof board.deadlineMs === 'number' ? board.deadlineMs : null;
    const rawRem = typeof board.remainingSeconds === 'number' ? board.remainingSeconds : fallbackMins * 60;
    this.syncClockState(rawRem, running, dl);
  }

  private applyLiveState(state: PersistedSwissState): void {
    this.hasData.set(true);
    this.snapshotStandings.set(null);
    if (state.phase === 'setup' || state.phase === 'active' || state.phase === 'summary') {
      this.phase.set(state.phase);
    }
    if (this.phase() !== 'summary' && this.boardTab() === 'podium') {
      this.boardTab.set('pairings');
    }
    if (typeof state.allowSelfReport === 'boolean') {
      this.allowSelfReport.set(state.allowSelfReport);
    }
    if (typeof state.tournamentName === 'string') this.tournamentName.set(state.tournamentName);
    if (typeof state.totalRounds === 'number') this.totalRounds.set(state.totalRounds);
    if (Array.isArray(state.players)) this.players.set(state.players);
    if (Array.isArray(state.rounds)) this.rounds.set(state.rounds);

    const fallbackMins = typeof state.roundMinutes === 'number'
      ? state.roundMinutes
      : (state.rounds?.at(-1)?.durationMinutes ?? 45);
    this.roundMinutes.set(fallbackMins);
    const running = Boolean(state.timerRunning);
    const dl = typeof state.deadlineMs === 'number' ? state.deadlineMs : null;
    const rawRem = typeof state.remainingSeconds === 'number' ? state.remainingSeconds : fallbackMins * 60;
    this.syncClockState(rawRem, running, dl);
  }

  private syncClockState(rawRemaining: number, running: boolean, deadlineMs: number | null): void {
    const rem = computeRemainingSeconds(rawRemaining, running, deadlineMs);
    this.deadlineMs.set(deadlineMs);
    this.remainingSeconds.set(rem);
    this.timerRunning.set(running && rem > 0);
    if (running && rem > 0) {
      this.startTick();
    } else {
      this.stopTick();
    }
  }

  private startTick(): void {
    if (this.tickInterval) return;
    this.tickInterval = setInterval(() => {
      const rem = computeRemainingSeconds(
        this.remainingSeconds(),
        this.timerRunning(),
        this.deadlineMs()
      );
      this.remainingSeconds.set(rem);
      if (rem <= 0 && this.timerRunning()) {
        this.timerRunning.set(false);
        this.stopTick();
      }
    }, 1000);
  }

  private stopTick(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  private setupSessionListeners(sessionId: string): void {
    const win = this.doc.defaultView;
    const expectedKey = storageKeyForSession(sessionId);

    const onStorage = (event: StorageEvent) => {
      if (event.key === expectedKey) {
        const next = readSwissState(sessionId);
        if (next) this.applyLiveState(next);
      }
    };
    win?.addEventListener('storage', onStorage);

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(broadcastChannelForSession(sessionId));
        this.channel.onmessage = (event: MessageEvent) => {
          const payload = event.data as PersistedSwissState | { type?: string } | null;
          if (payload && 'phase' in payload) {
            this.applyLiveState(payload);
          }
        };
        this.channel.postMessage({ type: 'request-sync', sessionId });
      } catch {
        this.channel = null;
      }
    }

    this.destroyRef.onDestroy(() => {
      win?.removeEventListener('storage', onStorage);
      this.channel?.close();
    });
  }
}
