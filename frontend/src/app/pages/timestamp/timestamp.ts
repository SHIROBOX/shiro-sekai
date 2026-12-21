import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CopyButton } from '../../shared/copy-button/copy-button';

@Component({
  selector: 'app-timestamp',
  imports: [FormsModule, CopyButton],
  templateUrl: './timestamp.html',
  styleUrl: './timestamp.scss'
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
