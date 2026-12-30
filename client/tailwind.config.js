/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#111827',
          50: '#F3F4F6',
          100: '#E5E7EB',
          200: '#D1D5DB',
          300: '#9CA3AF',
          400: '#6B7280',
          500: '#4B5563',
          600: '#374151',
          700: '#1F2937',
          800: '#111827',
          900: '#0B101B',
        },
        gold: {
          DEFAULT: '#C6A66B',
          50: '#FAF6EE',
          100: '#F3E9D5',
          200: '#E6D3AC',
          300: '#D8BC85',
          400: '#C6A66B',
          500: '#B08F53',
          600: '#8F7342',
          700: '#6E5833',
        },
        ivory: '#F8F7F3',
        sand: '#EFECE4',
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', '"Noto Sans Myanmar"', 'system-ui', 'sans-serif'],
        mm: ['"Noto Sans Myanmar"', 'Inter', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 20px 50px -24px rgba(17, 24, 39, 0.28)',
        card: '0 10px 30px -18px rgba(17, 24, 39, 0.35)',
      },
    },
  },
  plugins: [],
};
