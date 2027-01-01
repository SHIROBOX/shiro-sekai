import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService, type TranslationParams } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { LanguageSelector } from '../../shared/language-selector/language-selector';
import {
  SUPPORTED_ALGORITHMS,
  decodeJwtToken,
  extractRegisteredClaims,
  generateAsymmetricKeyPair,
  generateRandomHmacSecret,
  isAsymmetricAlgorithm,
  isHmacAlgorithm,
  isSupportedAlgorithm,
  parseJsonObject,
  signJwtToken,
  verifyJwtSignature,
  type DecodedJwt,
  type JwtAlgorithm,
  type JwtClaimRow,
  type JwtMode,
  type JwtVerifyState,
  type SignedJwt
} from './jwt-crypto';

const DEFAULT_HEADER = JSON.stringify({ alg: 'HS256', typ: 'JWT' }, null, 2);
const SAMPLE_SECRET = 'shiro-sekai-secret-key';

@Component({
  selector: 'app-jwt',
  imports: [FormsModule, RouterLink, TranslatePipe, CopyButton, LanguageSelector],
  templateUrl: './jwt.html',
  styleUrl: './jwt.scss'
})
export class JwtTool {
  private readonly i18n = inject(I18nService);

  protected readonly algorithms = SUPPORTED_ALGORITHMS;
  protected readonly mode = signal<JwtMode>('decode');

  // Decode & verify state
  protected readonly tokenInput = signal('');
  protected readonly decodeSubmitted = signal(false);
  protected readonly verifyKey = signal('');
  protected readonly verifySecretBase64 = signal(false);
  protected readonly showVerifySecret = signal(false);
  protected readonly verifyState = signal<JwtVerifyState>('idle');
  protected readonly verifyErrorKey = signal<string | null>(null);

  // Encode & sign state
  protected readonly algorithm = signal<JwtAlgorithm>('HS256');
  protected readonly headerInput = signal(DEFAULT_HEADER);
  protected readonly payloadInput = signal('');
  protected readonly signKey = signal('');
  protected readonly signSecretBase64 = signal(false);
  protected readonly showSignSecret = signal(false);
  protected readonly generatedPublicKey = signal('');
  protected readonly encodedToken = signal<SignedJwt | null>(null);
  protected readonly encodeError = signal<{ key: string; params?: TranslationParams } | null>(null);
  protected readonly isSigning = signal(false);
  protected readonly isGeneratingKeyPair = signal(false);

  private verifySeq = 0;
  private signSeq = 0;
  private keyGenSeq = 0;

  protected readonly decodedResult = computed(() => decodeJwtToken(this.tokenInput()));

  protected readonly decoded = computed<DecodedJwt | null>(() => {
    const res = this.decodedResult();
    return res.ok ? res.data : null;
  });

  protected readonly decodeError = computed<{ key: string; params?: TranslationParams } | null>(() => {
    const res = this.decodedResult();
    if (res.ok) return null;
    if (!this.tokenInput().trim() && !this.decodeSubmitted()) return null;
    return { key: res.key, params: res.params };
  });

  protected readonly claims = computed<JwtClaimRow[]>(() => {
    const dec = this.decoded();
    if (!dec) return [];
    return extractRegisteredClaims(dec.payload, date =>
      this.i18n.formatDate(date, { dateStyle: 'medium', timeStyle: 'medium' })
    );
  });

  protected readonly isHmacDecoded = computed(() => {
    const dec = this.decoded();
    return dec ? isHmacAlgorithm(dec.algorithm) : false;
  });

  protected readonly isAsymmetricDecoded = computed(() => {
    const dec = this.decoded();
    return dec ? isAsymmetricAlgorithm(dec.algorithm) : false;
  });

  protected readonly isHmacSelected = computed(() => isHmacAlgorithm(this.algorithm()));
  protected readonly isAsymmetricSelected = computed(() => isAsymmetricAlgorithm(this.algorithm()));

