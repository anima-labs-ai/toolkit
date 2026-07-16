/**
 * Anima × LangChain quickstart — send a real email and read it back through
 * the tool interface.
 *
 * Sends an email from your Anima agent's inbox to ANIMA_TO, then reads the
 * message back (list + full fetch) using only the LangChain tools — the same
 * StructuredTools you would bind to an LLM. No model API key needed.
 *
 * Note: Anima blocks sending to the agent's OWN addresses server-side
 * (anti-loop guard), so ANIMA_TO must be someone else — e.g. your personal
 * inbox, so you can watch the email actually arrive.
 *
 * Run:
 *   export ANIMA_API_KEY=ak_...        # your agent or org API key
 *   export ANIMA_AGENT_ID=agent_...    # the agent to act as
 *   export ANIMA_TO=you@example.com    # where to send the email
 *   npx tsx quickstart.ts              # or: bun quickstart.ts
 */

import { createAnimaTools } from "@anima-labs/toolkit-langchain";

const POLL_INTERVAL_MS = 5_000;
const TIMEOUT_MS = Number(process.env.ANIMA_TIMEOUT_MS ?? 120_000);

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
	if (!process.env.ANIMA_API_KEY || !process.env.ANIMA_AGENT_ID || !process.env.ANIMA_TO) {
		throw new Error("Set ANIMA_API_KEY, ANIMA_AGENT_ID and ANIMA_TO first (see header comment).");
	}
	const to = process.env.ANIMA_TO;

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
	console.log(`Agent "${agent.name}" <${ownAddress}> -> ${to}`);

	// 2) Send a uniquely-tokened email through the send_email tool.
	const token = `toolkit-langchain-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
	// Window starts 60s in the past: the `since` filter compares against the
	// SERVER's clock, so a locally-ahead clock must not hide the message.
	// The unique token (not the window) is what identifies our email.
	const since = new Date(Date.now() - 60_000).toISOString();
	const sent = JSON.parse(
		(await byName.send_email.invoke({
			to: [to],
			subject: `[quickstart] ${token}`,
			body: `Hello from the Anima LangChain toolkit. Token: ${token}`,
		})) as string,
	) as { id: string; status: string };
	console.log(`Sent message ${sent.id} (status ${sent.status}).`);

	// 3) Read it back from the outbox through the list_emails tool.
	const deadline = Date.now() + TIMEOUT_MS;
	let sentCopyId: string | undefined;
	while (Date.now() < deadline && !sentCopyId) {
		const outbox = JSON.parse(
			(await byName.list_emails.invoke({
				direction: "OUTBOUND",
				since,
				limit: 50,
			})) as string,
		) as { emails: { id: string; subject: string | null }[] };
		sentCopyId = outbox.emails.find((m) => m.subject?.includes(token))?.id;
		if (!sentCopyId) {
			await sleep(POLL_INTERVAL_MS);
		}
	}
	if (!sentCopyId) {
		throw new Error(`Sent OK but the message never showed up in list_emails within ${TIMEOUT_MS / 1000}s.`);
	}

	// 4) Read the full email through the get_email tool.
	const message = JSON.parse((await byName.get_email.invoke({ messageId: sentCopyId })) as string) as {
		id: string;
		from: string;
		to: string;
		status: string;
		subject: string;
		body: string;
	};
	console.log(`Read back ${message.id} (${message.status}) to ${message.to}: "${message.subject}"`);
	console.log(`Body: ${message.body}`);
	console.log(`Check ${to} — the email is on its way.`);
	console.log("QUICKSTART_OK — real email sent and read back through the LangChain tool interface.");
}

main().catch((error) => {
	console.error("QUICKSTART_FAIL:", error instanceof Error ? error.message : error);
	process.exit(1);
});
