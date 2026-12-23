import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogStore } from '../../core/catalog.store';
import { TranslatePipe } from '../../core/translate.pipe';
import { LanguageSelector } from '../../shared/language-selector/language-selector';
import { NewsBanner } from '../../shared/news-banner/news-banner';

@Component({
  selector: 'app-home',
  imports: [RouterLink, TranslatePipe, LanguageSelector, NewsBanner],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class HomePage {
  protected readonly catalog = inject(CatalogStore);
}
