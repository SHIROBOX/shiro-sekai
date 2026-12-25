import { LoadingService } from './loading.service';

describe('LoadingService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows the loader for at least 1.5s on direct URL entry', () => {
    const loading = new LoadingService();
    expect(loading.visible()).toBe(true);

    loading.endNavigation();
    vi.advanceTimersByTime(1499);
    expect(loading.visible()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(loading.visible()).toBe(false);
  });

  it('shows the loader for 1.5s on route changes', () => {
    const loading = new LoadingService();
    vi.advanceTimersByTime(1500);
    expect(loading.visible()).toBe(false);

    loading.beginNavigation();
    expect(loading.visible()).toBe(true);
    vi.advanceTimersByTime(400);
    loading.endNavigation();
    expect(loading.visible()).toBe(true);
    vi.advanceTimersByTime(1100);
    expect(loading.visible()).toBe(false);
  });

  it('shows the loader for 1.5s on language changes', () => {
    const loading = new LoadingService();
    vi.advanceTimersByTime(1500);

    loading.trigger();
    expect(loading.visible()).toBe(true);
    vi.advanceTimersByTime(1499);
    expect(loading.visible()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(loading.visible()).toBe(false);
  });
});