  protected setMode(mode: JwtMode): void {
    this.mode.set(mode);
  }

  protected onTokenInputChange(value: string): void {
    this.tokenInput.set(value);
    this.decodeSubmitted.set(false);
    void this.verifySignature();
  }

  protected onVerifyKeyChange(value: string): void {
    this.verifyKey.set(value);
    void this.verifySignature();
  }

  protected onVerifyBase64Change(checked: boolean): void {
    this.verifySecretBase64.set(checked);
    void this.verifySignature();
  }

  protected async runDecode(): Promise<void> {
    this.decodeSubmitted.set(true);
    await this.verifySignature();
  }

  protected async verifySignature(): Promise<void> {
    const seq = ++this.verifySeq;
    const dec = this.decoded();
    if (!dec) {
      this.verifyState.set('idle');
      this.verifyErrorKey.set(null);
      return;
    }

    if (dec.algorithm === 'none') {
      this.verifyState.set('unsecured');
      this.verifyErrorKey.set(null);
      return;
    }

    if (!isSupportedAlgorithm(dec.algorithm)) {
      this.verifyState.set('unsupported');
      this.verifyErrorKey.set('tools.jwt.statusUnsupportedAlg');
      return;
    }

    if (!this.verifyKey().trim()) {
      this.verifyState.set('idle');
      this.verifyErrorKey.set(null);
      return;
    }

    this.verifyState.set('verifying');
    this.verifyErrorKey.set(null);

    const outcome = await verifyJwtSignature(dec, this.verifyKey(), this.verifySecretBase64());
    if (seq !== this.verifySeq) return;

    this.verifyState.set(outcome.state);
    this.verifyErrorKey.set(outcome.errorKey ?? null);
  }

  protected onAlgorithmChange(alg: JwtAlgorithm): void {
    this.algorithm.set(alg);
    this.generatedPublicKey.set('');

    const parsedHeader = parseJsonObject(this.headerInput());
    if (parsedHeader.ok) {
      const nextHeader = { ...parsedHeader.value, alg };
      this.headerInput.set(JSON.stringify(nextHeader, null, 2));
    } else {
      this.headerInput.set(JSON.stringify({ alg, typ: 'JWT' }, null, 2));
    }

    void this.tryAutoSign();
  }

  protected onHeaderInputChange(value: string): void {
    this.headerInput.set(value);
    const parsed = parseJsonObject(value);
    if (parsed.ok) {
      const rawAlg = parsed.value['alg'];
      if (typeof rawAlg === 'string' && isSupportedAlgorithm(rawAlg) && rawAlg !== this.algorithm()) {
        this.algorithm.set(rawAlg);
        this.generatedPublicKey.set('');
      }
    }
    void this.tryAutoSign();
  }

  protected onPayloadInputChange(value: string): void {
    this.payloadInput.set(value);
    void this.tryAutoSign();
  }

  protected onSignKeyChange(value: string): void {
    this.signKey.set(value);
    this.generatedPublicKey.set('');
    void this.tryAutoSign();
  }

  protected onSignBase64Change(checked: boolean): void {
    this.signSecretBase64.set(checked);
    void this.tryAutoSign();
  }

  protected async tryAutoSign(): Promise<void> {
    await this.performSign(false);
  }

  protected async encode(): Promise<void> {
    await this.performSign(true);
  }

