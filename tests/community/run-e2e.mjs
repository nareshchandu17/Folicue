import { spawn } from 'node:child_process';

const PORT = '3005';
const APP_URL = `http://127.0.0.1:${PORT}`;

const serverEnv = {
  ...process.env,
  PORT,
  NODE_ENV: 'development',
  VITE_USE_FIREBASE_EMULATORS: 'true',
  VITE_FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID || 'folicue-emulator',
  VITE_FIREBASE_API_KEY: 'fake-api-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'localhost',
  VITE_FIREBASE_STORAGE_BUCKET: `${process.env.FIREBASE_PROJECT_ID || 'folicue-emulator'}.appspot.com`,
  VITE_FIREBASE_STORAGE_EMULATOR_HOST: '127.0.0.1',
  VITE_FIREBASE_STORAGE_EMULATOR_PORT: '9199',
  FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID || 'folicue-emulator',
};

async function waitForHealth(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${APP_URL}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Server did not become healthy in time');
}

const serverProc = spawn(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['tsx', 'server.ts'],
  {
    env: serverEnv,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  }
);

try {
  await waitForHealth();
  const e2eProc = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['tsx', 'tests/community/e2e.community.ts'],
    {
      env: {
        ...serverEnv,
        E2E_APP_URL: APP_URL,
        E2E_SCREENSHOT_DIR: process.env.E2E_SCREENSHOT_DIR || '',
      },
      stdio: 'inherit',
      shell: process.platform === 'win32',
    }
  );

  const exitCode = await new Promise((resolve) => {
    e2eProc.on('close', (code) => resolve(code ?? 1));
  });
  process.exitCode = exitCode;
} finally {
  serverProc.kill('SIGTERM');
}
