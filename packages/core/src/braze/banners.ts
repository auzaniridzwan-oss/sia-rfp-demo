import type * as BrazeSdk from '@braze/web-sdk';
import type { Storage } from '../storage';

type Sdk = typeof BrazeSdk;
export type BannerSnapshot = Record<string, BrazeSdk.Banner | null>;

/**
 * Braze Web SDK 6.1+ rate-limits explicit banner refreshes per user session:
 * 5 tokens to start, +1 token every 180 s; up to 10 placements per request.
 * (braze.com/docs/developer_guide/banners/placements). The automatic refresh at a new
 * session / changeUser() is free, and only happens once the site has subscribed and made
 * at least one explicit refresh.
 */
const MAX_TOKENS = 5;
const REFILL_MS = 180_000;
const MAX_PLACEMENTS = 10;
/** Braze needs a few seconds to process the triggering event before eligibility changes. */
const DEFAULT_DELAY_MS = 5_000;
/** Never spend two tokens within this window; extra triggers are coalesced. */
const MIN_GAP_MS = 20_000;
/** Same as the SDK sessionTimeoutInSeconds: inside it, the SDK's banner cache is current. */
const SESSION_MS = 1_800_000;
/**
 * The SDK silently ignores a refresh made before its first server sync has enabled
 * Banners (no request, no callback). Delay the page-load refresh, and refund + retry a
 * refresh that gets no callback at all.
 */
const INITIAL_DELAY_MS = 2_000;
const NO_RESPONSE_MS = 8_000;

const K_TOKENS = 'banner_tokens';
const K_LAST = 'banner_last_refresh';

export interface BannerState {
  placements: string[];
  tokens: number;
  nextTokenInMs: number | null;
  lastRefreshAt: number | null;
  pending: string[];
}

type Note = (name: string, status: 'sent' | 'rejected' | 'failed', payload?: unknown, detail?: string) => void;

/**
 * One subscription and one refresh request for every Banner placement on the site, so
 * several slots on a page never compete for the per-session token budget.
 */
export class BannerRefresher {
  private sdk: Sdk | null = null;
  private subscription: string | undefined;
  private snapshot: BannerSnapshot = {};
  private listeners = new Set<(s: BannerSnapshot) => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private reasons = new Set<string>();

  constructor(
    readonly placements: string[],
    private readonly storage: Storage,
    private readonly note: Note,
  ) {}

  /** Call after initialize() and before the first refresh (Braze: subscribe first). */
  attach(sdk: Sdk) {
    this.sdk = sdk;
    if (!this.placements.length) return;
    this.subscription = sdk.subscribeToBannersUpdates((banners) => {
      const next = Object.fromEntries(this.placements.map((p) => [p, banners[p] ?? null]));
      for (const p of this.placements) {
        const before = this.snapshot[p];
        const after = next[p];
        if ((before?.id ?? null) !== (after?.id ?? null)) {
          this.note(after ? `banner received: ${p}` : `banner removed: ${p}`, 'sent', after ? { id: after.id, isControl: after.isControl } : undefined);
        }
      }
      this.snapshot = next;
      this.listeners.forEach((l) => l(next));
    });
  }

  /**
   * First refresh after page load. Within an SDK session the SDK already holds the
   * banners (cached), so skip spending a token on reloads.
   */
  initialRefresh() {
    const last = this.storage.get<number>(K_LAST);
    if (last && Date.now() - last < SESSION_MS) return;
    this.schedule('page load', INITIAL_DELAY_MS);
  }

  /** Refresh soon (default 5 s), coalescing triggers and respecting the token budget. */
  schedule(reason: string, delayMs = DEFAULT_DELAY_MS) {
    if (!this.placements.length) return;
    this.reasons.add(reason);
    if (this.timer) return;
    const last = this.storage.get<number>(K_LAST) ?? 0;
    const wait = Math.max(delayMs, last + MIN_GAP_MS - Date.now());
    this.timer = setTimeout(() => {
      this.timer = null;
      const why = [...this.reasons].join(', ');
      this.reasons.clear();
      this.refresh(why);
    }, wait);
  }