  private async performSign(explicit: boolean): Promise<void> {
    const seq = ++this.signSeq;
    const headerRaw = this.headerInput().trim();
    const payloadRaw = this.payloadInput().trim();
    const alg = this.algorithm();

    if (!headerRaw) {
      this.encodedToken.set(null);
      this.encodeError.set(explicit ? { key: 'tools.jwt.statusEmptyHeader' } : null);
      return;
    }

    const parsedHeader = parseJsonObject(headerRaw);
    if (!parsedHeader.ok) {
      this.encodedToken.set(null);
      this.encodeError.set({
        key: 'tools.jwt.statusInvalidHeaderJson',
        params: { error: parsedHeader.error }
      });
      return;
    }

    if (!payloadRaw) {
      this.encodedToken.set(null);
      this.encodeError.set(explicit ? { key: 'tools.jwt.statusEmptyPayload' } : null);
      return;
    }

    const parsedPayload = parseJsonObject(payloadRaw);
    if (!parsedPayload.ok) {
      this.encodedToken.set(null);
      this.encodeError.set({
        key: 'tools.jwt.statusInvalidPayloadJson',
        params: { error: parsedPayload.error }
      });
      return;
    }

    if (alg !== 'none' && !this.signKey().trim()) {
      this.encodedToken.set(null);
      this.encodeError.set(
        explicit
          ? { key: isHmacAlgorithm(alg) ? 'tools.jwt.statusSecretRequired' : 'tools.jwt.statusPrivateKeyRequired' }
          : null
      );
      return;
    }

    this.isSigning.set(true);
    this.encodeError.set(null);

    const res = await signJwtToken(
      parsedHeader.value,
      parsedPayload.value,
      alg,
      this.signKey(),
      this.signSecretBase64()
    );
    if (seq !== this.signSeq) return;

    this.isSigning.set(false);
    if (res.ok) {
      this.encodedToken.set(res.data);
      this.encodeError.set(null);
    } else {
      this.encodedToken.set(null);
      this.encodeError.set({ key: res.key, params: res.params });
    }
  }

  protected addClaim(kind: 'iat' | 'exp1h' | 'exp24h'): void {
    const raw = this.payloadInput().trim();
    let payload: Record<string, unknown> = {};
    if (raw) {
      const parsed = parseJsonObject(raw);
      if (!parsed.ok) {
        this.encodeError.set({
          key: 'tools.jwt.statusInvalidPayloadJson',
          params: { error: parsed.error }
        });
        return;
      }
      payload = { ...parsed.value };
    }

    const now = Math.floor(Date.now() / 1000);
    if (kind === 'iat') {
      payload['iat'] = now;
    } else if (kind === 'exp1h') {
      payload['exp'] = now + 3600;
    } else {
      payload['exp'] = now + 86400;
    }

    this.payloadInput.set(JSON.stringify(payload, null, 2));
    void this.tryAutoSign();
  }

  protected formatEncodeJson(): void {
    const headerRaw = this.headerInput().trim();
    if (headerRaw) {
      const parsedHeader = parseJsonObject(headerRaw);
      if (!parsedHeader.ok) {
        this.encodeError.set({
          key: 'tools.jwt.statusInvalidHeaderJson',
          params: { error: parsedHeader.error }
        });
        return;
      }
      this.headerInput.set(JSON.stringify(parsedHeader.value, null, 2));
    }

    const payloadRaw = this.payloadInput().trim();
    if (payloadRaw) {
      const parsedPayload = parseJsonObject(payloadRaw);
      if (!parsedPayload.ok) {
        this.encodeError.set({
          key: 'tools.jwt.statusInvalidPayloadJson',
          params: { error: parsedPayload.error }
        });
        return;
      }
      this.payloadInput.set(JSON.stringify(parsedPayload.value, null, 2));
    }

    this.encodeError.set(null);
  }

  protected generateSecret(): void {
    this.signSecretBase64.set(false);
    this.signKey.set(generateRandomHmacSecret(32));
    void this.tryAutoSign();
  }

  protected async generateKeyPair(): Promise<void> {
    const alg = this.algorithm();
    if (!isAsymmetricAlgorithm(alg)) return;

    const seq = ++this.keyGenSeq;
    this.isGeneratingKeyPair.set(true);
    this.encodeError.set(null);

    try {
      const pair = await generateAsymmetricKeyPair(alg);
      if (seq !== this.keyGenSeq || this.algorithm() !== alg) return;
      this.signKey.set(pair.privateKeyPem);
      this.generatedPublicKey.set(pair.publicKeyPem);
      await this.tryAutoSign();
    } catch {
      if (seq !== this.keyGenSeq) return;
      this.encodeError.set({ key: 'tools.jwt.statusWebCryptoUnavailable' });
    } finally {
      if (seq === this.keyGenSeq) {
        this.isGeneratingKeyPair.set(false);
      }
    }
  }

