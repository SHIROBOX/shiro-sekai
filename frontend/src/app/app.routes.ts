import { Routes } from '@angular/router';
import { HomePage } from './pages/home/home';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: HomePage },
  { path: 'tools/json-formatter', loadComponent: () => import('./pages/json-formatter/json-formatter').then(m => m.JsonFormatterTool) },
  { path: 'tools/diff', loadComponent: () => import('./pages/diff/diff').then(m => m.DiffTool) },
  { path: 'tools/image-base64', loadComponent: () => import('./pages/image-base64/image-base64').then(m => m.ImageBase64Tool) },
  { path: 'tools/qr-code', loadComponent: () => import('./pages/qr-code/qr-code').then(m => m.QrCodeGenerator) },
  { path: 'tools/jwt', loadComponent: () => import('./pages/jwt/jwt').then(m => m.JwtTool) },
  { path: 'tools/timestamp', loadComponent: () => import('./pages/timestamp/timestamp').then(m => m.TimestampTool) },
  { path: '**', redirectTo: '' }
];
