// @ts-check
import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default defineConfig(
  globalIgnores([
    '**/node_modules/',
    '**/dist/',
    '**/build/',
    'ios/',
    'assets/',
    'web/dist/',
    'web/public/',
    '.claude/',
  ]),

  // Yleinen perusta: ESLintin suositukset + typescript-eslintin suositeltu (ei type-checked, jotta nopea).
  {
    files: ['**/*.{ts,tsx,mts,cts,js,mjs,cjs}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: globals.node,
    },
  },

  // Web-selain: selainglobaalit + React Hooks -säännöt.
  {
    files: ['web/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // Perustelu: react-hooks v7:n React Compiler -pohjaiset säännöt. Web-koodissa on muutama
      // tarkoituksellinen setState-effekti (valinnan nollaus käden vaihtuessa, pelin päättymisen
      // tulosnäkymä) ja JSON.stringify-riippuvuus nimikarttaan. Refaktorointi olisi semanttinen
      // muutos, joten näytetään varoituksina eikä estetä lintiä.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/use-memo': 'warn',
    },
  },

  // Säännöt, joista on perusteltua poiketa koko repossa (ks. kunkin kommentti).
  {
    files: ['**/*.{ts,tsx,mts,cts,js,mjs,cjs}'],
    rules: {
      // Perustelu: `any` on tarkoituksellinen testien mockauksissa ja pgstore/store-rajapinnoissa,
      // joissa tyypitys olisi laaja työ. Testeissä pois kokonaan, src:ssä varoitus.
      '@typescript-eslint/no-explicit-any': 'warn',
      // Perustelu: destructuring-poiminta `const { [id]: _gone, ...rest } = obj` on idiomi
      // avaimen poistamiseen. Alkaa `_`:lla = tarkoituksella käyttämätön.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      // Perustelu: testit käyttävät `cond ? a++ : b++` laskureihin (kasino, bots). Sallitaan.
      '@typescript-eslint/no-unused-expressions': [
        'error',
        { allowTernary: true, allowShortCircuit: true },
      ],
      // Perustelu: uusi ESLint 10 -sääntö. ramina.test.ts:n alustus on tarkoituksellinen
      // ("vaihdetaan" -kommentin kohdalla testi ylikirjoittaa tilan), joten ei muuteta testilogiikkaa.
      'no-useless-assignment': 'off',
    },
  },
  {
    files: ['**/test/**/*.{ts,tsx}', '**/*.test.{ts,tsx}'],
    rules: {
      // Perustelu: testien mock- ja apufunktiot käyttävät any-tyyppiä; tyypitys ei tuo lisäarvoa.
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
);
