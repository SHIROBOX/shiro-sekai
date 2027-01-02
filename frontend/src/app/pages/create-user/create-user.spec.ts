import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { LoginPage } from '../login/login';
import { CreateUserPage } from './create-user';
import { CREATE_USER_TRANSLATIONS } from './create-user.i18n';

describe('CreateUserPage', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  function setup(queryParams: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'create-user', component: CreateUserPage },
          { path: 'login', component: LoginPage }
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
    const fixture = TestBed.createComponent(CreateUserPage);
    fixture.detectChanges();
    http.expectOne('/api/auth/me').flush({ authenticated: false, user: null });
    return { fixture, http, router, comp: fixture.componentInstance as any, host: fixture.nativeElement as HTMLElement };
  }

  it('renders all 5 required fields and registers user into PostgreSQL then navigates to login', async () => {
    const { fixture, http, router, comp, host } = setup({ redirect: '/tools/swiss-round' });

    expect(host.querySelector('.head-character')?.getAttribute('src')).toBe('character/chibi_user.png');
    expect(host.querySelector('#cu-username')).not.toBeNull();
    const passwordInput = host.querySelector('#cu-password') as HTMLInputElement;
    const confirmInput = host.querySelector('#cu-confirm-password') as HTMLInputElement;
    expect(passwordInput).not.toBeNull();
    expect(confirmInput).not.toBeNull();
    expect(passwordInput.type).toBe('password');
    expect(confirmInput.type).toBe('password');

    (host.querySelector('.password-toggle-main') as HTMLButtonElement).click();
    (host.querySelector('.password-toggle-confirm') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(passwordInput.type).toBe('text');
    expect(confirmInput.type).toBe('text');

    (host.querySelector('.password-toggle-main') as HTMLButtonElement).click();
    (host.querySelector('.password-toggle-confirm') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(passwordInput.type).toBe('password');
    expect(confirmInput.type).toBe('password');

    expect(host.querySelector('#cu-email')).not.toBeNull();
    expect(host.querySelector('#cu-display-name')).not.toBeNull();

    // Password mismatch shows validation error without hitting backend
    comp.username.set('shiro_01');
    comp.password.set('secret123');
    comp.confirmPassword.set('different');
    comp.email.set('shiro@gmail.com');
    comp.displayName.set('Shiro-chan');
    comp.submit();
    fixture.detectChanges();
    expect(host.querySelector('.cu-error')?.textContent).toContain('ไม่ตรงกัน');

    // Valid registration posts to /api/auth/register and redirects to /login?registered=shiro_01
    comp.confirmPassword.set('secret123');
    comp.submit();

    const req = http.expectOne('/api/auth/register');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      username: 'shiro_01',
      password: 'secret123',
      confirmPassword: 'secret123',
      email: 'shiro@gmail.com',
      displayName: 'Shiro-chan'
    });
    req.flush({
      id: 1,
      username: 'shiro_01',
      email: 'shiro@gmail.com',
      displayName: 'Shiro-chan',
      createdAt: '2027-01-02T12:00:00Z'
    });
    await fixture.whenStable();

    expect(router.url).toBe('/login?registered=shiro_01&redirect=%2Ftools%2Fswiss-round');
  });

  it('displays server conflict error when username already exists', () => {
    const { fixture, http, comp, host } = setup();

    comp.username.set('shiro_01');
    comp.password.set('secret123');
    comp.confirmPassword.set('secret123');
    comp.email.set('shiro@gmail.com');
    comp.displayName.set('Shiro-chan');
    comp.submit();

    const req = http.expectOne('/api/auth/register');
    req.flush({ detail: 'USERNAME_ALREADY_EXISTS' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();

    expect(host.querySelector('.cu-error')?.textContent).toContain('ชื่อผู้ใช้งานนี้ถูกใช้แล้ว');
  });

  it('provides CreateUser translations across all 17 languages', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const referenceKeys = Object.keys(CREATE_USER_TRANSLATIONS['en']);
    expect(Object.keys(CREATE_USER_TRANSLATIONS).length).toBe(17);
    for (const [code, dict] of Object.entries(CREATE_USER_TRANSLATIONS)) {
      const missing = referenceKeys.filter(k => !(k in dict));
      expect(missing, `${code} is missing keys`).toEqual([]);
      if (code !== 'en') {
        expect(dict['createUser.usernameLabel'], `${code} usernameLabel`).not.toBe(CREATE_USER_TRANSLATIONS['en']['createUser.usernameLabel']);
        expect(dict['createUser.passwordLabel'], `${code} passwordLabel`).not.toBe(CREATE_USER_TRANSLATIONS['en']['createUser.passwordLabel']);
      }
    }
  });
});
