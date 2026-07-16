/**
 * CI gate: runs examples/quickstart.ts unchanged against a mock Anima API.
 *
 * The quickstart is the artifact we ship in the docs — this runner proves it
 * executes top-to-bottom (agent lookup -> send -> inbound poll -> read) on
 * every push and every release, without prod credentials. The mock simulates
 * the round-trip: after the send POST it starts returning the inbound copy,
 * with one empty poll first so the polling loop itself is exercised.
 */

const AGENT_ID = "agent_mock_1";
const API_KEY = "ak_mock_key";
const OWN_ADDRESS = "quickstart@agents.useanima.sh";

let sentSubject: string | undefined;
let sentBody: string | undefined;
let inboundPolls = 0;

function message(overrides: Record<string, unknown>): Record<string, unknown> {
	return {
		id: "msg_out_1",
		agentId: AGENT_ID,
		channel: "EMAIL",
		direction: "OUTBOUND",
		status: "SENT",
		fromAddress: OWN_ADDRESS,
		toAddress: OWN_ADDRESS,
		subject: sentSubject ?? null,
		body: sentBody ?? "",
		bodyHtml: null,
		headers: null,
		metadata: null,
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
			return Response.json({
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
						createdAt: new Date().toISOString(),
					},
				],
				phoneIdentities: [],
				createdAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			});
		}
		if (req.method === "POST" && url.pathname === "/v1/messages/email") {
			const body = (await req.json()) as { subject: string; body: string };
			sentSubject = body.subject;
			sentBody = body.body;
			return Response.json(message({}));
		}
		if (req.method === "GET" && url.pathname === "/v1/messages") {
			inboundPolls += 1;
			// First poll is empty so the quickstart's retry loop actually runs.
			const items =
				sentSubject && inboundPolls > 1
					? [
							message({
								id: "msg_in_1",
								direction: "INBOUND",
								status: "RECEIVED",
								receivedAt: new Date().toISOString(),
							}),
						]
					: [];
			return Response.json({ items, pagination: { nextCursor: null, hasMore: false } });
		}
		if (req.method === "GET" && url.pathname === "/v1/messages/msg_in_1") {
			return Response.json(
				message({ id: "msg_in_1", direction: "INBOUND", status: "RECEIVED" }),
			);
		}
		return Response.json({ message: `No mock for ${req.method} ${url.pathname}` }, { status: 404 });
	},
});

const quickstart = Bun.spawn(["bun", `${import.meta.dir}/quickstart.ts`], {
	env: {
		...process.env,
		ANIMA_API_URL: `http://localhost:${server.port}`,
		ANIMA_API_KEY: API_KEY,
		ANIMA_AGENT_ID: AGENT_ID,
		ANIMA_TIMEOUT_MS: "30000",
		ANIMA_TO: "", // empty -> quickstart falls back to the agent's own address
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
console.log("MOCK_RUN_OK: quickstart completed the full round-trip against the mock API.");
