module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bgDeep: 'var(--bgDeep)',
        bgIndigo: 'var(--bgIndigo)',
        accentViolet: 'var(--accentViolet)',
        accentPink: 'var(--accentPink)',
        accentCyan: 'var(--accentCyan)',
        softWhite: 'var(--softWhite)',
        neutralSurface: 'var(--neutralSurface)',
        glowJoy: 'var(--glow-joy)',
        glowCalm: 'var(--glow-calm)',
        glowSad: 'var(--glow-sad)',
        glowAngry: 'var(--glow-angry)',
        glowLove: 'var(--glow-love)'
      }
    }
  },
  plugins: []
}
