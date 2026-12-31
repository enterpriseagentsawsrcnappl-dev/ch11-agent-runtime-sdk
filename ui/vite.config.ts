import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// The browser only talks to this origin. Dev and preview servers forward API
// traffic (including Swagger at /docs and /openapi.json) to the FastAPI service.
// Locally that is the API on host port 19011; in docker compose it is http://api:8000.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:19011';

const apiRoutes = ['/v1', '/health', '/openapi.json', '/docs'];

const proxy = Object.fromEntries(
  apiRoutes.map((route) => [
    route,
    {
      target: apiTarget,
      changeOrigin: true,
      ws: false,
      proxyTimeout: 60_000,
      timeout: 60_000,
    },
  ]),
);

export default defineConfig({
  plugins: [react()],
  server: { port: 18011, proxy },
  preview: { port: 18011, proxy },
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/test/**',
        'src/main.tsx',
      ],
      reporter: ['text', 'text-summary'],
      thresholds: {
        lines: 85,
        statements: 85,
        functions: 85,
        branches: 75,
      },
    },
  },
});
