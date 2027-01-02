import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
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
  determineOutcomeFromScores,
  generateRoundPairings,
  recommendedRounds
} from './swiss-engine';
import { exportSwissTournamentToXlsx } from './swiss-excel';
import { registerSwissRoundTranslations } from './swiss-round.i18n';
import {
  ActiveTab,
  PersistedSwissState,
  QrShareInfo,
  TournamentPhase,
  broadcastChannelForSession,
  computeRemainingSeconds,
  encodeSwissBoardSnapshot,
  formatClockSeconds,
  generateSessionId,
  isValidSessionId,
  readSwissState,
  writeSwissState
} from './swiss-round-storage';
import QRCode from 'qrcode';

export type SwissEntryMode = 'choose' | 'guest' | 'organizer';

const SAMPLE_PLAYERS = [
  { name: 'Shiro-chan', note: 'Team Mint' },
  { name: 'Kuro', note: 'Team Shadow' },
  { name: 'Aoi', note: 'Club A' },
  { name: 'Ren', note: 'Club B' },
  { name: 'Mina', note: 'Team Mint' },
  { name: 'Taro', note: 'Club A' },
  { name: 'Nana', note: 'Team Star' },
  { name: 'Haru', note: 'Club B' }
];

@Component({
  selector: 'app-swiss-round',
  imports: [FormsModule, RouterLink, TranslatePipe, LanguageSelector],
  templateUrl: './swiss-round.html',
  styleUrl: './swiss-round.scss',
})
export class SwissRoundPage {
  private readonly i18n = inject(I18nService);
  private readonly doc = inject(DOCUMENT);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly authService = inject(AuthService);

  protected readonly sessionId = signal('');
  protected readonly entryMode = signal<SwissEntryMode>('choose');
  protected readonly phase = signal<TournamentPhase>('setup');
  protected readonly activeTab = signal<ActiveTab>('current');

  // Step 1: Configuration
  protected readonly tournamentName = signal('SHIRO SEKAI Swiss Cup');
  protected readonly totalRounds = signal(3);
  protected readonly roundMinutes = signal(45);
  protected readonly shuffleRound1 = signal(true);

  // Step 2: Player Registration
  protected readonly players = signal<Player[]>([]);
  protected readonly newPlayerName = signal('');
  protected readonly newPlayerNote = signal('');
  protected readonly bulkInput = signal('');
  protected readonly setupError = signal<string | null>(null);

  // Step 3-6: Rounds & Timer
  protected readonly rounds = signal<SwissRoundData[]>([]);
  protected readonly remainingSeconds = signal(45 * 60);
  protected readonly timerRunning = signal(false);
  protected readonly deadlineMs = signal<number | null>(null);
  protected readonly soundAlert = signal(true);
  protected readonly qrShare = signal<QrShareInfo | null>(null);

  protected readonly qrBoardQueryParams = computed(() => {
    const qr = this.qrShare();
    const sid = this.sessionId();
    const roundNum = qr?.roundNumber ?? this.currentRound()?.roundNumber ?? 1;
    if (!qr) return { session: sid, round: roundNum };
    try {
      const sp = new URL(qr.url).searchParams;
      const d = sp.get('d');
      return d ? { session: sid, round: roundNum, d } : { session: sid, round: roundNum };
    } catch {
      return { session: sid, round: roundNum };
    }
  });

  private timerInterval: ReturnType<typeof setInterval> | null = null;
  private channel: BroadcastChannel | null = null;
  private lastState: PersistedSwissState | null = null;
  private nextPlayerSeq = 1;

  protected readonly recommendedRoundCount = computed(() =>
    recommendedRounds(this.players().filter(p => !p.dropped).length)
  );

  protected readonly activePlayerCount = computed(() =>
    this.players().filter(p => !p.dropped).length
  );

  protected readonly playerMap = computed(() => {
    const map = new Map<string, Player>();
    for (const p of this.players()) map.set(p.id, p);
    return map;
  });

  protected readonly standings = computed<PlayerStanding[]>(() =>
    computeStandings(this.players(), this.rounds())
  );

  protected readonly standingsByPlayer = computed(() => {
    const map = new Map<string, PlayerStanding>();
    for (const row of this.standings()) map.set(row.player.id, row);
    return map;
  });

