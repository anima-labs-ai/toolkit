/**
 * Anima × LangChain quickstart — real email round-trip through the tool interface.
 *
 * Sends an email from your Anima agent's inbox and reads it back, using only
 * the LangChain tools (the same StructuredTools you would bind to an LLM).
 * By default the agent emails itself, so the script proves the full
 * send -> deliver -> receive -> read loop with a single API key.
 *
 * Run:
 *   export ANIMA_API_KEY=ak_...        # your agent or org API key
 *   export ANIMA_AGENT_ID=agent_...    # the agent to act as
 *   # optional: ANIMA_TO=you@example.com (defaults to the agent's own address;
 *   # read-back only completes when the recipient is an Anima inbox)
 *   npx tsx quickstart.ts              # or: bun quickstart.ts
 */

import { createAnimaTools } from "@anima-labs/toolkit-langchain";

const POLL_INTERVAL_MS = 5_000;
const TIMEOUT_MS = Number(process.env.ANIMA_TIMEOUT_MS ?? 180_000);

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
	if (!process.env.ANIMA_API_KEY || !process.env.ANIMA_AGENT_ID) {
		throw new Error("Set ANIMA_API_KEY and ANIMA_AGENT_ID first (see header comment).");
	}

	// The exact tools an LLM agent would get. This script invokes them
	// directly so it runs without any model API key.
	const tools = createAnimaTools();
	const byName = Object.fromEntries(tools.map((t) => [t.name, t]));

	// 1) Who am I? Resolve the agent's own email address.
	const agent = JSON.parse((await byName.get_agent.invoke({})) as string) as {
		name: string;
		emailAddresses: { email: string; isPrimary: boolean }[];
	};
	const ownAddress = agent.emailAddresses.find((a) => a.isPrimary)?.email;
	if (!ownAddress) {
		throw new Error(`Agent ${agent.name} has no primary email address.`);
	}
	const to = process.env.ANIMA_TO || ownAddress;
	console.log(`Agent "${agent.name}" <${ownAddress}> -> ${to}`);

	// 2) Send a uniquely-tokened email through the send_email tool.
	const token = `toolkit-langchain-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
	// Window starts 60s in the past: the `since` filter compares against the
	// SERVER's clock, so a locally-ahead clock must not hide the inbound copy.
	// The unique token (not the window) is what identifies our message.
	const startedAt = new Date(Date.now() - 60_000).toISOString();
	const sent = JSON.parse(
		(await byName.send_email.invoke({
			to: [to],
			subject: `[quickstart] ${token}`,
			body: `Hello from the Anima LangChain toolkit. Token: ${token}`,
		})) as string,
	) as { id: string; status: string };
	console.log(`Sent message ${sent.id} (status ${sent.status}). Waiting for it to arrive...`);

	// 3) Poll the inbox through the list_emails tool until the message lands.
	const deadline = Date.now() + TIMEOUT_MS;
	let receivedId: string | undefined;
	while (Date.now() < deadline && !receivedId) {
		const inbox = JSON.parse(
			(await byName.list_emails.invoke({
				direction: "INBOUND",
				since: startedAt,
				limit: 50,
			})) as string,
		) as { emails: { id: string; subject: string | null }[] };
		receivedId = inbox.emails.find((m) => m.subject?.includes(token))?.id;
		if (!receivedId) {
			await sleep(POLL_INTERVAL_MS);
		}
	}
	if (!receivedId) {
		throw new Error(
			`Sent OK but the email did not arrive within ${TIMEOUT_MS / 1000}s. ` +
				"If ANIMA_TO points outside Anima, check that mailbox instead.",
		);
	}

	// 4) Read the full email back through the get_email tool.
	const received = JSON.parse((await byName.get_email.invoke({ messageId: receivedId })) as string) as {
		id: string;
		from: string;
		subject: string;
		body: string;
	};
	console.log(`Received ${received.id} from ${received.from}: "${received.subject}"`);
	console.log(`Body: ${received.body}`);
	console.log("QUICKSTART_OK — full email round-trip through the LangChain tool interface.");
}

main().catch((error) => {
	console.error("QUICKSTART_FAIL:", error instanceof Error ? error.message : error);
	process.exit(1);
});
