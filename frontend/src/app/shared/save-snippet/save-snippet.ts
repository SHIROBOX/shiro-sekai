import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';

@Component({
  selector: 'app-save-snippet',
  imports: [FormsModule],
  templateUrl: './save-snippet.html',
  styleUrl: './save-snippet.scss'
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
