import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, of, tap, throwError } from 'rxjs';
import type { MatchOutcome, Player, SwissRoundData } from './swiss-engine';
import type { ActiveTab, TournamentPhase } from './swiss-round-storage';

export type CloudSyncState = 'idle' | 'saving' | 'saved' | 'error';
export type RegistrationStatus = 'pending' | 'approved' | 'rejected';

export interface TournamentSummaryDto {
  id: number;
  sessionCode: string;
  tournamentName: string;
  phase: TournamentPhase;
  totalRounds: number;
  currentRoundNumber: number;
  roundMinutes: number;
  playerCount: number;
  totalMatches: number;
  completedMatches: number;
  championName: string | null;
  allowSelfReport: boolean;
  allowSelfRegister: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TournamentDetailDto {
  id: number;
  sessionCode: string;
  tournamentName: string;
  phase: TournamentPhase;
  totalRounds: number;
  currentRoundNumber: number;
  roundMinutes: number;
  shuffleRound1: boolean;
  activeTab: ActiveTab;
  remainingSeconds: number;
  timerRunning: boolean;
  deadlineMs: number | null;
  soundAlert: boolean;
  championName: string | null;
  allowSelfReport: boolean;
  allowSelfRegister: boolean;
  paymentQrImage: string | null;
  players: Player[];
  rounds: SwissRoundData[];
  createdAt: string;
  updatedAt: string;
}

export interface SaveTournamentPayload {
  tournamentName: string;
  phase: TournamentPhase;
  totalRounds: number;
  roundMinutes: number;
  shuffleRound1: boolean;
  activeTab: ActiveTab;
  remainingSeconds: number;
  timerRunning: boolean;
  deadlineMs: number | null;
  soundAlert: boolean;
  championName: string | null;
  allowSelfReport: boolean;
  allowSelfRegister: boolean;
  paymentQrImage: string | null;
  players: Player[];
  rounds: SwissRoundData[];
}

export interface RegistrationDto {
  id: number;
  playerName: string;
  playerNote: string | null;
  paymentSlipImage: string | null;
  status: RegistrationStatus;
  createdAt: string;
  reviewedAt: string | null;
}

export interface ReviewRegistrationResult {
  registration: RegistrationDto;
  tournament: TournamentDetailDto;
}

export interface ApproveAllRegistrationsResult {
  approvedCount: number;
  registrations: RegistrationDto[];
  tournament: TournamentDetailDto;
}

export interface PublicRegistrationInfoDto {
  sessionCode: string;
  tournamentName: string;
  phase: TournamentPhase;
  allowSelfRegister: boolean;
  hasPaymentQr: boolean;
  paymentQrImage: string | null;
  currentPlayerCount: number;
}

export interface PublicSubmitRegistrationPayload {
  playerName: string;
  playerNote: string | null;
  paymentSlipImage: string | null;
}

export interface PublicBoardDto {
  sessionCode: string;
  tournamentName: string;
  phase: TournamentPhase;
  totalRounds: number;
  currentRoundNumber: number;
  roundMinutes: number;
  remainingSeconds: number;
  timerRunning: boolean;
  deadlineMs: number | null;
  allowSelfReport: boolean;
  players: Player[];
  rounds: SwissRoundData[];
  updatedAt: string;
}

export interface PublicMatchReportPayload {
  score1: number;
  score2: number;
  outcome: Exclude<MatchOutcome, 'pending' | 'bye'>;
}

@Injectable({ providedIn: 'root' })
export class SwissTournamentApiService {
  private readonly http = inject(HttpClient, { optional: true });

  readonly summaries = signal<TournamentSummaryDto[]>([]);
  readonly loadingList = signal(false);
  readonly loadingDetail = signal(false);
  readonly syncState = signal<CloudSyncState>('idle');
  readonly lastError = signal<string | null>(null);

  get hasHttp(): boolean {
    return this.http !== null;
  }

