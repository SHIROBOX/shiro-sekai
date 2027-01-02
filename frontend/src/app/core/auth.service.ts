import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { EMPTY, Observable, tap } from 'rxjs';

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export interface AuthStatusResponse {
  authenticated: boolean;
  user: AuthUser | null;
}

export interface RegisterRequestPayload {
  username: string;
  password: string;
  confirmPassword: string;
  email: string;
  displayName: string;
}

export interface LoginRequestPayload {
  identifier: string;
  password: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient, { optional: true });

  readonly hasHttp = !!this.http;
  readonly authStatus = signal<AuthStatusResponse | null>(null);
  readonly authenticated = computed(() => !!this.authStatus()?.authenticated);
  readonly currentUser = computed(() => this.authStatus()?.user ?? null);

  refreshMe(): Observable<AuthStatusResponse> {
    if (!this.http) return EMPTY;
    return this.http.get<AuthStatusResponse>('/api/auth/me').pipe(
      tap(status => this.authStatus.set(status))
    );
  }

  register(payload: RegisterRequestPayload): Observable<AuthUser> {
    if (!this.http) {
      throw new Error('HttpClient is unavailable');
    }
    return this.http.post<AuthUser>('/api/auth/register', payload);
  }

  login(payload: LoginRequestPayload): Observable<AuthStatusResponse> {
    if (!this.http) {
      throw new Error('HttpClient is unavailable');
    }
    return this.http.post<AuthStatusResponse>('/api/auth/login', payload).pipe(
      tap(status => this.authStatus.set(status))
    );
  }

  logout(): Observable<AuthStatusResponse> {
    if (!this.http) {
      throw new Error('HttpClient is unavailable');
    }
    return this.http.post<AuthStatusResponse>('/api/auth/logout', {}).pipe(
      tap(status => this.authStatus.set(status))
    );
  }
}
