import { TestBed } from '@angular/core/testing';
import { AdBanner } from './ad-banner';

describe('AdBanner', () => {
  it('renders the AdSense ins element with the configured client and slot', async () => {
    await TestBed.configureTestingModule({ imports: [AdBanner] }).compileComponents();
    const fixture = TestBed.createComponent(AdBanner);
    fixture.componentRef.setInput('adClient', 'ca-pub-1234567890123456');
    fixture.componentRef.setInput('adSlot', '9876543210');
    fixture.detectChanges();

    const ins: HTMLElement = fixture.nativeElement.querySelector('ins.adsbygoogle');
    expect(ins).toBeTruthy();
    expect(ins.getAttribute('data-ad-client')).toBe('ca-pub-1234567890123456');
    expect(ins.getAttribute('data-ad-slot')).toBe('9876543210');
    expect(ins.getAttribute('data-ad-format')).toBe('auto');
    expect(ins.getAttribute('data-full-width-responsive')).toBe('true');
  });
});
