import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CopyButton } from '../shared/copy-button';
import { SaveSnippet } from '../shared/save-snippet';

type Algo = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

@Component({
  selector: 'app-hash',
  imports: [FormsModule, CopyButton, SaveSnippet],
  template: `
    <header class="tool-head">
      <h1>Hash Generator</h1>
      <p>สร้างค่า hash จากข้อความ ผ่าน Web Crypto API ในเบราว์เซอร์</p>
    </header>

    <div class="row">
      <div class="seg" role="group" aria-label="อัลกอริทึม">
        @for (a of algos; track a) {
          <button type="button" [attr.aria-pressed]="algo() === a" (click)="setAlgo(a)">{{ a }}</button>
        }
      </div>
    </div>

    <label class="field">
      <span>Input</span>
      <textarea spellcheck="false" [ngModel]="input()" (ngModelChange)="setInput($event)"></textarea>
    </label>

    <div class="row">
      <span class="label" style="margin:0">Hex digest</span>
      <app-copy-button [text]="out()" />
    </div>
    <pre class="out">{{ out() }}</pre>

    <app-save-snippet toolSlug="hash" [content]="out()" />
  `
})
export class HashTool {
  protected readonly algos: Algo[] = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
  protected readonly input = signal('');
  protected readonly algo = signal<Algo>('SHA-256');
  protected readonly out = signal('');

  setInput(value: string) {
    this.input.set(value);
    this.run();
  }

  setAlgo(value: Algo) {
    this.algo.set(value);
    this.run();
  }

  private async run() {
    const text = this.input();
    if (!text) {
      this.out.set('');
      return;
    }
    const digest = await crypto.subtle.digest(this.algo(), new TextEncoder().encode(text));
    // ignore stale results if the input changed while hashing
    if (text !== this.input()) return;
    this.out.set([...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join(''));
  }
}
