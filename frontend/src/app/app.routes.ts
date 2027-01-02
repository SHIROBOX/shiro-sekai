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
  { path: 'login', loadComponent: () => import('./pages/login/login').then(m => m.LoginPage) },
  { path: 'create-user', loadComponent: () => import('./pages/create-user/create-user').then(m => m.CreateUserPage) },
  { path: 'tools/swiss-round', loadComponent: () => import('./pages/swiss-round/swiss-round').then(m => m.SwissRoundPage) },
  { path: 'tools/swiss-round/timer', loadComponent: () => import('./pages/swiss-round/swiss-round-timer').then(m => m.SwissRoundTimerPage) },
  { path: 'tools/swiss-round/board', loadComponent: () => import('./pages/swiss-round/swiss-round-board').then(m => m.SwissRoundBoardPage) },
  { path: 'tools/swiss-round/register', loadComponent: () => import('./pages/swiss-round/swiss-round-register').then(m => m.SwissRoundRegisterPage) },
  { path: 'feedback', loadComponent: () => import('./pages/feedback/feedback').then(m => m.FeedbackPage) },
  { path: '**', redirectTo: '' }
];
