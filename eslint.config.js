import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['public/qrcode.js', '.wrangler/'] },
  js.configs.recommended,
  { rules: { 'no-unused-vars': ['error', { ignoreRestSiblings: true }] } },
  { files: ['src/**'], languageOptions: { globals: globals.serviceworker } },
  { files: ['public/**'], languageOptions: { globals: globals.browser } },
  { files: ['test/**'], languageOptions: { globals: globals.node } },
];
