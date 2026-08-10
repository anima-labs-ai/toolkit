import { Anima } from "@anima-labs/sdk";
import { tool } from "ai";
import { z } from "zod";

function getClient(apiKey?: string): Anima {
	return new Anima({ apiKey: apiKey ?? process.env.ANIMA_API_KEY });
}

const SNIPPET_LENGTH = 200;

/**
 * MessageOutput has no `snippet` field, so derive one from the body rather
 * than advertising a property the SDK never returns.
 */
function snippet(body: string | null | undefined): string {
	return (body ?? "").split(/\s+/).join(" ").trim().slice(0, SNIPPET_LENGTH);
}

export interface AnimaToolsConfig {
	apiKey?: string;
}

export function animaTools(config: AnimaToolsConfig = {}) {
	const client = getClient(config.apiKey);

	return {
		send_email: tool({
			description: "Send an email from an Anima agent inbox",
			parameters: z.object({
				agentId: z.string().describe("The agent whose inbox to send from"),
				to: z.array(z.string()).describe("List of recipient email addresses"),
				subject: z.string().describe("Email subject line"),
				body: z.string().describe("Email body text"),
			}),
			execute: async ({ agentId, to, subject, body }) => {
				const result = await client.messages.sendEmail({
					agentId,
					to,
					subject,
					body,
				});
				return { messageId: result.id, status: "sent" };
			},
		}),

		list_messages: tool({
			description: "List messages in an agent's inbox",
			parameters: z.object({
				agentId: z.string().describe("The agent whose inbox to read"),
				limit: z.number().optional().default(20).describe("Max number of messages"),
			}),
			execute: async ({ agentId, limit }) => {
				// Awaiting the PageIterator yields the first page. Async-iterating it
				// would walk every page and quietly ignore `limit`.
				const page = await client.messages.list({ agentId, limit });
				return page.items.map((m) => ({
					id: m.id,
					from: m.fromAddress,
					subject: m.subject,
					snippet: snippet(m.body),
					date: m.createdAt,
				}));
			},
		}),

		get_message: tool({
			description: "Get a specific message by ID",
			parameters: z.object({
				messageId: z.string().describe("The message ID to retrieve"),
			}),
			execute: async ({ messageId }) => {
				const m = await client.messages.get(messageId);
				return {
					id: m.id,
					from: m.fromAddress,
					to: m.toAddress,
					subject: m.subject,
					body: m.body,
					date: m.createdAt,
				};
			},
		}),

		search_messages: tool({
			description: "Search messages in an agent's inbox",
			parameters: z.object({
				agentId: z.string().describe("The agent whose inbox to search"),
				query: z.string().describe("Search query string"),
				limit: z.number().optional().default(10).describe("Max number of results"),
			}),
			execute: async ({ agentId, query, limit }) => {
				const results = await client.messages.search(query, {
					filters: { agentId },
					pagination: { limit },
				});
				return results.items.map((m) => ({
					id: m.id,
					from: m.fromAddress,
					subject: m.subject,
					snippet: snippet(m.body),
				}));
			},
		}),

		create_agent: tool({
			description: "Create a new Anima agent with an email inbox",
			parameters: z.object({
				orgId: z.string().describe("The organization to create the agent under"),
				name: z.string().describe("Display name for the agent"),
				slug: z.string().describe("URL-safe identifier, unique within the organization"),
			}),
			execute: async ({ orgId, name, slug }) => {
				const agent = await client.agents.create({ orgId, name, slug });
				return {
					id: agent.id,
					name: agent.name,
					slug: agent.slug,
					status: agent.status,
					emails: agent.emailIdentities.map((e) => e.email),
				};
			},
		}),

		list_agents: tool({
			description: "List existing Anima agents",
			parameters: z.object({
				limit: z.number().optional().default(20).describe("Max number of agents"),
			}),
			execute: async ({ limit }) => {
				const page = await client.agents.list({ limit });
				return page.items.map((a) => ({
					id: a.id,
					name: a.name,
					slug: a.slug,
					status: a.status,
					emails: a.emailIdentities.map((e) => e.email),
				}));
			},
		}),

		// --- Vault / Credential Management ---

		provision_vault: tool({
			description: "Provision an encrypted credential vault for an agent",
			parameters: z.object({
				agentId: z.string().describe("The agent to provision a vault for"),
			}),
			execute: async ({ agentId }) => {
				await client.vault.provision({ agentId });
				return { agentId, status: "provisioned" };
			},
		}),

		store_credential: tool({
			description: "Store an encrypted credential in the agent's vault",
			parameters: z.object({
				agentId: z.string().describe("The agent whose vault to store in"),
				name: z.string().describe("Name/label for the credential"),
				type: z.enum(["login", "secure_note", "card", "identity"]).describe("Credential type"),
				username: z.string().optional().describe("Username (for login type)"),
				password: z.string().optional().describe("Password (for login type)"),
				uris: z.array(z.string()).optional().describe("Associated URIs"),
				notes: z.string().optional().describe("Free-form notes"),
			}),
			execute: async ({ agentId, name, type, username, password, uris, notes }) => {
				// The SDK groups login fields under `login` rather than accepting
				// username/password/uris at the top level.
				const cred = await client.vault.createCredential({
					agentId,
					name,
					type,
					login: { username, password, uris: uris?.map((uri) => ({ uri })) },
					notes,
				});
				return { id: cred.id, name: cred.name, type: cred.type };
			},
		}),

		get_credential: tool({
			description: "Retrieve a credential from the agent's vault",
			parameters: z.object({
				agentId: z.string().describe("The agent whose vault to read from"),
				credentialId: z.string().describe("The credential ID to retrieve"),
			}),
			execute: async ({ agentId, credentialId }) => {
				const cred = await client.vault.getCredential(credentialId, agentId);
				return {
					id: cred.id,
					name: cred.name,
					type: cred.type,
					username: cred.login?.username ?? null,
				};
			},
		}),

		list_credentials: tool({
			description: "List all credentials in the agent's vault",
			parameters: z.object({
				agentId: z.string().describe("The agent whose vault to list"),
			}),
			execute: async ({ agentId }) => {
				const { items } = await client.vault.listCredentials({ agentId });
				return items.map((c) => ({ id: c.id, name: c.name, type: c.type }));
			},
		}),

		generate_password: tool({
			description: "Generate a strong random password",
			parameters: z.object({
				length: z.number().optional().default(20).describe("Password length"),
			}),
			execute: async ({ length }) => {
				const result = await client.vault.generatePassword({ length });
				return { password: result.password };
			},
		}),

		// --- Phone / SMS ---

		provision_phone: tool({
			description:
				"Provision a phone number for an agent. You cannot request a specific " +
				"number — the carrier allocates one matching the area/country code.",
			parameters: z.object({
				agentId: z.string().describe("The agent to provision a phone for"),
				areaCode: z.string().optional().describe("Preferred area code, e.g. '415'"),
				countryCode: z.string().optional().describe("ISO country code, e.g. 'US'"),
			}),
			execute: async ({ agentId, areaCode, countryCode }) => {
				const phone = await client.phones.provision({ agentId, areaCode, countryCode });
				return {
					id: phone.id,
					phoneNumber: phone.phoneNumber,
					tenDlcStatus: phone.tenDlcStatus,
					isPrimary: phone.isPrimary,
				};
			},
		}),

		send_sms: tool({
			description: "Send an SMS message from an agent's phone number",
			parameters: z.object({
				agentId: z.string().describe("The agent to send SMS from"),
				to: z.string().describe("Recipient phone number (E.164 format)"),
				body: z.string().describe("SMS message text"),
			}),
			execute: async ({ agentId, to, body }) => {
				const msg = await client.messages.sendSms({ agentId, to, body });
				return { messageId: msg.id, status: "sent" };
			},
		}),

		list_phones: tool({
			description: "List phone numbers provisioned for an agent",
			parameters: z.object({
				agentId: z.string().describe("The agent whose phone numbers to list"),
			}),
			execute: async ({ agentId }) => {
				const { items } = await client.phones.list({ agentId });
				return items.map((p) => ({
					id: p.id,
					phoneNumber: p.phoneNumber,
					tenDlcStatus: p.tenDlcStatus,
					isPrimary: p.isPrimary,
				}));
			},
		}),

		// --- Address Management ---

		create_address: tool({
			description: "Create a billing, shipping, or mailing address for an agent",
			parameters: z.object({
				agentId: z.string().describe("The agent to create the address for"),
				type: z.enum(["BILLING", "SHIPPING", "MAILING", "REGISTERED"]).describe("Address type"),
				street1: z.string().describe("Street address line 1"),
				street2: z.string().optional().describe("Street address line 2"),
				city: z.string().describe("City"),
				state: z.string().describe("State/province"),
				postalCode: z.string().describe("Postal/ZIP code"),
				country: z.string().length(2).describe("ISO 3166-1 alpha-2 country code"),
				label: z.string().optional().describe("Optional label (e.g. 'Office')"),
			}),
			execute: async ({ agentId, type, street1, city, state, postalCode, country, ...rest }) => {
				const addr = await client.addresses.create({
					agentId, type, street1, city, state, postalCode, country, ...rest,
				});
				return {
					id: addr.id, type: addr.type, street1: addr.street1,
					city: addr.city, state: addr.state, country: addr.country,
					validated: addr.validated,
				};
			},
		}),

		list_addresses: tool({
			description: "List addresses for an agent",
			parameters: z.object({
				agentId: z.string().describe("The agent whose addresses to list"),
				type: z.enum(["BILLING", "SHIPPING", "MAILING", "REGISTERED"]).optional().describe("Filter by type"),
			}),
			execute: async ({ agentId, type }) => {
				const { items } = await client.addresses.list({ agentId, type });
				return items.map((a) => ({
					id: a.id, type: a.type, street1: a.street1,
					city: a.city, state: a.state, country: a.country,
					validated: a.validated,
				}));
			},
		}),

		validate_address: tool({
			description: "Validate and standardize an agent's address via USPS/provider",
			parameters: z.object({
				agentId: z.string().describe("The agent who owns the address"),
				addressId: z.string().describe("The address ID to validate"),
			}),
			execute: async ({ agentId, addressId }) => {
				const result = await client.addresses.validate(addressId, agentId);
				return {
					valid: result.valid,
					errors: result.errors,
					normalizedAddress: result.normalizedAddress,
				};
			},
		}),
	};
}
