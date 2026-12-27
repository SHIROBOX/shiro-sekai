import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export interface ToolInfo {
  slug: string;
  name: string;
  description: string;
  category: string;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  tools() {
    return this.http.get<ToolInfo[]>('/api/tools');
  }
}
