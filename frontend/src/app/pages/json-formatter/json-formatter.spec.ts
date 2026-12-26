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

    (fixture.componentInstance as any).input.set('{"name":"shiro"}');
    (fixture.componentInstance as any).formatJson();
    fixture.detectChanges();
    expect(host.querySelector('.status-alert')?.textContent).toContain('จัดรูปแบบ JSON สำเร็จแล้ว');

    i18n.setLanguage('en');
    fixture.detectChanges();
    expect(host.querySelector('.status-alert')?.textContent).toContain('JSON formatted successfully!');
  });

  it('starts empty and Clear resets both Input and Output', () => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(JsonFormatterTool);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();

    expect(comp.input()).toBe('');
    expect(comp.output()).toBe('');

    comp.input.set('{"a":1}');
    comp.formatJson();
    fixture.detectChanges();
    expect(comp.output()).toContain('"a": 1');

    const clearBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.clear-btn');
    expect(clearBtn.textContent).toContain('Clear');
    clearBtn.click();
    fixture.detectChanges();

    expect(comp.input()).toBe('');
    expect(comp.output()).toBe('');
    expect(comp.validationStatus()).toBeNull();
  });

  it('shows the chosen conversion format in Output without downloading', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(JsonFormatterTool);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(comp.convertFormat()).toBe('json');
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('.convert-select');
    expect(select.value).toBe('json');

    comp.input.set('{"id":1,"name":"Shiro"}');
    const createObjectUrl = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectUrl, configurable: true });

    select.value = 'xml';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(comp.convertFormat()).toBe('xml');
    expect(comp.output()).toContain('<root><id>1</id><name>Shiro</name></root>');

    select.value = 'csv';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(comp.output()).toContain('"id","name"');

    select.value = 'yaml';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(comp.output()).toContain('"id": 1');

    select.value = 'json';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(comp.output()).toContain('"id": 1');
    expect(createObjectUrl).not.toHaveBeenCalled();
  });
});
