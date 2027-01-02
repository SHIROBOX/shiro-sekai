import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { copyTextToClipboard, downloadImageDataUrl } from './swiss-image-util';
import type { RegistrationDto } from './swiss-tournament-api.service';

@Component({
  selector: 'app-swiss-round-registrations',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './swiss-round-registrations.html',
  styleUrl: './swiss-round-registrations.scss',
})
export class SwissRoundRegistrationsPanel {
  protected readonly i18n = inject(I18nService);
  private readonly doc = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  readonly sessionId = input.required<string>();
  readonly registrationQrUrl = input<string | null>(null);
  readonly registrationQrDataUrl = input<string | null>(null);
  readonly hasPaymentQr = input<boolean>(false);
  readonly registrations = input.required<RegistrationDto[]>();
  readonly loading = input<boolean>(false);
  readonly reviewing = input<boolean>(false);
  readonly errorMessage = input<string | null>(null);

  readonly refreshRequested = output<void>();
  readonly approveOne = output<number>();
  readonly rejectOne = output<number>();
  readonly approveAllPending = output<void>();

  protected readonly previewSlipItem = signal<RegistrationDto | null>(null);
  protected readonly copiedUrl = signal(false);
  private copiedTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copiedTimer) {
        clearTimeout(this.copiedTimer);
        this.copiedTimer = null;
      }
    });
  }

  downloadRegistrationQr(): void {
    const img = this.registrationQrDataUrl();
    if (!img) return;
    downloadImageDataUrl(this.doc, img, `swiss-round-${this.sessionId()}-register-qr.png`);
  }

  async copyRegistrationUrl(): Promise<void> {
    const url = this.registrationQrUrl();
    if (!url) return;
    const ok = await copyTextToClipboard(url);
    if (!ok) return;
    this.copiedUrl.set(true);
    if (this.copiedTimer) clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => {
      this.copiedUrl.set(false);
    }, 1800);
  }

  protected readonly pendingCount = computed(() =>
    this.registrations().filter(r => r.status === 'pending').length
  );

  formatTimestamp(iso: string): string {
    if (!iso) return '—';
    return this.i18n.formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });
  }

  statusLabel(status: RegistrationDto['status']): string {
    if (status === 'approved') return this.i18n.t('tools.swissRound.registrations.statusApproved');
    if (status === 'rejected') return this.i18n.t('tools.swissRound.registrations.statusRejected');
    return this.i18n.t('tools.swissRound.registrations.statusPending');
  }
}
