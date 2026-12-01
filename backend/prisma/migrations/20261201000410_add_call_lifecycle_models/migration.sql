-- CreateEnum
CREATE TYPE "CallStatus" AS ENUM ('RECEIVED', 'RINGING', 'ASSIGNED', 'CONNECTED', 'COMPLETED', 'NO_ANSWER', 'CANCELED', 'FAILED');

-- CreateEnum
CREATE TYPE "CallOfferStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "CallEventType" AS ENUM ('CALL_RECEIVED', 'AGENTS_MATCHED', 'CALL_DISTRIBUTED', 'CALL_ASSIGNED', 'CALL_REJECTED', 'OFFER_CANCELED', 'CLAIM_REJECTED', 'CALL_CONNECTED', 'CALL_COMPLETED', 'CALL_EXPIRED', 'CALL_CANCELED', 'NO_ELIGIBLE_AGENTS', 'AGENT_DISCONNECTED', 'CALL_FAILED');

-- AlterTable
ALTER TABLE "Agent" ADD COLUMN     "isConnected" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Call" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "externalCallId" TEXT NOT NULL,
    "originNumber" TEXT NOT NULL,
    "campaignId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "status" "CallStatus" NOT NULL DEFAULT 'RECEIVED',
    "winnerAgentId" UUID,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ringingAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "assignedAt" TIMESTAMP(3),
    "connectedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Call_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CallOffer" (
    "id" UUID NOT NULL,
    "callId" UUID NOT NULL,
    "agentId" UUID NOT NULL,
    "status" "CallOfferStatus" NOT NULL DEFAULT 'PENDING',
    "offeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "CallOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CallEvent" (
    "id" UUID NOT NULL,
    "callId" UUID NOT NULL,
    "agentId" UUID,
    "type" "CallEventType" NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CallEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookEvent" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "externalEventId" TEXT NOT NULL,
    "callId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Call_status_expiresAt_idx" ON "Call"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "Call_receivedAt_idx" ON "Call"("receivedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "Call_provider_externalCallId_key" ON "Call"("provider", "externalCallId");

-- CreateIndex
CREATE INDEX "CallOffer_agentId_status_idx" ON "CallOffer"("agentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CallOffer_callId_agentId_key" ON "CallOffer"("callId", "agentId");

-- CreateIndex
CREATE INDEX "CallEvent_callId_createdAt_idx" ON "CallEvent"("callId", "createdAt");

-- CreateIndex
CREATE INDEX "WebhookEvent_callId_idx" ON "WebhookEvent"("callId");

-- CreateIndex
CREATE UNIQUE INDEX "WebhookEvent_provider_externalEventId_key" ON "WebhookEvent"("provider", "externalEventId");

-- CreateIndex
CREATE INDEX "Agent_status_isConnected_idx" ON "Agent"("status", "isConnected");

-- AddForeignKey
ALTER TABLE "Call" ADD CONSTRAINT "Call_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Call" ADD CONSTRAINT "Call_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Call" ADD CONSTRAINT "Call_winnerAgentId_fkey" FOREIGN KEY ("winnerAgentId") REFERENCES "Agent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CallOffer" ADD CONSTRAINT "CallOffer_callId_fkey" FOREIGN KEY ("callId") REFERENCES "Call"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CallOffer" ADD CONSTRAINT "CallOffer_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CallEvent" ADD CONSTRAINT "CallEvent_callId_fkey" FOREIGN KEY ("callId") REFERENCES "Call"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CallEvent" ADD CONSTRAINT "CallEvent_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebhookEvent" ADD CONSTRAINT "WebhookEvent_callId_fkey" FOREIGN KEY ("callId") REFERENCES "Call"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Enforce one active call assignment per agent
CREATE UNIQUE INDEX "Call_one_active_per_agent_idx"
ON "Call"("winnerAgentId")
WHERE "winnerAgentId" IS NOT NULL AND "status" IN ('ASSIGNED', 'CONNECTED');

-- Enforce one accepted offer per call
CREATE UNIQUE INDEX "CallOffer_one_accepted_per_call_idx"
ON "CallOffer"("callId")
WHERE "status" = 'ACCEPTED';
