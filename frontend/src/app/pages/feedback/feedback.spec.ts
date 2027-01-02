import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { FeedbackPage } from './feedback';
import { FEEDBACK_TRANSLATIONS } from './feedback.i18n';

describe('FeedbackPage', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('renders Thai form fields, dropdown options, and chibi_recomment.png', () => {
    TestBed.inject(I18nService).setLanguage('th');
    const fixture = TestBed.createComponent(FeedbackPage);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('.head-character')?.getAttribute('src')).toBe('character/chibi_recomment.png');
    expect(host.querySelector('h1')?.textContent).toContain('ข้อเสนอแนะ');
    expect(host.querySelector('#fb-name')).not.toBeNull();
    expect(host.querySelector('#fb-email')).not.toBeNull();
    expect(host.querySelector('#fb-details')).not.toBeNull();
    expect(host.querySelector('#fb-image')).not.toBeNull();

    const options = Array.from(host.querySelectorAll('#fb-topic option')).map(o => o.textContent?.trim());
    expect(options).toEqual(['แจ้งปัญหา', 'เสนอแนะ']);
  });

  it('validates required inputs before issuing HTTP request', () => {
    TestBed.inject(I18nService).setLanguage('th');
    const fixture = TestBed.createComponent(FeedbackPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();

    comp.submit();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.status-banner.is-error')?.textContent).toContain('กรุณากรอกชื่อผู้แจ้ง');

    comp.reporterName.set('ผู้ทดสอบ');
    comp.reporterEmail.set('invalid-email');
    comp.submit();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.status-banner.is-error')?.textContent).toContain('กรุณากรอก Email');

    comp.reporterEmail.set('user@example.com');
    comp.submit();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.status-banner.is-error')?.textContent).toContain('กรุณากรอกรายละเอียด');
  });

  it('submits multipart FormData with optional image attachment to /api/feedback and resets on success', () => {
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(I18nService).setLanguage('th');
    const fixture = TestBed.createComponent(FeedbackPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();

    const file = new File([new Uint8Array([137, 80, 78, 71])], 'bug.png', { type: 'image/png' });
    comp.reporterName.set('ชิโร่');
    comp.reporterEmail.set('shiro@example.com');
    comp.topic.set('BUG');
    comp.details.set('แจ้งปัญหาปุ่มค้างบนหน้า Diff');
    comp.attachmentFile.set(file);
    fixture.detectChanges();

    comp.submit();
    fixture.detectChanges();

    const req = http.expectOne('/api/feedback');
    expect(req.request.method).toBe('POST');
    expect(req.request.body instanceof FormData).toBe(true);
    const fd = req.request.body as FormData;
    expect(fd.get('reporterName')).toBe('ชิโร่');
    expect(fd.get('reporterEmail')).toBe('shiro@example.com');
    expect(fd.get('topic')).toBe('BUG');
    expect(fd.get('details')).toBe('แจ้งปัญหาปุ่มค้างบนหน้า Diff');
    expect((fd.get('attachment') as File)?.name).toBe('bug.png');

    req.flush({ status: 'SENT', recipient: 'shirobox.jp@gmail.com', subject: 'คุณได้รับ คำแนะนำจาก shiro-sekai.work' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.status-banner.is-success')?.textContent).toContain('shirobox.jp@gmail.com');
    expect(comp.reporterName()).toBe('');
    expect(comp.details()).toBe('');
    expect(comp.attachmentFile()).toBeNull();
  });

  it('provides Feedback translations across all 17 languages', () => {
    const referenceKeys = Object.keys(FEEDBACK_TRANSLATIONS['en']);
    expect(Object.keys(FEEDBACK_TRANSLATIONS).length).toBe(17);
    for (const [code, dict] of Object.entries(FEEDBACK_TRANSLATIONS)) {
      const missing = referenceKeys.filter(k => !(k in dict));
      expect(missing, `${code} is missing keys`).toEqual([]);
      if (code !== 'en') {
        expect(dict['tools.feedback.formTitle'], `${code} formTitle`).not.toBe(FEEDBACK_TRANSLATIONS['en']['tools.feedback.formTitle']);
        expect(dict['tools.feedback.submitBtn'], `${code} submitBtn`).not.toBe(FEEDBACK_TRANSLATIONS['en']['tools.feedback.submitBtn']);
      }
    }
  });
});
