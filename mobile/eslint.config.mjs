import { defineConfig } from 'eslint/config';
import expoConfig from 'eslint-config-expo/flat.js';
import eslintConfigPrettier from 'eslint-config-prettier';

export default defineConfig([
  {
    ignores: ['.expo/**', 'node_modules/**', 'dist/**', 'expo-env.d.ts'],
  },
  expoConfig,
  // Must stay last so ESLint disables formatting rules managed by Prettier.
  eslintConfigPrettier,
]);
