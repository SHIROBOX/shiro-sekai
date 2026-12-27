import { Component, inject } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { LoadingService } from './core/loading.service';
import { FullLoading } from './shared/full-loading/full-loading';
import { TopToPage } from './shared/top-to-page/top-to-page';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, FullLoading, TopToPage],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly loading = inject(LoadingService);

  constructor() {
    const router = inject(Router);
    router.events.subscribe(event => {
      if (event instanceof NavigationStart) {
        this.loading.beginNavigation();
      } else if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        this.loading.endNavigation();
      }
    });
  }
}
