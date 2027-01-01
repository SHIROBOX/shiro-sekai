import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { I18nService } from '../../core/i18n.service';
import { JwtTool } from './jwt';
import {
  base64UrlDecodeText,
  base64UrlEncodeText,
  decodeJwtToken,
  extractRegisteredClaims,
  generateAsymmetricKeyPair,
  signJwtToken,
  verifyJwtSignature
} from './jwt-crypto';

describe('jwt-crypto', () => {
  it('encodes and decodes UTF-8 strings with Base64URL', () => {
    const original = '{"name":"ชิโร่จัง ✨","role":"dev"}';
    const encoded = base64UrlEncodeText(original);
    expect(encoded).not.toMatch(/[+/=]/);
    expect(base64UrlDecodeText(encoded)).toBe(original);
  });

  it('signs and verifies HS256 JWT tokens and rejects tampering or wrong secrets', async () => {
    const signed = await signJwtToken(
      { alg: 'HS256', typ: 'JWT' },
      { sub: 'u1', name: 'Shiro-chan' },
      'HS256',
      'my-secret-key',
      false
    );
    expect(signed.ok).toBe(true);
    if (!signed.ok) return;

    const decoded = decodeJwtToken(`Bearer ${signed.data.token}`);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;

    expect(decoded.data.algorithm).toBe('HS256');
    expect(decoded.data.payload['name']).toBe('Shiro-chan');

    const okVerify = await verifyJwtSignature(decoded.data, 'my-secret-key', false);
    expect(okVerify.state).toBe('valid');

    const wrongVerify = await verifyJwtSignature(decoded.data, 'wrong-secret', false);
    expect(wrongVerify.state).toBe('invalid');

    const tamperedPayload = base64UrlEncodeText(JSON.stringify({ sub: 'u1', name: 'Evil' }));
    const tampered = decodeJwtToken(`${signed.data.headerPart}.${tamperedPayload}.${signed.data.signaturePart}`);
    expect(tampered.ok).toBe(true);
    if (!tampered.ok) return;
    const tamperedVerify = await verifyJwtSignature(tampered.data, 'my-secret-key', false);
    expect(tamperedVerify.state).toBe('invalid');
  });

  it('supports Base64-encoded HMAC secrets', async () => {
    const secretB64 = btoa('binary-secret-123');
    const signed = await signJwtToken({ alg: 'HS512', typ: 'JWT' }, { ok: true }, 'HS512', secretB64, true);
    expect(signed.ok).toBe(true);
    if (!signed.ok) return;

    const decoded = decodeJwtToken(signed.data.token);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;

    expect((await verifyJwtSignature(decoded.data, secretB64, true)).state).toBe('valid');
    expect((await verifyJwtSignature(decoded.data, secretB64, false)).state).toBe('invalid');
  });

  it('generates ES256 and RS256 key pairs, signs, and verifies signatures', async () => {
    for (const alg of ['ES256', 'RS256'] as const) {
      const pair = await generateAsymmetricKeyPair(alg);
      expect(pair.privateKeyPem).toContain('-----BEGIN PRIVATE KEY-----');
      expect(pair.publicKeyPem).toContain('-----BEGIN PUBLIC KEY-----');

      const signed = await signJwtToken({ alg, typ: 'JWT' }, { sub: alg }, alg, pair.privateKeyPem, false);
      expect(signed.ok).toBe(true);
      if (!signed.ok) continue;

      const decoded = decodeJwtToken(signed.data.token);
      expect(decoded.ok).toBe(true);
      if (!decoded.ok) continue;

      const verified = await verifyJwtSignature(decoded.data, pair.publicKeyPem, false);
      expect(verified.state).toBe('valid');
    }
  });

  it('flags alg none as unsecured and rejects malformed tokens or empty HMAC secrets', async () => {
    const noneToken = await signJwtToken({ alg: 'none', typ: 'JWT' }, { guest: true }, 'none', '', false);
    expect(noneToken.ok).toBe(true);
    if (noneToken.ok) {
      expect(noneToken.data.signaturePart).toBe('');
      const decoded = decodeJwtToken(noneToken.data.token);
      expect(decoded.ok).toBe(true);
      if (decoded.ok) {
        const res = await verifyJwtSignature(decoded.data, 'anything', false);
        expect(res.state).toBe('unsecured');
      }
    }

    const emptySecret = await signJwtToken({ alg: 'HS256' }, { a: 1 }, 'HS256', '', false);
    expect(emptySecret.ok).toBe(false);

    expect(decodeJwtToken('only-two.parts').ok).toBe(false);
    expect(decodeJwtToken(`${base64UrlEncodeText('[]')}.${base64UrlEncodeText('{}')}.sig`).ok).toBe(false);
  });

  it('extracts standard claims and evaluates expiration status', () => {
    const now = 1_750_000_000;
    const rows = extractRegisteredClaims(
      { iss: 'shiro-sekai', sub: 'u42', iat: now - 60, nbf: now + 300, exp: now - 10 },
      d => d.toISOString(),
      now
    );
    expect(rows.map(r => r.key)).toEqual(['iss', 'sub', 'iat', 'nbf', 'exp']);
    expect(rows.find(r => r.key === 'nbf')?.status).toBe('notYet');
    expect(rows.find(r => r.key === 'exp')?.status).toBe('expired');
  });
});

