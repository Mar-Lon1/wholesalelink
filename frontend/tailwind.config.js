/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50:  '#eef9f2',
          100: '#d5f1df',
          200: '#aee3c2',
          300: '#79ce9c',
          400: '#42b374',
          500: '#1f9455',
          600: '#157642',
          700: '#125e36',
          800: '#114b2d',
          900: '#0f3d25',
        },
        brand: {
          DEFAULT: '#167943',
          light:   '#1e9654',
          dark:    '#0f5a31',
          forest:  '#103726',
          sidebar: '#0d2e20',
          accent:  '#42c36b',
        },
        cream: {
          DEFAULT: '#f6f1e7',
          soft:    '#faf8f3',
          border:  '#e8e1d3',
        },
        terracotta: {
          DEFAULT: '#d97736',
          light:   '#f5e6db',
        },
        surface: {
          DEFAULT: '#ffffff',
          muted:   '#f5f7f4',
          border:  '#e4e9e4',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 2px 10px rgba(16, 55, 38, 0.05)',
        card: '0 4px 20px rgba(16, 55, 38, 0.06)',
        elevated: '0 14px 36px rgba(16, 55, 38, 0.12)',
      },
    },
  },
  plugins: [],
}
