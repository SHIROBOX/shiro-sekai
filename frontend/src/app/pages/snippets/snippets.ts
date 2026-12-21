import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ApiService, Snippet } from '../../core/api.service';
import { CopyButton } from '../../shared/copy-button/copy-button';

@Component({
  selector: 'app-snippets',
  imports: [DatePipe, CopyButton],
  templateUrl: './snippets.html',
  styleUrl: './snippets.scss'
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
