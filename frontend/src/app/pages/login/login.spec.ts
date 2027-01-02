import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { CreateUserPage } from '../create-user/create-user';
import { LoginPage } from './login';
import { LOGIN_TRANSLATIONS } from './login.i18n';

describe('LoginPage', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  function setup(queryParams: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: LoginPage },
          { path: 'create-user', component: CreateUserPage },
          { path: 'tools/swiss-round', component: LoginPage }
        ]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } }
        }
      ]
    });

    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('th');
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    http.expectOne('/api/auth/me').flush({ authenticated: false, user: null });
    fixture.detectChanges();
    return { fixture, http, router, comp: fixture.componentInstance as any, host: fixture.nativeElement as HTMLElement };
  }

  it('renders login form with chibi_login.png, links to /create-user, and authenticates username/password', async () => {
    const { fixture, http, router, comp, host } = setup({
      registered: 'shiro_01',
      redirect: '/tools/swiss-round'
    });

    expect(host.querySelector('h1')).toBeNull();
    expect(host.querySelector('.tool-head')).toBeNull();
    expect(host.querySelector('.login-workspace > .head-character')?.getAttribute('src')).toBe('character/chibi_login.png');
    expect(host.querySelector('.btn-back')).toBeNull();
    expect(host.querySelector('.login-notice.is-success')?.textContent).toContain('สร้าง user ใหม่เรียบร้อยแล้ว');
    expect(comp.identifier()).toBe('shiro_01');

    const registerLink = host.querySelector('.register-link') as HTMLAnchorElement | null;
    expect(registerLink).not.toBeNull();
    expect(registerLink?.textContent).toContain('หากไม่มี user สามารถสมัคร user ใหม่ได้ทันที');
    expect(registerLink?.getAttribute('href')).toBe('/create-user?redirect=%2Ftools%2Fswiss-round');

    const passwordInput = host.querySelector('#login-password') as HTMLInputElement;
    expect(passwordInput.type).toBe('password');
    (host.querySelector('.password-toggle-login') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(passwordInput.type).toBe('text');
    (host.querySelector('.password-toggle-login') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(passwordInput.type).toBe('password');

    comp.password.set('secret123');
    comp.onFormSubmit();

    const loginReq = http.expectOne('/api/auth/login');
    expect(loginReq.request.method).toBe('POST');
    expect(loginReq.request.body).toEqual({
      identifier: 'shiro_01',
      password: 'secret123'
    });
    loginReq.flush({
      authenticated: true,
      user: {
        id: 1,
        username: 'shiro_01',
        email: 'shiro@gmail.com',
        displayName: 'Shiro-chan',
        createdAt: '2027-01-02T12:00:00Z'
      }
    });
    await fixture.whenStable();

    expect(router.url).toBe('/tools/swiss-round?mode=organizer');
  });

  it('shows error banner on 401 invalid credentials', () => {
    const { fixture, http, comp, host } = setup();

    comp.identifier.set('shiro_01');
    comp.password.set('wrong');
    comp.onFormSubmit();

    const loginReq = http.expectOne('/api/auth/login');
    loginReq.flush({ detail: 'INVALID_CREDENTIALS' }, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();

    expect(host.querySelector('.login-notice.is-error')?.textContent).toContain('ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง');
  });

  it('redirects straight back to Swiss Round when already logged in with redirect query param', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: LoginPage },
          { path: 'tools/swiss-round', component: LoginPage }
        ]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ redirect: '/tools/swiss-round' }) } }
        }
      ]
    });

    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();

    http.expectOne('/api/auth/me').flush({
      authenticated: true,
      user: {
        id: 1,
        username: 'shiro_01',
        email: 'shiro@gmail.com',
        displayName: 'Shiro-chan',
        createdAt: '2027-01-02T12:00:00Z'
      }
    });
    await fixture.whenStable();

    expect(router.url).toBe('/tools/swiss-round?mode=organizer');
  });

  it('provides Login translations across all 17 languages', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const referenceKeys = Object.keys(LOGIN_TRANSLATIONS['en']);
    expect(Object.keys(LOGIN_TRANSLATIONS).length).toBe(17);
    for (const [code, dict] of Object.entries(LOGIN_TRANSLATIONS)) {
      const missing = referenceKeys.filter(k => !(k in dict));
      expect(missing, `${code} is missing keys`).toEqual([]);
      if (code !== 'en') {
        expect(dict['login.identifierLabel'], `${code} login.identifierLabel`).not.toBe(LOGIN_TRANSLATIONS['en']['login.identifierLabel']);
        expect(dict['login.passwordLabel'], `${code} login.passwordLabel`).not.toBe(LOGIN_TRANSLATIONS['en']['login.passwordLabel']);
      }
    }
  });
});
