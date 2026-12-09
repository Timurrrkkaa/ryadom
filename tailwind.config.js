/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      boxShadow: { soft: '0 10px 40px -12px rgba(40,30,60,.25)' },
      fontFamily: { display: ['"Lora Variable"', 'Georgia', 'serif'] },
    },
  },
  plugins: [],
};
