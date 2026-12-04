import { useBanner } from '@sia/react';
import { useEffect, useRef, useState } from 'react';
import { useSite } from '../site';

/**
 * Braze Banner slot `ux_highlight_1` (website personalisation demo).
 *
 * The target <div id="ux_highlight_1"> is always in the DOM (Braze renders into it), but
 * the section stays collapsed and hidden until Braze delivers a banner for this
 * placement. When a NEW banner arrives it expands open, rises in, pulses an accent glow
 * three times and a shimmer sweeps across it, then scrolls into view if it's off-screen.
 * Control-group banners are inserted (impression counted) but stay hidden.
 */
export function HighlightBanner() {
  const site = useSite();
  if (!site.highlight) return null;
  return <HighlightSlot placementId={site.highlight.placementId} />;
}

function HighlightSlot({ placementId }: { placementId: string }) {
  const { ref, hasBanner, bannerKey } = useBanner(placementId);
  const section = useRef<HTMLElement>(null);
  // Animations restart for every newly delivered banner. The target div itself must never
  // remount (Braze's iframe lives inside it), so only classes and the overlay are reset.
  const [animating, setAnimating] = useState(false);
  const [shimmerKey, setShimmerKey] = useState(0);

  useEffect(() => {
    if (!hasBanner || !bannerKey) return;
    setAnimating(false);
    const start = requestAnimationFrame(() => {
      setAnimating(true);
      setShimmerKey((k) => k + 1);
    });
    const scroll = setTimeout(() => {
      const el = section.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 450);
    const stop = setTimeout(() => setAnimating(false), 5000);
    return () => {
      cancelAnimationFrame(start);
      clearTimeout(scroll);
      clearTimeout(stop);
    };
  }, [hasBanner, bannerKey]);

  return (
    <section
      ref={section}
      aria-label="Highlights"
      aria-hidden={!hasBanner}
      data-braze-placement={placementId}
      className={`grid transition-[grid-template-rows,opacity,margin] duration-700 ease-out motion-reduce:transition-none ${
        hasBanner ? 'mt-10 grid-rows-[1fr] opacity-100' : 'pointer-events-none mt-0 grid-rows-[0fr] opacity-0'
      }`}
    >
      {/* Vertical padding gives the glow room to show; only applied once the banner is in. */}
      <div className={`min-h-0 overflow-hidden transition-[padding] duration-700 ${hasBanner ? 'py-5' : 'py-0'}`}>
        <div className={`relative outline outline-[3px] outline-transparent ${animating ? 'animate-sia-rise motion-reduce:animate-none' : ''}`}>
          <div className={`relative ${animating ? 'animate-sia-glow motion-reduce:animate-none' : ''}`}>
            {/* Braze inserts the banner here as an iframe; Web SDK 6.13 sets the iframe's height to
                the banner's content, so the slot follows it instead of forcing a fixed box. */}
            <div id={placementId} ref={ref} className="w-full [&>iframe]:block [&>iframe]:w-full" />
            {animating && (
              <span key={shimmerKey} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
                <span className="absolute inset-y-0 -left-1/2 w-[200%] animate-sia-shimmer bg-[linear-gradient(100deg,transparent_35%,rgba(255,255,255,0.45)_50%,transparent_65%)] motion-reduce:hidden" />
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
