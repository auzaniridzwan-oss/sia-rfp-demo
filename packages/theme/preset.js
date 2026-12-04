/**
 * Shared Tailwind preset. Every utility points at a semantic CSS variable, so the
 * same component markup renders as SQ or Scoot depending on which tokens.json the
 * app injects at startup (see applyTheme in ./src/index.ts).
 * @type {import('tailwindcss').Config}
 */
export default {
  content: [],
  theme: {
    extend: {
      colors: {
        page: 'var(--color-page-bg)',
        surface: 'var(--color-surface)',
        'surface-alt': 'var(--color-surface-alt)',
        heading: 'var(--color-heading)',
        body: 'var(--color-text)',
        muted: 'var(--color-text-muted)',
        link: 'var(--color-link)',
        border: 'var(--color-border)',
        accent: 'var(--color-accent)',
        'accent-soft': 'var(--color-accent-soft)',
        cta: {
          DEFAULT: 'var(--color-cta-bg)',
          hover: 'var(--color-cta-bg-hover)',
          text: 'var(--color-cta-text)',
        },
        'cta-secondary': {
          DEFAULT: 'var(--color-cta-secondary)',
          hover: 'var(--color-cta-secondary-hover)',
        },
        success: 'var(--color-success)',
        warning: 'var(--color-warning)',
        error: 'var(--color-error)',
      },
      fontFamily: {
        display: 'var(--font-display)',
        body: 'var(--font-body)',
      },
      borderRadius: {
        input: 'var(--radius-input)',
        card: 'var(--radius-card)',
        button: 'var(--radius-button)',
        pill: 'var(--radius-pill)',
      },
      letterSpacing: {
        label: 'var(--label-tracking)',
      },
      // Braze Banner reveal (demo): make a newly delivered banner impossible to miss.
      keyframes: {
        'sia-glow': {
          '0%': { boxShadow: '0 0 0 0 var(--color-accent)', outlineColor: 'var(--color-accent)' },
          '70%': { boxShadow: '0 0 0 18px transparent', outlineColor: 'var(--color-accent)' },
          '100%': { boxShadow: '0 0 0 0 transparent', outlineColor: 'transparent' },
        },
        'sia-shimmer': {
          '0%': { transform: 'translateX(-100%)', opacity: '0' },
          '15%': { opacity: '1' },
          '85%': { opacity: '1' },
          '100%': { transform: 'translateX(100%)', opacity: '0' },
        },
        'sia-rise': {
          '0%': { transform: 'translateY(24px) scale(0.985)', opacity: '0' },
          '100%': { transform: 'translateY(0) scale(1)', opacity: '1' },
        },
      },
      animation: {
        'sia-glow': 'sia-glow 1.4s ease-out 3',
        'sia-shimmer': 'sia-shimmer 1.6s ease-in-out 0.5s 2 both',
        'sia-rise': 'sia-rise 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) both',
      },
    },
  },
};
