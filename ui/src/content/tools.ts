// Every tool, library and framework the project uses. Versions are the pins in pyproject.toml and
// the installed versions in package.json / package-lock.json. No Azure, Redis or OpenTelemetry entries.

export interface ToolEntry {
  name: string;
  version: string;
  group: 'Backend' | 'Data' | 'Agent and tools' | 'Tests' | 'Frontend' | 'Build and runtime';
  role: string;
  where: string;
}

export const TOOLS: ToolEntry[] = [
  { name: 'Python', version: '3.12 (requires-python >=3.12)', group: 'Build and runtime', role: 'Language for the runtime and API. The Docker image is python:3.12-slim.', where: 'pyproject.toml, Dockerfile' },
  { name: 'FastAPI', version: '0.169.0', group: 'Backend', role: 'HTTP API with typed routes, error handlers and generated OpenAPI at /openapi.json and Swagger at /docs.', where: 'app/main.py' },
  { name: 'Uvicorn', version: '0.38.0', group: 'Backend', role: 'ASGI server that runs app.main:app on port 8000 in the container.', where: 'Dockerfile CMD' },
  { name: 'Pydantic', version: '2.14.4', group: 'Backend', role: 'Validated models: AgentSpec, RunIn, RunOut, EventOut, ToolOut and ErrorOut.', where: 'app/agent.py, app/main.py' },
  { name: 'pydantic-settings', version: '2.10.1', group: 'Backend', role: 'Reads Settings from RUNTIME_* environment variables.', where: 'app/config.py' },
  { name: 'psycopg (binary)', version: '3.3.11', group: 'Data', role: 'PostgreSQL driver for PostgresStore (run_events and records tables).', where: 'app/store.py' },
  { name: 'PostgreSQL with pgvector image', version: 'pgvector/pgvector:pg16', group: 'Data', role: 'Database for the compose stack. The image is the standard Postgres 16 image with pgvector; this project\'s code creates only ordinary tables (records, run_events) and uses no vector columns.', where: 'docker-compose.yml' },
  { name: 'boto3', version: '1.40.0', group: 'Data', role: 'AWS SDK for the adapters that are not run offline: DynamoDB event store, CloudWatch metrics and Bedrock Converse model.', where: 'app/store.py, app/agent.py, app/llm.py' },
  { name: 'MCP Python SDK (FastMCP)', version: 'mcp 1.30.0', group: 'Agent and tools', role: 'Exposes tool.list, agent.list, agent.run and run.events to an MCP host.', where: 'app/mcp_server.py' },
  { name: 'Runtime loop (custom)', version: 'in this project', group: 'Agent and tools', role: 'The plain function-calling loop with budgets and cancellation. Not LangChain or LangGraph: the PRD has no workflow branching or approval gate.', where: 'app/agent.py' },
  { name: 'pytest', version: '8.4.1', group: 'Tests', role: 'Unit test runner for tests/unit; pythonpath is set in pytest.ini.', where: 'pytest.ini, tests/unit' },
  { name: 'pytest-cov', version: '6.2.1', group: 'Tests', role: 'Line coverage of app/ (reported in the README).', where: 'pyproject.toml test extras' },
  { name: 'httpx', version: '0.29.0', group: 'Tests', role: 'Client used by FastAPI TestClient in the API tests.', where: 'pyproject.toml test extras, tests/unit/test_api.py' },
  { name: 'React', version: '18.3.1', group: 'Frontend', role: 'Component model for this console.', where: 'ui/src' },
  { name: 'React Router DOM', version: '7.18.8', group: 'Frontend', role: 'Client-side routes for the left menu.', where: 'ui/src/App.tsx' },
  { name: 'Vite', version: '7.3.8', group: 'Frontend', role: 'Dev server and build. The dev and preview servers proxy /v1, /health, /openapi.json and /docs to the API.', where: 'ui/vite.config.ts' },
  { name: 'TypeScript', version: '5.9.3', group: 'Frontend', role: 'Type checks in npm run build (strict mode).', where: 'ui/tsconfig.json' },
  { name: 'Vitest with jsdom and Testing Library', version: 'vitest 3.2.7, @testing-library/react 16.3.3, jsdom 31.3.0', group: 'Tests', role: 'Offline UI tests: glossary, quizzes, API reference rendering and routing. No backend is needed.', where: 'ui/src/**/*.test.tsx' },
  { name: '@vitest/coverage-v8', version: '3.2.7', group: 'Tests', role: 'Coverage thresholds for the UI (npm test).', where: 'ui/vite.config.ts' },
  { name: 'Node.js', version: '22 (node:22-alpine)', group: 'Build and runtime', role: 'Builds the UI image.', where: 'ui/Dockerfile' },
  { name: 'Docker Compose', version: 'docker compose (no version key)', group: 'Build and runtime', role: 'Starts postgres, api and ui together on ports 25011, 19011 and 18011.', where: 'docker-compose.yml' },
];
