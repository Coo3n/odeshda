// Tailwind preset for the production stack (React + TypeScript + Tailwind).
// Every value points at a CSS custom property from styles.css, so the tokens stay the single source of truth.
// Usage: import './styles.css' once, then in tailwind.config: presets: [require('./tailwind.preset.js')]
// Ink, line, tint and solid are context tokens: they resolve per surface (data-mood paper, or .sg-chrome).
module.exports = {
  theme: {
    extend: {
      colors: {
        void: 'var(--bg-void)',
        paper: { DEFAULT: 'var(--paper)', light: 'var(--paper-light)', shade: 'var(--paper-shade)' },
        chrome: { DEFAULT: 'var(--chrome)', raised: 'var(--chrome-raised)', ink: 'var(--chrome-ink)', 'ink-2': 'var(--chrome-ink-2)', 'ink-3': 'var(--chrome-ink-3)', line: 'var(--chrome-line)' },
        accent: { DEFAULT: 'var(--accent)', hover: 'var(--accent-hover)', ink: 'var(--accent-ink)' },
        tile: { DEFAULT: 'var(--tile)', hover: 'var(--tile-hover)' },
        ink: { DEFAULT: 'var(--text-primary)', secondary: 'var(--text-secondary)', tertiary: 'var(--text-tertiary)' },
        line: { DEFAULT: 'var(--line)', strong: 'var(--line-strong)', focus: 'var(--line-focus)' },
        tint: { 1: 'var(--tint-1)', 2: 'var(--tint-2)', 3: 'var(--tint-3)' },
        solid: { DEFAULT: 'var(--solid)', hover: 'var(--solid-hover)', ink: 'var(--solid-ink)' },
        acid: { 300: 'var(--acid-300)', 400: 'var(--acid-400)', 500: 'var(--acid-500)' },
        violet: { 300: 'var(--violet-300)', 400: 'var(--violet-400)', 500: 'var(--violet-500)' },
        bone: { 100: 'var(--bone-100)', 200: 'var(--bone-200)', 300: 'var(--bone-300)' },
        black: 'var(--black)',
        white: 'var(--white)',
        error: 'var(--signal-error)',
        live: 'var(--signal-live)',
      },
      fontFamily: { sans: ['var(--font-sans)'] },
      fontSize: {
        '2xs': ['var(--text-2xs)', '1.3'], xs: ['var(--text-xs)', '1.2'], sm: ['var(--text-sm)', '1.4'], base: ['var(--text-md)', '1.5'],
        lg: ['var(--text-lg)', '1.3'], xl: ['var(--text-xl)', '1.15'], '2xl': ['var(--text-2xl)', '1.1'], display: ['var(--text-display)', '1'],
      },
      letterSpacing: { tight: 'var(--tracking-tight)', wordmark: 'var(--tracking-wordmark)' },
      borderRadius: { xs: 'var(--radius-xs)', sm: 'var(--radius-sm)', md: 'var(--radius-md)', lg: 'var(--radius-lg)', xl: 'var(--radius-xl)', pill: 'var(--radius-pill)' },
      boxShadow: { pip: 'var(--shadow-pip)', dock: 'var(--shadow-dock)', sheet: 'var(--shadow-sheet)', mirror: 'var(--shadow-mirror)', cutout: 'var(--shadow-cutout)' },
      backdropBlur: { scrim: 'var(--blur-scrim)' },
      backgroundImage: { spotlight: 'var(--studio-spotlight)', floor: 'var(--studio-floor)', 'floor-shadow': 'var(--floor-shadow)' },
      transitionTimingFunction: { out: 'var(--ease-out)', 'in-out': 'var(--ease-in-out)', pop: 'var(--ease-pop)' },
      transitionDuration: { fast: 'var(--dur-fast)', base: 'var(--dur-base)', slow: 'var(--dur-slow)', fade: 'var(--dur-fade)' },
      aspectRatio: { mirror: '9 / 16' },
      spacing: { tile: 'var(--size-tile)', gutter: 'var(--mirror-gutter)' },
    },
  },
};