  /**
   * Refresh only if the last refresh is older than `staleMs` — for cheap triggers like
   * returning to the homepage or the tab, so they don't drain the token budget.
   */
  scheduleIfStale(reason: string, staleMs = 60_000) {
    const last = this.storage.get<number>(K_LAST) ?? 0;
    if (Date.now() - last >= staleMs) this.schedule(reason, 500);
  }

  /** Refresh now (manual button). Returns false when no token is left. */
  refresh(reason: string, attempt = 1): boolean {
    const sdk = this.sdk;
    if (!sdk || !this.placements.length) return false;
    const { tokens, nextTokenInMs } = this.tokens();
    if (tokens < 1) {
      this.note('banner refresh skipped', 'rejected', { reason }, `No refresh tokens left; next in ${Math.ceil((nextTokenInMs ?? 0) / 1000)}s`);
      return false;
    }
    this.spend();
    const ids = this.placements.slice(0, MAX_PLACEMENTS);
    let answered = false;
    const watchdog = setTimeout(() => {
      if (answered) return;
      this.refund();
      this.note('banner refresh', 'failed', { reason, attempt }, 'No response from the SDK (not ready yet); token refunded');
      if (attempt < 2) setTimeout(() => this.refresh(reason, attempt + 1), 3_000);
    }, NO_RESPONSE_MS);
    sdk.requestBannersRefresh(
      ids,
      () => {
        answered = true;
        clearTimeout(watchdog);
        this.note('banner refresh', 'sent', { reason, placements: ids, tokensLeft: this.tokens().tokens });
      },
      () => {
        answered = true;
        clearTimeout(watchdog);
        // The SDK refused (most likely its own rate limit): trust it and stop for now.
        this.storage.set(K_TOKENS, { tokens: 0, updatedAt: Date.now() });
        this.note('banner refresh', 'failed', { reason, placements: ids }, 'SDK refused the refresh (rate limit or network)');
      },
    );
    return true;
  }

  getBanner(placement: string): BrazeSdk.Banner | null {
    return this.snapshot[placement] ?? null;
  }

  subscribe(listener: (s: BannerSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => this.listeners.delete(listener);
  }

  state(): BannerState {
    const t = this.tokens();
    return { placements: this.placements, tokens: t.tokens, nextTokenInMs: t.nextTokenInMs, lastRefreshAt: this.storage.get<number>(K_LAST), pending: [...this.reasons] };
  }

  detach() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.reasons.clear();
    if (this.sdk && this.subscription) this.sdk.removeSubscription(this.subscription);
    this.sdk = null;
    this.snapshot = {};
    this.storage.remove(K_TOKENS);
    this.storage.remove(K_LAST);
  }

  /** Current token count, refilled for elapsed time (mirrors the SDK's bucket). */
  private tokens(): { tokens: number; nextTokenInMs: number | null } {
    const now = Date.now();
    const s = this.storage.get<{ tokens: number; updatedAt: number }>(K_TOKENS) ?? { tokens: MAX_TOKENS, updatedAt: now };
    const refills = Math.floor((now - s.updatedAt) / REFILL_MS);
    const tokens = Math.min(MAX_TOKENS, s.tokens + refills);
    const updatedAt = tokens >= MAX_TOKENS ? now : s.updatedAt + refills * REFILL_MS;
    if (refills > 0) this.storage.set(K_TOKENS, { tokens, updatedAt });
    return { tokens, nextTokenInMs: tokens >= MAX_TOKENS ? null : updatedAt + REFILL_MS - now };
  }

  private refund() {
    const { tokens } = this.tokens();
    const s = this.storage.get<{ tokens: number; updatedAt: number }>(K_TOKENS);
    this.storage.set(K_TOKENS, { tokens: Math.min(MAX_TOKENS, tokens + 1), updatedAt: s?.updatedAt ?? Date.now() });
  }

  private spend() {
    const now = Date.now();
    const { tokens } = this.tokens();
    const s = this.storage.get<{ tokens: number; updatedAt: number }>(K_TOKENS);
    this.storage.set(K_TOKENS, { tokens: tokens - 1, updatedAt: tokens >= MAX_TOKENS ? now : (s?.updatedAt ?? now) });
    this.storage.set(K_LAST, now);
  }
}
