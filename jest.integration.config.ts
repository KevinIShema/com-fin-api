import type { Config } from 'jest';

const config: Config = {
  displayName: 'integration',
  rootDir: '.',
  testEnvironment: 'node',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testRegex: '.*\\.integration\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': '@swc/jest',
  },
  moduleNameMapper: {
    '^@app/(.*)$': '<rootDir>/src/$1',
  },
  testPathIgnorePatterns: ['/node_modules/', '/dist/'],
  // Integration tests spin up a real Postgres via testcontainers and run
  // `prisma migrate deploy` against it — this legitimately takes longer than unit tests.
  testTimeout: 60_000,
};

export default config;
