/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.ts', '**/__tests__/**/*.test.tsx'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  transform: { '^.+\\.tsx?$': ['ts-jest', { tsconfig: { strict: false, types: ['jest', 'node'] } }] },
  globals: {
    // React Native / Expo define __DEV__ as a global; replicate it in Jest.
    __DEV__: true,
  },
};
