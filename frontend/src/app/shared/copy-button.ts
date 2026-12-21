import { Component, input, signal } from '@angular/core';

@Component({
  selector: 'app-copy-button',
  template: `<button type="button" class="btn quiet" [disabled]="!text()" (click)="copy()">{{ done() ? 'คัดลอกแล้ว' : label() }}</button>`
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
