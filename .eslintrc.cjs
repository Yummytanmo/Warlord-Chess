module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  extends: ['eslint:recommended'],
  env: { browser: true, node: true, es2022: true },
  rules: {
    // TypeScript checks identifiers and unused values, including JSX and types.
    'no-undef': 'off',
    'no-unused-vars': 'off',
  },
};
