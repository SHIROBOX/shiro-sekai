import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CopyButton } from '../shared/copy-button';
import { SaveSnippet } from '../shared/save-snippet';

@Component({
  selector: 'app-uuid',
  imports: [FormsModule, CopyButton, SaveSnippet],
  template: `
    <header class="tool-head">
      <h1>UUID Generator</h1>
      <p>สร้าง UUID v4 แบบสุ่ม ครั้งละ 1 ถึง 50 ค่า</p>
    </header>

    <div class="row">
      <label class="field">
        <span>จำนวน</span>
        <input type="number" min="1" max="50" [ngModel]="count()" (ngModelChange)="count.set($event)" style="width:7rem">
      </label>
      <button type="button" class="btn" style="align-self:end" (click)="generate()">สร้างใหม่</button>
      <app-copy-button style="align-self:end" [text]="text()" label="คัดลอกทั้งหมด" />
    </div>

    <pre class="out">{{ text() }}</pre>

    <app-save-snippet toolSlug="uuid" [content]="text()" />
  `
})
export class UuidTool {
  protected readonly count = signal(5);
  protected readonly values = signal<string[]>([]);
  protected readonly text = computed(() => this.values().join('\n'));

  constructor() {
    this.generate();
  }

  generate() {
    const n = Math.min(50, Math.max(1, Math.floor(Number(this.count()) || 1)));
    this.values.set(Array.from({ length: n }, () => crypto.randomUUID()));
  }
}
