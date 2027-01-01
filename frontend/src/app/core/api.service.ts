import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export interface ToolInfo {
  slug: string;
  name: string;
  description: string;
  category: string;
}

export interface FeedbackResponse {
  status: string;
  recipient: string;
  subject: string;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  tools() {
    return this.http.get<ToolInfo[]>('/api/tools');
  }

  submitFeedback(payload: FormData) {
    return this.http.post<FeedbackResponse>('/api/feedback', payload);
  }
}
