/**
 * Intent-level tests: the tools must be real LangChain StructuredTools that
 * drive the real Anima wire protocol (/v1 paths, Bearer auth, contract
 * shapes). We assert what actually crossed the HTTP boundary of a live
 * in-process server — not SDK internals — so these tests fail if the wire
 * path, auth, or mapping breaks, no matter how it breaks.
 */

import type { AgentOutput, MessageOutput } from "@anima-labs/sdk";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { createAnimaTools } from "../src/index";

interface RecordedRequest {
	method: string;
	path: string;
	search: URLSearchParams;
	authorization: string | null;
	body: unknown;
}

const AGENT_ID = "agent_test_123";
const API_KEY = "ak_test_key";

const agentPayload: AgentOutput = {
	id: AGENT_ID,
	orgId: "org_1",
	name: "Test Agent",
	slug: "test-agent",
	status: "ACTIVE",
	apiKeyPrefix: "ak_test",
	metadata: {},
	emailIdentities: [
		{
			id: "ei_1",
			email: "test-agent@agents.useanima.sh",
			domain: "agents.useanima.sh",
			localPart: "test-agent",
			isPrimary: true,
			verified: true,
			createdAt: "2026-07-01T00:00:00.000Z",
		},
	],
	phoneIdentities: [],
	createdAt: "2026-07-01T00:00:00.000Z",
	updatedAt: "2026-07-01T00:00:00.000Z",
};

function messagePayload(overrides: Partial<MessageOutput> = {}): MessageOutput {
	return {
		id: "msg_1",
		agentId: AGENT_ID,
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
		sentAt: "2026-07-16T00:00:00.000Z",
		receivedAt: null,
		attachments: [],
		createdAt: "2026-07-16T00:00:00.000Z",
		updatedAt: "2026-07-16T00:00:00.000Z",
		...overrides,
	};
}

let server: ReturnType<typeof Bun.serve>;
let baseUrl: string;
let requests: RecordedRequest[];
let failNextWith: { status: number; body: unknown } | null = null;

const savedEnv: Record<string, string | undefined> = {};

beforeAll(() => {
	server = Bun.serve({
		port: 0,
		async fetch(req) {
			const url = new URL(req.url);
			let body: unknown;
			if (req.method !== "GET") {
				const text = await req.text();
				body = text ? JSON.parse(text) : undefined;
			}
			requests.push({
				method: req.method,
				path: url.pathname,
				search: url.searchParams,
				authorization: req.headers.get("authorization"),
				body,
			});

			if (failNextWith) {
				const { status, body: errorBody } = failNextWith;
				failNextWith = null;
				return Response.json(errorBody, { status });
			}

			if (req.headers.get("authorization") !== `Bearer ${API_KEY}`) {
				return Response.json({ message: "Unauthorized" }, { status: 401 });
			}

			if (req.method === "GET" && url.pathname === `/v1/agents/${AGENT_ID}`) {
				return Response.json(agentPayload);
			}
			if (req.method === "POST" && url.pathname === "/v1/messages/email") {
				const input = body as { to: string[]; subject: string; body: string };
				return Response.json(
					messagePayload({
						toAddress: input.to.join(", "),
						subject: input.subject,
						body: input.body,
					}),
				);
			}
			if (req.method === "GET" && url.pathname === "/v1/messages") {
				return Response.json({
					items: [
						messagePayload({
							id: "msg_inbound_1",
							direction: "INBOUND",
							status: "DELIVERED",
							fromAddress: "sender@example.com",
							toAddress: "test-agent@agents.useanima.sh",
							subject: "Re: Hello",
							body: "x".repeat(500),
						}),
					],
					pagination: { nextCursor: null, hasMore: false },
				});
			}
			if (req.method === "GET" && url.pathname.startsWith("/v1/messages/")) {
				const id = url.pathname.split("/").pop();
				return Response.json(
					messagePayload({ id, body: "Full body text", subject: "Detail subject" }),
				);
			}
			return Response.json({ message: `No mock for ${req.method} ${url.pathname}` }, { status: 404 });
		},
	});
	baseUrl = `http://localhost:${server.port}`;
});

afterAll(() => {
	server.stop(true);
});

beforeEach(() => {
	requests = [];
	failNextWith = null;
	// Tests own the env: the resolution tests below depend on these being unset.
	for (const key of ["ANIMA_API_KEY", "ANIMA_AGENT_ID", "ANIMA_API_URL"]) {
		savedEnv[key] = process.env[key];
		delete process.env[key];
	}
});

afterEach(() => {
	for (const [key, value] of Object.entries(savedEnv)) {
		if (value === undefined) {
			delete process.env[key];
		} else {
			process.env[key] = value;
		}
	}
});

function makeTools(config: Record<string, unknown> = {}) {
	const tools = createAnimaTools({ apiKey: API_KEY, baseUrl, agentId: AGENT_ID, ...config });
	const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
	return { tools, byName };
}

describe("createAnimaTools", () => {
	test("returns LangChain StructuredTools with names, descriptions, and schemas", () => {
		const { tools } = makeTools();
		expect(tools.map((t) => t.name).sort()).toEqual([
			"get_agent",
			"get_email",
			"list_emails",
			"send_email",
		]);
		for (const t of tools) {
			expect(t.description.length).toBeGreaterThan(10);
			// StructuredToolInterface contract used by LangChain agent executors.
			expect(typeof t.invoke).toBe("function");
			expect(t.schema).toBeDefined();
		}
	});
});

