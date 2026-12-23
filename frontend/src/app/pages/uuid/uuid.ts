import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '../../core/translate.pipe';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { SaveSnippet } from '../../shared/save-snippet/save-snippet';

@Component({
  selector: 'app-uuid',
  imports: [FormsModule, TranslatePipe, CopyButton, SaveSnippet],
  templateUrl: './uuid.html',
  styleUrl: './uuid.scss'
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
