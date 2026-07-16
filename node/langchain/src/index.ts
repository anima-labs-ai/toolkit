/**
 * @anima-labs/toolkit-langchain
 *
 * LangChain.js tools for Anima — the identity layer for AI agents.
 * Wraps @anima-labs/sdk and exposes the email channel as LangChain
 * StructuredTools: look up the agent, send email, list received/sent
 * email, and read a full message.
 *
 * Every tool here is backed by a live production API route. Tools throw
 * on API errors (LangChain agent executors surface tool errors to the
 * model); they never swallow failures.
 */

import { Anima } from "@anima-labs/sdk";
import type { MessageOutput } from "@anima-labs/sdk";
import { tool } from "@langchain/core/tools";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";

export interface AnimaToolsConfig {
	/** Anima API key. Falls back to the ANIMA_API_KEY environment variable. */
	apiKey?: string;
	/**
	 * Default agent to act as. Falls back to the ANIMA_AGENT_ID environment
	 * variable. Individual tool calls may override it via their `agentId`
	 * argument.
	 */
	agentId?: string;
	/** API base URL override (e.g. for testing). Defaults to https://api.useanima.sh */
	baseUrl?: string;
	/** Bring your own configured SDK client instead of apiKey/baseUrl. */
	client?: Anima;
}

/** Compact, LLM-friendly view of a message for list results. */
function toEmailSummary(message: MessageOutput): Record<string, unknown> {
	return {
		id: message.id,
		threadId: message.threadId,
		direction: message.direction,
		status: message.status,
		from: message.fromAddress,
		to: message.toAddress,
		subject: message.subject,
		preview: message.body.length > 300 ? `${message.body.slice(0, 300)}…` : message.body,
		attachments: message.attachments.length,
		createdAt: message.createdAt,
	};
}

/** Full view of a message for single-message reads. */
function toEmailDetail(message: MessageOutput): Record<string, unknown> {
	return {
		id: message.id,
		threadId: message.threadId,
		direction: message.direction,
		status: message.status,
		from: message.fromAddress,
		to: message.toAddress,
		subject: message.subject,
		body: message.body,
		attachments: message.attachments.map((attachment) => ({
			id: attachment.id,
			filename: attachment.filename,
			mimeType: attachment.mimeType,
			sizeBytes: attachment.sizeBytes,
		})),
		sentAt: message.sentAt,
		receivedAt: message.receivedAt,
		createdAt: message.createdAt,
	};
}

/**
 * Create the Anima LangChain tools.
 *
 * @example
 * ```ts
 * import { createAnimaTools } from "@anima-labs/toolkit-langchain";
 *
 * const tools = createAnimaTools({ apiKey: "ak_...", agentId: "agent_..." });
 * // Bind to any LangChain agent, e.g. createAgent({ model, tools }).
 * ```
 */
export function createAnimaTools(config: AnimaToolsConfig = {}): StructuredToolInterface[] {
	const client =
		config.client ??
		new Anima({
			apiKey: config.apiKey,
			baseUrl: config.baseUrl,
		});
	const defaultAgentId = config.agentId ?? process.env.ANIMA_AGENT_ID;

	function resolveAgentId(override?: string): string {
		const agentId = override ?? defaultAgentId;
		if (!agentId) {
			throw new Error(
				"No agentId available. Pass `agentId` in the tool call, set it in createAnimaTools({ agentId }), or set the ANIMA_AGENT_ID environment variable.",
			);
		}
		return agentId;
	}

	const agentIdField = z
		.string()
		.optional()
		.describe("Anima agent id to act as. Omit to use the configured default agent.");

	const getAgent = tool(
		async (input: { agentId?: string }) => {
			const agent = await client.agents.get(resolveAgentId(input.agentId));
			return JSON.stringify({
				id: agent.id,
				name: agent.name,
				status: agent.status,
				emailAddresses: agent.emailIdentities.map((identity) => ({
					email: identity.email,
					isPrimary: identity.isPrimary,
					verified: identity.verified,
				})),
			});
		},
		{
			name: "get_agent",
			description:
				"Get the agent's identity: its id, name, status, and email addresses (including the primary address it sends and receives from).",
			schema: z.object({ agentId: agentIdField }),
		},
	);

	const sendEmail = tool(
		async (input: {
			agentId?: string;
			to: string[];
			cc?: string[];
			bcc?: string[];
			subject: string;
			body: string;
		}) => {
			const message = await client.messages.sendEmail({
				agentId: resolveAgentId(input.agentId),
				to: input.to,
				cc: input.cc,
				bcc: input.bcc,
				subject: input.subject,
				body: input.body,
			});
			return JSON.stringify({
				id: message.id,
				threadId: message.threadId,
				status: message.status,
				from: message.fromAddress,
				to: message.toAddress,
				subject: message.subject,
			});
		},
		{
			name: "send_email",
			description:
				"Send an email from the agent's Anima inbox. Returns the sent message id and status.",
			schema: z.object({
				agentId: agentIdField,
				to: z.array(z.string()).min(1).describe("Recipient email addresses"),
				cc: z.array(z.string()).optional().describe("CC email addresses"),
				bcc: z.array(z.string()).optional().describe("BCC email addresses"),
				subject: z.string().describe("Email subject line"),
				body: z.string().describe("Plain-text email body"),
			}),
		},
	);

	const listEmails = tool(
		async (input: {
			agentId?: string;
			direction?: "INBOUND" | "OUTBOUND";
			since?: string;
			limit?: number;
		}) => {
			const page = await client.messages.list({
				agentId: resolveAgentId(input.agentId),
				channel: "EMAIL",
				direction: input.direction,
				dateRange: input.since ? { from: input.since } : undefined,
				limit: input.limit ?? 20,
			});
			return JSON.stringify({
				emails: page.items.map(toEmailSummary),
				hasMore: page.pagination.hasMore,
			});
		},
		{
			name: "list_emails",
			description:
				"List the agent's emails, newest first. Filter by direction (INBOUND = received, OUTBOUND = sent) and by `since` to only see mail after a given time. Returns compact summaries; use get_email for the full body.",
			schema: z.object({
				agentId: agentIdField,
				direction: z
					.enum(["INBOUND", "OUTBOUND"])
					.optional()
					.describe("INBOUND for received email, OUTBOUND for sent email. Omit for both."),
				since: z
					.string()
					.optional()
					.describe("ISO 8601 datetime; only return emails created at or after this time"),
				limit: z.number().int().min(1).max(100).optional().describe("Max results (default 20)"),
			}),
		},
	);

	const getEmail = tool(
		async (input: { messageId: string }) => {
			const message = await client.messages.get(input.messageId);
			return JSON.stringify(toEmailDetail(message));
		},
		{
			name: "get_email",
			description: "Read a full email (body and attachment metadata) by message id.",
			schema: z.object({
				messageId: z.string().describe("The message id returned by list_emails or send_email"),
			}),
		},
	);

	return [getAgent, sendEmail, listEmails, getEmail];
}

export { Anima } from "@anima-labs/sdk";
export type { MessageOutput } from "@anima-labs/sdk";
