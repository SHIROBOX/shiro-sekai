import { Routes } from '@angular/router';
import { HomePage } from './pages/home/home';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: HomePage },
  { path: 'tools/json-formatter', loadComponent: () => import('./pages/json-formatter/json-formatter').then(m => m.JsonFormatterTool) },
  { path: 'tools/diff', loadComponent: () => import('./pages/diff/diff').then(m => m.DiffTool) },
  { path: 'tools/timestamp', loadComponent: () => import('./pages/timestamp/timestamp').then(m => m.TimestampTool) },
  { path: '**', redirectTo: '' }
];
