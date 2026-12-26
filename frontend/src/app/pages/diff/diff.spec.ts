import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { computeDiff, DiffTool } from './diff';

describe('DiffTool', () => {
  it('highlights AA -> A character by character like the reference layout', () => {
    const diff = computeDiff('AA', 'A');
    expect(diff.rows.length).toBe(1);
    expect(diff.rows[0].kind).toBe('change');
    expect(diff.rows[0].left?.lineNo).toBe(1);
    expect(diff.rows[0].left?.segments).toEqual([
      { text: 'A', kind: 'del' },
      { text: 'A', kind: 'equal' }
    ]);
    expect(diff.rows[0].right?.lineNo).toBe(1);
    expect(diff.rows[0].right?.segments).toEqual([{ text: 'A', kind: 'equal' }]);
    expect(diff.added).toBe(1);
    expect(diff.removed).toBe(1);
    expect(diff.unified).toBe('- AA\n+ A');
  });

  it('matches lines with LCS and counts additions, deletions and equal lines', () => {
    const diff = computeDiff('a\nb\nc', 'a\nc\nd');
    expect(diff.unchanged).toBe(2);
    expect(diff.added).toBe(1);
    expect(diff.removed).toBe(1);
    expect(diff.unified).toBe('  a\n- b\n  c\n+ d');
    expect(diff.rows.map(r => r.kind)).toEqual(['equal', 'delete', 'equal', 'add']);
    expect(diff.rows[1].left?.lineNo).toBe(2);
    expect(diff.rows[1].right).toBeNull();
    expect(diff.rows[3].left).toBeNull();
    expect(diff.rows[3].right?.lineNo).toBe(3);
  });

  it('reports identical texts cleanly and handles CRLF', () => {
    const same = computeDiff('one\r\ntwo', 'one\ntwo');
    expect(same.identical).toBe(true);
    expect(same.added).toBe(0);
    expect(same.removed).toBe(0);
    expect(same.unchanged).toBe(2);
  });

  it('renders labels in the selected language and supports sample, run and reset', () => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(DiffTool);
    const comp = fixture.componentInstance as any;
    const i18n = TestBed.inject(I18nService);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    i18n.setLanguage('th');
    fixture.detectChanges();
    expect(host.textContent).toContain('ข้อความก่อนการเปลี่ยนแปลง');
    expect(host.textContent).toContain('ข้อความหลังการเปลี่ยนแปลง');
    expect(host.textContent).toContain('ดำเนินการ');

    i18n.setLanguage('en');
    fixture.detectChanges();
    expect(host.textContent).toContain('Text before change');
    expect(host.textContent).toContain('Text after change');

    // Empty run shows a translated validation message.
    comp.run();
    fixture.detectChanges();
    expect(host.querySelector('.status-alert')?.textContent).toContain('Enter text in at least one box');

    // Flask button loads a sample and computes the diff immediately.
    const sampleBtn: HTMLButtonElement = host.querySelector('.btn-sample')!;
    sampleBtn.click();
    fixture.detectChanges();
    expect(comp.before()).toContain('AA');
    expect(comp.result()).not.toBeNull();
    expect(host.querySelectorAll('.diff-row').length).toBeGreaterThan(1);
    expect(host.querySelector('.mark-del')?.textContent).toBe('A');

    // Reset clears inputs and result.
    const resetBtn: HTMLButtonElement = host.querySelector('.btn-reset')!;
    resetBtn.click();
    fixture.detectChanges();
    expect(comp.before()).toBe('');
    expect(comp.after()).toBe('');
    expect(comp.result()).toBeNull();
    expect(host.textContent).toContain('Click Compare to see the differences.');
  });

  it('shows the no-changes state when both texts are identical', () => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(DiffTool);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();

    comp.before.set('same\ntext');
    comp.after.set('same\ntext');
    comp.run();
    fixture.detectChanges();

    expect(comp.result()?.identical).toBe(true);
    expect(fixture.nativeElement.querySelector('.diff-empty.is-identical')).not.toBeNull();
  });
});
