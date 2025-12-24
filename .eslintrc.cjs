module.exports = {
  root: true,
  env: {
    browser: true,
    es2020: true,
    node: true
  },
  parser: '@typescript-eslint/parser',
  plugins: ['@typescript-eslint', 'import', 'react', 'react-hooks'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react/recommended',
    'plugin:react-hooks/recommended',
    'prettier'
  ],
  settings: {
    react: {
      version: 'detect'
    }
  },
  ignorePatterns: ['dist', 'node_modules'],
  overrides: [
    {
      files: ['src/components/LifeCanvas/scene/**/*.{ts,tsx}'],
      rules: {
        'react/no-unknown-property': 'off'
      }
    }
  ],
  rules: {
    'react/react-in-jsx-scope': 'off'
  }
}
