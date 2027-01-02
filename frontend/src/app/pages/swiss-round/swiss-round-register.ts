import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { LanguageSelector } from '../../shared/language-selector/language-selector';
import { readAndPrepareImageFile } from './swiss-image-util';
import { registerSwissRoundTranslations } from './swiss-round.i18n';
import { isValidSessionId } from './swiss-round-storage';
import {
  PublicRegistrationInfoDto,
  RegistrationDto,
  SwissTournamentApiService
} from './swiss-tournament-api.service';

@Component({
  selector: 'app-swiss-round-register',
  imports: [FormsModule, RouterLink, TranslatePipe, LanguageSelector],
  templateUrl: './swiss-round-register.html',
  styleUrl: './swiss-round-register.scss',
})
export class SwissRoundRegisterPage {
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly tournamentApi = inject(SwissTournamentApiService);

  protected readonly sessionCode = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly info = signal<PublicRegistrationInfoDto | null>(null);

  protected readonly playerName = signal('');
  protected readonly playerNote = signal('');
  protected readonly paymentSlipImage = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly submittedRegistration = signal<RegistrationDto | null>(null);

  constructor() {
    registerSwissRoundTranslations(this.i18n);
    const paramSession = this.route.snapshot.queryParamMap.get('session');
    if (!isValidSessionId(paramSession) || !this.tournamentApi.hasHttp) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }

    const sid = paramSession.trim();
    this.sessionCode.set(sid);
    this.tournamentApi.getPublicRegistrationInfo(sid).subscribe({
      next: data => {
        this.info.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.notFound.set(true);
        this.loading.set(false);
      }
    });
  }

  async onSlipSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (input) input.value = '';
    if (!file) return;

    this.formError.set(null);
    try {
      const dataUrl = await readAndPrepareImageFile(file, 1200);
      this.paymentSlipImage.set(dataUrl);
    } catch (err) {
      const code = (err as Error)?.message;
      this.formError.set(
        this.i18n.t(
          code === 'IMAGE_TOO_LARGE'
            ? 'tools.swissRound.advanced.errImageTooLarge'
            : 'tools.swissRound.advanced.errInvalidImage'
        )
      );
    }
  }

  clearSlip(): void {
    this.paymentSlipImage.set(null);
  }

  onSubmit(): void {
    if (this.submitting()) return;
    const sid = this.sessionCode();
    const currentInfo = this.info();
    if (!sid || !currentInfo) return;

    const name = this.playerName().trim();
    if (!name) {
      this.formError.set(this.i18n.t('tools.swissRound.errEmptyPlayerName'));
      return;
    }

    const slip = this.paymentSlipImage();
    if (currentInfo.hasPaymentQr && !slip) {
      this.formError.set(this.i18n.t('tools.swissRound.registerPage.errSlipRequired'));
      return;
    }

    this.formError.set(null);
    this.submitting.set(true);
    const note = this.playerNote().trim();

    this.tournamentApi.submitPublicRegistration(sid, {
      playerName: name,
      playerNote: note || null,
      paymentSlipImage: slip
    }).subscribe({
      next: created => {
        this.submitting.set(false);
        this.submittedRegistration.set(created);
      },
      error: (err: { status?: number; error?: { detail?: string } }) => {
        this.submitting.set(false);
        const detail = err?.error?.detail;
        if (err?.status === 409 && detail === 'PLAYER_ALREADY_REGISTERED') {
          this.formError.set(this.i18n.t('tools.swissRound.registerPage.errDuplicate', { name }));
        } else if (detail === 'PAYMENT_SLIP_REQUIRED') {
          this.formError.set(this.i18n.t('tools.swissRound.registerPage.errSlipRequired'));
        } else if (detail === 'SELF_REGISTRATION_CLOSED') {
          this.formError.set(this.i18n.t('tools.swissRound.registerPage.closedDesc'));
        } else {
          this.formError.set(this.i18n.t('tools.swissRound.registerPage.errSubmit'));
        }
      }
    });
  }

  resetForAnother(): void {
    this.submittedRegistration.set(null);
    this.playerName.set('');
    this.playerNote.set('');
    this.paymentSlipImage.set(null);
    this.formError.set(null);
  }
}
