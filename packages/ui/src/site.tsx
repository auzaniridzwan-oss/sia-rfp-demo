import type { CabinClass, WebEntity } from '@sia/core';
import { createContext, useContext, type ReactNode } from 'react';

/**
 * Everything brand-specific the shared pages need. Each app passes its own SiteConfig;
 * the components only read from here and from the semantic theme tokens.
 */
export interface HeroSlide {
  title: string;
  subtitle: string;
  image?: string;
  /** Destination code the slide's CTA pre-fills in the search widget. */
  destination?: string;
}

export interface PromoCard {
  id: string;
  title: string;
  body: string;
  image?: string;
  cta: string;
  destination?: string;
}

export interface SiteConfig {
  entity: WebEntity;
  name: string;
  logo: { src: string; alt: string };
  nav: { label: string; to: string }[];
  hero: { bannerPlacement: string; slides: HeroSlide[] };
  /** Optional Braze Banner slot above the promo row; the placement ID is also the div id. */
  highlight?: { placementId: string };
  promo: { placement: string; heading: string; fallback: PromoCard[] };
  /** Cabins offered in the search widget, in display order. */
  cabins: { value: CabinClass; label: string }[];
  /** Optional accent per cabin for fare headers (SQ cabin-class colours). */
  cabinColors?: Partial<Record<CabinClass, string>>;
  destinationImages: Record<string, string>;
  /** Small print under prices, e.g. Scoot's "illustrative prices" note (decision D11). */
  pricesNote?: string;
  footer: { columns: { title: string; links: string[] }[]; legal: string };
  loyaltyName: string;
}

/** Every Braze Banner placement a site renders (refreshed together, max 10). */
export const bannerPlacements = (site: SiteConfig) => [site.hero.bannerPlacement, ...(site.highlight ? [site.highlight.placementId] : [])];

const SiteContext = createContext<SiteConfig | null>(null);

export function SiteProvider({ config, children }: { config: SiteConfig; children: ReactNode }) {
  return <SiteContext.Provider value={config}>{children}</SiteContext.Provider>;
}

export function useSite(): SiteConfig {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error('useSite must be used inside <SiteProvider>');
  return ctx;
}
