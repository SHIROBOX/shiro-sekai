import { Component, input, signal } from '@angular/core';

@Component({
  selector: 'app-copy-button',
  templateUrl: './copy-button.html',
  styleUrl: './copy-button.scss'
})
export class CopyButton {
  readonly text = input.required<string>();
  readonly label = input('คัดลอก');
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
