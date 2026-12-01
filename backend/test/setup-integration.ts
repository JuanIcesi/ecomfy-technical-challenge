const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl || !testDatabaseUrl.toLowerCase().includes('test')) {
  throw new Error(
    'TEST_DATABASE_URL must point to an isolated database containing test in its name.',
  );
}

process.env.DATABASE_URL = testDatabaseUrl;
process.env.CALL_RING_TIMEOUT_MS = '1000';
process.env.SIMULATED_CONNECTION_DELAY_MS = '50';
process.env.AGENT_DISCONNECT_GRACE_MS = '100';
process.env.DISABLE_CALL_PROCESSOR = 'true';
