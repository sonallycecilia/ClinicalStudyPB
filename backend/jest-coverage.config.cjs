module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: [
    '<rootDir>/src/**/*.spec.ts', 
    '<rootDir>/test/**/*.e2e-spec.ts'
  ],
  extensionsToTreatAsEsm: ['.ts'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { useESM: true }],
  },
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.spec.ts',
    '!src/main.ts',
    '!src/**/*.module.ts',
    // S4-QA-04: configuração de CORS (origens, métodos e headers), sem regra de negócio.
    '!src/cors.config.ts',
  ],
  coverageDirectory: 'coverage',
  // S4-QA-04: json-summary e json alimentam scripts/generate-global-coverage-report.mjs;
  // lcov gera também o relatório HTML em coverage/lcov-report.
  coverageReporters: ['text', 'text-summary', 'json', 'json-summary', 'lcov'],
  // Meta da Sprint 4: cobertura global mínima de 80% das linhas. Abaixo disso o comando sai com erro.
  coverageThreshold: {
    global: {
      lines: 80,
    },
  },
};