import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { LanguageSelector } from '../../shared/language-selector/language-selector';
import { PasswordToggle } from '../../shared/password-toggle/password-toggle';
import { registerLoginTranslations } from './login.i18n';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, TranslatePipe, LanguageSelector, PasswordToggle],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class LoginPage {
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly authService = inject(AuthService);

  protected readonly identifier = signal('');
  protected readonly password = signal('');
  protected readonly showPassword = signal(false);
  protected readonly submitting = signal(false);
  protected readonly loggingOut = signal(false);
  protected readonly statusKind = signal<'info' | 'success' | 'error' | null>(null);
  protected readonly statusKey = signal<string | null>(null);

  protected readonly redirectTarget = computed(() => {
    const raw = this.route.snapshot.queryParamMap.get('redirect')?.trim();
    if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;
    return raw;
  });

  protected readonly createUserQueryParams = computed(() => {
    const redir = this.redirectTarget();
    return redir ? { redirect: redir } : undefined;
  });

  constructor() {
    registerLoginTranslations(this.i18n);

    const registered = this.route.snapshot.queryParamMap.get('registered')?.trim();
    if (registered) {
      this.identifier.set(registered);
      this.statusKind.set('success');
      this.statusKey.set('login.registeredSuccess');
    }

    this.authService.refreshMe().subscribe({
      next: status => {
        if (status.authenticated && this.redirectTarget()) {
          this.navigateAfterLogin();
        }
      },
      error: () => {}
    });
  }

  onGoogleLoginClick(): void {
    this.statusKind.set('info');
    this.statusKey.set('login.googlePlaceholderNotice');
  }

  onFormSubmit(): void {
    if (this.submitting()) return;
    this.statusKind.set(null);
    this.statusKey.set(null);

    const identifier = this.identifier().trim();
    const password = this.password();

    if (!identifier) {
      this.statusKind.set('error');
      this.statusKey.set('login.errIdentifierRequired');
      return;
    }
    if (!password) {
      this.statusKind.set('error');
      this.statusKey.set('login.errPasswordRequired');
      return;
    }

    this.submitting.set(true);
    this.authService.login({ identifier, password }).subscribe({
      next: () => {
        this.submitting.set(false);
        this.password.set('');
        if (this.redirectTarget()) {
          this.navigateAfterLogin();
        } else {
          this.statusKind.set('success');
          this.statusKey.set('login.loginSuccess');
        }
      },
      error: (err: { status?: number; error?: { detail?: string } }) => {
        this.submitting.set(false);
        this.statusKind.set('error');
        if (err?.status === 401 || err?.error?.detail === 'INVALID_CREDENTIALS') {
          this.statusKey.set('login.errInvalidCredentials');
        } else {
          this.statusKey.set('login.errBackend');
        }
      }
    });
  }

  logout(): void {
    if (this.loggingOut()) return;
    this.loggingOut.set(true);
    this.authService.logout().subscribe({
      next: () => {
        this.loggingOut.set(false);
        this.statusKind.set(null);
        this.statusKey.set(null);
      },
      error: () => {
        this.loggingOut.set(false);
        this.statusKind.set('error');
        this.statusKey.set('login.errBackend');
      }
    });
  }

  private navigateAfterLogin(): void {
    const target = this.redirectTarget();
    if (target === '/tools/swiss-round') {
      this.router.navigate(['/tools/swiss-round'], { queryParams: { mode: 'organizer' } });
    } else if (target) {
      this.router.navigateByUrl(target);
    }
  }
}
