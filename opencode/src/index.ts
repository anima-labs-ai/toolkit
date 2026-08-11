/**
 * @anima-labs/opencode-plugin
 *
 * Anima plugin for OpenCode — gives agents real-world identity:
 * email, phone/SMS, credential vault, and addresses.
 */

import * as ops from "@anima-labs/toolkit-core";
import { getClient } from "@anima-labs/toolkit-core";
import type { Plugin } from "@opencode-ai/plugin";
import { tool } from "@opencode-ai/plugin";

/** Tool results are strings in OpenCode; core returns structured data. */
function json(value: unknown): string {
	return JSON.stringify(value, null, 2);
}

export const animaPlugin: Plugin = async (ctx) => {
	const apiKey = process.env.ANIMA_API_KEY;
	if (!apiKey) {
		throw new Error("ANIMA_API_KEY environment variable is required");
	}

	const anima = getClient(apiKey);

	return {
		tool: {
			// --- Organization / Agent ---
			list_organizations: tool({
				description:
					"List organizations you can create agents under. Call this first if " +
					"you need an org_id for create_agent.",
				args: {
					limit: tool.schema.number().optional().describe("Max organizations to return"),
				},
				async execute(args) {
					return json(await ops.listOrganizations(anima, { limit: args.limit }));
				},
			}),

			create_agent: tool({
				description: "Create a new Anima AI agent with an email inbox",
				args: {
					org_id: tool.schema.string().describe("Organization to create the agent under"),
					name: tool.schema.string().describe("Display name for the agent"),
					slug: tool.schema.string().describe("URL-safe identifier, unique within the organization"),
				},
				async execute(args) {
					return json(
						await ops.createAgent(anima, {
							orgId: args.org_id,
							name: args.name,
							slug: args.slug,
						}),
					);
				},
			}),

			list_agents: tool({
				description: "List existing Anima agents",
				args: {
					limit: tool.schema.number().optional().describe("Max agents to return"),
				},
				async execute(args) {
					return json(await ops.listAgents(anima, { limit: args.limit }));
				},
			}),

			// --- Email ---
			send_email: tool({
				description: "Send an email from an Anima agent inbox",
				args: {
					agent_id: tool.schema.string().describe("Agent whose inbox to send from"),
					to: tool.schema.string().describe("Comma-separated recipient emails"),
					subject: tool.schema.string().describe("Email subject"),
					body: tool.schema.string().describe("Email body (plain text or HTML)"),
				},
				async execute(args) {
					return json(
						await ops.sendEmail(anima, {
							agentId: args.agent_id,
							to: args.to.split(",").map((e) => e.trim()),
							subject: args.subject,
							body: args.body,
						}),
					);
				},
			}),

			list_messages: tool({
				description: "List messages in an agent's inbox",
				args: {
					agent_id: tool.schema.string().describe("Agent whose inbox to read"),
					limit: tool.schema.number().optional().describe("Max messages to return"),
				},
				async execute(args) {
					return json(
						await ops.listMessages(anima, { agentId: args.agent_id, limit: args.limit }),
					);
				},
			}),

			get_message: tool({
				description: "Get a specific message by ID",
				args: {
					message_id: tool.schema.string().describe("The message ID to retrieve"),
				},
				async execute(args) {
					return json(await ops.getMessage(anima, { messageId: args.message_id }));
				},
			}),

			search_messages: tool({
				description: "Search messages in an agent's inbox",
				args: {
					agent_id: tool.schema.string().describe("Agent whose inbox to search"),
					query: tool.schema.string().describe("Search query"),
					limit: tool.schema.number().optional().describe("Max results"),
				},
				async execute(args) {
					return json(
						await ops.searchMessages(anima, {
							agentId: args.agent_id,
							query: args.query,
							limit: args.limit,
						}),
					);
				},
			}),

			// --- Vault ---
			provision_vault: tool({
				description: "Provision an encrypted credential vault for an agent",
				args: {
					agent_id: tool.schema.string().describe("Agent to provision vault for"),
				},
				async execute(args) {
					return json(await ops.provisionVault(anima, { agentId: args.agent_id }));
				},
			}),

			store_credential: tool({
				description: "Store an encrypted credential in the agent's vault",
				args: {
					agent_id: tool.schema.string().describe("Agent whose vault to store in"),
					name: tool.schema.string().describe("Credential name/label"),
					type: tool.schema.enum(["login", "secure_note", "card", "identity"]).describe("Credential type"),
					username: tool.schema.string().optional().describe("Username (login type)"),
					password: tool.schema.string().optional().describe("Password (login type)"),
					uris: tool.schema.string().optional().describe("Comma-separated URIs"),
					notes: tool.schema.string().optional().describe("Free-form notes"),
				},
				async execute(args) {
					return json(
						await ops.storeCredential(anima, {
							agentId: args.agent_id,
							name: args.name,
							type: args.type,
							username: args.username,
							password: args.password,
							uris: args.uris?.split(",").map((u) => u.trim()),
							notes: args.notes,
						}),
					);
				},
			}),

			get_credential: tool({
				description: "Retrieve a credential from the agent's vault",
				args: {
					agent_id: tool.schema.string().describe("Agent whose vault to read"),
					credential_id: tool.schema.string().describe("Credential ID"),
				},
				async execute(args) {
					return json(
						await ops.getCredential(anima, {
							credentialId: args.credential_id,
							agentId: args.agent_id,
						}),
					);
				},
			}),

			list_credentials: tool({
				description: "List all credentials in the agent's vault",
				args: {
					agent_id: tool.schema.string().describe("Agent whose vault to list"),
				},
				async execute(args) {
					return json(await ops.listCredentials(anima, { agentId: args.agent_id }));
				},
			}),

			generate_password: tool({
				description: "Generate a strong random password",
				args: {
					length: tool.schema.number().optional().describe("Password length (default 20)"),
				},
				async execute(args) {
					return json(await ops.generatePassword(anima, { length: args.length }));
				},
			}),

			// --- Phone / SMS ---
			provision_phone: tool({
				description:
					"Provision a phone number for an agent. You cannot request a specific " +
					"number — the carrier allocates one matching the area/country code.",
				args: {
					agent_id: tool.schema.string().describe("Agent to provision phone for"),
					area_code: tool.schema.string().optional().describe("Preferred area code, e.g. '415'"),
					country_code: tool.schema.string().optional().describe("ISO country code, e.g. 'US'"),
				},
				async execute(args) {
					return json(
						await ops.provisionPhone(anima, {
							agentId: args.agent_id,
							areaCode: args.area_code,
							countryCode: args.country_code,
						}),
					);
				},
			}),

			send_sms: tool({
				description: "Send an SMS message from an agent's phone number",
				args: {
					agent_id: tool.schema.string().describe("Agent to send from"),
					to: tool.schema.string().describe("Recipient phone (E.164)"),
					body: tool.schema.string().describe("SMS text"),
				},
				async execute(args) {
					return json(
						await ops.sendSms(anima, {
							agentId: args.agent_id,
							to: args.to,
							body: args.body,
						}),
					);
				},
			}),

			list_phones: tool({
				description: "List phone numbers for an agent",
				args: {
					agent_id: tool.schema.string().describe("Agent whose phones to list"),
				},
				async execute(args) {
					return json(await ops.listPhones(anima, { agentId: args.agent_id }));
				},
			}),

			// --- Address ---
			create_address: tool({
				description: "Create a billing, shipping, or mailing address for an agent",
				args: {
					agent_id: tool.schema.string().describe("Agent to create address for"),
					type: tool.schema.enum(["BILLING", "SHIPPING", "MAILING", "REGISTERED"]).describe("Address type"),
					street1: tool.schema.string().describe("Street line 1"),
					street2: tool.schema.string().optional().describe("Street line 2"),
					city: tool.schema.string().describe("City"),
					state: tool.schema.string().describe("State/province"),
					postal_code: tool.schema.string().describe("ZIP/postal code"),
					country: tool.schema.string().describe("ISO 3166-1 alpha-2 (e.g. US)"),
					label: tool.schema.string().optional().describe("Optional label"),
				},
				async execute(args) {
					return json(
						await ops.createAddress(anima, {
							agentId: args.agent_id,
							type: args.type,
							street1: args.street1,
							street2: args.street2,
							city: args.city,
							state: args.state,
							postalCode: args.postal_code,
							country: args.country,
							label: args.label,
						}),
					);
				},
			}),

			list_addresses: tool({
				description: "List addresses for an agent",
				args: {
					agent_id: tool.schema.string().describe("Agent whose addresses to list"),
					type: tool.schema.enum(["BILLING", "SHIPPING", "MAILING", "REGISTERED"]).optional().describe("Filter by type"),
				},
				async execute(args) {
					return json(
						await ops.listAddresses(anima, { agentId: args.agent_id, type: args.type }),
					);
				},
			}),

			validate_address: tool({
				description: "Validate and standardize an address via USPS/provider",
				args: {
					agent_id: tool.schema.string().describe("Agent who owns the address"),
					address_id: tool.schema.string().describe("Address ID to validate"),
				},
				async execute(args) {
					return json(
						await ops.validateAddress(anima, {
							agentId: args.agent_id,
							addressId: args.address_id,
						}),
					);
				},
			}),
		},
	};
};

export default animaPlugin;
