module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: 'test/.*\\.integration-spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  setupFiles: ['<rootDir>/test/setup-integration.ts'],
  moduleNameMapper: {
    '^@nestjs/config$': '<rootDir>/test/config.mock.ts',
  },
  testEnvironment: 'node',
  testTimeout: 30000,
};
