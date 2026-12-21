import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ApiService, Snippet } from '../core/api.service';
import { CopyButton } from '../shared/copy-button';

@Component({
  selector: 'app-snippets',
  imports: [DatePipe, CopyButton],
  template: `
    <header class="tool-head">
      <h1>ที่บันทึกไว้</h1>
      <p>ผลลัพธ์ที่คุณบันทึกจากเครื่องมือต่าง ๆ เรียงจากใหม่ไปเก่า</p>
    </header>

    @if (error()) {
      <p class="err">โหลดข้อมูลไม่สำเร็จ ตรวจสอบว่า backend ทำงานอยู่</p>
    } @else if (loaded() && items().length === 0) {
      <p class="state">ยังไม่มีรายการ ลองใช้เครื่องมือสักตัวแล้วกด "บันทึกผลลัพธ์"</p>
    }

    @for (item of items(); track item.id) {
      <article>
        <div class="head">
          <div>
            <h2>{{ item.title }}</h2>
            <small>{{ item.toolSlug }} · {{ item.createdAt | date: 'dd/MM/yyyy HH:mm' }}</small>
          </div>
          <div class="actions">
            <app-copy-button [text]="item.content" />
            <button type="button" class="btn quiet" (click)="remove(item)">ลบ</button>
          </div>
        </div>
        <pre class="out">{{ item.content }}</pre>
      </article>
    }
  `,
  styles: `
    article { margin-bottom: 1.75rem; }
    .head { display: flex; justify-content: space-between; gap: 1rem; align-items: flex-start; margin-bottom: 0.5rem; }
    h2 { margin: 0; }
    small { color: var(--ink-soft); }
    .actions { display: flex; gap: 0.5rem; }
  `
})
export class SnippetsPage {
  private readonly api = inject(ApiService);

  protected readonly items = signal<Snippet[]>([]);
  protected readonly loaded = signal(false);
  protected readonly error = signal(false);

  constructor() {
    this.api.snippets().subscribe({
      next: items => { this.items.set(items); this.loaded.set(true); },
      error: () => { this.error.set(true); this.loaded.set(true); }
    });
  }

  remove(item: Snippet) {
    this.api.deleteSnippet(item.id).subscribe({
      next: () => this.items.update(list => list.filter(s => s.id !== item.id)),
      error: () => this.error.set(true)
    });
  }
}