  protected readonly currentRound = computed<SwissRoundData | null>(() => {
    const list = this.rounds();
    return list.length ? list[list.length - 1] : null;
  });

  protected readonly pendingMatchCount = computed(() =>
    this.currentRound()?.matches.filter(m => m.outcome === 'pending').length ?? 0
  );

  protected readonly timerStatusKey = computed(() => {
    const round = this.currentRound();
    if (!round) return 'tools.swissRound.roundStatus.paired';
    if (round.status === 'completed') return 'tools.swissRound.roundStatus.completed';
    if (this.remainingSeconds() === 0 && round.status === 'running') {
      return 'tools.swissRound.roundStatus.timeup';
    }
    if (this.timerRunning()) return 'tools.swissRound.roundStatus.running';
    if (round.status === 'running') return 'tools.swissRound.roundStatus.paused';
    return 'tools.swissRound.roundStatus.paired';
  });

  protected readonly formattedTimer = computed(() =>
    formatClockSeconds(this.remainingSeconds())
  );

  protected readonly podiumTop3 = computed(() => this.standings().slice(0, 3));

  constructor() {
    registerSwissRoundTranslations(this.i18n);
    const paramId = this.route.snapshot.queryParamMap.get('session');
    const modeParam = this.route.snapshot.queryParamMap.get('mode');
    const resolvedId = isValidSessionId(paramId) ? paramId.trim() : generateSessionId();
    this.sessionId.set(resolvedId);
    if (!isValidSessionId(paramId)) {
      this.syncUrlSession(resolvedId);
    }

    this.restoreState(resolvedId);
    if (modeParam === 'guest' || modeParam === 'organizer') {
      this.entryMode.set(modeParam);
    }
    this.authService.refreshMe().subscribe({
      next: status => {
        if (this.entryMode() === 'organizer' && !status.authenticated) {
          this.entryMode.set('choose');
          this.goToOrganizerLogin();
        }
      },
      error: () => {}
    });
    this.initBroadcastChannel(resolvedId);

    effect(() => {
      const mode = this.entryMode();
      const sid = this.sessionId();
      const snapshot: PersistedSwissState = {
        sessionId: sid,
        phase: this.phase(),
        tournamentName: this.tournamentName(),
        totalRounds: this.totalRounds(),
        roundMinutes: this.roundMinutes(),
        shuffleRound1: this.shuffleRound1(),
        players: this.players(),
        rounds: this.rounds(),
        activeTab: this.activeTab(),
        remainingSeconds: this.remainingSeconds(),
        timerRunning: this.timerRunning(),
        deadlineMs: this.deadlineMs(),
        soundAlert: this.soundAlert(),
        qrShare: this.qrShare()
      };
      this.lastState = snapshot;
      if (mode !== 'choose') {
        this.persistState(sid, snapshot);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.clearTimerInterval();
      this.channel?.close();
    });
  }

  enterGuestMode(): void {
    this.entryMode.set('guest');
  }

  returnToEntryChoice(): void {
    this.entryMode.set('choose');
  }

  enterOrganizerMode(): void {
    if (this.authService.authenticated()) {
      this.openOrganizerWorkspace();
      return;
    }
    if (!this.authService.hasHttp || this.authService.authStatus() !== null) {
      this.goToOrganizerLogin();
      return;
    }
    this.authService.refreshMe().subscribe({
      next: status => {
        if (status.authenticated) {
          this.openOrganizerWorkspace();
        } else {
          this.goToOrganizerLogin();
        }
      },
      error: () => {
        this.goToOrganizerLogin();
      }
    });
  }

  goToOrganizerLogin(): Promise<boolean> {
    return this.router.navigate(['/login'], { queryParams: { redirect: '/tools/swiss-round' } });
  }

  logoutOrganizer(): void {
    this.authService.logout().subscribe({
      next: () => {
        if (this.entryMode() === 'organizer') {
          this.entryMode.set('choose');
        }
      },
      error: () => {}
    });
  }

  private openOrganizerWorkspace(): void {
    this.entryMode.set('organizer');
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { mode: 'organizer' },
      queryParamsHandling: 'merge',
      replaceUrl: true
    }).catch(() => {});
  }

  startNewSession(): void {
    const newId = generateSessionId();
    this.stopTimerState();
    this.channel?.close();
    this.channel = null;

    this.sessionId.set(newId);
    this.resetFields();
    this.initBroadcastChannel(newId);
    this.syncUrlSession(newId);
  }

  setRoundMinutesPreset(mins: number): void {
    this.roundMinutes.set(mins);
    if (this.phase() === 'setup') {
      this.remainingSeconds.set(mins * 60);
    }
  }

  updateTotalRounds(val: number): void {
    const parsed = Math.max(1, Math.min(20, Math.floor(Number(val) || 1)));
    this.totalRounds.set(parsed);
  }

  updateRoundMinutes(val: number): void {
    const parsed = Math.max(1, Math.min(180, Math.floor(Number(val) || 1)));
    this.roundMinutes.set(parsed);
    if (this.phase() === 'setup') {
      this.remainingSeconds.set(parsed * 60);
    }
  }

  addPlayer(): void {
    const name = this.newPlayerName().trim();
    if (!name) {
      this.setupError.set(this.i18n.t('tools.swissRound.errEmptyPlayerName'));
      return;
    }
    if (this.hasPlayerName(name)) {
      this.setupError.set(this.i18n.t('tools.swissRound.errDuplicatePlayer', { name }));
      return;
    }

    const note = this.newPlayerNote().trim();
    this.players.update(list => [
      ...list,
      {
        id: this.allocatePlayerId(),
        name,
        note: note || undefined,
        seed: list.length + 1,
        dropped: false
      }
    ]);
    this.newPlayerName.set('');
    this.newPlayerNote.set('');
    this.setupError.set(null);
  }

  addBulkPlayers(): void {
    const lines = this.bulkInput()
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const existing = new Set(this.players().map(p => p.name.toLowerCase()));
    const additions: Player[] = [];
    let nextSeed = this.players().length + 1;

    for (const line of lines) {
      const lower = line.toLowerCase();
      if (existing.has(lower)) continue;
      existing.add(lower);
      additions.push({
        id: this.allocatePlayerId(),
        name: line,
        seed: nextSeed++,
        dropped: false
      });
    }

    if (additions.length > 0) {
      this.players.update(list => [...list, ...additions]);
    }
    this.bulkInput.set('');
    this.setupError.set(null);
  }

  loadSamplePlayers(): void {
    const existing = new Set(this.players().map(p => p.name.toLowerCase()));
    const additions: Player[] = [];
    let nextSeed = this.players().length + 1;

    for (const item of SAMPLE_PLAYERS) {
      if (existing.has(item.name.toLowerCase())) continue;
      existing.add(item.name.toLowerCase());
      additions.push({
        id: this.allocatePlayerId(),
        name: item.name,
        note: item.note,
        seed: nextSeed++,
        dropped: false
      });
    }

    if (additions.length > 0) {
      this.players.update(list => [...list, ...additions]);
    }
    this.setupError.set(null);
  }

  removePlayer(id: string): void {
    if (this.phase() !== 'setup') return;
    this.players.update(list =>
      list
        .filter(p => p.id !== id)
        .map((p, idx) => ({ ...p, seed: idx + 1 }))
    );
  }

  clearPlayers(): void {
    if (this.phase() !== 'setup') return;
    this.players.set([]);
    this.setupError.set(null);
  }

  toggleDropPlayer(player: Player): void {
    this.players.update(list =>
      list.map(p => (p.id === player.id ? { ...p, dropped: !p.dropped } : p))
    );
  }

  startTournament(): void {
    if (this.activePlayerCount() < 2) {
      this.setupError.set(this.i18n.t('tools.swissRound.needTwoPlayers'));
      return;
    }
    this.setupError.set(null);

    const mins = Math.max(1, Math.floor(this.roundMinutes() || 45));
    this.roundMinutes.set(mins);

    const matches = generateRoundPairings(this.players(), [], {
      roundNumber: 1,
      shuffleRound1: this.shuffleRound1()
    });

    this.rounds.set([
      {
        roundNumber: 1,
        durationMinutes: mins,
        matches,
        status: 'paired'
      }
    ]);
    this.remainingSeconds.set(mins * 60);
    this.stopTimerState();
    this.activeTab.set('current');
    this.phase.set('active');
  }

  // Step 4: Timer & Round Start
  startRoundTimer(): void {
    const current = this.currentRound();
    if (!current || current.status === 'completed') return;

    if (current.status === 'paired') {
      this.rounds.update(list =>
        list.map((r, idx) => (idx === list.length - 1 ? { ...r, status: 'running' } : r))
      );
    }

    const baseSecs = this.remainingSeconds() > 0 ? this.remainingSeconds() : current.durationMinutes * 60;
    this.remainingSeconds.set(baseSecs);
    this.deadlineMs.set(Date.now() + baseSecs * 1000);
    this.timerRunning.set(true);
    this.ensureTimerInterval();
  }

  pauseTimer(): void {
    this.syncRemainingFromDeadline();
    this.stopTimerState();
  }

  resumeTimer(): void {
    if (this.remainingSeconds() <= 0) return;
    this.deadlineMs.set(Date.now() + this.remainingSeconds() * 1000);
    this.timerRunning.set(true);
    this.ensureTimerInterval();
  }

  adjustTimer(deltaSeconds: number): void {
    const next = Math.max(0, this.remainingSeconds() + deltaSeconds);
    this.remainingSeconds.set(next);
    if (this.timerRunning()) {
      this.deadlineMs.set(Date.now() + next * 1000);
    }
  }

  resetTimer(): void {
    const mins = this.currentRound()?.durationMinutes ?? this.roundMinutes();
    this.stopTimerState();
    this.remainingSeconds.set(mins * 60);
  }

  // Step 5: Record match results (Win/Loss + points e.g. 12 vs 10)
  updateMatchScore(roundNumber: number, matchId: string, side: 1 | 2, rawValue: string | number | null): void {
    const parsed = rawValue === '' || rawValue === null || rawValue === undefined
      ? null
      : Math.max(0, Math.floor(Number(rawValue)));
    const safeNum = parsed !== null && Number.isFinite(parsed) ? parsed : null;

    this.mutateMatch(roundNumber, matchId, m => {
      if (m.outcome === 'bye' || m.player2Id === null) return m;
      const score1 = side === 1 ? safeNum : m.score1;
      const score2 = side === 2 ? safeNum : m.score2;
      const outcome: MatchOutcome =
        score1 !== null && score2 !== null
          ? determineOutcomeFromScores(score1, score2)
          : m.outcome;
      return { ...m, score1, score2, outcome };
    });
  }

  setMatchOutcome(roundNumber: number, matchId: string, outcome: MatchOutcome): void {
    this.mutateMatch(roundNumber, matchId, m => {
      if (m.outcome === 'bye' || m.player2Id === null) return m;
      if (outcome === 'pending') {
        return { ...m, score1: null, score2: null, outcome: 'pending' };
      }
      let score1 = m.score1;
      let score2 = m.score2;
      if (score1 === null && score2 === null) {
        if (outcome === 'p1_win') { score1 = 1; score2 = 0; }
        else if (outcome === 'p2_win') { score1 = 0; score2 = 1; }
        else { score1 = 0; score2 = 0; }
      }
      return { ...m, score1, score2, outcome };
    });
  }

  advanceOrFinishRound(): void {
    const current = this.currentRound();
    if (!current || this.pendingMatchCount() > 0) return;

    this.stopTimerState();

    const completedRounds = this.rounds().map((r, idx) =>
      idx === this.rounds().length - 1 ? { ...r, status: 'completed' as const } : r
    );

    const canContinue =
      completedRounds.length < this.totalRounds() && this.activePlayerCount() >= 2;

    if (!canContinue) {
      this.rounds.set(completedRounds);
      this.phase.set('summary');
      return;
    }

    const nextRoundNumber = completedRounds.length + 1;
    const mins = Math.max(1, Math.floor(this.roundMinutes() || 45));
    const nextMatches = generateRoundPairings(this.players(), completedRounds, {
      roundNumber: nextRoundNumber
    });

    this.rounds.set([
      ...completedRounds,
      {
        roundNumber: nextRoundNumber,
        durationMinutes: mins,
        matches: nextMatches,
        status: 'paired'
      }
    ]);
    this.qrShare.set(null);
    this.remainingSeconds.set(mins * 60);
    this.activeTab.set('current');
  }

  async generateRoundQrCode(): Promise<void> {
    const round = this.currentRound();
    if (!round) return;

    const sid = this.sessionId();
    const roundNum = round.roundNumber;
    const encoded = encodeSwissBoardSnapshot({
      tournamentName: this.tournamentName().trim() || 'SHIRO SEKAI Swiss Cup',
      roundNumber: roundNum,
      totalRounds: this.totalRounds(),
      players: this.players(),
      round,
      standings: this.standings()
    });

    const origin = this.doc.location?.origin && this.doc.location.origin !== 'null'
      ? this.doc.location.origin
      : 'http://localhost';

    const buildUrl = (params: Record<string, string | number>): string => {
      const tree = this.router.createUrlTree(['/tools/swiss-round/board'], { queryParams: params });
      return new URL(this.router.serializeUrl(tree), origin).toString();
    };

    const qrOpts: QRCode.QRCodeToDataURLOptions = {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#1E2229', light: '#FFFFFF' }
    };

    let fullUrl = buildUrl({ session: sid, round: roundNum, d: encoded });
    let dataUrl: string;
    try {
      dataUrl = await QRCode.toDataURL(fullUrl, qrOpts);
    } catch {
      fullUrl = buildUrl({ session: sid, round: roundNum });
      dataUrl = await QRCode.toDataURL(fullUrl, qrOpts);
    }

    this.qrShare.set({
      roundNumber: roundNum,
      url: fullUrl,
      dataUrl
    });
  }

  clearQrCode(): void {
    this.qrShare.set(null);
  }

  // Step 3 & 6: Export Excel (.xlsx)
  exportExcel(): void {
    const bytes = exportSwissTournamentToXlsx({
      tournamentName: this.tournamentName().trim() || 'Swiss Round',
      totalRounds: this.totalRounds(),
      roundMinutes: this.roundMinutes(),
      players: this.players(),
      rounds: this.rounds(),
      standings: this.standings()
    });

    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const url = URL.createObjectURL(blob);
    const a = this.doc.createElement('a');
    const slug = (this.tournamentName().trim() || 'swiss-round')
      .toLowerCase()
      .replace(/[^a-z0-9ก-๙]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'swiss-round';
    a.href = url;
    a.download = `${slug}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  restartKeepingPlayers(): void {
    this.stopTimerState();
    this.rounds.set([]);
    this.qrShare.set(null);
    this.players.update(list => list.map(p => ({ ...p, dropped: false })));
    this.remainingSeconds.set(this.roundMinutes() * 60);
    this.activeTab.set('current');
    this.phase.set('setup');
  }

  resetAll(): void {
    this.stopTimerState();
    this.resetFields();
  }

  private resetFields(): void {
    this.tournamentName.set('SHIRO SEKAI Swiss Cup');
    this.totalRounds.set(3);
    this.roundMinutes.set(45);
    this.shuffleRound1.set(true);
    this.players.set([]);
    this.rounds.set([]);
    this.qrShare.set(null);
    this.remainingSeconds.set(45 * 60);
    this.setupError.set(null);
    this.activeTab.set('current');
    this.phase.set('setup');
  }

  playerName(id: string | null): string {
    if (!id) return 'BYE';
    return this.playerMap().get(id)?.name ?? id;
  }

  playerPoints(id: string | null): number {
    if (!id) return 0;
    return this.standingsByPlayer().get(id)?.matchPoints ?? 0;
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

  private mutateMatch(
    roundNumber: number,
    matchId: string,
    updater: (match: SwissMatch) => SwissMatch
  ): void {
    this.rounds.update(list =>
      list.map(r =>
        r.roundNumber === roundNumber
          ? { ...r, matches: r.matches.map(m => (m.id === matchId ? updater(m) : m)) }
          : r
      )
    );
  }

  private hasPlayerName(name: string): boolean {
    const lower = name.toLowerCase();
    return this.players().some(p => p.name.toLowerCase() === lower);
  }

  private allocatePlayerId(): string {
    const ids = new Set(this.players().map(p => p.id));
    while (ids.has(`p${this.nextPlayerSeq}`)) {
      this.nextPlayerSeq++;
    }
    return `p${this.nextPlayerSeq++}`;
  }

  private ensureTimerInterval(): void {
    if (this.timerInterval) return;
    this.timerInterval = setInterval(() => this.onTimerTick(), 1000);
  }

  private onTimerTick(): void {
    const hitZero = this.syncRemainingFromDeadline();
    if (hitZero) {
      this.stopTimerState();
      if (this.soundAlert()) {
        this.playChime();
      }
    }
  }

  private syncRemainingFromDeadline(): boolean {
    const dl = this.deadlineMs();
    if (!dl) return false;
    const rem = computeRemainingSeconds(this.remainingSeconds(), true, dl);
    this.remainingSeconds.set(rem);
    return rem === 0;
  }

  private stopTimerState(): void {
    this.timerRunning.set(false);
    this.deadlineMs.set(null);
    this.clearTimerInterval();
  }

  private clearTimerInterval(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  private playChime(): void {
    try {
      const win = this.doc.defaultView as (Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext }) | null;
      const Ctx = win?.AudioContext ?? win?.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
      setTimeout(() => ctx.close().catch(() => {}), 700);
    } catch {
      // Ignore audio errors when Web Audio is unavailable or blocked.
    }
  }

  private initBroadcastChannel(sessionId: string): void {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.channel = new BroadcastChannel(broadcastChannelForSession(sessionId));
      this.channel.onmessage = (event: MessageEvent) => {
        if ((event.data as { type?: string } | null)?.type === 'request-sync' && this.lastState) {
          this.channel?.postMessage(this.lastState);
        }
      };
    } catch {
      this.channel = null;
    }
  }

  private syncUrlSession(sessionId: string): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { session: sessionId },
      queryParamsHandling: 'merge',
      replaceUrl: true
    }).catch(() => {});
  }

  private persistState(sessionId: string, state: PersistedSwissState): void {
    writeSwissState(sessionId, state);
    try {
      this.channel?.postMessage(state);
    } catch {
      // Ignore BroadcastChannel post errors.
    }
  }

  private restoreState(sessionId: string): void {
    const parsed = readSwissState(sessionId);
    if (!parsed) return;

    if (typeof parsed.tournamentName === 'string') this.tournamentName.set(parsed.tournamentName);
    if (typeof parsed.totalRounds === 'number') this.totalRounds.set(parsed.totalRounds);
    if (typeof parsed.roundMinutes === 'number') this.roundMinutes.set(parsed.roundMinutes);
    if (typeof parsed.shuffleRound1 === 'boolean') this.shuffleRound1.set(parsed.shuffleRound1);
    if (typeof parsed.soundAlert === 'boolean') this.soundAlert.set(parsed.soundAlert);
    if (Array.isArray(parsed.players)) {
      this.players.set(parsed.players);
      this.nextPlayerSeq = parsed.players.length + 1;
    }
    if (Array.isArray(parsed.rounds)) this.rounds.set(parsed.rounds);
    if (parsed.phase === 'setup' || parsed.phase === 'active' || parsed.phase === 'summary') {
      this.phase.set(parsed.phase);
    }
    if (
      parsed.phase === 'active'
      || parsed.phase === 'summary'
      || (Array.isArray(parsed.players) && parsed.players.length > 0)
    ) {
      this.entryMode.set('guest');
    }
    if (parsed.activeTab === 'current' || parsed.activeTab === 'standings'
      || parsed.activeTab === 'history' || parsed.activeTab === 'roster') {
      this.activeTab.set(parsed.activeTab);
    }
    if (
      parsed.qrShare
      && typeof parsed.qrShare.dataUrl === 'string'
      && typeof parsed.qrShare.url === 'string'
      && typeof parsed.qrShare.roundNumber === 'number'
    ) {
      this.qrShare.set(parsed.qrShare);
    } else {
      this.qrShare.set(null);
    }
    if (typeof parsed.remainingSeconds === 'number') {
      this.remainingSeconds.set(parsed.remainingSeconds);
    }
    if (parsed.timerRunning && typeof parsed.deadlineMs === 'number') {
      const rem = computeRemainingSeconds(parsed.remainingSeconds, true, parsed.deadlineMs);
      this.remainingSeconds.set(rem);
      if (rem > 0) {
        this.deadlineMs.set(parsed.deadlineMs);
        this.timerRunning.set(true);
        this.ensureTimerInterval();
      }
    }
  }
}
