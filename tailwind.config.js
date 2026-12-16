/** @type {import('tailwindcss').Config} */
export default {
  content: ['./client/index.html', './client/src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cinema: {
          bg: '#141311',
          card: '#1D1B18',
          elevated: '#26231F',
          border: 'rgba(255,255,255,0.12)',
        },
        surface: {
          bg: '#FAF9F6',
          card: '#FFFFFF',
          muted: '#F2EFE9',
          border: '#E5DFD5',
        },
        ink: {
          primary: '#181614',
          secondary: '#57534E',
          muted: '#78716C',
        },
        nomad: {
          green: '#1F6B4E',
          greenDark: '#16523B',
          greenLight: '#2E8B67',
          greenSoft: '#EAF4EF',
          coral: '#1F6B4E',
          coralDark: '#16523B',
          amber: '#B58342',
          emerald: '#2D6A4F',
          violet: '#3E4656',
        },
      },
      fontFamily: {
        display: ['"Outfit"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        serif: ['"Newsreader"', 'Georgia', 'serif'],
      },
      boxShadow: {
        airbnb: '0 6px 20px rgba(0, 0, 0, 0.08)',
        'airbnb-hover': '0 12px 32px rgba(0, 0, 0, 0.12)',
        cinema: '0 24px 64px rgba(0, 0, 0, 0.55)',
      },
    },
  },
  plugins: [],
};
