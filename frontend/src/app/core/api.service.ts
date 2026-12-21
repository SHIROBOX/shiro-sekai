import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export interface ToolInfo {
  slug: string;
  name: string;
  description: string;
  category: string;
}

export interface Snippet {
  id: number;
  toolSlug: string;
  title: string;
  content: string;
  createdAt: string;
}

export interface SnippetInput {
  toolSlug: string;
  title: string;
  content: string;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  tools() {
    return this.http.get<ToolInfo[]>('/api/tools');
  }

  snippets() {
    return this.http.get<Snippet[]>('/api/snippets');
  }

  createSnippet(input: SnippetInput) {
    return this.http.post<Snippet>('/api/snippets', input);
  }

  deleteSnippet(id: number) {
    return this.http.delete<void>(`/api/snippets/${id}`);
  }
}
