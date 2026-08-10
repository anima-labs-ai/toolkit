/**
 * Framework-agnostic Anima operations.
 *
 * Each function takes an `Anima` client and returns plain JSON-able data. The
 * framework packages (Vercel AI, OpenCode) wrap these with their own tool
 * schemas and own nothing but that schema — so an SDK change is fixed here
 * once instead of in every toolkit.
 *
 * These summaries are also the trust boundary: they are what a model gets to
 * see. Returning raw SDK objects would leak fields like
 * `OrganizationOutput.masterKey`.
 */

import type { Anima } from "@anima-labs/sdk";

const SNIPPET_LENGTH = 200;

/** MessageOutput has no `snippet` field, so derive one from the body. */
function snippet(body: string | null | undefined): string {
	return (body ?? "").split(/\s+/).join(" ").trim().slice(0, SNIPPET_LENGTH);
}

type MessageLike = Awaited<ReturnType<Anima["messages"]["get"]>>;
type AgentLike = Awaited<ReturnType<Anima["agents"]["get"]>>;
type OrganizationLike = Awaited<ReturnType<Anima["organizations"]["get"]>>;
type AddressLike = Awaited<ReturnType<Anima["addresses"]["get"]>>;
type CredentialLike = Awaited<ReturnType<Anima["vault"]["getCredential"]>>;
type PhoneLike = Awaited<ReturnType<Anima["phones"]["provision"]>>;

function messageSummary(m: MessageLike) {
	return {
		id: m.id,
		from: m.fromAddress,
		subject: m.subject,
		snippet: snippet(m.body),
		date: m.createdAt,
	};
}

function agentSummary(a: AgentLike) {
	return {
		id: a.id,
		name: a.name,
		slug: a.slug,
		status: a.status,
		emails: a.emailIdentities.map((e) => e.email),
	};
}

function organizationSummary(o: OrganizationLike) {
	// Deliberately omits masterKey — this is returned to a model.
	return { id: o.id, name: o.name, slug: o.slug, tier: o.tier };
}

function addressSummary(a: AddressLike) {
	return {
		id: a.id,
		type: a.type,
		street1: a.street1,
		city: a.city,
		state: a.state,
		country: a.country,
		validated: a.validated,
	};
}

function credentialSummary(c: CredentialLike) {
	return { id: c.id, name: c.name, type: c.type };
}

function phoneSummary(p: PhoneLike | { id: string; phoneNumber: string; tenDlcStatus: string; isPrimary: boolean }) {
	return {
		id: p.id,
		phoneNumber: p.phoneNumber,
		tenDlcStatus: p.tenDlcStatus,
		isPrimary: p.isPrimary,
	};
}

// --- Email / Messaging ---

export async function sendEmail(
	client: Anima,
	input: { agentId: string; to: string[]; subject: string; body: string },
) {
	const result = await client.messages.sendEmail(input);
	return { messageId: result.id, status: "sent" as const };
}

export async function listMessages(
	client: Anima,
	input: { agentId: string; limit?: number },
) {
	// Awaiting the PageIterator yields the first page. Async-iterating it would
	// walk every page and quietly ignore `limit`.
	const page = await client.messages.list(input);
	return page.items.map(messageSummary);
}

export async function getMessage(client: Anima, input: { messageId: string }) {
	const m = await client.messages.get(input.messageId);
	return {
		id: m.id,
		from: m.fromAddress,
		to: m.toAddress,
		subject: m.subject,
		body: m.body,
		date: m.createdAt,
	};
}

export async function searchMessages(
	client: Anima,
	input: { agentId: string; query: string; limit?: number },
) {
	const results = await client.messages.search(input.query, {
		filters: { agentId: input.agentId },
		pagination: { limit: input.limit },
	});
	return results.items.map(messageSummary);
}

// --- Organizations / Agents ---

export async function listOrganizations(client: Anima, input: { limit?: number } = {}) {
	const page = await client.organizations.list({ limit: input.limit });
	return page.items.map(organizationSummary);
}

export async function createAgent(
	client: Anima,
	input: { orgId: string; name: string; slug: string },
) {
	return agentSummary(await client.agents.create(input));
}

export async function listAgents(client: Anima, input: { limit?: number } = {}) {
	const page = await client.agents.list({ limit: input.limit });
	return page.items.map(agentSummary);
}

// --- Vault ---

export async function provisionVault(client: Anima, input: { agentId: string }) {
	await client.vault.provision(input);
	return { agentId: input.agentId, status: "provisioned" as const };
}

export async function storeCredential(
	client: Anima,
	input: {
		agentId: string;
		name: string;
		type: "login" | "secure_note" | "card" | "identity";
		username?: string;
		password?: string;
		uris?: string[];
		notes?: string;
	},
) {
	// The SDK groups login fields under `login` rather than accepting
	// username/password/uris at the top level.
	const cred = await client.vault.createCredential({
		agentId: input.agentId,
		name: input.name,
		type: input.type,
		login: {
			username: input.username,
			password: input.password,
			uris: input.uris?.map((uri) => ({ uri })),
		},
		notes: input.notes,
	});
	return credentialSummary(cred);
}

export async function getCredential(
	client: Anima,
	input: { credentialId: string; agentId?: string },
) {
	const cred = await client.vault.getCredential(input.credentialId, input.agentId);
	return { ...credentialSummary(cred), username: cred.login?.username ?? null };
}

export async function listCredentials(client: Anima, input: { agentId: string }) {
	const { items } = await client.vault.listCredentials(input);
	return items.map(credentialSummary);
}

export async function generatePassword(client: Anima, input: { length?: number } = {}) {
	const result = await client.vault.generatePassword({ length: input.length });
	return { password: result.password };
}

// --- Phone / SMS ---

export async function provisionPhone(
	client: Anima,
	input: { agentId: string; areaCode?: string; countryCode?: string },
) {
	return phoneSummary(await client.phones.provision(input));
}

export async function sendSms(
	client: Anima,
	input: { agentId: string; to: string; body: string },
) {
	const msg = await client.messages.sendSms(input);
	return { messageId: msg.id, status: "sent" as const };
}

export async function listPhones(client: Anima, input: { agentId: string }) {
	const { items } = await client.phones.list(input);
	return items.map(phoneSummary);
}

// --- Addresses ---

export async function createAddress(
	client: Anima,
	input: {
		agentId: string;
		type: "BILLING" | "SHIPPING" | "MAILING" | "REGISTERED";
		street1: string;
		street2?: string;
		city: string;
		state: string;
		postalCode: string;
		country: string;
		label?: string;
	},
) {
	return addressSummary(await client.addresses.create(input));
}

export async function listAddresses(
	client: Anima,
	input: { agentId: string; type?: "BILLING" | "SHIPPING" | "MAILING" | "REGISTERED" },
) {
	const { items } = await client.addresses.list(input);
	return items.map(addressSummary);
}

export async function validateAddress(
	client: Anima,
	input: { agentId: string; addressId: string },
) {
	const result = await client.addresses.validate(input.addressId, input.agentId);
	return {
		valid: result.valid,
		errors: result.errors,
		normalizedAddress: result.normalizedAddress
			? addressSummary(result.normalizedAddress)
			: null,
	};
}
