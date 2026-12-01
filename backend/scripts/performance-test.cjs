const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { PrismaClient } = require('@prisma/client');
const { io } = require('socket.io-client');

const prisma = new PrismaClient();
const apiUrl = process.env.PERFORMANCE_API_URL ?? 'http://localhost:3002';
const callCount = Number(process.env.PERFORMANCE_CALL_COUNT ?? 500);
const runId = `perf-${Date.now()}`;
const sockets = [];

function percentile(values, percentage) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.ceil((percentage / 100) * sorted.length) - 1;
  return Math.round(sorted[Math.max(index, 0)] * 100) / 100;
}

function summarize(values) {
  if (values.length === 0) {
    return { average: null, p50: null, p95: null, p99: null };
  }
  return {
    average:
      Math.round(
        (values.reduce((sum, value) => sum + value, 0) / values.length) * 100,
      ) / 100,
    p50: percentile(values, 50),
    p95: percentile(values, 95),
    p99: percentile(values, 99),
  };
}

function countStatuses(results) {
  return results.reduce((counts, { status }) => {
    counts[status] = (counts[status] ?? 0) + 1;
    return counts;
  }, {});
}

async function inBatches(items, batchSize, operation) {
  const results = [];
  for (let index = 0; index < items.length; index += batchSize) {
    results.push(
      ...(await Promise.all(items.slice(index, index + batchSize).map(operation))),
    );
  }
  return results;
}

function connectAgent(agentId) {
  return new Promise((resolve, reject) => {
    const socket = io(apiUrl, { transports: ['websocket'], reconnection: false });
    const timeout = setTimeout(() => reject(new Error('Socket join timeout')), 15000);
    socket.once('connect_error', reject);
    socket.once('connect', () => {
      socket.emit('agent:join', { agentId }, (acknowledgement) => {
        clearTimeout(timeout);
        if (!acknowledgement.ok) {
          reject(new Error(acknowledgement.message));
          return;
        }
        sockets.push(socket);
        resolve(socket);
      });
    });
  });
}

