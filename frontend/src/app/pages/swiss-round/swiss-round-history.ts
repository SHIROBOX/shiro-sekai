import { Component, computed, inject, input, output, signal } from '@angular/core';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { computeStandings, type Player, type SwissMatch, type SwissRoundData } from './swiss-engine';
import type { TournamentDetailDto, TournamentSummaryDto } from './swiss-tournament-api.service';

@Component({
  selector: 'app-swiss-round-history',
  imports: [TranslatePipe],
  templateUrl: './swiss-round-history.html',
  styleUrl: './swiss-round-history.scss',
})
export class SwissRoundHistoryPanel {
  protected readonly i18n = inject(I18nService);

  readonly summaries = input.required<TournamentSummaryDto[]>();
  readonly activeSessionCode = input.required<string>();
  readonly loadingList = input<boolean>(false);
  readonly loadingDetail = input<boolean>(false);
  readonly selectedDetail = input<TournamentDetailDto | null>(null);
  readonly errorMessage = input<string | null>(null);

  readonly refreshRequested = output<void>();
  readonly inspectTournament = output<number>();
  readonly closeDetail = output<void>();
  readonly resumeTournament = output<number>();
  readonly deleteTournament = output<number>();
  readonly newTournamentRequested = output<void>();
  readonly collapsePanel = output<void>();

  protected readonly confirmDeleteId = signal<number | null>(null);

  protected readonly detailPlayerMap = computed(() => {
    const detail = this.selectedDetail();
    const map = new Map<string, Player>();
    if (!detail) return map;
    for (const player of detail.players) {
      map.set(player.id, player);
    }
    return map;
  });

  protected readonly detailStandings = computed(() => {
    const detail = this.selectedDetail();
    if (!detail || detail.players.length === 0) return [];
    return computeStandings(detail.players, detail.rounds);
  });

  protected readonly detailMatchCounts = computed(() => {
    const detail = this.selectedDetail();
    if (!detail) return { total: 0, completed: 0 };
    let total = 0;
    let completed = 0;
    for (const r of detail.rounds) {
      for (const m of r.matches) {
        total++;
        if (m.outcome !== 'pending') completed++;
      }
    }
    return { total, completed };
  });

  statusBadgeLabel(phase: string, currentRound: number, totalRounds: number): string {
    if (phase === 'summary') {
      return this.i18n.t('tools.swissRound.history.statusCompleted');
    }
    if (phase === 'active') {
      return this.i18n.t('tools.swissRound.history.statusActive', {
        current: currentRound > 0 ? currentRound : 1,
        total: totalRounds
      });
    }
    return this.i18n.t('tools.swissRound.history.statusSetup');
  }

  roundStatusLabel(status: SwissRoundData['status']): string {
    if (status === 'completed') return this.i18n.t('tools.swissRound.roundStatus.completed');
    if (status === 'running') return this.i18n.t('tools.swissRound.roundStatus.running');
    return this.i18n.t('tools.swissRound.roundStatus.paired');
  }

  playerName(id: string | null): string {
    if (!id) return 'BYE';
    return this.detailPlayerMap().get(id)?.name ?? id;
  }

  matchOutcomeText(match: SwissMatch): string {
    if (match.outcome === 'bye' || match.player2Id === null) {
      return this.i18n.t('tools.swissRound.byeLabel');
    }
    if (match.outcome === 'pending') {
      return this.i18n.t('tools.swissRound.resultPending');
    }
    const s1 = match.score1 ?? 0;
    const s2 = match.score2 ?? 0;
    if (match.outcome === 'p1_win') {
      return this.i18n.t('tools.swissRound.resultP1Win', {
        name: this.playerName(match.player1Id),
        s1,
        s2
      });
    }
    if (match.outcome === 'p2_win') {
      return this.i18n.t('tools.swissRound.resultP2Win', {
        name: this.playerName(match.player2Id),
        s1,
        s2
      });
    }
    return this.i18n.t('tools.swissRound.resultDraw', { s1, s2 });
  }

  formatTimestamp(iso: string): string {
    if (!iso) return '—';
    return this.i18n.formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });
  }

  formatPercent(ratio: number): string {
    return `${(ratio * 100).toFixed(1)}%`;
  }

  requestDelete(id: number): void {
    this.confirmDeleteId.set(id);
  }

  cancelDelete(): void {
    this.confirmDeleteId.set(null);
  }

  confirmDelete(id: number): void {
    this.confirmDeleteId.set(null);
    this.deleteTournament.emit(id);
  }
}