describe('JwtTool', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('renders in the selected language, loads sample, verifies and resets in Decode mode', async () => {
    const fixture = TestBed.createComponent(JwtTool);
    const comp = fixture.componentInstance as any;
    const i18n = TestBed.inject(I18nService);
    const host: HTMLElement = fixture.nativeElement;

    i18n.setLanguage('en');
    fixture.detectChanges();
    expect(host.querySelector('img.head-character')?.getAttribute('src')).toBe('character/chibi_jwt.png');
    expect(host.textContent).toContain('JWT Decoder & Encoder');
    expect(host.textContent).toContain('Decode & Verify');
    expect(comp.tokenInput()).toBe('');

    i18n.setLanguage('th');
    fixture.detectChanges();
    expect(host.textContent).toContain('ตรวจสอบลายเซ็น');

    await comp.loadSample();
    fixture.detectChanges();
    expect(comp.decoded()).not.toBeNull();
    expect(comp.verifyState()).toBe('valid');
    expect(host.querySelector('.verify-badge.is-valid')).not.toBeNull();
    expect(host.querySelector('.colored-token')).not.toBeNull();

    comp.reset();
    fixture.detectChanges();
    expect(comp.tokenInput()).toBe('');
    expect(comp.decoded()).toBeNull();
    expect(comp.verifyState()).toBe('idle');
  });

  it('encodes a token in Encode mode and verifies it round-trip in Decode mode', async () => {
    const fixture = TestBed.createComponent(JwtTool);
    const comp = fixture.componentInstance as any;
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('en');
    fixture.detectChanges();

    comp.setMode('encode');
    fixture.detectChanges();

    comp.onPayloadInputChange('{"sub":"shiro","admin":true}');
    comp.addClaim('exp1h');
    comp.onSignKeyChange('roundtrip-secret');
    await comp.encode();
    fixture.detectChanges();

    expect(comp.encodedToken()?.token).toBeTruthy();
    expect(comp.encodeError()).toBeNull();

    await comp.sendToDecoder();
    fixture.detectChanges();

    expect(comp.mode()).toBe('decode');
    expect(comp.decoded()?.payload['sub']).toBe('shiro');
    expect(comp.verifyState()).toBe('valid');
  });

  it('navigates from the Home JWT card to /tools/jwt', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)]
    });
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    await router.navigateByUrl('/');
    fixture.detectChanges();
    http.expectOne('/api/tools').flush([]);
    fixture.detectChanges();

    const card: HTMLAnchorElement = fixture.nativeElement.querySelector('.tool-card[href="/tools/jwt"]');
    expect(card).toBeTruthy();

    card.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe('/tools/jwt');
    expect(fixture.nativeElement.querySelector('app-jwt')).toBeTruthy();
    http.verify();
  });
});
