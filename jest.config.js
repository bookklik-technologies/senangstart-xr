module.exports = {
  testEnvironment: 'jsdom',
  testMatch: ['**/tests/**/*.test.js', '**/?(*.)+(spec|test).js'],
  transform: {},
  setupFiles: ['jest-canvas-mock'],
  modulePathIgnorePatterns: ['<rootDir>/artifacts/', '<rootDir>/dist/', '<rootDir>/docs/'],
};
