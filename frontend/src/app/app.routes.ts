import { Routes } from '@angular/router';
import { HomePage } from './pages/home';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: HomePage },
  { path: 'snippets', loadComponent: () => import('./pages/snippets').then(m => m.SnippetsPage) },
  { path: 'tools/json-formatter', loadComponent: () => import('./tools/json-formatter').then(m => m.JsonFormatterTool) },
  { path: 'tools/base64', loadComponent: () => import('./tools/base64').then(m => m.Base64Tool) },
  { path: 'tools/url-codec', loadComponent: () => import('./tools/url-codec').then(m => m.UrlCodecTool) },
  { path: 'tools/hash', loadComponent: () => import('./tools/hash').then(m => m.HashTool) },
  { path: 'tools/uuid', loadComponent: () => import('./tools/uuid').then(m => m.UuidTool) },
  { path: 'tools/timestamp', loadComponent: () => import('./tools/timestamp').then(m => m.TimestampTool) },
  { path: '**', redirectTo: '' }
];