describe("send_email", () => {
	test("sends through POST /v1/messages/email with Bearer auth and the contract body", async () => {
		const { byName } = makeTools();
		const raw = await byName.send_email.invoke({
			to: ["someone@example.com"],
			subject: "Hello",
			body: "Body text",
		});

		const sendRequest = requests.find((r) => r.path === "/v1/messages/email");
		expect(sendRequest).toBeDefined();
		expect(sendRequest?.method).toBe("POST");
		expect(sendRequest?.authorization).toBe(`Bearer ${API_KEY}`);
		expect(sendRequest?.body).toMatchObject({
			agentId: AGENT_ID,
			to: ["someone@example.com"],
			subject: "Hello",
			body: "Body text",
		});

		const result = JSON.parse(raw as string);
		expect(result.id).toBe("msg_1");
		expect(result.status).toBe("SENT");
	});

	test("rejects a call with no recipients before anything reaches the wire", async () => {
		const { byName } = makeTools();
		await expect(
			byName.send_email.invoke({ subject: "Hello", body: "Body" }),
		).rejects.toThrow();
		expect(requests.filter((r) => r.path === "/v1/messages/email")).toHaveLength(0);
	});

	test("throws (not a success-shaped string) when the API rejects the send", async () => {
		const { byName } = makeTools();
		failNextWith = { status: 403, body: { message: "agent_quarantined" } };
		await expect(
			byName.send_email.invoke({ to: ["a@b.com"], subject: "s", body: "b" }),
		).rejects.toThrow();
	});
});

describe("list_emails", () => {
	test("lists via GET /v1/messages pinned to EMAIL with direction/since/limit mapped to the contract", async () => {
		const { byName } = makeTools();
		const raw = await byName.list_emails.invoke({
			direction: "INBOUND",
			since: "2026-07-16T00:00:00.000Z",
			limit: 5,
		});

		const listRequest = requests.find((r) => r.path === "/v1/messages");
		expect(listRequest).toBeDefined();
		expect(listRequest?.search.get("agentId")).toBe(AGENT_ID);
		expect(listRequest?.search.get("channel")).toBe("EMAIL");
		expect(listRequest?.search.get("direction")).toBe("INBOUND");
		expect(listRequest?.search.get("dateRange.from")).toBe("2026-07-16T00:00:00.000Z");
		expect(listRequest?.search.get("limit")).toBe("5");

		const result = JSON.parse(raw as string);
		expect(result.emails).toHaveLength(1);
		const email = result.emails[0];
		expect(email.id).toBe("msg_inbound_1");
		expect(email.direction).toBe("INBOUND");
		expect(email.from).toBe("sender@example.com");
		// Long bodies are trimmed to a preview so list results stay LLM-sized.
		expect(email.preview.length).toBeLessThanOrEqual(301);
		expect(email.preview.endsWith("…")).toBe(true);
	});
});

describe("get_email", () => {
	test("reads the full message by id via GET /v1/messages/{id}", async () => {
		const { byName } = makeTools();
		const raw = await byName.get_email.invoke({ messageId: "msg_42" });

		const getRequest = requests.find((r) => r.path === "/v1/messages/msg_42");
		expect(getRequest).toBeDefined();
		expect(getRequest?.method).toBe("GET");

		const result = JSON.parse(raw as string);
		expect(result.id).toBe("msg_42");
		expect(result.body).toBe("Full body text");
	});
});

describe("get_agent", () => {
	test("resolves the agent's email identity via GET /v1/agents/{id}", async () => {
		const { byName } = makeTools();
		const raw = await byName.get_agent.invoke({});

		const result = JSON.parse(raw as string);
		expect(result.id).toBe(AGENT_ID);
		expect(result.emailAddresses).toEqual([
			{ email: "test-agent@agents.useanima.sh", isPrimary: true, verified: true },
		]);
	});
});

describe("agentId resolution", () => {
	test("a per-call agentId overrides the configured default", async () => {
		const { byName } = makeTools();
		await byName.send_email.invoke({
			agentId: "agent_override",
			to: ["a@b.com"],
			subject: "s",
			body: "b",
		});
		const sendRequest = requests.find((r) => r.path === "/v1/messages/email");
		expect((sendRequest?.body as { agentId: string }).agentId).toBe("agent_override");
	});

	test("fails loudly when no agentId is configured anywhere", async () => {
		const { byName } = makeTools({ agentId: undefined });
		await expect(
			byName.send_email.invoke({ to: ["a@b.com"], subject: "s", body: "b" }),
		).rejects.toThrow(/agentId/i);
		expect(requests).toHaveLength(0);
	});

	test("falls back to the ANIMA_AGENT_ID environment variable", async () => {
		process.env.ANIMA_AGENT_ID = "agent_from_env";
		const { byName } = makeTools({ agentId: undefined });
		await byName.send_email.invoke({ to: ["a@b.com"], subject: "s", body: "b" });
		const sendRequest = requests.find((r) => r.path === "/v1/messages/email");
		expect((sendRequest?.body as { agentId: string }).agentId).toBe("agent_from_env");
	});
});
