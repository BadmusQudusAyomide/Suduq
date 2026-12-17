/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))'
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))'
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))'
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))'
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))'
        },
        'sq-bg': 'hsl(var(--sq-bg))',
        'sq-surface': 'hsl(var(--sq-surface))',
        'sq-surface-2': 'hsl(var(--sq-surface-2))',
        'sq-border': 'hsl(var(--sq-border))',
        'sq-text': 'hsl(var(--sq-text-primary))',
        'sq-text-secondary': 'hsl(var(--sq-text-secondary))',
        'sq-text-muted': 'hsl(var(--sq-text-muted))',
        'sq-accent': {
          DEFAULT: 'hsl(var(--sq-accent))',
          foreground: 'hsl(var(--sq-accent-foreground))'
        },
        'sq-success': 'hsl(var(--sq-success))',
        'sq-warning': 'hsl(var(--sq-warning))',
        'sq-danger': 'hsl(var(--sq-danger))',
        'sq-diff-add': 'hsl(var(--sq-diff-add))',
        'sq-diff-remove': 'hsl(var(--sq-diff-remove))'
      },
      fontFamily: {
        'sq-serif': ['"Source Serif 4"', 'Georgia', 'serif']
      }
    }
  },
  plugins: []
};