  refreshList(): Observable<TournamentSummaryDto[]> {
    if (!this.http) {
      this.summaries.set([]);
      return of([]);
    }
    this.loadingList.set(true);
    this.lastError.set(null);
    return this.http.get<TournamentSummaryDto[]>('/api/swiss/tournaments', { withCredentials: true }).pipe(
      tap(list => {
        this.summaries.set(Array.isArray(list) ? list : []);
      }),
      catchError(err => {
        this.lastError.set(err?.message ?? 'LOAD_HISTORY_FAILED');
        return of([]);
      }),
      finalize(() => {
        this.loadingList.set(false);
      })
    );
  }

  getById(id: number): Observable<TournamentDetailDto> {
    if (!this.http) {
      return throwError(() => new Error('HTTP_CLIENT_UNAVAILABLE'));
    }
    this.loadingDetail.set(true);
    this.lastError.set(null);
    return this.http.get<TournamentDetailDto>(`/api/swiss/tournaments/${id}`, { withCredentials: true }).pipe(
      tap(detail => this.upsertSummaryFromDetail(detail)),
      finalize(() => {
        this.loadingDetail.set(false);
      })
    );
  }

  getBySession(sessionCode: string): Observable<TournamentDetailDto> {
    if (!this.http) {
      return throwError(() => new Error('HTTP_CLIENT_UNAVAILABLE'));
    }
    this.loadingDetail.set(true);
    this.lastError.set(null);
    return this.http.get<TournamentDetailDto>(
      `/api/swiss/tournaments/session/${encodeURIComponent(sessionCode)}`,
      { withCredentials: true }
    ).pipe(
      tap(detail => this.upsertSummaryFromDetail(detail)),
      finalize(() => {
        this.loadingDetail.set(false);
      })
    );
  }

  saveBySession(sessionCode: string, payload: SaveTournamentPayload): Observable<TournamentDetailDto> {
    if (!this.http) {
      return throwError(() => new Error('HTTP_CLIENT_UNAVAILABLE'));
    }
    this.syncState.set('saving');
    this.lastError.set(null);
    return this.http.put<TournamentDetailDto>(
      `/api/swiss/tournaments/session/${encodeURIComponent(sessionCode)}`,
      payload,
      { withCredentials: true }
    ).pipe(
      tap(detail => {
        this.syncState.set('saved');
        this.upsertSummaryFromDetail(detail);
      }),
      catchError(err => {
        this.syncState.set('error');
        this.lastError.set(err?.message ?? 'SAVE_TOURNAMENT_FAILED');
        return throwError(() => err);
      })
    );
  }

  deleteTournament(id: number): Observable<void> {
    if (!this.http) {
      return throwError(() => new Error('HTTP_CLIENT_UNAVAILABLE'));
    }
    return this.http.delete<void>(`/api/swiss/tournaments/${id}`, { withCredentials: true }).pipe(
      tap(() => {
        this.summaries.update(list => list.filter(item => item.id !== id));
      })
    );
  }

  listRegistrations(sessionCode: string): Observable<RegistrationDto[]> {
    if (!this.http) {
      return of([]);
    }
    return this.http.get<RegistrationDto[]>(
      `/api/swiss/tournaments/session/${encodeURIComponent(sessionCode)}/registrations`,
      { withCredentials: true }
    );
  }

  reviewRegistration(
    sessionCode: string,
    registrationId: number,
    action: 'approve' | 'reject'
  ): Observable<ReviewRegistrationResult> {
    if (!this.http) {
      return throwError(() => new Error('HTTP_CLIENT_UNAVAILABLE'));
    }
    return this.http.post<ReviewRegistrationResult>(
      `/api/swiss/tournaments/session/${encodeURIComponent(sessionCode)}/registrations/${registrationId}/review`,
      { action },
      { withCredentials: true }
    ).pipe(
      tap(res => this.upsertSummaryFromDetail(res.tournament))
    );
  }

