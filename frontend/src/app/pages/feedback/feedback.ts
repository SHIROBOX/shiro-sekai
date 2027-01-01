import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { LanguageSelector } from '../../shared/language-selector/language-selector';
import { registerFeedbackTranslations } from './feedback.i18n';

export type FeedbackTopicValue = 'BUG' | 'SUGGESTION';

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif'
]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RECIPIENT_EMAIL = 'shirobox.jp@gmail.com';
const EMAIL_SUBJECT = 'คุณได้รับ คำแนะนำจาก shiro-sekai.work';

@Component({
  selector: 'app-feedback',
  imports: [RouterLink, FormsModule, TranslatePipe, LanguageSelector],
  templateUrl: './feedback.html',
  styleUrl: './feedback.scss'
})
export class FeedbackPage {
  private readonly api = inject(ApiService);
  private readonly i18n = inject(I18nService);
  private readonly doc = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly reporterName = signal('');
  protected readonly reporterEmail = signal('');
  protected readonly topic = signal<FeedbackTopicValue>('SUGGESTION');
  protected readonly details = signal('');

  protected readonly attachmentFile = signal<File | null>(null);
  protected readonly attachmentPreviewUrl = signal<string | null>(null);

  protected readonly submitting = signal(false);
  protected readonly statusKind = signal<'success' | 'error' | null>(null);
  protected readonly statusKey = signal<string | null>(null);
  protected readonly showMailtoFallback = signal(false);

  protected readonly attachmentSizeLabel = computed(() => {
    const file = this.attachmentFile();
    if (!file) return '';
    if (file.size < 1024) return `${file.size} B`;
    return `${(file.size / 1024).toFixed(1)} KB`;
  });

  protected readonly mailtoHref = computed(() => {
    const topicLabel = this.topic() === 'BUG' ? 'แจ้งปัญหา' : 'เสนอแนะ';
    const body = [
      `ชื่อผู้แจ้ง: ${this.reporterName().trim()}`,
      `Email ผู้แจ้ง: ${this.reporterEmail().trim()}`,
      `เรื่องที่แจ้ง: ${topicLabel}`,
      '',
      'รายละเอียด:',
      this.details().trim()
    ].join('\n');

    return `mailto:${RECIPIENT_EMAIL}?subject=${encodeURIComponent(EMAIL_SUBJECT)}&body=${encodeURIComponent(body)}`;
  });

  constructor() {
    registerFeedbackTranslations(this.i18n);
    this.destroyRef.onDestroy(() => this.revokePreviewUrl());
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0] ?? null;
    if (!file) return;

    this.clearStatus();

    if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
      this.setError('tools.feedback.errImageType', false);
      if (input) input.value = '';
      return;
    }

    if (file.size > MAX_ATTACHMENT_BYTES) {
      this.setError('tools.feedback.errImageSize', false);
      if (input) input.value = '';
      return;
    }

    this.revokePreviewUrl();
    this.attachmentFile.set(file);

    try {
      const urlCreator = this.doc.defaultView?.URL ?? URL;
      if (typeof urlCreator?.createObjectURL === 'function') {
        this.attachmentPreviewUrl.set(urlCreator.createObjectURL(file));
      }
    } catch {
      this.attachmentPreviewUrl.set(null);
    }
  }

  removeAttachment(inputEl?: HTMLInputElement | null): void {
    this.revokePreviewUrl();
    this.attachmentFile.set(null);
    if (inputEl) inputEl.value = '';
  }

  resetForm(inputEl?: HTMLInputElement | null): void {
    this.reporterName.set('');
    this.reporterEmail.set('');
    this.topic.set('SUGGESTION');
    this.details.set('');
    this.removeAttachment(inputEl);
    this.clearStatus();
  }

  submit(inputEl?: HTMLInputElement | null): void {
    if (this.submitting()) return;
    this.clearStatus();

    const name = this.reporterName().trim();
    const email = this.reporterEmail().trim();
    const detailsText = this.details().trim();

    if (!name) {
      this.setError('tools.feedback.errNameRequired', false);
      return;
    }
    if (!EMAIL_PATTERN.test(email)) {
      this.setError('tools.feedback.errEmailInvalid', false);
      return;
    }
    if (!detailsText) {
      this.setError('tools.feedback.errDetailsRequired', false);
      return;
    }

    const formData = new FormData();
    formData.append('reporterName', name);
    formData.append('reporterEmail', email);
    formData.append('topic', this.topic());
    formData.append('details', detailsText);

    const file = this.attachmentFile();
    if (file) {
      formData.append('attachment', file, file.name);
    }

    this.submitting.set(true);
    this.api.submitFeedback(formData).subscribe({
      next: () => {
        this.submitting.set(false);
        this.reporterName.set('');
        this.reporterEmail.set('');
        this.topic.set('SUGGESTION');
        this.details.set('');
        this.removeAttachment(inputEl);
        this.statusKind.set('success');
        this.statusKey.set('tools.feedback.statusSuccess');
        this.showMailtoFallback.set(false);
      },
      error: (err: { status?: number; error?: { detail?: string } }) => {
        this.submitting.set(false);
        const detail = err?.error?.detail;
        if (err?.status === 503 || detail === 'MAIL_NOT_CONFIGURED') {
          this.setError('tools.feedback.statusMailNotConfigured', true);
        } else {
          this.setError('tools.feedback.statusSendFailed', true);
        }
      }
    });
  }

  private setError(key: string, offerMailto: boolean): void {
    this.statusKind.set('error');
    this.statusKey.set(key);
    this.showMailtoFallback.set(offerMailto);
  }

  private clearStatus(): void {
    this.statusKind.set(null);
    this.statusKey.set(null);
    this.showMailtoFallback.set(false);
  }

  private revokePreviewUrl(): void {
    const url = this.attachmentPreviewUrl();
    if (!url) return;
    try {
      const urlCreator = this.doc.defaultView?.URL ?? URL;
      urlCreator?.revokeObjectURL?.(url);
    } catch {
      // Ignore cleanup errors.
    }
    this.attachmentPreviewUrl.set(null);
  }
}
