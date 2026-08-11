import type { AgentOutput, MessageOutput } from "@anima-labs/sdk";
/**
 * CI gate: runs examples/quickstart.ts unchanged against a mock Anima API.
 *
 * The quickstart is the artifact we ship in the docs — this runner proves it
 * executes top-to-bottom (agent lookup -> send -> outbox poll -> full read)
 * on every push and every release, without prod credentials.
 *
 * The mock mirrors the prod semantics that shaped the quickstart:
 *   - sending to any of the agent's own addresses is rejected with 400
 *     (prod's anti-loop guard — discovered by running this example against
 *     prod; the first mock happily allowed self-send and masked it),
 *   - GET /v1/messages honors the `direction` filter,
 *   - the first outbox poll is empty so the retry loop is exercised.
 */

const AGENT_ID = "agent_mock_1";
const API_KEY = "ak_mock_key";
const OWN_ADDRESS = "quickstart@agents.useanima.sh";
const RECIPIENT = "recipient@example.com";

let sentSubject: string | undefined;
let sentBody: string | undefined;
let outboxPolls = 0;

function agentPayload(): AgentOutput {
	const now = new Date().toISOString();
	return {
		id: AGENT_ID,
		orgId: "org_mock",
		name: "Quickstart Agent",
		slug: "quickstart-agent",
		status: "ACTIVE",
		apiKeyPrefix: "ak_mock",
		metadata: {},
		emailIdentities: [
			{
				id: "ei_1",
				email: OWN_ADDRESS,
				domain: "agents.useanima.sh",
				localPart: "quickstart",
				isPrimary: true,
				verified: true,
				createdAt: now,
			},
		],
		phoneIdentities: [],
		createdAt: now,
		updatedAt: now,
	};
}

function message(overrides: Partial<MessageOutput>): MessageOutput {
	return {
		id: "msg_out_1",
		agentId: AGENT_ID,
		channel: "EMAIL",
		direction: "OUTBOUND",
		status: "SENT",
		fromAddress: OWN_ADDRESS,
		toAddress: RECIPIENT,
		subject: sentSubject ?? null,
		body: sentBody ?? "",
		bodyHtml: null,
		headers: null,
		metadata: null,
		labels: [],
		threadId: "msg_out_1",
		inReplyTo: null,
		externalId: null,
		sentAt: new Date().toISOString(),
		receivedAt: null,
		attachments: [],
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		...overrides,
	};
}

const server = Bun.serve({
	port: 0,
	async fetch(req) {
		const url = new URL(req.url);
		if (req.headers.get("authorization") !== `Bearer ${API_KEY}`) {
			return Response.json({ message: "Unauthorized" }, { status: 401 });
		}
		if (req.method === "GET" && url.pathname === `/v1/agents/${AGENT_ID}`) {
			return Response.json(agentPayload());
		}
		if (req.method === "POST" && url.pathname === "/v1/messages/email") {
			const body = (await req.json()) as { to: string[]; subject: string; body: string };
			// Prod-parity guard: recipients matching the agent's own identities
			// are rejected before anything is sent.
			const selfSend = body.to.find((r) => r.toLowerCase() === OWN_ADDRESS.toLowerCase());
			if (selfSend) {
				return Response.json(
					{ message: `Cannot send email to the sender's own address (${selfSend}).` },
					{ status: 400 },
				);
			}
			sentSubject = body.subject;
			sentBody = body.body;
			return Response.json(message({}));
		}
		if (req.method === "GET" && url.pathname === "/v1/messages") {
			outboxPolls += 1;
			// First poll is empty so the quickstart's retry loop actually runs.
			const items =
				sentSubject && outboxPolls > 1 && url.searchParams.get("direction") === "OUTBOUND"
					? [message({})]
					: [];
			return Response.json({ items, pagination: { nextCursor: null, hasMore: false } });
		}
		if (req.method === "GET" && url.pathname === "/v1/messages/msg_out_1") {
			return Response.json(message({}));
		}
		return Response.json({ message: `No mock for ${req.method} ${url.pathname}` }, { status: 404 });
	},
});

// Guard the guard: the mock must reject self-send exactly like prod, or it
// stops protecting the quickstart from regressing to a self-send design.
const guardProbe = await fetch(`http://localhost:${server.port}/v1/messages/email`, {
	method: "POST",
	headers: { authorization: `Bearer ${API_KEY}`, "content-type": "application/json" },
	body: JSON.stringify({ agentId: AGENT_ID, to: [OWN_ADDRESS], subject: "x", body: "x" }),
});
if (guardProbe.status !== 400) {
	console.error(`MOCK_RUN_FAIL: self-send guard returned ${guardProbe.status}, expected 400`);
	server.stop(true);
	process.exit(1);
}

const quickstart = Bun.spawn(["bun", `${import.meta.dir}/quickstart.ts`], {
	env: {
		...process.env,
		ANIMA_API_URL: `http://localhost:${server.port}`,
		ANIMA_API_KEY: API_KEY,
		ANIMA_AGENT_ID: AGENT_ID,
		ANIMA_TO: RECIPIENT,
		ANIMA_TIMEOUT_MS: "30000",
	},
	stdout: "inherit",
	stderr: "inherit",
});

const exitCode = await quickstart.exited;
server.stop(true);

if (exitCode !== 0) {
	console.error(`MOCK_RUN_FAIL: quickstart exited ${exitCode}`);
	process.exit(1);
}
if (!sentSubject?.includes("[quickstart]")) {
	console.error("MOCK_RUN_FAIL: quickstart never sent through POST /v1/messages/email");
	process.exit(1);
}
console.log("MOCK_RUN_OK: quickstart completed send + read-back against the mock API.");
