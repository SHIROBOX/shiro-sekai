import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CatalogStore } from './core/catalog.store';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly catalog = inject(CatalogStore);
}
