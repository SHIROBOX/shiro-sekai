import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { Player, SwissRoundData, computeStandings } from './swiss-engine';
import { registerSwissRoundTranslations } from './swiss-round.i18n';
import {
  PersistedSwissState,
  QrShareInfo,
  TournamentPhase,
  broadcastChannelForSession,
  computeRemainingSeconds,
  formatClockSeconds,
  isValidSessionId,
  readLatestSessionId,
  readSwissState,
  storageKeyForSession
} from './swiss-round-storage';

@Component({
  selector: 'app-swiss-round-timer',
  imports: [TranslatePipe],
  templateUrl: './swiss-round-timer.html',
  styleUrl: './swiss-round-timer.scss',
})
export class SwissRoundTimerPage {
  private readonly i18n = inject(I18nService);
  private readonly doc = inject(DOCUMENT);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly sessionId = signal('');
  protected readonly hasData = signal(false);
  protected readonly phase = signal<TournamentPhase>('setup');
  protected readonly tournamentName = signal('SHIRO SEKAI Swiss Cup');
  protected readonly totalRounds = signal(3);
  protected readonly roundMinutes = signal(45);
  protected readonly players = signal<Player[]>([]);
  protected readonly rounds = signal<SwissRoundData[]>([]);
  protected readonly remainingSeconds = signal(45 * 60);
  protected readonly timerRunning = signal(false);
  protected readonly deadlineMs = signal<number | null>(null);
  protected readonly isFullscreen = signal(false);
  protected readonly qrShare = signal<QrShareInfo | null>(null);

  private channel: BroadcastChannel | null = null;
  private tickInterval: ReturnType<typeof setInterval> | null = null;

  protected readonly currentRound = computed<SwissRoundData | null>(() => {
    const list = this.rounds();
    return list.length ? list[list.length - 1] : null;
  });

  protected readonly formattedClock = computed(() =>
    formatClockSeconds(this.remainingSeconds())
  );

  protected readonly championName = computed(() => {
    if (this.phase() !== 'summary') return null;
    return computeStandings(this.players(), this.rounds())[0]?.player.name ?? null;
  });

  protected readonly statusKey = computed(() => {
    if (this.phase() === 'summary') return 'tools.swissRound.timerSummaryStatus';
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

  constructor() {
    registerSwissRoundTranslations(this.i18n);
    const param = this.route.snapshot.queryParamMap.get('session');
    const resolvedId = isValidSessionId(param) ? param.trim() : (readLatestSessionId() ?? 'default');
    this.sessionId.set(resolvedId);

    this.applyState(readSwissState(resolvedId));
    this.setupSyncListeners(resolvedId);
  }

  toggleFullscreen(): void {
    const win = this.doc.defaultView;
    const root = this.doc.documentElement;
    try {
      if (this.doc.fullscreenElement) {
        this.doc.exitFullscreen?.();
      } else if (root.requestFullscreen) {
        root.requestFullscreen();
      } else if (win) {
        this.isFullscreen.update(v => !v);
      }
    } catch {
      // Ignore fullscreen rejections if not supported in embedded contexts.
    }
  }

  private setupSyncListeners(sessionId: string): void {
    const win = this.doc.defaultView;
    const expectedKey = storageKeyForSession(sessionId);

    const onStorage = (event: StorageEvent) => {
      if (event.key === expectedKey) {
        this.applyState(readSwissState(sessionId));
      }
    };
    const onFullscreenChange = () => {
      this.isFullscreen.set(!!this.doc.fullscreenElement);
    };

    win?.addEventListener('storage', onStorage);
    this.doc.addEventListener('fullscreenchange', onFullscreenChange);

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(broadcastChannelForSession(sessionId));
        this.channel.onmessage = (event: MessageEvent) => {
          const payload = event.data as PersistedSwissState | { type?: string } | null;
          if (payload && 'phase' in payload) {
            this.applyState(payload);
          }
        };
        this.channel.postMessage({ type: 'request-sync', sessionId });
      } catch {
        this.channel = null;
      }
    }

    this.destroyRef.onDestroy(() => {
      win?.removeEventListener('storage', onStorage);
      this.doc.removeEventListener('fullscreenchange', onFullscreenChange);
      this.channel?.close();
      this.stopTick();
    });
  }

  private applyState(state: PersistedSwissState | null): void {
    if (!state) return;
    this.hasData.set(true);
    if (state.phase === 'setup' || state.phase === 'active' || state.phase === 'summary') {
      this.phase.set(state.phase);
    }
    if (typeof state.tournamentName === 'string') this.tournamentName.set(state.tournamentName);
    if (typeof state.totalRounds === 'number') this.totalRounds.set(state.totalRounds);
    if (typeof state.roundMinutes === 'number') this.roundMinutes.set(state.roundMinutes);
    if (Array.isArray(state.players)) this.players.set(state.players);
    if (Array.isArray(state.rounds)) this.rounds.set(state.rounds);
    if (
      state.qrShare
      && typeof state.qrShare.dataUrl === 'string'
      && typeof state.qrShare.url === 'string'
      && typeof state.qrShare.roundNumber === 'number'
    ) {
      this.qrShare.set(state.qrShare);
    } else {
      this.qrShare.set(null);
    }

    const running = Boolean(state.timerRunning);
    const dl = typeof state.deadlineMs === 'number' ? state.deadlineMs : null;
    const rem = computeRemainingSeconds(
      typeof state.remainingSeconds === 'number' ? state.remainingSeconds : state.roundMinutes * 60,
      running,
      dl
    );

    this.deadlineMs.set(dl);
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
      if (rem === 0) {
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
}
