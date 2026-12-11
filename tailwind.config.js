/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#0b0d11',
          900: '#12141a',
          850: '#171a21',
          800: '#1c2029',
          750: '#222734',
          700: '#2b3140',
          600: '#3a4254',
          500: '#4d566b',
        },
        accent: {
          DEFAULT: '#ff6b1a',
          600: '#e85d10',
          400: '#ff8a4c',
          300: '#ffa66e',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
