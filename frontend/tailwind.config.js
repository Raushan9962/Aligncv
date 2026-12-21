/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#202923',
        canvas: '#F5F5F1',
        violet: {
          50: '#F0F4F0',
          100: '#E4ECE5',
          200: '#D5E2D7',
          300: '#BACDBD',
          400: '#8FAE95',
          500: '#52705C',
          600: '#3F5D49',
          700: '#304A39',
          800: '#263A2D',
          900: '#1C2B22',
        },
        mint: {
          50: '#EFF6F1',
          100: '#DFEDE2',
          500: '#4E8767',
          700: '#37684D',
        },
      },
      boxShadow: {
        soft: '0 8px 24px rgba(37, 47, 39, .045)',
        card: '0 3px 12px rgba(37, 47, 39, .035)',
      },
      borderRadius: {
        '2xl': '1.125rem',
      },
    },
  },
  plugins: [],
};
