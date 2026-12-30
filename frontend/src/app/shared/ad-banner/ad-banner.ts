import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, ElementRef, afterRenderEffect, inject, input, viewChild } from '@angular/core';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/** Google AdSense publisher ID for this site. */
export const ADSENSE_CLIENT = 'ca-pub-8723418270975312';
/** Replace with your own Google AdSense ad unit slot ID before going live. */
export const ADSENSE_DEFAULT_SLOT = '0000000000';

const ADSENSE_SCRIPT_ID = 'adsbygoogle-loader';
const ADSENSE_SCRIPT_URL = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';

let scriptPromise: Promise<void> | null = null;

/** Loads the AdSense script once, no matter how many banners are rendered. */
function loadAdsense(doc: Document, client: string): Promise<void> {
  if (scriptPromise) return scriptPromise;

  const existing =
    doc.getElementById(ADSENSE_SCRIPT_ID) ??
    doc.querySelector(`script[src^="${ADSENSE_SCRIPT_URL}"]`);
  if (existing) {
    scriptPromise = Promise.resolve();
    return scriptPromise;
  }

  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = doc.createElement('script');
    script.id = ADSENSE_SCRIPT_ID;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `${ADSENSE_SCRIPT_URL}?client=${encodeURIComponent(client)}`;
    script.onload = () => {
      window.adsbygoogle = window.adsbygoogle || [];
      resolve();
    };
    script.onerror = () => {
      scriptPromise = null;
      doc.getElementById(ADSENSE_SCRIPT_ID)?.remove();
      reject(new Error('Google AdSense script failed to load'));
    };
    (doc.head ?? doc.documentElement).appendChild(script);
  });

  return scriptPromise;
}

@Component({
  selector: 'app-ad-banner',
  imports: [],
  templateUrl: './ad-banner.html',
  styleUrl: './ad-banner.scss'
})
export class AdBanner {
  /** Google AdSense publisher ID (ca-pub-...). Defaults to ADSENSE_CLIENT. */
  readonly adClient = input<string>(ADSENSE_CLIENT);
  /** Ad slot ID created in your AdSense account. */
  readonly adSlot = input.required<string>();
  /** AdSense ad format, e.g. 'auto', 'rectangle', 'horizontal'. */
  readonly adFormat = input<string>('auto');
  /** Let AdSense size the unit responsively to its container. */
  readonly fullWidthResponsive = input<boolean>(true);

  private readonly doc = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ins = viewChild<ElementRef<HTMLElement>>('insAd');
  private readonly requested = new WeakSet<HTMLElement>();
  private destroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => (this.destroyed = true));

    afterRenderEffect(() => {
      const client = this.adClient();
      const slot = this.adSlot();
      const el = this.ins()?.nativeElement;
      if (!client || !slot || !el || this.requested.has(el)) return;

      this.requested.add(el);
      loadAdsense(this.doc, client)
        .then(() => {
          if (!this.destroyed) (window.adsbygoogle = window.adsbygoogle || []).push({});
        })
        .catch(() => this.requested.delete(el));
    });
  }
}
