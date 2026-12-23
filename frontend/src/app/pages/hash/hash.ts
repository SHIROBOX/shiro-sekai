import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '../../core/translate.pipe';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { SaveSnippet } from '../../shared/save-snippet/save-snippet';

type Algo = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

@Component({
  selector: 'app-hash',
  imports: [FormsModule, TranslatePipe, CopyButton, SaveSnippet],
  templateUrl: './hash.html',
  styleUrl: './hash.scss'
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
