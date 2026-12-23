import { Component, input, signal } from '@angular/core';
import { TranslatePipe } from '../../core/translate.pipe';

@Component({
  selector: 'app-copy-button',
  imports: [TranslatePipe],
  templateUrl: './copy-button.html',
  styleUrl: './copy-button.scss'
})
export class CopyButton {
  /** Translation key for the button label. */
  readonly text = input.required<string>();
  readonly label = input('common.copy');
  protected readonly done = signal(false);

  async copy() {
    try {
      await navigator.clipboard.writeText(this.text());
      this.done.set(true);
      setTimeout(() => this.done.set(false), 1500);
    } catch {
      this.done.set(false);
    }
  }
}