async function main() {
  if (!process.env.DATABASE_URL?.toLowerCase().includes('performance_test')) {
    throw new Error('DATABASE_URL must target a performance_test database');
  }
  if (!Number.isInteger(callCount) || callCount <= 0) {
    throw new Error('PERFORMANCE_CALL_COUNT must be a positive integer');
  }

  const fixtures = Array.from({ length: callCount }, (_, index) => ({
    campaignId: randomUUID(),
    productId: randomUUID(),
    agentId: randomUUID(),
    email: `${runId}-${index}@performance.example.com`,
    externalEventId: randomUUID(),
    externalCallId: randomUUID(),
  }));

  await prisma.$transaction([
    prisma.campaign.createMany({
      data: fixtures.map((fixture, index) => ({
        id: fixture.campaignId,
        name: `${runId}-campaign-${index}`,
        description: 'Performance test fixture',
      })),
    }),
    prisma.product.createMany({
      data: fixtures.map((fixture, index) => ({
        id: fixture.productId,
        name: `${runId}-product-${index}`,
        description: 'Performance test fixture',
      })),
    }),
    prisma.agent.createMany({
      data: fixtures.map((fixture, index) => ({
        id: fixture.agentId,
        name: `${runId}-agent-${index}`,
        email: fixture.email,
        status: 'AVAILABLE',
      })),
    }),
  ]);
  await prisma.$transaction([
    prisma.agentCampaign.createMany({
      data: fixtures.map((fixture) => ({
        agentId: fixture.agentId,
        campaignId: fixture.campaignId,
      })),
    }),
    prisma.agentProduct.createMany({
      data: fixtures.map((fixture) => ({
        agentId: fixture.agentId,
        productId: fixture.productId,
      })),
    }),
  ]);

  const connectedSockets = await inBatches(fixtures, 50, (fixture) =>
    connectAgent(fixture.agentId),
  );
  const notifiedCallIds = new Set();
  connectedSockets.forEach((socket) => {
    socket.once('call:offered', (offer) => notifiedCallIds.add(offer.callId));
  });

  const testStartedAt = performance.now();
  const incomingResults = await Promise.all(
    fixtures.map(async (fixture) => {
      const startedAt = performance.now();
      try {
        const response = await fetch(`${apiUrl}/calls/incoming`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            externalEventId: fixture.externalEventId,
            externalCallId: fixture.externalCallId,
            originNumber: '+12025550142',
            campaignId: fixture.campaignId,
            productId: fixture.productId,
          }),
        });
        const body = await response.json();
        return {
          status: response.status,
          latencyMs: performance.now() - startedAt,
          callId: body.call?.id,
          agentId: fixture.agentId,
        };
      } catch (error) {
        return {
          status: 0,
          latencyMs: performance.now() - startedAt,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    }),
  );
  const incomingDurationMs = performance.now() - testStartedAt;
  const assignmentStartedAt = performance.now();
  const assignmentResults = await Promise.all(
    incomingResults
      .filter(({ status, callId }) => [200, 201].includes(status) && callId)
      .map(async ({ callId, agentId }) => {
        const startedAt = performance.now();
        try {
          const response = await fetch(`${apiUrl}/calls/${callId}/accept`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ agentId }),
          });
          return {
            status: response.status,
            latencyMs: performance.now() - startedAt,
            callId,
            agentId,
          };
        } catch (error) {
          return {
            status: 0,
            latencyMs: performance.now() - startedAt,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }),
  );
  const assignmentDurationMs = performance.now() - assignmentStartedAt;
  await new Promise((resolve) => setTimeout(resolve, 1000));

  const externalCallIds = fixtures.map(({ externalCallId }) => externalCallId);
  const calls = await prisma.call.findMany({
    where: { externalCallId: { in: externalCallIds } },
    select: {
      id: true,
      status: true,
      winnerAgentId: true,
      receivedAt: true,
      assignedAt: true,
      failureReason: true,
    },
  });
  const acceptedOffers = await prisma.callOffer.findMany({
    where: { call: { externalCallId: { in: externalCallIds } }, status: 'ACCEPTED' },
    select: { callId: true, agentId: true },
  });
  const acceptedByCall = new Map();
  for (const offer of acceptedOffers) {
    acceptedByCall.set(offer.callId, (acceptedByCall.get(offer.callId) ?? 0) + 1);
  }
  const activeByAgent = new Map();
  for (const call of calls) {
    if (call.winnerAgentId && ['ASSIGNED', 'CONNECTED'].includes(call.status)) {
      activeByAgent.set(
        call.winnerAgentId,
        (activeByAgent.get(call.winnerAgentId) ?? 0) + 1,
      );
    }
  }
  const assignmentTimes = calls.flatMap((call) =>
    call.assignedAt
      ? [call.assignedAt.getTime() - call.receivedAt.getTime()]
      : [],
  );
  const successfulIncoming = incomingResults.filter(({ status }) =>
    [200, 201].includes(status),
  ).length;

  const result = {
    runId,
    configuration: {
      calls: callCount,
      agents: callCount,
      apiUrl,
      database: 'ecomfy_performance_test',
      model: 'one unique campaign/product/connected agent per call',
    },
    processedCalls: calls.length,
    successfulRequests: successfulIncoming,
    failedRequests: incomingResults.length - successfulIncoming,
    incomingStatusCounts: countStatuses(incomingResults),
    successfulAssignments: assignmentResults.filter(({ status }) => status === 200)
      .length,
    failedAssignments: assignmentResults.filter(({ status }) => status !== 200)
      .length,
    assignmentStatusCounts: countStatuses(assignmentResults),
    noEligibleAgents: calls.filter(
      ({ status, failureReason }) =>
        status === 'NO_ANSWER' && failureReason === 'NO_ELIGIBLE_AGENTS',
    ).length,
    socketNotificationsReceived: notifiedCallIds.size,
    duplicateAssignmentsPerCall: [...acceptedByCall.values()].filter(
      (count) => count > 1,
    ).length,
    agentsWithMultipleActiveCalls: [...activeByAgent.values()].filter(
      (count) => count > 1,
    ).length,
    incomingHttpLatencyMs: summarize(
      incomingResults.map(({ latencyMs }) => latencyMs),
    ),
    assignmentTimeMs: summarize(assignmentTimes),
    throughputRequestsPerSecond:
      Math.round((incomingResults.length / (incomingDurationMs / 1000)) * 100) /
      100,
    incomingDurationMs: Math.round(incomingDurationMs * 100) / 100,
    assignmentDurationMs: Math.round(assignmentDurationMs * 100) / 100,
  };
  console.log(JSON.stringify(result, null, 2));

  await Promise.all(
    calls
      .filter(
        (call) =>
          call.winnerAgentId && ['ASSIGNED', 'CONNECTED'].includes(call.status),
      )
      .map((call) =>
        fetch(`${apiUrl}/calls/${call.id}/end`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ agentId: call.winnerAgentId }),
        }),
      ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    sockets.forEach((socket) => socket.close());
    await prisma.$disconnect();
  });
