import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';

@Component({
  selector: 'app-save-snippet',
  imports: [FormsModule],
  template: `
    <div class="row">
      <input type="text" class="title" maxlength="120" placeholder="ตั้งชื่อก่อนบันทึก (ไม่บังคับ)"
             aria-label="ชื่อที่จะบันทึก" [ngModel]="title()" (ngModelChange)="title.set($event)">
      <button type="button" class="btn" [disabled]="!content() || busy()" (click)="save()">บันทึกผลลัพธ์</button>
      @if (message()) {
        <span role="status">{{ message() }}</span>
      }
    </div>
  `,
  styles: `.title { max-width: 22rem; }`
})
export class SaveSnippet {
  private readonly api = inject(ApiService);

  readonly toolSlug = input.required<string>();
  readonly content = input.required<string>();

  protected readonly title = signal('');
  protected readonly busy = signal(false);
  protected readonly message = signal('');

  save() {
    const title = this.title().trim() || `${this.toolSlug()} ${new Date().toLocaleString('th-TH')}`;
    this.busy.set(true);
    this.message.set('');
    this.api.createSnippet({ toolSlug: this.toolSlug(), title, content: this.content() }).subscribe({
      next: () => {
        this.busy.set(false);
        this.title.set('');
        this.message.set('บันทึกแล้ว ดูได้ที่ "ที่บันทึกไว้"');
      },
      error: () => {
        this.busy.set(false);
        this.message.set('บันทึกไม่สำเร็จ ตรวจสอบว่า backend ทำงานอยู่');
      }
    });
  }
}
