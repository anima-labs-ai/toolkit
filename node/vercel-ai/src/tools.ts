import { getClient } from "@anima-labs/toolkit-core";
import * as ops from "@anima-labs/toolkit-core";
import { tool } from "ai";
import { z } from "zod";

export interface AnimaToolsConfig {
	apiKey?: string;
}

const addressType = z.enum(["BILLING", "SHIPPING", "MAILING", "REGISTERED"]);

/**
 * The zod schemas below are the only thing this package owns. Everything the
 * tools actually do lives in @anima-labs/toolkit-core, shared with the other
 * toolkits.
 */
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
			execute: (args) => ops.sendEmail(client, args),
		}),

		list_messages: tool({
			description: "List messages in an agent's inbox",
			parameters: z.object({
				agentId: z.string().describe("The agent whose inbox to read"),
				limit: z.number().optional().default(20).describe("Max number of messages"),
			}),
			execute: (args) => ops.listMessages(client, args),
		}),

		get_message: tool({
			description: "Get a specific message by ID",
			parameters: z.object({
				messageId: z.string().describe("The message ID to retrieve"),
			}),
			execute: (args) => ops.getMessage(client, args),
		}),

		search_messages: tool({
			description: "Search messages in an agent's inbox",
			parameters: z.object({
				agentId: z.string().describe("The agent whose inbox to search"),
				query: z.string().describe("Search query string"),
				limit: z.number().optional().default(10).describe("Max number of results"),
			}),
			execute: (args) => ops.searchMessages(client, args),
		}),

		// --- Organizations / Agents ---

		list_organizations: tool({
			description:
				"List organizations you can create agents under. Call this first if " +
				"you need an orgId for create_agent.",
			parameters: z.object({
				limit: z.number().optional().default(20).describe("Max number of organizations"),
			}),
			execute: (args) => ops.listOrganizations(client, args),
		}),

		create_agent: tool({
			description: "Create a new Anima agent with an email inbox",
			parameters: z.object({
				orgId: z.string().describe("The organization to create the agent under"),
				name: z.string().describe("Display name for the agent"),
				slug: z.string().describe("URL-safe identifier, unique within the organization"),
			}),
			execute: (args) => ops.createAgent(client, args),
		}),

		list_agents: tool({
			description: "List existing Anima agents",
			parameters: z.object({
				limit: z.number().optional().default(20).describe("Max number of agents"),
			}),
			execute: (args) => ops.listAgents(client, args),
		}),

		// --- Vault / Credential Management ---

		provision_vault: tool({
			description: "Provision an encrypted credential vault for an agent",
			parameters: z.object({
				agentId: z.string().describe("The agent to provision a vault for"),
			}),
			execute: (args) => ops.provisionVault(client, args),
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
			execute: (args) => ops.storeCredential(client, args),
		}),

		get_credential: tool({
			description: "Retrieve a credential from the agent's vault",
			parameters: z.object({
				agentId: z.string().describe("The agent whose vault to read from"),
				credentialId: z.string().describe("The credential ID to retrieve"),
			}),
			execute: (args) => ops.getCredential(client, args),
		}),

		list_credentials: tool({
			description: "List all credentials in the agent's vault",
			parameters: z.object({
				agentId: z.string().describe("The agent whose vault to list"),
			}),
			execute: (args) => ops.listCredentials(client, args),
		}),

		generate_password: tool({
			description: "Generate a strong random password",
			parameters: z.object({
				length: z.number().optional().default(20).describe("Password length"),
			}),
			execute: (args) => ops.generatePassword(client, args),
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
			execute: (args) => ops.provisionPhone(client, args),
		}),

		send_sms: tool({
			description: "Send an SMS message from an agent's phone number",
			parameters: z.object({
				agentId: z.string().describe("The agent to send SMS from"),
				to: z.string().describe("Recipient phone number (E.164 format)"),
				body: z.string().describe("SMS message text"),
			}),
			execute: (args) => ops.sendSms(client, args),
		}),

		list_phones: tool({
			description: "List phone numbers provisioned for an agent",
			parameters: z.object({
				agentId: z.string().describe("The agent whose phone numbers to list"),
			}),
			execute: (args) => ops.listPhones(client, args),
		}),

		// --- Address Management ---

		create_address: tool({
			description: "Create a billing, shipping, or mailing address for an agent",
			parameters: z.object({
				agentId: z.string().describe("The agent to create the address for"),
				type: addressType.describe("Address type"),
				street1: z.string().describe("Street address line 1"),
				street2: z.string().optional().describe("Street address line 2"),
				city: z.string().describe("City"),
				state: z.string().describe("State/province"),
				postalCode: z.string().describe("Postal/ZIP code"),
				country: z.string().length(2).describe("ISO 3166-1 alpha-2 country code"),
				label: z.string().optional().describe("Optional label (e.g. 'Office')"),
			}),
			execute: (args) => ops.createAddress(client, args),
		}),

		list_addresses: tool({
			description: "List addresses for an agent",
			parameters: z.object({
				agentId: z.string().describe("The agent whose addresses to list"),
				type: addressType.optional().describe("Filter by type"),
			}),
			execute: (args) => ops.listAddresses(client, args),
		}),

		validate_address: tool({
			description: "Validate and standardize an agent's address via USPS/provider",
			parameters: z.object({
				agentId: z.string().describe("The agent who owns the address"),
				addressId: z.string().describe("The address ID to validate"),
			}),
			execute: (args) => ops.validateAddress(client, args),
		}),
	};
}
