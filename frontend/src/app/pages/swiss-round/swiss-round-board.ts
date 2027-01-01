import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { LanguageSelector } from '../../shared/language-selector/language-selector';
import {
  Player,
  PlayerStanding,
  SwissMatch,
  SwissRoundData,
  computeStandings
} from './swiss-engine';
import { registerSwissRoundTranslations } from './swiss-round.i18n';
import {
  PersistedSwissState,
  broadcastChannelForSession,
  decodeSwissBoardSnapshot,
  isValidSessionId,
  readLatestSessionId,
  readSwissState,
  storageKeyForSession
} from './swiss-round-storage';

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

  protected readonly tournamentName = signal('SHIRO SEKAI Swiss Cup');
  protected readonly totalRounds = signal(1);
  protected readonly players = signal<Player[]>([]);
  protected readonly rounds = signal<SwissRoundData[]>([]);
  protected readonly snapshotStandings = signal<PlayerStanding[] | null>(null);
  protected readonly selectedRoundNumber = signal<number | null>(null);
  protected readonly playerFilter = signal('');
  protected readonly hasData = signal(false);

  private channel: BroadcastChannel | null = null;

  protected readonly playerMap = computed(() => {
    const map = new Map<string, Player>();
    for (const p of this.players()) map.set(p.id, p);
    return map;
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
    if (snap && this.rounds().length <= 1) {
      return snap;
    }
    return computeStandings(this.players(), this.rounds());
  });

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

  constructor() {
    registerSwissRoundTranslations(this.i18n);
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
      }
    }

    if (sessionId) {
      this.setupSessionListeners(sessionId);
    }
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

  private applyLiveState(state: PersistedSwissState): void {
    this.hasData.set(true);
    this.snapshotStandings.set(null);
    if (typeof state.tournamentName === 'string') this.tournamentName.set(state.tournamentName);
    if (typeof state.totalRounds === 'number') this.totalRounds.set(state.totalRounds);
    if (Array.isArray(state.players)) this.players.set(state.players);
    if (Array.isArray(state.rounds)) this.rounds.set(state.rounds);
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
