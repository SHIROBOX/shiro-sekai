import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { LoadingService } from './core/loading.service';

describe('App routing', () => {
  it('navigates from the Home JSON Formatter card to /tools/json-formatter', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)]
    });
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    await router.navigateByUrl('/');
    fixture.detectChanges();
    http.expectOne('/api/tools').flush([]);
    fixture.detectChanges();

    const card: HTMLAnchorElement = fixture.nativeElement.querySelector('.tool-card');
    expect(card.getAttribute('href')).toBe('/tools/json-formatter');

    card.click();
    expect(TestBed.inject(LoadingService).visible()).toBe(true);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe('/tools/json-formatter');
    expect(fixture.nativeElement.querySelector('app-json-formatter')).toBeTruthy();
    http.verify();
  });
});
