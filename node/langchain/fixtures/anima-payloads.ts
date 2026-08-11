/**
 * Mock API payloads, typed against the SDK's own output types.
 *
 * The test suite and the quickstart mock runner both stand in for the same
 * API, so they share one definition of its shape. Typing these as
 * `AgentOutput` / `MessageOutput` is what makes the mocks provably shaped like
 * the contract: if the SDK's types move, these stop compiling.
 *
 * Not shipped — `package.json#files` publishes `dist` only.
 */

import type { AgentOutput, EmailIdentityOutput, MessageOutput } from "@anima-labs/sdk";

const FIXED_TIME = "2026-07-01T00:00:00.000Z";

export function emailIdentity(
	overrides: Partial<EmailIdentityOutput> = {},
): EmailIdentityOutput {
	return {
		id: "ei_1",
		email: "test-agent@agents.useanima.sh",
		domain: "agents.useanima.sh",
		localPart: "test-agent",
		isPrimary: true,
		verified: true,
		createdAt: FIXED_TIME,
		...overrides,
	};
}

export function agentPayload(overrides: Partial<AgentOutput> = {}): AgentOutput {
	return {
		id: "agent_test_123",
		orgId: "org_1",
		name: "Test Agent",
		slug: "test-agent",
		status: "ACTIVE",
		apiKeyPrefix: "ak_test",
		metadata: {},
		emailIdentities: [emailIdentity()],
		phoneIdentities: [],
		createdAt: FIXED_TIME,
		updatedAt: FIXED_TIME,
		...overrides,
	};
}

export function messagePayload(overrides: Partial<MessageOutput> = {}): MessageOutput {
	return {
		id: "msg_1",
		agentId: "agent_test_123",
		channel: "EMAIL",
		direction: "OUTBOUND",
		status: "SENT",
		fromAddress: "test-agent@agents.useanima.sh",
		toAddress: "someone@example.com",
		subject: "Hello",
		body: "Body text",
		bodyHtml: null,
		headers: null,
		metadata: null,
		labels: [],
		threadId: "msg_1",
		inReplyTo: null,
		externalId: null,
		sentAt: FIXED_TIME,
		receivedAt: null,
		attachments: [],
		createdAt: FIXED_TIME,
		updatedAt: FIXED_TIME,
		...overrides,
	};
}
