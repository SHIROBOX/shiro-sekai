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
import { copyTextToClipboard, downloadImageDataUrl, readAndPrepareImageFile } from './swiss-image-util';
import { registerSwissRoundTranslations } from './swiss-round.i18n';
import { SwissRoundHistoryPanel } from './swiss-round-history';
import { SwissRoundRegistrationsPanel } from './swiss-round-registrations';
import { PlayerUpdatePayload, SwissRoundRosterPanel } from './swiss-round-roster';
import {
  RegistrationDto,
  SaveTournamentPayload,
  SwissTournamentApiService,
  TournamentDetailDto
} from './swiss-tournament-api.service';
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
  imports: [
    FormsModule,
    RouterLink,
    TranslatePipe,
    LanguageSelector,
    SwissRoundHistoryPanel,
    SwissRoundRegistrationsPanel,
    SwissRoundRosterPanel
  ],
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
  protected readonly tournamentApi = inject(SwissTournamentApiService);

  protected readonly sessionId = signal('');
  protected readonly entryMode = signal<SwissEntryMode>('choose');
  protected readonly showHistoryPanel = signal(false);
  protected readonly selectedHistoryDetail = signal<TournamentDetailDto | null>(null);
  protected readonly phase = signal<TournamentPhase>('setup');
  protected readonly setupStep = signal<1 | 2>(1);
  protected readonly activeTab = signal<ActiveTab>('current');

  // Step 1: Configuration
  protected readonly tournamentName = signal('SHIRO SEKAI Swiss Cup');
  protected readonly totalRounds = signal(3);
  protected readonly roundMinutes = signal(45);
  protected readonly shuffleRound1 = signal(true);
  protected readonly showAdvancedSetup = signal(false);
  protected readonly allowSelfReport = signal(false);
  protected readonly allowSelfRegister = signal(false);
  protected readonly paymentQrImage = signal<string | null>(null);
  protected readonly paymentQrError = signal<string | null>(null);
  protected readonly registrationQrDataUrl = signal<string | null>(null);
  protected readonly registrationQrUrl = signal<string | null>(null);
  protected readonly copiedQrKind = signal<'register' | 'board' | null>(null);

  // Step 2: Player Registration
  protected readonly players = signal<Player[]>([]);
  protected readonly newPlayerName = signal('');
  protected readonly newPlayerNote = signal('');
  protected readonly bulkInput = signal('');
  protected readonly setupError = signal<string | null>(null);
  protected readonly registrations = signal<RegistrationDto[]>([]);
  protected readonly loadingRegistrations = signal(false);
  protected readonly reviewingRegistration = signal(false);
  protected readonly registrationsError = signal<string | null>(null);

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
    if (this.authService.authenticated() && this.tournamentApi.hasHttp) {
      return { session: sid };
    }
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
  private selfReportPollInterval: ReturnType<typeof setInterval> | null = null;
  private cloudSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private copiedQrTimer: ReturnType<typeof setTimeout> | null = null;
  private channel: BroadcastChannel | null = null;
  private lastState: PersistedSwissState | null = null;
  private lastSyncedFingerprint: string | null = null;
  private lastSyncedSession: string | null = null;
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
    const urlHasValidSession = isValidSessionId(paramId);
    const resolvedId = urlHasValidSession ? paramId!.trim() : generateSessionId();
    const hasLocalState = urlHasValidSession && readSwissState(resolvedId) !== null;
    this.sessionId.set(resolvedId);
    if (!urlHasValidSession) {
      this.syncUrlSession(resolvedId);
    }

    this.restoreState(resolvedId);
    if (modeParam === 'guest' || modeParam === 'organizer') {
      this.entryMode.set(modeParam);
    }
    this.authService.refreshMe().subscribe({
      next: status => {
        if (this.entryMode() === 'organizer') {
          if (!status.authenticated) {
            this.entryMode.set('choose');
            this.goToOrganizerLogin();
          } else {
            this.initializeOrganizerData(urlHasValidSession ? resolvedId : null, hasLocalState);
          }
        }
      },
      error: () => {}
    });
    this.initBroadcastChannel(resolvedId);

    effect(() => {
      const mode = this.entryMode();
      const sid = this.sessionId();
      const snapshot = this.captureStateSnapshot(sid);
      this.lastState = snapshot;
      if (mode !== 'choose') {
        this.persistState(sid, snapshot);
        if (mode === 'organizer' && this.authService.authenticated() && this.tournamentApi.hasHttp) {
          this.maybeScheduleCloudSync(sid, snapshot);
        }
      }
    });

    this.destroyRef.onDestroy(() => {
      this.clearTimerInterval();
      this.clearSelfReportPollInterval();
      this.clearCloudSyncTimer();
      if (this.copiedQrTimer) {
        clearTimeout(this.copiedQrTimer);
        this.copiedQrTimer = null;
      }
      this.channel?.close();
    });
  }

  enterGuestMode(): void {
    this.entryMode.set('guest');
  }

  returnToEntryChoice(): void {
    this.showHistoryPanel.set(false);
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
        this.clearCloudSyncTimer();
        this.lastSyncedFingerprint = null;
        this.lastSyncedSession = null;
        this.tournamentApi.clearLocalCache();
        this.selectedHistoryDetail.set(null);
        this.showHistoryPanel.set(false);
        this.startNewSession();
        this.entryMode.set('choose');
        this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { mode: null, session: this.sessionId() },
          queryParamsHandling: 'merge',
          replaceUrl: true
        }).catch(() => {});
      },
      error: () => {}
    });
  }

  toggleHistoryPanel(): void {
    const next = !this.showHistoryPanel();
    this.showHistoryPanel.set(next);
    if (next && this.tournamentApi.hasHttp && this.tournamentApi.summaries().length === 0) {
      this.tournamentApi.refreshList().subscribe();
    }
  }

  refreshTournamentHistory(): void {
    if (!this.tournamentApi.hasHttp) return;
    this.tournamentApi.refreshList().subscribe();
  }

  inspectSavedTournament(id: number): void {
    if (!this.tournamentApi.hasHttp) return;
    this.tournamentApi.getById(id).subscribe({
      next: detail => this.selectedHistoryDetail.set(detail),
      error: () => {}
    });
  }

  closeInspectedTournament(): void {
    this.selectedHistoryDetail.set(null);
  }

  resumeSavedTournament(id: number): void {
    const inspected = this.selectedHistoryDetail();
    if (inspected && inspected.id === id) {
      this.applyCloudTournamentDetail(inspected, true);
      return;
    }
    if (!this.tournamentApi.hasHttp) return;
    this.tournamentApi.getById(id).subscribe({
      next: detail => this.applyCloudTournamentDetail(detail, true),
      error: () => {}
    });
  }

  deleteSavedTournament(id: number): void {
    if (!this.tournamentApi.hasHttp) return;
    const target = this.tournamentApi.summaries().find(item => item.id === id);
    this.tournamentApi.deleteTournament(id).subscribe({
      next: () => {
        if (this.selectedHistoryDetail()?.id === id) {
          this.selectedHistoryDetail.set(null);
        }
        if (target && target.sessionCode === this.sessionId()) {
          this.startNewOrganizerTournament(false);
        }
      },
      error: () => {}
    });
  }

  startNewOrganizerTournament(hideHistory = true): void {
    this.clearCloudSyncTimer();
    this.lastSyncedFingerprint = null;
    this.lastSyncedSession = null;
    this.tournamentApi.syncState.set('idle');
    this.selectedHistoryDetail.set(null);
    if (hideHistory) {
      this.showHistoryPanel.set(false);
    }
    this.entryMode.set('organizer');
    this.startNewSession();
  }

  private openOrganizerWorkspace(): void {
    this.entryMode.set('organizer');
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { mode: 'organizer' },
      queryParamsHandling: 'merge',
      replaceUrl: true
    }).catch(() => {});

    this.initializeOrganizerData(null, true);
  }

  private initializeOrganizerData(urlSessionCode: string | null, hasLocalState: boolean): void {
    if (!this.tournamentApi.hasHttp) return;
    this.tournamentApi.refreshList().subscribe();
    if (urlSessionCode && !hasLocalState) {
      this.tournamentApi.getBySession(urlSessionCode).subscribe({
        next: detail => this.applyCloudTournamentDetail(detail, false),
        error: () => {}
      });
    } else if (this.allowSelfRegister() && this.phase() === 'setup') {
      void this.refreshRegistrationQrCode();
      this.loadOnlineRegistrations();
    }
    if (this.phase() === 'active' && this.allowSelfReport()) {
      this.ensureSelfReportPoll();
    }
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

  goToSetupStep(step: 1 | 2): void {
    if (this.phase() !== 'setup') return;
    this.setupStep.set(step);
    if (step === 2 && this.authService.authenticated() && (this.allowSelfRegister() || this.registrations().length > 0)) {
      void this.refreshRegistrationQrCode();
      this.loadOnlineRegistrations();
    }
  }

  toggleAllowSelfReport(enabled: boolean): void {
    if (!this.authService.authenticated()) return;
    this.allowSelfReport.set(enabled);
    if (this.entryMode() !== 'organizer') {
      this.entryMode.set('organizer');
    }
    this.syncCloudIfOrganizerImmediate();
    if (enabled && this.phase() === 'active') {
      this.ensureSelfReportPoll();
    } else {
      this.clearSelfReportPollInterval();
    }
  }

  toggleAllowSelfRegister(enabled: boolean): void {
    if (!this.authService.authenticated()) return;
    this.allowSelfRegister.set(enabled);
    if (this.entryMode() !== 'organizer') {
      this.entryMode.set('organizer');
    }
    this.syncCloudIfOrganizerImmediate();
    if (enabled) {
      void this.refreshRegistrationQrCode();
      this.loadOnlineRegistrations();
    } else {
      this.registrationQrDataUrl.set(null);
      this.registrationQrUrl.set(null);
    }
  }

  async onPaymentQrFileSelected(event: Event): Promise<void> {
    if (!this.authService.authenticated()) return;
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (input) input.value = '';
    if (!file) return;

    this.paymentQrError.set(null);
    try {
      const dataUrl = await readAndPrepareImageFile(file, 900);
      this.paymentQrImage.set(dataUrl);
      if (this.entryMode() !== 'organizer') {
        this.entryMode.set('organizer');
      }
      this.syncCloudIfOrganizerImmediate();
    } catch (err) {
      const code = (err as Error)?.message;
      this.paymentQrError.set(
        this.i18n.t(
          code === 'IMAGE_TOO_LARGE'
            ? 'tools.swissRound.advanced.errImageTooLarge'
            : 'tools.swissRound.advanced.errInvalidImage'
        )
      );
    }
  }

  clearPaymentQrImage(): void {
    this.paymentQrImage.set(null);
    this.paymentQrError.set(null);
    this.syncCloudIfOrganizerImmediate();
  }

  async refreshRegistrationQrCode(): Promise<void> {
    const sid = this.sessionId();
    if (!sid) return;
    const origin = this.doc.location?.origin && this.doc.location.origin !== 'null'
      ? this.doc.location.origin
      : 'http://localhost';
    const tree = this.router.createUrlTree(['/tools/swiss-round/register'], { queryParams: { session: sid } });
    const fullUrl = new URL(this.router.serializeUrl(tree), origin).toString();
    this.registrationQrUrl.set(fullUrl);
    try {
      const dataUrl = await QRCode.toDataURL(fullUrl, {
        width: 240,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#1E2229', light: '#FFFFFF' }
      });
      this.registrationQrDataUrl.set(dataUrl);
    } catch {
      this.registrationQrDataUrl.set(null);
    }
  }

  loadOnlineRegistrations(): void {
    if (!this.authService.authenticated() || !this.tournamentApi.hasHttp) return;
    const sid = this.sessionId();
    if (!sid) return;
    this.loadingRegistrations.set(true);
    this.registrationsError.set(null);
    this.tournamentApi.listRegistrations(sid).subscribe({
      next: list => {
        this.registrations.set(Array.isArray(list) ? list : []);
        this.loadingRegistrations.set(false);
      },
      error: (err: { status?: number }) => {
        this.loadingRegistrations.set(false);
        if (err?.status !== 404) {
          this.registrationsError.set(this.i18n.t('tools.swissRound.sync.error'));
        }
      }
    });
  }

  approveOnlineRegistration(regId: number): void {
    this.reviewOnlineRegistration(regId, 'approve');
  }

  rejectOnlineRegistration(regId: number): void {
    this.reviewOnlineRegistration(regId, 'reject');
  }

  private reviewOnlineRegistration(regId: number, action: 'approve' | 'reject'): void {
    if (!this.authService.authenticated() || !this.tournamentApi.hasHttp || this.reviewingRegistration()) return;
    const sid = this.sessionId();
    this.reviewingRegistration.set(true);
    this.registrationsError.set(null);
    this.tournamentApi.reviewRegistration(sid, regId, action).subscribe({
      next: res => {
        this.reviewingRegistration.set(false);
        this.registrations.update(list =>
          list.map(item => (item.id === res.registration.id ? res.registration : item))
        );
        if (action === 'approve') {
          this.syncApprovedRoster(res.tournament);
        }
      },
      error: () => {
        this.reviewingRegistration.set(false);
        this.registrationsError.set(this.i18n.t('tools.swissRound.sync.error'));
      }
    });
  }

  approveAllOnlineRegistrations(): void {
    if (!this.authService.authenticated() || !this.tournamentApi.hasHttp || this.reviewingRegistration()) return;
    const sid = this.sessionId();
    this.reviewingRegistration.set(true);
    this.registrationsError.set(null);
    this.tournamentApi.approveAllRegistrations(sid).subscribe({
      next: res => {
        this.reviewingRegistration.set(false);
        this.registrations.set(res.registrations);
        this.syncApprovedRoster(res.tournament);
      },
      error: () => {
        this.reviewingRegistration.set(false);
        this.registrationsError.set(this.i18n.t('tools.swissRound.sync.error'));
      }
    });
  }

  syncLiveBoardResults(): void {
    if (this.entryMode() !== 'organizer' || !this.authService.authenticated() || !this.tournamentApi.hasHttp) return;
    const sid = this.sessionId();
    this.tournamentApi.getBySession(sid).subscribe({
      next: detail => {
        const snapshot = this.captureStateSnapshot(sid);
        const nextRounds = detail.rounds;
        if (JSON.stringify(snapshot.rounds) !== JSON.stringify(nextRounds)) {
          const updatedSnap: PersistedSwissState = { ...snapshot, rounds: nextRounds };
          this.lastSyncedSession = sid;
          this.lastSyncedFingerprint = this.buildSyncFingerprint(updatedSnap);
          this.rounds.set(nextRounds);
        }
      },
      error: () => {}
    });
  }

  private syncApprovedRoster(detail: TournamentDetailDto): void {
    const sid = detail.sessionCode;
    const cur = this.captureStateSnapshot(sid);
    const updated: PersistedSwissState = { ...cur, players: detail.players };
    this.lastSyncedSession = sid;
    this.lastSyncedFingerprint = this.buildSyncFingerprint(updated);
    this.players.set(detail.players);
    this.nextPlayerSeq = detail.players.length + 1;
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

  updatePlayerInfo(patch: PlayerUpdatePayload): void {
    if (this.phase() !== 'setup') return;
    const trimmedName = patch.name.trim();
    if (!trimmedName) {
      this.setupError.set(this.i18n.t('tools.swissRound.errEmptyPlayerName'));
      return;
    }
    const lower = trimmedName.toLowerCase();
    const duplicate = this.players().some(
      p => p.id !== patch.id && p.name.trim().toLowerCase() === lower
    );
    if (duplicate) {
      this.setupError.set(this.i18n.t('tools.swissRound.errDuplicatePlayer', { name: trimmedName }));
      return;
    }
    const trimmedNote = patch.note?.trim();
    this.players.update(list =>
      list.map(p =>
        p.id === patch.id
          ? { ...p, name: trimmedName, note: trimmedNote || undefined }
          : p
      )
    );
    this.setupError.set(null);
  }

  clearPlayers(): void {
    if (this.phase() !== 'setup') return;
    this.players.set([]);
    this.setupError.set(null);
  }

  toggleDropPlayer(player: Player): void {
    const willDrop = !player.dropped;
    this.players.update(list =>
      list.map(p => (p.id === player.id ? { ...p, dropped: willDrop } : p))
    );

    if (willDrop && this.phase() === 'active') {
      this.rounds.update(roundList => {
        if (roundList.length === 0) return roundList;
        const lastIdx = roundList.length - 1;
        const current = roundList[lastIdx];
        if (current.status === 'completed') return roundList;

        let changed = false;
        const nextMatches = current.matches.map(m => {
          if (m.outcome !== 'pending' || m.player2Id === null) return m;
          if (m.player1Id !== player.id && m.player2Id !== player.id) return m;

          changed = true;
          const remainingOpponentId = m.player1Id === player.id ? m.player2Id : m.player1Id;
          return {
            ...m,
            player1Id: remainingOpponentId,
            player2Id: null,
            score1: 0,
            score2: 0,
            outcome: 'bye' as const,
            isRematch: false
          };
        });

        if (!changed) return roundList;
        return roundList.map((r, idx) => (idx === lastIdx ? { ...r, matches: nextMatches } : r));
      });
    }

    this.syncCloudIfOrganizerImmediate();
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
    this.showHistoryPanel.set(false);
    this.syncCloudIfOrganizerImmediate();
    if (this.allowSelfReport()) {
      this.ensureSelfReportPoll();
    }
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
    this.syncCloudIfOrganizerImmediate();
  }

  pauseTimer(): void {
    this.syncRemainingFromDeadline();
    this.stopTimerState();
    this.syncCloudIfOrganizerImmediate();
  }

  resumeTimer(): void {
    if (this.remainingSeconds() <= 0) return;
    this.deadlineMs.set(Date.now() + this.remainingSeconds() * 1000);
    this.timerRunning.set(true);
    this.ensureTimerInterval();
    this.syncCloudIfOrganizerImmediate();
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
    this.syncCloudIfOrganizerImmediate();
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
    this.syncCloudIfOrganizerImmediate();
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
      this.clearSelfReportPollInterval();
      this.qrShare.set(null);
      this.rounds.set(completedRounds);
      this.phase.set('summary');
      this.syncCloudIfOrganizerImmediate();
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
    if (this.authService.authenticated() && this.tournamentApi.hasHttp && this.qrShare()) {
      this.qrShare.update(prev => (prev ? { ...prev, roundNumber: nextRoundNumber } : null));
    } else {
      this.qrShare.set(null);
    }
    this.remainingSeconds.set(mins * 60);
    this.activeTab.set('current');
    this.syncCloudIfOrganizerImmediate();
  }

  async generateRoundQrCode(): Promise<void> {
    const round = this.currentRound();
    if (!round) return;

    const sid = this.sessionId();
    const roundNum = round.roundNumber;
    const isCloudLinked = this.authService.authenticated() && this.tournamentApi.hasHttp;
    if (isCloudLinked && this.entryMode() !== 'organizer') {
      this.entryMode.set('organizer');
    }
    if (isCloudLinked) {
      this.syncCloudIfOrganizerImmediate();
    }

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

    let fullUrl: string;
    let dataUrl: string;
    if (isCloudLinked) {
      fullUrl = buildUrl({ session: sid });
      dataUrl = await QRCode.toDataURL(fullUrl, qrOpts);
    } else {
      const encoded = encodeSwissBoardSnapshot({
        tournamentName: this.tournamentName().trim() || 'SHIRO SEKAI Swiss Cup',
        roundNumber: roundNum,
        totalRounds: this.totalRounds(),
        players: this.players(),
        round,
        standings: this.standings()
      });
      fullUrl = buildUrl({ session: sid, round: roundNum, d: encoded });
      try {
        dataUrl = await QRCode.toDataURL(fullUrl, qrOpts);
      } catch {
        fullUrl = buildUrl({ session: sid, round: roundNum });
        dataUrl = await QRCode.toDataURL(fullUrl, qrOpts);
      }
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

  downloadQrImage(dataUrl: string | null, suffix: string): void {
    if (!dataUrl) return;
    const slug = (this.tournamentName().trim() || 'swiss-round')
      .toLowerCase()
      .replace(/[^a-z0-9ก-๙]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'swiss-round';
    downloadImageDataUrl(this.doc, dataUrl, `${slug}-${suffix}-qr.png`);
  }

  async copyQrUrl(url: string | null, kind: 'register' | 'board'): Promise<void> {
    if (!url) return;
    const ok = await copyTextToClipboard(url);
    if (!ok) return;
    this.copiedQrKind.set(kind);
    if (this.copiedQrTimer) clearTimeout(this.copiedQrTimer);
    this.copiedQrTimer = setTimeout(() => {
      this.copiedQrKind.set(null);
    }, 1800);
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
    this.setupStep.set(1);
    this.phase.set('setup');
  }

  saveAndEndTournament(): void {
    if (!this.authService.authenticated()) return;
    this.stopTimerState();

    const sid = this.sessionId();
    const snapshot = this.captureStateSnapshot(sid);
    const payload = this.buildSavePayloadFromSnapshot(snapshot);
    const fp = this.buildSyncFingerprint(snapshot);

    const finalizeAndShowHistory = (): void => {
      this.entryMode.set('organizer');
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { mode: 'organizer' },
        queryParamsHandling: 'merge',
        replaceUrl: true
      }).catch(() => {});
      this.startNewOrganizerTournament(false);
      this.showHistoryPanel.set(true);
    };

    if (!this.tournamentApi.hasHttp) {
      finalizeAndShowHistory();
      return;
    }

    this.clearCloudSyncTimer();
    this.lastSyncedSession = sid;
    this.lastSyncedFingerprint = fp;
    this.tournamentApi.saveBySession(sid, payload).subscribe({
      next: () => {
        finalizeAndShowHistory();
      },
      error: () => {
        if (this.lastSyncedSession === sid && this.lastSyncedFingerprint === fp) {
          this.lastSyncedFingerprint = null;
        }
      }
    });
  }

  endGuestTournament(): void {
    this.resetAll();
  }

  resetAll(): void {
    this.stopTimerState();
    this.resetFields();
  }

  private resetFields(): void {
    this.clearSelfReportPollInterval();
    this.tournamentName.set('SHIRO SEKAI Swiss Cup');
    this.totalRounds.set(3);
    this.roundMinutes.set(45);
    this.shuffleRound1.set(true);
    this.showAdvancedSetup.set(false);
    this.allowSelfReport.set(false);
    this.allowSelfRegister.set(false);
    this.paymentQrImage.set(null);
    this.paymentQrError.set(null);
    this.registrationQrDataUrl.set(null);
    this.registrationQrUrl.set(null);
    this.registrations.set([]);
    this.registrationsError.set(null);
    this.players.set([]);
    this.rounds.set([]);
    this.qrShare.set(null);
    this.remainingSeconds.set(45 * 60);
    this.setupError.set(null);
    this.activeTab.set('current');
    this.setupStep.set(1);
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
    if (typeof parsed.allowSelfReport === 'boolean') this.allowSelfReport.set(parsed.allowSelfReport);
    if (typeof parsed.allowSelfRegister === 'boolean') this.allowSelfRegister.set(parsed.allowSelfRegister);
    if (typeof parsed.paymentQrImage === 'string' || parsed.paymentQrImage === null) {
      this.paymentQrImage.set(parsed.paymentQrImage ?? null);
    }
    if (typeof parsed.soundAlert === 'boolean') this.soundAlert.set(parsed.soundAlert);
    if (Array.isArray(parsed.players)) {
      this.players.set(parsed.players);
      this.nextPlayerSeq = parsed.players.length + 1;
    }
    if (Array.isArray(parsed.rounds)) this.rounds.set(parsed.rounds);
    if (parsed.phase === 'setup' || parsed.phase === 'active' || parsed.phase === 'summary') {
      this.phase.set(parsed.phase);
    }
    this.setupStep.set(
      parsed.phase === 'setup' && Array.isArray(parsed.players) && parsed.players.length > 0 ? 2 : 1
    );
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

  private captureStateSnapshot(sid: string): PersistedSwissState {
    return {
      sessionId: sid,
      phase: this.phase(),
      tournamentName: this.tournamentName(),
      totalRounds: this.totalRounds(),
      roundMinutes: this.roundMinutes(),
      shuffleRound1: this.shuffleRound1(),
      allowSelfReport: this.allowSelfReport(),
      allowSelfRegister: this.allowSelfRegister(),
      paymentQrImage: this.paymentQrImage(),
      players: this.players(),
      rounds: this.rounds(),
      activeTab: this.activeTab(),
      remainingSeconds: this.remainingSeconds(),
      timerRunning: this.timerRunning(),
      deadlineMs: this.deadlineMs(),
      soundAlert: this.soundAlert(),
      qrShare: this.qrShare()
    };
  }

  private buildSyncFingerprint(state: PersistedSwissState): string {
    return JSON.stringify({
      phase: state.phase,
      tournamentName: state.tournamentName,
      totalRounds: state.totalRounds,
      roundMinutes: state.roundMinutes,
      shuffleRound1: state.shuffleRound1,
      allowSelfReport: Boolean(state.allowSelfReport),
      allowSelfRegister: Boolean(state.allowSelfRegister),
      paymentQrImage: state.paymentQrImage ?? null,
      activeTab: state.activeTab,
      remainingSeconds: state.timerRunning ? null : state.remainingSeconds,
      timerRunning: state.timerRunning,
      deadlineMs: state.deadlineMs,
      soundAlert: state.soundAlert,
      players: state.players,
      rounds: state.rounds
    });
  }

  private buildSavePayloadFromSnapshot(state: PersistedSwissState): SaveTournamentPayload {
    const championName = state.phase === 'summary'
      ? (computeStandings(state.players, state.rounds)[0]?.player.name ?? null)
      : null;
    return {
      tournamentName: (state.tournamentName || '').trim().slice(0, 150) || 'SHIRO SEKAI Swiss Cup',
      phase: state.phase,
      totalRounds: state.totalRounds,
      roundMinutes: state.roundMinutes,
      shuffleRound1: state.shuffleRound1,
      activeTab: state.activeTab,
      remainingSeconds: state.remainingSeconds,
      timerRunning: state.timerRunning,
      deadlineMs: state.deadlineMs,
      soundAlert: state.soundAlert,
      championName,
      allowSelfReport: Boolean(state.allowSelfReport),
      allowSelfRegister: Boolean(state.allowSelfRegister),
      paymentQrImage: state.paymentQrImage ?? null,
      players: state.players,
      rounds: state.rounds
    };
  }

  private maybeScheduleCloudSync(sid: string, snapshot: PersistedSwissState): void {
    const hasMeaningfulData = this.hasMeaningfulCloudState(sid, snapshot);
    if (!hasMeaningfulData) return;

    const fp = this.buildSyncFingerprint(snapshot);
    if (this.lastSyncedSession === sid && this.lastSyncedFingerprint === fp) {
      return;
    }

    this.clearCloudSyncTimer();
    this.cloudSyncTimer = setTimeout(() => {
      this.flushCloudSync(sid, snapshot, fp);
    }, 350);
  }

  private syncCloudIfOrganizerImmediate(): void {
    if (this.entryMode() !== 'organizer' || !this.authService.authenticated() || !this.tournamentApi.hasHttp) {
      return;
    }
    const sid = this.sessionId();
    const snapshot = this.captureStateSnapshot(sid);
    if (!this.hasMeaningfulCloudState(sid, snapshot)) return;

    const fp = this.buildSyncFingerprint(snapshot);
    if (this.lastSyncedSession === sid && this.lastSyncedFingerprint === fp) {
      return;
    }
    this.clearCloudSyncTimer();
    this.flushCloudSync(sid, snapshot, fp);
  }

  private hasMeaningfulCloudState(sid: string, snapshot: PersistedSwissState): boolean {
    return (
      snapshot.players.length > 0
      || snapshot.rounds.length > 0
      || snapshot.phase !== 'setup'
      || Boolean(snapshot.allowSelfReport)
      || Boolean(snapshot.allowSelfRegister)
      || Boolean(snapshot.paymentQrImage)
      || this.tournamentApi.hasSessionInSummaries(sid)
    );
  }

  private flushCloudSync(sid: string, snapshot: PersistedSwissState, fp: string): void {
    this.lastSyncedSession = sid;
    this.lastSyncedFingerprint = fp;
    this.tournamentApi.saveBySession(sid, this.buildSavePayloadFromSnapshot(snapshot)).subscribe({
      error: () => {
        if (this.lastSyncedSession === sid && this.lastSyncedFingerprint === fp) {
          this.lastSyncedFingerprint = null;
        }
      }
    });
  }

  private applyCloudTournamentDetail(detail: TournamentDetailDto, hideHistory: boolean): void {
    const rem = computeRemainingSeconds(detail.remainingSeconds, detail.timerRunning, detail.deadlineMs);
    const stillRunning = Boolean(detail.timerRunning && rem > 0 && detail.deadlineMs);
    const snapshot: PersistedSwissState = {
      sessionId: detail.sessionCode,
      phase: detail.phase,
      tournamentName: detail.tournamentName,
      totalRounds: detail.totalRounds,
      roundMinutes: detail.roundMinutes,
      shuffleRound1: detail.shuffleRound1,
      allowSelfReport: detail.allowSelfReport,
      allowSelfRegister: detail.allowSelfRegister,
      paymentQrImage: detail.paymentQrImage ?? null,
      players: detail.players,
      rounds: detail.rounds,
      activeTab: detail.activeTab,
      remainingSeconds: rem,
      timerRunning: stillRunning,
      deadlineMs: stillRunning ? detail.deadlineMs : null,
      soundAlert: detail.soundAlert,
      qrShare: null
    };

    this.clearCloudSyncTimer();
    this.clearSelfReportPollInterval();
    this.stopTimerState();
    this.channel?.close();
    this.channel = null;

    this.lastSyncedSession = detail.sessionCode;
    this.lastSyncedFingerprint = this.buildSyncFingerprint(snapshot);
    this.lastState = snapshot;

    this.sessionId.set(detail.sessionCode);
    this.tournamentName.set(detail.tournamentName);
    this.totalRounds.set(detail.totalRounds);
    this.roundMinutes.set(detail.roundMinutes);
    this.shuffleRound1.set(detail.shuffleRound1);
    this.allowSelfReport.set(Boolean(detail.allowSelfReport));
    this.allowSelfRegister.set(Boolean(detail.allowSelfRegister));
    this.paymentQrImage.set(detail.paymentQrImage ?? null);
    this.paymentQrError.set(null);
    this.soundAlert.set(detail.soundAlert);
    this.players.set(detail.players);
    this.nextPlayerSeq = detail.players.length + 1;
    this.rounds.set(detail.rounds);
    this.phase.set(detail.phase);
    this.setupStep.set(detail.phase === 'setup' && detail.players.length > 0 ? 2 : 1);
    this.activeTab.set(detail.activeTab);
    this.qrShare.set(null);
    this.setupError.set(null);
    this.remainingSeconds.set(rem);

    if (stillRunning && detail.deadlineMs) {
      this.deadlineMs.set(detail.deadlineMs);
      this.timerRunning.set(true);
      this.ensureTimerInterval();
    }

    this.entryMode.set('organizer');
    this.tournamentApi.syncState.set('saved');
    this.persistState(detail.sessionCode, snapshot);
    this.initBroadcastChannel(detail.sessionCode);
    if (detail.allowSelfRegister && detail.phase === 'setup') {
      void this.refreshRegistrationQrCode();
      this.loadOnlineRegistrations();
    } else {
      this.registrationQrDataUrl.set(null);
      this.registrationQrUrl.set(null);
      this.registrations.set([]);
    }
    if (detail.allowSelfReport && detail.phase === 'active') {
      this.ensureSelfReportPoll();
    }
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { session: detail.sessionCode, mode: 'organizer' },
      queryParamsHandling: 'merge',
      replaceUrl: true
    }).catch(() => {});

    if (hideHistory) {
      this.showHistoryPanel.set(false);
      this.selectedHistoryDetail.set(null);
    }
  }

  private ensureSelfReportPoll(): void {
    if (this.selfReportPollInterval || !this.tournamentApi.hasHttp) return;
    this.selfReportPollInterval = setInterval(() => this.syncLiveBoardResults(), 10000);
  }

  private clearSelfReportPollInterval(): void {
    if (this.selfReportPollInterval) {
      clearInterval(this.selfReportPollInterval);
      this.selfReportPollInterval = null;
    }
  }

  private clearCloudSyncTimer(): void {
    if (this.cloudSyncTimer) {
      clearTimeout(this.cloudSyncTimer);
      this.cloudSyncTimer = null;
    }
  }
}
