import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BannerRefresher } from './braze/banners';
import { createStorage } from './storage';

function stubSdk() {
  let subscriber: (b: Record<string, unknown>) => void = () => {};
  return {
    calls: [] as string[][],
    emit(b: Record<string, unknown>) {
      subscriber(b);
    },
    subscribeToBannersUpdates(fn: (b: Record<string, unknown>) => void) {
      subscriber = fn;
      return 'sub';
    },
    removeSubscription() {},
    requestBannersRefresh(ids: string[], ok?: () => void) {
      this.calls.push(ids);
      ok?.();
    },
  };
}

describe('BannerRefresher', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const make = () => {
    const notes: string[] = [];
    const sdk = stubSdk();
    const r = new BannerRefresher(['sq_home_hero', 'ux_highlight_1'], createStorage(`t${Math.random()}`), (name, status) => notes.push(`${name}:${status}`));
    r.attach(sdk as never);
    return { r, sdk, notes };
  };

  it('requests every placement in one call and spends one token', () => {
    const { r, sdk } = make();
    expect(r.refresh('test')).toBe(true);
    expect(sdk.calls).toEqual([['sq_home_hero', 'ux_highlight_1']]);
    expect(r.state().tokens).toBe(4);
  });

  it('stops at 5 tokens per session and refills one every 3 minutes', () => {
    const { r, notes } = make();
    for (let i = 0; i < 5; i++) expect(r.refresh('x')).toBe(true);
    expect(r.refresh('x')).toBe(false);
    expect(notes.at(-1)).toBe('banner refresh skipped:rejected');
    vi.advanceTimersByTime(180_000);
    expect(r.state().tokens).toBe(1);
  });

  it('coalesces triggers into one delayed refresh', () => {
    const { r, sdk } = make();
    r.schedule('sia_searched_flight');
    r.schedule('consent');
    expect(sdk.calls.length).toBe(0);
    vi.advanceTimersByTime(5_000);
    expect(sdk.calls.length).toBe(1);
  });

  it('delays the page-load refresh, and skips it on reload within the same session', () => {
    const { r, sdk } = make();
    r.initialRefresh();
    expect(sdk.calls.length).toBe(0);
    vi.advanceTimersByTime(2_000);
    expect(sdk.calls.length).toBe(1);
    r.initialRefresh();
    vi.advanceTimersByTime(30_000);
    expect(sdk.calls.length).toBe(1);
  });

  it('refunds the token and retries once when the SDK never answers', () => {
    const { r, sdk, notes } = make();
    sdk.requestBannersRefresh = function (ids: string[]) {
      this.calls.push(ids); // no callback, like a not-ready SDK
    };
    r.refresh('x');
    expect(r.state().tokens).toBe(4);
    vi.advanceTimersByTime(8_000);
    expect(r.state().tokens).toBe(5);
    expect(notes).toContain('banner refresh:failed');
    vi.advanceTimersByTime(3_000);
    expect(sdk.calls.length).toBe(2);
  });

  it('notifies listeners and logs when a new banner arrives', () => {
    const { r, sdk, notes } = make();
    const seen: (string | null)[] = [];
    r.subscribe((s) => seen.push((s.ux_highlight_1 as { id: string } | null)?.id ?? null));
    sdk.emit({ ux_highlight_1: { id: 'b1', isControl: false } });
    expect(seen.at(-1)).toBe('b1');
    expect(notes).toContain('banner received: ux_highlight_1:sent');
  });
});
