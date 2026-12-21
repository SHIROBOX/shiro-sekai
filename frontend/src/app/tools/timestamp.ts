import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CopyButton } from '../shared/copy-button';

@Component({
  selector: 'app-timestamp',
  imports: [FormsModule, CopyButton],
  template: `
    <header class="tool-head">
      <h1>Timestamp Converter</h1>
      <p>ใส่ Unix timestamp (วินาทีหรือมิลลิวินาที) หรือวันเวลา เช่น 2026-12-21 14:30 แล้วดูผลทุกรูปแบบ</p>
    </header>

    <div class="row">
      <label class="field" style="flex:1; min-width:16rem">
        <span>Input</span>
        <input type="text" [ngModel]="input()" (ngModelChange)="input.set($event)" placeholder="1766300000 หรือ 2026-12-21T14:30:00+07:00">
      </label>
      <button type="button" class="btn quiet" style="align-self:end" (click)="useNow()">ใช้เวลาตอนนี้</button>
    </div>

    @if (error()) {
      <p class="err" role="alert">อ่านค่าไม่ได้ ลองใส่เป็นตัวเลข timestamp หรือรูปแบบ YYYY-MM-DD HH:mm</p>
    }

    @if (rows().length) {
      <dl class="kv">
        @for (r of rows(); track r.label) {
          <dt>{{ r.label }}</dt>
          <dd>{{ r.value }}</dd>
          <app-copy-button [text]="r.value" />
        }
      </dl>
    }
  `
})
export class TimestampTool {
  protected readonly input = signal('');

  private readonly date = computed<Date | null>(() => {
    const text = this.input().trim();
    if (!text) return null;
    if (/^-?\d+(\.\d+)?$/.test(text)) {
      const n = Number(text);
      // 13+ digits is treated as milliseconds
      return new Date(Math.abs(n) >= 1e12 ? n : n * 1000);
    }
    return new Date(text);
  });

  protected readonly error = computed(() => {
    const d = this.date();
    return d !== null && isNaN(d.getTime());
  });

  protected readonly rows = computed(() => {
    const d = this.date();
    if (!d || isNaN(d.getTime())) return [];
    return [
      { label: 'Unix (วินาที)', value: String(Math.floor(d.getTime() / 1000)) },
      { label: 'Unix (มิลลิวินาที)', value: String(d.getTime()) },
      { label: 'ISO 8601 (UTC)', value: d.toISOString() },
      { label: 'เวลาท้องถิ่น', value: d.toLocaleString('th-TH', { dateStyle: 'full', timeStyle: 'medium' }) }
    ];
  });

  useNow() {
    this.input.set(String(Math.floor(Date.now() / 1000)));
  }
}
