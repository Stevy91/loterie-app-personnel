import parserTs from '@typescript-eslint/parser';
import reactHooks from 'eslint-plugin-react-hooks';

/**
 * Le filet qui manquait.
 *
 * TypeScript ne voit pas un hook appele au mauvais endroit : l'appel est
 * syntaxiquement valide. C'est react-hooks/rules-of-hooks qui l'attrape, et
 * son absence a laisse passer un plantage a l'ouverture d'une fiche.
 *
 * Volontairement minimal : on ne verifie QUE les regles des hooks. Pas de
 * style, pas de mise en forme -- un lint bavard finit ignore, et ces deux
 * regles-la sont celles qui ferment l'application quand on les enfreint.
 *
 *   npm run lint
 */
export default [
  {
    ignores: ['node_modules/**', 'android/**', 'ios/**', '.expo/**', 'dist/**'],
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: parserTs,
      parserOptions: {
        ecmaFeatures: { jsx: true },
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      // Un hook appele dans une condition, une boucle ou une callback :
      // l'ecran plante des son montage. Jamais tolerable.
      'react-hooks/rules-of-hooks': 'error',
      // Une dependance oubliee : l'ecran garde des donnees perimees. Genant,
      // mais pas fatal, et certains de nos effets l'omettent volontairement
      // (chargement unique a l'ouverture). Avertissement, donc.
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
];