  protected async loadSample(): Promise<void> {
    const now = Math.floor(Date.now() / 1000);
    const sampleHeader = { alg: 'HS256', typ: 'JWT' };
    const samplePayload = {
      sub: '1234567890',
      name: 'Shiro-chan',
      role: 'developer',
      iat: now,
      exp: now + 3600
    };

    if (this.mode() === 'decode') {
      const signed = await signJwtToken(sampleHeader, samplePayload, 'HS256', SAMPLE_SECRET, false);
      if (signed.ok) {
        this.tokenInput.set(signed.data.token);
        this.decodeSubmitted.set(false);
        this.verifySecretBase64.set(false);
        this.verifyKey.set(SAMPLE_SECRET);
        await this.verifySignature();
      }
      return;
    }

    this.algorithm.set('HS256');
    this.headerInput.set(JSON.stringify(sampleHeader, null, 2));
    this.payloadInput.set(JSON.stringify(samplePayload, null, 2));
    this.signSecretBase64.set(false);
    this.signKey.set(SAMPLE_SECRET);
    this.generatedPublicKey.set('');
    await this.encode();
  }

  protected reset(): void {
    if (this.mode() === 'decode') {
      this.verifySeq++;
      this.tokenInput.set('');
      this.decodeSubmitted.set(false);
      this.verifyKey.set('');
      this.verifySecretBase64.set(false);
      this.showVerifySecret.set(false);
      this.verifyState.set('idle');
      this.verifyErrorKey.set(null);
      return;
    }

    this.signSeq++;
    this.keyGenSeq++;
    this.algorithm.set('HS256');
    this.headerInput.set(DEFAULT_HEADER);
    this.payloadInput.set('');
    this.signKey.set('');
    this.signSecretBase64.set(false);
    this.showSignSecret.set(false);
    this.generatedPublicKey.set('');
    this.encodedToken.set(null);
    this.encodeError.set(null);
    this.isSigning.set(false);
    this.isGeneratingKeyPair.set(false);
  }

  protected async sendToEncoder(): Promise<void> {
    const dec = this.decoded();
    if (!dec) return;

    const targetAlg: JwtAlgorithm = isSupportedAlgorithm(dec.algorithm) ? dec.algorithm : 'HS256';
    const nextHeader = { ...dec.header, alg: targetAlg };

    this.mode.set('encode');
    this.algorithm.set(targetAlg);
    this.headerInput.set(JSON.stringify(nextHeader, null, 2));
    this.payloadInput.set(dec.payloadJson);
    this.generatedPublicKey.set('');

    if (isHmacAlgorithm(targetAlg) && isHmacAlgorithm(dec.algorithm)) {
      this.signKey.set(this.verifyKey());
      this.signSecretBase64.set(this.verifySecretBase64());
    } else {
      this.signKey.set('');
      this.signSecretBase64.set(false);
    }

    await this.tryAutoSign();
  }

  protected async sendToDecoder(): Promise<void> {
    const signed = this.encodedToken();
    if (!signed) return;

    const alg = this.algorithm();
    this.mode.set('decode');
    this.tokenInput.set(signed.token);
    this.decodeSubmitted.set(false);

    if (isHmacAlgorithm(alg)) {
      this.verifyKey.set(this.signKey());
      this.verifySecretBase64.set(this.signSecretBase64());
    } else if (isAsymmetricAlgorithm(alg) && this.generatedPublicKey()) {
      this.verifyKey.set(this.generatedPublicKey());
      this.verifySecretBase64.set(false);
    } else {
      this.verifyKey.set('');
      this.verifySecretBase64.set(false);
    }

    await this.verifySignature();
  }
}
