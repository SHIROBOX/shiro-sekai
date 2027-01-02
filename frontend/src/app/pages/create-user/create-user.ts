import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { LanguageSelector } from '../../shared/language-selector/language-selector';
import { PasswordToggle } from '../../shared/password-toggle/password-toggle';
import { registerCreateUserTranslations } from './create-user.i18n';

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,60}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-create-user',
  imports: [FormsModule, RouterLink, TranslatePipe, LanguageSelector, PasswordToggle],
  templateUrl: './create-user.html',
  styleUrl: './create-user.scss',
})
export class CreateUserPage {
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  protected readonly username = signal('');
  protected readonly password = signal('');
  protected readonly confirmPassword = signal('');
  protected readonly email = signal('');
  protected readonly displayName = signal('');
  protected readonly showPassword = signal(false);
  protected readonly showConfirmPassword = signal(false);

  protected readonly submitting = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  protected readonly redirectTarget = computed(() => {
    const raw = this.route.snapshot.queryParamMap.get('redirect')?.trim();
    if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;
    return raw;
  });

  protected readonly loginQueryParams = computed(() => {
    const redir = this.redirectTarget();
    return redir ? { redirect: redir } : undefined;
  });

  constructor() {
    registerCreateUserTranslations(this.i18n);
    // Ensure XSRF-TOKEN cookie is present before submitting POST /api/auth/register
    this.authService.refreshMe().subscribe({ error: () => {} });
  }

  submit(): void {
    if (this.submitting()) return;
    this.errorKey.set(null);

    const username = this.username().trim();
    const password = this.password();
    const confirmPassword = this.confirmPassword();
    const email = this.email().trim();
    const displayName = this.displayName().trim();

    if (!username) {
      this.errorKey.set('createUser.errUsernameRequired');
      return;
    }
    if (!USERNAME_PATTERN.test(username)) {
      this.errorKey.set('createUser.errInvalidUsername');
      return;
    }
    if (!password) {
      this.errorKey.set('createUser.errPasswordRequired');
      return;
    }
    if (password.length < 6 || password.length > 100) {
      this.errorKey.set('createUser.errPasswordLength');
      return;
    }
    if (password !== confirmPassword) {
      this.errorKey.set('createUser.errPasswordMismatch');
      return;
    }
    if (!email) {
      this.errorKey.set('createUser.errEmailRequired');
      return;
    }
    if (email.length > 180 || !EMAIL_PATTERN.test(email)) {
      this.errorKey.set('createUser.errInvalidEmail');
      return;
    }
    if (!displayName) {
      this.errorKey.set('createUser.errDisplayNameRequired');
      return;
    }
    if (displayName.length > 100) {
      this.errorKey.set('createUser.errDisplayNameTooLong');
      return;
    }

    this.submitting.set(true);
    this.authService.register({
      username,
      password,
      confirmPassword,
      email: email.toLowerCase(),
      displayName
    }).subscribe({
      next: created => {
        this.submitting.set(false);
        const redir = this.redirectTarget();
        this.router.navigate(['/login'], {
          queryParams: {
            registered: created.username,
            ...(redir ? { redirect: redir } : {})
          }
        });
      },
      error: (err: { error?: { detail?: string } }) => {
        this.submitting.set(false);
        const detail = err?.error?.detail;
        if (detail === 'USERNAME_ALREADY_EXISTS') {
          this.errorKey.set('createUser.errDuplicateUsername');
        } else if (detail === 'EMAIL_ALREADY_EXISTS') {
          this.errorKey.set('createUser.errDuplicateEmail');
        } else if (detail === 'INVALID_USERNAME') {
          this.errorKey.set('createUser.errInvalidUsername');
        } else if (detail === 'INVALID_PASSWORD_LENGTH') {
          this.errorKey.set('createUser.errPasswordLength');
        } else if (detail === 'PASSWORD_MISMATCH') {
          this.errorKey.set('createUser.errPasswordMismatch');
        } else if (detail === 'INVALID_EMAIL') {
          this.errorKey.set('createUser.errInvalidEmail');
        } else if (detail === 'DISPLAY_NAME_REQUIRED') {
          this.errorKey.set('createUser.errDisplayNameRequired');
        } else if (detail === 'DISPLAY_NAME_TOO_LONG') {
          this.errorKey.set('createUser.errDisplayNameTooLong');
        } else {
          this.errorKey.set('createUser.errBackend');
        }
      }
    });
  }
}
