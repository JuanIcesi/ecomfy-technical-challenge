import { randomUUID } from 'crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AgentStatus,
  CallOfferStatus,
  CallStatus,
  PrismaClient,
} from '@prisma/client';
import { io, Socket } from 'socket.io-client';
import { AppModule } from '../src/app.module';
import { CallsService } from '../src/calls/calls.service';

interface HttpResult<T> {
  status: number;
  body: T;
}

interface IncomingResponse {
  duplicate: boolean;
  call: {
    id: string;
    status: CallStatus;
    offerCount: number;
    expiresAt: string | null;
  };
}

describe('Call routing concurrency (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let callsService: CallsService;
  let baseUrl: string;
  let campaignId: string;
  let productId: string;
  let sockets: Socket[] = [];

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0);
    const address = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${address.port}`;
    prisma = new PrismaClient();
    callsService = app.get(CallsService);

    campaignId = (
      await prisma.campaign.findUniqueOrThrow({ where: { name: 'US East' } })
    ).id;
    productId = (
      await prisma.product.findUniqueOrThrow({
        where: { name: 'Health Insurance' },
      })
    ).id;
  });

  beforeEach(async () => {
    await prisma.callEvent.deleteMany();
    await prisma.webhookEvent.deleteMany();
    await prisma.callOffer.deleteMany();
    await prisma.call.deleteMany();
    await prisma.agent.updateMany({
      data: { status: AgentStatus.AVAILABLE, isConnected: true },
    });
  });

  afterEach(async () => {
    const hadSockets = sockets.length > 0;
    for (const socket of sockets) {
      socket.disconnect();
    }
    sockets = [];
    if (hadSockets) {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  async function request<T>(
    path: string,
    method = 'GET',
    body?: unknown,
  ): Promise<HttpResult<T>> {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return {
      status: response.status,
      body: (await response.json()) as T,
    };
  }

  function incoming(
    overrides: Partial<{
      externalEventId: string;
      externalCallId: string;
    }> = {},
  ): Promise<HttpResult<IncomingResponse>> {
    return request<IncomingResponse>('/calls/incoming', 'POST', {
      externalEventId: overrides.externalEventId ?? randomUUID(),
      externalCallId: overrides.externalCallId ?? randomUUID(),
      originNumber: '+12025550142',
      campaignId,
      productId,
    });
  }

  async function joinAgent(agentId: string): Promise<Socket> {
    const socket = io(baseUrl, { transports: ['websocket'] });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    const acknowledgement = await new Promise<{ ok: boolean }>((resolve) => {
      socket.emit('agent:join', { agentId }, resolve);
    });
    expect(acknowledgement).toEqual({ ok: true });
    return socket;
  }

  async function eligibleAgentIds(): Promise<string[]> {
    const agents = await prisma.agent.findMany({
      where: {
        status: AgentStatus.AVAILABLE,
        isConnected: true,
        campaigns: { some: { campaignId } },
        products: { some: { productId } },
      },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    return agents.map(({ id }) => id);
  }

  it('selects only eligible agents and persists their offers', async () => {
    const expected = await eligibleAgentIds();
    const response = await incoming();

    expect(response.status).toBe(201);
    expect(response.body.call.offerCount).toBe(expected.length);
    const offers = await prisma.callOffer.findMany({
      where: { callId: response.body.call.id },
      select: { agentId: true },
      orderBy: { agentId: 'asc' },
    });
    expect(offers.map(({ agentId }) => agentId)).toEqual(expected);
  });

  it('distributes to Socket.IO agents when timeout configuration is a string', async () => {
    await prisma.agent.updateMany({
      data: { status: AgentStatus.OFFLINE, isConnected: false },
    });
    const agents = await prisma.agent.findMany({
      where: {
        campaigns: { some: { campaignId } },
        products: { some: { productId } },
      },
      take: 2,
      orderBy: { id: 'asc' },
    });
    expect(agents).toHaveLength(2);

    const agentSockets = await Promise.all(
      agents.map(({ id }) => joinAgent(id)),
    );
    await Promise.all(
      agents.map(({ id }) =>
        request(`/agents/${id}/status`, 'PATCH', {
          status: AgentStatus.AVAILABLE,
        }),
      ),
    );
    const notifications = agentSockets.map(
      (socket) =>
        new Promise<{ callId: string }>((resolve) => {
          socket.once('call:offered', resolve);
        }),
    );

    const response = await incoming();
    const offered = await Promise.all(notifications);
    expect(response.status).toBe(201);
    expect(response.body.call.offerCount).toBe(2);
    expect(offered.map(({ callId }) => callId)).toEqual([
      response.body.call.id,
      response.body.call.id,
    ]);
    expect(Date.parse(response.body.call.expiresAt ?? '')).toBeGreaterThan(
      Date.now(),
    );

    const claims = await Promise.all(
      agents.map(({ id }) =>
        request<{ winnerAgent: { id: string } | null }>(
          `/calls/${response.body.call.id}/accept`,
          'POST',
          { agentId: id },
        ),
      ),
    );
    expect(claims.map(({ status }) => status).sort()).toEqual([200, 409]);
    const winnerId = claims.find(({ status }) => status === 200)?.body
      .winnerAgent?.id;
    expect(winnerId).toBeDefined();

    await new Promise((resolve) => setTimeout(resolve, 60));
    await callsService.processPendingConnections();
    const ended = await request<{ status: CallStatus }>(
      `/calls/${response.body.call.id}/end`,
      'POST',
      { agentId: winnerId },
    );
    expect(ended.status).toBe(200);
    expect(ended.body.status).toBe(CallStatus.COMPLETED);

    const offers = await prisma.callOffer.findMany({
      where: { callId: response.body.call.id },
      orderBy: { status: 'asc' },
    });
    expect(offers.map(({ status }) => status).sort()).toEqual([
      CallOfferStatus.ACCEPTED,
      CallOfferStatus.CANCELED,
    ]);
  });

  it('finishes immediately when no agent is eligible', async () => {
    await prisma.agent.updateMany({ data: { isConnected: false } });
    const response = await incoming();

    expect(response.body.call.status).toBe(CallStatus.NO_ANSWER);
    const call = await prisma.call.findUniqueOrThrow({
      where: { id: response.body.call.id },
    });
    expect(call.failureReason).toBe('NO_ELIGIBLE_AGENTS');
    expect(await prisma.callOffer.count({ where: { callId: call.id } })).toBe(0);
  });

  it('rejects every offer and closes the call', async () => {
    const response = await incoming();
    const offers = await prisma.callOffer.findMany({
      where: { callId: response.body.call.id },
    });

    for (const offer of offers) {
      const rejected = await request(`/calls/${offer.callId}/reject`, 'POST', {
        agentId: offer.agentId,
      });
      expect(rejected.status).toBe(200);
    }

    const call = await prisma.call.findUniqueOrThrow({
      where: { id: response.body.call.id },
    });
    expect(call.status).toBe(CallStatus.NO_ANSWER);
    expect(call.failureReason).toBe('ALL_OFFERS_REJECTED');
  });

  it('expires ringing calls and pending offers', async () => {
    const response = await incoming();
    await prisma.call.update({
      where: { id: response.body.call.id },
      data: { expiresAt: new Date(Date.now() - 1) },
    });

    await callsService.processExpiredCalls();

    const call = await prisma.call.findUniqueOrThrow({
      where: { id: response.body.call.id },
    });
    expect(call.status).toBe(CallStatus.NO_ANSWER);
    expect(
      await prisma.callOffer.count({
        where: { callId: call.id, status: CallOfferStatus.EXPIRED },
      }),
    ).toBe(response.body.call.offerCount);
  });

  it('allows only one winner when agents claim concurrently', async () => {
    for (let iteration = 0; iteration < 3; iteration += 1) {
      const response = await incoming();
      const offers = await prisma.callOffer.findMany({
        where: { callId: response.body.call.id },
      });
      const claims = await Promise.all(
        offers.map((offer) =>
          request(`/calls/${offer.callId}/accept`, 'POST', {
            agentId: offer.agentId,
          }),
        ),
      );

      expect(claims.filter(({ status }) => status === 200)).toHaveLength(1);
      expect(claims.filter(({ status }) => status === 409)).toHaveLength(
        offers.length - 1,
      );
      const call = await prisma.call.findUniqueOrThrow({
        where: { id: response.body.call.id },
      });
      expect(call.winnerAgentId).not.toBeNull();
      expect(
        await prisma.callOffer.count({
          where: { callId: call.id, status: CallOfferStatus.ACCEPTED },
        }),
      ).toBe(1);
      await request(`/calls/${call.id}/cancel`, 'POST');
    }
  });

  it('prevents one agent from winning two calls concurrently', async () => {
    const [first, second] = await Promise.all([incoming(), incoming()]);
    const agentId = (
      await prisma.callOffer.findFirstOrThrow({
        where: { callId: first.body.call.id },
      })
    ).agentId;

    const claims = await Promise.all([
      request(`/calls/${first.body.call.id}/accept`, 'POST', { agentId }),
      request(`/calls/${second.body.call.id}/accept`, 'POST', { agentId }),
    ]);

    expect(claims.filter(({ status }) => status === 200)).toHaveLength(1);
    expect(claims.filter(({ status }) => status === 409)).toHaveLength(1);
    expect(
      await prisma.call.count({
        where: {
          winnerAgentId: agentId,
          status: { in: [CallStatus.ASSIGNED, CallStatus.CONNECTED] },
        },
      }),
    ).toBe(1);
  });

  it('keeps expiration consistent with a simultaneous claim', async () => {
    const response = await incoming();
    const offer = await prisma.callOffer.findFirstOrThrow({
      where: { callId: response.body.call.id },
    });
    await prisma.call.update({
      where: { id: response.body.call.id },
      data: { expiresAt: new Date(Date.now() - 1) },
    });

    const [, claim] = await Promise.all([
      callsService.processExpiredCalls(),
      request(`/calls/${offer.callId}/accept`, 'POST', {
        agentId: offer.agentId,
      }),
    ]);

    expect(claim.status).toBe(409);
    const call = await prisma.call.findUniqueOrThrow({ where: { id: offer.callId } });
    expect(call.status).toBe(CallStatus.NO_ANSWER);
    expect(call.winnerAgentId).toBeNull();
  });

  it('keeps cancellation consistent with a simultaneous claim', async () => {
    const response = await incoming();
    const offer = await prisma.callOffer.findFirstOrThrow({
      where: { callId: response.body.call.id },
    });

    await Promise.all([
      request(`/calls/${offer.callId}/cancel`, 'POST'),
      request(`/calls/${offer.callId}/accept`, 'POST', {
        agentId: offer.agentId,
      }),
    ]);

    const call = await prisma.call.findUniqueOrThrow({ where: { id: offer.callId } });
    expect([CallStatus.CANCELED, CallStatus.COMPLETED]).toContain(call.status);
    expect(
      await prisma.call.count({
        where: {
          id: call.id,
          status: { in: [CallStatus.ASSIGNED, CallStatus.CONNECTED] },
        },
      }),
    ).toBe(0);
  });

  it('deduplicates simultaneous identical webhooks', async () => {
    const externalEventId = randomUUID();
    const externalCallId = randomUUID();
    const responses = await Promise.all(
      Array.from({ length: 8 }, () =>
        incoming({ externalEventId, externalCallId }),
      ),
    );

    expect(responses.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(responses.filter(({ status }) => status === 200)).toHaveLength(7);
    expect(
      await prisma.call.count({ where: { provider: 'SIMULATED', externalCallId } }),
    ).toBe(1);
    expect(
      await prisma.webhookEvent.count({
        where: { provider: 'SIMULATED', externalEventId },
      }),
    ).toBe(1);
  });

  it('exposes call, event, offer, active-call, and metrics projections', async () => {
    const incomingResponse = await incoming();
    expect(incomingResponse.status).toBe(201);
    const callId = incomingResponse.body.call.id;
    const offer = await prisma.callOffer.findFirstOrThrow({ where: { callId } });

    const call = await request<Record<string, unknown>>(`/calls/${callId}`);
    const events = await request<Array<{ type: string }>>(`/calls/${callId}/events`);
    const offers = await request<Array<{ id: string; call: { id: string } }>>(
      `/agents/${offer.agentId}/offers`,
    );
    const noActiveCall = await request<unknown>(
      `/agents/${offer.agentId}/active-call`,
    );

    expect(call.status).toBe(200);
    expect(call.body).toMatchObject({
      id: callId,
      status: CallStatus.RINGING,
      winnerAgent: null,
      offerCount: expect.any(Number),
    });
    expect(events.status).toBe(200);
    expect(events.body.map(({ type }) => type)).toEqual(
      expect.arrayContaining(['CALL_RECEIVED', 'AGENTS_MATCHED', 'CALL_DISTRIBUTED']),
    );
    expect(offers.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: offer.id, call: expect.objectContaining({ id: callId }) }),
      ]),
    );
    expect(noActiveCall.body).toBeNull();

    expect(
      (
        await request(`/calls/${callId}/accept`, 'POST', {
          agentId: offer.agentId,
        })
      ).status,
    ).toBe(200);
    const activeCall = await request<{ id: string }>(
      `/agents/${offer.agentId}/active-call`,
    );
    const metrics = await request<Record<string, number | null>>('/metrics/overview');
    expect(activeCall.body.id).toBe(callId);
    expect(metrics.body.incomingCalls).toBe(1);
    expect(metrics.body.assignedCalls).toBe(1);
  });

  it('rejects invalid incoming call data without persisting a call', async () => {
    const response = await request('/calls/incoming', 'POST', {
      externalEventId: 'not-a-uuid',
      externalCallId: 'not-a-uuid',
      originNumber: 'invalid',
      campaignId: 'not-a-uuid',
      productId: 'not-a-uuid',
    });

    expect(response.status).toBe(400);
    expect(await prisma.call.count()).toBe(0);
  });

  it('cancels offers after disconnecting before acceptance', async () => {
    await prisma.agent.updateMany({
      data: { status: AgentStatus.OFFLINE, isConnected: false },
    });
    const agent = await prisma.agent.findFirstOrThrow({
      where: {
        campaigns: { some: { campaignId } },
        products: { some: { productId } },
      },
    });
    const socket = await joinAgent(agent.id);
    await request(`/agents/${agent.id}/status`, 'PATCH', {
      status: AgentStatus.AVAILABLE,
    });
    const offeredNotification = new Promise<{ callId: string }>((resolve) => {
      socket.once('call:offered', resolve);
    });
    const response = await incoming();
    expect((await offeredNotification).callId).toBe(response.body.call.id);

    socket.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 250));

    const call = await prisma.call.findUniqueOrThrow({
      where: { id: response.body.call.id },
    });
    expect(call.status).toBe(CallStatus.NO_ANSWER);
    const offer = await prisma.callOffer.findFirstOrThrow({
      where: { callId: call.id, agentId: agent.id },
    });
    expect(offer.status).toBe(CallOfferStatus.CANCELED);
  });

  it('keeps an accepted call during disconnect and recovers on reconnect', async () => {
    await prisma.agent.updateMany({
      data: { status: AgentStatus.OFFLINE, isConnected: false },
    });
    const agent = await prisma.agent.findFirstOrThrow({
      where: {
        campaigns: { some: { campaignId } },
        products: { some: { productId } },
      },
    });
    const firstSocket = await joinAgent(agent.id);
    await request(`/agents/${agent.id}/status`, 'PATCH', {
      status: AgentStatus.AVAILABLE,
    });
    const response = await incoming();
    const accepted = await request(
      `/calls/${response.body.call.id}/accept`,
      'POST',
      { agentId: agent.id },
    );
    expect(accepted.status).toBe(200);

    firstSocket.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 250));
    let storedAgent = await prisma.agent.findUniqueOrThrow({
      where: { id: agent.id },
    });
    expect(storedAgent.isConnected).toBe(false);
    expect(storedAgent.status).toBe(AgentStatus.BUSY);
    const activeCall = await request(`/agents/${agent.id}/active-call`);
    expect(activeCall.status).toBe(200);

    await joinAgent(agent.id);
    storedAgent = await prisma.agent.findUniqueOrThrow({
      where: { id: agent.id },
    });
    expect(storedAgent.isConnected).toBe(true);
    expect(storedAgent.status).toBe(AgentStatus.BUSY);
  });

  it('preserves presence while another browser tab remains connected', async () => {
    await prisma.agent.updateMany({
      data: { status: AgentStatus.OFFLINE, isConnected: false },
    });
    const agent = await prisma.agent.findFirstOrThrow();
    const first = await joinAgent(agent.id);
    await joinAgent(agent.id);

    first.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 250));

    const storedAgent = await prisma.agent.findUniqueOrThrow({
      where: { id: agent.id },
    });
    expect(storedAgent.isConnected).toBe(true);
  });

  it('assigns the call to the agent with the earlier simulated response', async () => {
    const response = await incoming();
    const offers = await prisma.callOffer.findMany({
      where: { callId: response.body.call.id },
      take: 2,
      orderBy: { agentId: 'asc' },
    });
    expect(offers).toHaveLength(2);

    const immediate = request(`/calls/${response.body.call.id}/accept`, 'POST', {
      agentId: offers[0].agentId,
    });
    const delayed = new Promise<HttpResult<unknown>>((resolve) => {
      setTimeout(
        () =>
          void request(`/calls/${response.body.call.id}/accept`, 'POST', {
            agentId: offers[1].agentId,
          }).then(resolve),
        50,
      );
    });
    const [firstResult, secondResult] = await Promise.all([immediate, delayed]);

    expect(firstResult.status).toBe(200);
    expect(secondResult.status).toBe(409);
    const call = await prisma.call.findUniqueOrThrow({
      where: { id: response.body.call.id },
    });
    expect(call.winnerAgentId).toBe(offers[0].agentId);
  });

  it('prevents marking an agent with an active call as available', async () => {
    const response = await incoming();
    const offer = await prisma.callOffer.findFirstOrThrow({
      where: { callId: response.body.call.id },
    });
    expect(
      (
        await request(`/calls/${offer.callId}/accept`, 'POST', {
          agentId: offer.agentId,
        })
      ).status,
    ).toBe(200);

    const statusUpdate = await request(
      `/agents/${offer.agentId}/status`,
      'PATCH',
      { status: AgentStatus.AVAILABLE },
    );

    expect(statusUpdate.status).toBe(409);
    const agent = await prisma.agent.findUniqueOrThrow({
      where: { id: offer.agentId },
    });
    expect(agent.status).toBe(AgentStatus.BUSY);
  });

  it('connects, ends, and releases the winning agent', async () => {
    const response = await incoming();
    const offer = await prisma.callOffer.findFirstOrThrow({
      where: { callId: response.body.call.id },
    });
    expect(
      (
        await request(`/calls/${offer.callId}/accept`, 'POST', {
          agentId: offer.agentId,
        })
      ).status,
    ).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 75));
    await callsService.processPendingConnections();
    const ended = await request<{ status: CallStatus }>(
      `/calls/${offer.callId}/end`,
      'POST',
      { agentId: offer.agentId },
    );

    expect(ended.body.status).toBe(CallStatus.COMPLETED);
    const agent = await prisma.agent.findUniqueOrThrow({
      where: { id: offer.agentId },
    });
    expect(agent.status).toBe(AgentStatus.AVAILABLE);
  });
});
