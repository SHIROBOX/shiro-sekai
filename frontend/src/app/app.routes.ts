import { Routes } from '@angular/router';
import { HomePage } from './pages/home/home';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: HomePage },
  { path: 'snippets', loadComponent: () => import('./pages/snippets/snippets').then(m => m.SnippetsPage) },
  { path: 'tools/json-formatter', loadComponent: () => import('./pages/json-formatter/json-formatter').then(m => m.JsonFormatterTool) },
  { path: 'tools/diff', loadComponent: () => import('./pages/diff/diff').then(m => m.DiffTool) },
  { path: 'tools/base64', loadComponent: () => import('./pages/base64/base64').then(m => m.Base64Tool) },
  { path: 'tools/url-codec', loadComponent: () => import('./pages/url-codec/url-codec').then(m => m.UrlCodecTool) },
  { path: 'tools/hash', loadComponent: () => import('./pages/hash/hash').then(m => m.HashTool) },
  { path: 'tools/uuid', loadComponent: () => import('./pages/uuid/uuid').then(m => m.UuidTool) },
  { path: 'tools/timestamp', loadComponent: () => import('./pages/timestamp/timestamp').then(m => m.TimestampTool) },
  { path: '**', redirectTo: '' }
];
