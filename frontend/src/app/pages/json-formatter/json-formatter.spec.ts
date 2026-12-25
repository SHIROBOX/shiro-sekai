import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { JsonFormatterTool } from './json-formatter';

describe('JsonFormatterTool i18n', () => {
  it('renders toolbar, guide and status messages in the selected language', () => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(JsonFormatterTool);
    const i18n = TestBed.inject(I18nService);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    i18n.setLanguage('en');
    fixture.detectChanges();
    expect(host.textContent).toContain('Format / Beautify');
    expect(host.textContent).toContain('JSON Formatter User Guide');

    i18n.setLanguage('th');
    fixture.detectChanges();
    expect(host.textContent).toContain('จัดรูปแบบ / แต่งสวย');
    expect(host.textContent).toContain('คู่มือการใช้งาน JSON Formatter');

    (fixture.componentInstance as any).formatJson();
    fixture.detectChanges();
    expect(host.querySelector('.status-alert')?.textContent).toContain('จัดรูปแบบ JSON สำเร็จแล้ว');

    i18n.setLanguage('en');
    fixture.detectChanges();
    expect(host.querySelector('.status-alert')?.textContent).toContain('JSON formatted successfully!');
  });
});
