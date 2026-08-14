import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './providers/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: '#fff7ed',
        paper: '#fffdf8',
        ink: '#171512',
        muted: '#706b65',
        line: '#e8ded3',
        accent: '#ff5a1f',
        violet: '#6d5dfc',
        good: '#15803d',
        warn: '#b7791f',
        danger: '#c2413a',
        night: '#171512',
        brand: {
          orange: '#ff5a1f',
          'orange-light': '#ffb088',
          'orange-dark': '#d94312',
          'orange-soft': '#ffe3d3',
          cream: '#fff7ed',
          offwhite: '#faf7f2',
          black: '#171512',
          charcoal: '#24211e',
          muted: '#706b65',
          border: '#e8ded3',
          green: '#15803d',
          yellow: '#f3b22f',
          red: '#c2413a'
        }
      },
      boxShadow: {
        panel: '0 1px 2px rgba(23, 21, 18, 0.08)',
        premium: '0 28px 80px rgba(23, 21, 18, 0.18)',
        soft: '0 14px 44px rgba(23, 21, 18, 0.12)',
        orange: '0 18px 40px rgba(255, 90, 31, 0.26)'
      }
    }
  },
  plugins: []
};

export default config;