  approveAllRegistrations(sessionCode: string): Observable<ApproveAllRegistrationsResult> {
    if (!this.http) {
      return throwError(() => new Error('HTTP_CLIENT_UNAVAILABLE'));
    }
    return this.http.post<ApproveAllRegistrationsResult>(
      `/api/swiss/tournaments/session/${encodeURIComponent(sessionCode)}/registrations/approve-all`,
      {},
      { withCredentials: true }
    ).pipe(
      tap(res => this.upsertSummaryFromDetail(res.tournament))
    );
  }

  getPublicRegistrationInfo(sessionCode: string): Observable<PublicRegistrationInfoDto> {
    if (!this.http) {
      return throwError(() => new Error('HTTP_CLIENT_UNAVAILABLE'));
    }
    return this.http.get<PublicRegistrationInfoDto>(
      `/api/swiss/public/tournaments/${encodeURIComponent(sessionCode)}/registration-info`
    );
  }

  submitPublicRegistration(
    sessionCode: string,
    payload: PublicSubmitRegistrationPayload
  ): Observable<RegistrationDto> {
    if (!this.http) {
      return throwError(() => new Error('HTTP_CLIENT_UNAVAILABLE'));
    }
    return this.http.post<RegistrationDto>(
      `/api/swiss/public/tournaments/${encodeURIComponent(sessionCode)}/registrations`,
      payload
    );
  }

  getPublicBoard(sessionCode: string): Observable<PublicBoardDto> {
    if (!this.http) {
      return throwError(() => new Error('HTTP_CLIENT_UNAVAILABLE'));
    }
    return this.http.get<PublicBoardDto>(
      `/api/swiss/public/tournaments/${encodeURIComponent(sessionCode)}/board`
    );
  }

  submitPublicMatchReport(
    sessionCode: string,
    roundNumber: number,
    matchId: string,
    payload: PublicMatchReportPayload
  ): Observable<PublicBoardDto> {
    if (!this.http) {
      return throwError(() => new Error('HTTP_CLIENT_UNAVAILABLE'));
    }
    return this.http.post<PublicBoardDto>(
      `/api/swiss/public/tournaments/${encodeURIComponent(sessionCode)}/rounds/${roundNumber}/matches/${encodeURIComponent(matchId)}/report`,
      payload
    );
  }

  clearLocalCache(): void {
    this.summaries.set([]);
    this.loadingList.set(false);
    this.loadingDetail.set(false);
    this.syncState.set('idle');
    this.lastError.set(null);
  }

  hasSessionInSummaries(sessionCode: string): boolean {
    return this.summaries().some(item => item.sessionCode === sessionCode);
  }

  private upsertSummaryFromDetail(detail: TournamentDetailDto): void {
    const summary = this.toSummary(detail);
    this.summaries.update(list => {
      const remaining = list.filter(
        item => item.id !== summary.id && item.sessionCode !== summary.sessionCode
      );
      return [summary, ...remaining];
    });
  }

  private toSummary(detail: TournamentDetailDto): TournamentSummaryDto {
    let totalMatches = 0;
    let completedMatches = 0;
    for (const round of detail.rounds) {
      for (const match of round.matches) {
        totalMatches++;
        if (match.outcome !== 'pending') {
          completedMatches++;
        }
      }
    }
    return {
      id: detail.id,
      sessionCode: detail.sessionCode,
      tournamentName: detail.tournamentName,
      phase: detail.phase,
      totalRounds: detail.totalRounds,
      currentRoundNumber: detail.currentRoundNumber,
      roundMinutes: detail.roundMinutes,
      playerCount: detail.players.length,
      totalMatches,
      completedMatches,
      championName: detail.championName,
      allowSelfReport: detail.allowSelfReport,
      allowSelfRegister: detail.allowSelfRegister,
      createdAt: detail.createdAt,
      updatedAt: detail.updatedAt
    };
  }
}
