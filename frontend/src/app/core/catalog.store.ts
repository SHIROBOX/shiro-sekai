import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiService, ToolInfo } from './api.service';

export interface ToolGroup {
  name: string;
  tools: ToolInfo[];
}

@Injectable({ providedIn: 'root' })
export class CatalogStore {
  private readonly api = inject(ApiService);

  readonly tools = signal<ToolInfo[]>([]);
  readonly status = signal<'loading' | 'ready' | 'error'>('loading');

  readonly groups = computed<ToolGroup[]>(() => {
    const map = new Map<string, ToolInfo[]>();
    for (const tool of this.tools()) {
      const list = map.get(tool.category) ?? [];
      list.push(tool);
      map.set(tool.category, list);
    }
    return [...map].map(([name, tools]) => ({ name, tools }));
  });

  constructor() {
    this.load();
  }

  load() {
    this.status.set('loading');
    this.api.tools().subscribe({
      next: tools => {
        this.tools.set(tools);
        // The global LoadingService owns the 1.5s full-screen loader timing.
        this.status.set('ready');
      },
      error: () => this.status.set('error')
    });
  }
}
