from __future__ import annotations

from typing import Optional

from agents import function_tool
from anima_toolkit_core import get_client
from anima_toolkit_core import operations as ops


@function_tool
def send_email(
    agent_id: str,
    to: list[str],
    subject: str,
    body: str,
    api_key: Optional[str] = None,
) -> str:
    """Send an email from an Anima agent inbox.

    Args:
        agent_id: The agent whose inbox to send from.
        to: List of recipient email addresses.
        subject: Email subject line.
        body: Email body text.
    """
    return ops.send_email(
        get_client(api_key), agent_id=agent_id, to=to, subject=subject, body=body
    )


@function_tool
def list_messages(
    agent_id: str,
    limit: int = 20,
    api_key: Optional[str] = None,
) -> list[dict]:
    """List messages in an agent's inbox.

    Args:
        agent_id: The agent whose inbox to read.
        limit: Max number of messages to return.
    """
    return ops.list_messages(get_client(api_key), agent_id=agent_id, limit=limit)


@function_tool
def get_message(
    message_id: str,
    api_key: Optional[str] = None,
) -> dict:
    """Get a specific message by ID.

    Args:
        message_id: The message ID to retrieve.
    """
    return ops.get_message(get_client(api_key), message_id=message_id)


@function_tool
def search_messages(
    agent_id: str,
    query: str,
    limit: int = 10,
    api_key: Optional[str] = None,
) -> list[dict]:
    """Search messages in an agent's inbox.

    Args:
        agent_id: The agent whose inbox to search.
        query: Search query string.
        limit: Max number of results to return.
    """
    return ops.search_messages(
        get_client(api_key), agent_id=agent_id, query=query, limit=limit
    )


@function_tool
def list_organizations(
    limit: int = 20,
    api_key: Optional[str] = None,
) -> list[dict]:
    """List organizations you can create agents under.

    Call this first if you need an org_id for create_agent.

    Args:
        limit: Max number of organizations to return.
    """
    return ops.list_organizations(get_client(api_key), limit=limit)


@function_tool
def create_agent(
    org_id: str,
    name: str,
    slug: str,
    api_key: Optional[str] = None,
) -> dict:
    """Create a new Anima agent with an email inbox.

    Args:
        org_id: The organization to create the agent under.
        name: Display name for the agent.
        slug: URL-safe identifier, unique within the organization.
    """
    return ops.create_agent(get_client(api_key), org_id=org_id, name=name, slug=slug)


@function_tool
def list_agents(
    limit: int = 20,
    api_key: Optional[str] = None,
) -> list[dict]:
    """List existing Anima agents.

    Args:
        limit: Max number of agents to return.
    """
    return ops.list_agents(get_client(api_key), limit=limit)


# ---------------------------------------------------------------------------
# Vault / Credential Management
# ---------------------------------------------------------------------------


@function_tool
def provision_vault(agent_id: str, api_key: Optional[str] = None) -> str:
    """Provision an encrypted credential vault for an agent.

    Args:
        agent_id: The agent to provision a vault for.
    """
    return ops.provision_vault(get_client(api_key), agent_id=agent_id)


@function_tool
def store_credential(
    agent_id: str,
    name: str,
    type: str,
    username: Optional[str] = None,
    password: Optional[str] = None,
    uris: Optional[list[str]] = None,
    notes: Optional[str] = None,
    api_key: Optional[str] = None,
) -> dict:
    """Store an encrypted credential in the agent's vault.

    Args:
        agent_id: The agent whose vault to store in.
        name: Name/label for the credential.
        type: Credential type: login, secure_note, card, identity.
        username: Username (for login type).
        password: Password (for login type).
        uris: Associated URIs.
        notes: Free-form notes.
    """
    return ops.store_credential(
        get_client(api_key),
        agent_id=agent_id,
        name=name,
        type=type,
        username=username,
        password=password,
        uris=uris,
        notes=notes,
    )


@function_tool
def get_credential(
    credential_id: str,
    api_key: Optional[str] = None,
) -> dict:
    """Retrieve a credential from an agent's vault.

    Args:
        credential_id: The credential ID to retrieve.
    """
    return ops.get_credential(get_client(api_key), credential_id=credential_id)


@function_tool
def list_credentials(
    agent_id: str,
    api_key: Optional[str] = None,
) -> list[dict]:
    """List all credentials in the agent's vault.

    Args:
        agent_id: The agent whose vault to list.
    """
    return ops.list_credentials(get_client(api_key), agent_id=agent_id)


@function_tool
def generate_password(
    length: int = 20,
    api_key: Optional[str] = None,
) -> str:
    """Generate a strong random password.

    Args:
        length: Password length.
    """
    return ops.generate_password(get_client(api_key), length=length)


# ---------------------------------------------------------------------------
# Phone / SMS
# ---------------------------------------------------------------------------


@function_tool
def provision_phone(
    agent_id: str,
    area_code: Optional[str] = None,
    country_code: Optional[str] = None,
    api_key: Optional[str] = None,
) -> dict:
    """Provision a phone number for an agent.

    You cannot request a specific number — the carrier allocates one matching
    the area/country code.

    Args:
        agent_id: The agent to provision a phone for.
        area_code: Preferred area code, e.g. '415'.
        country_code: ISO country code, e.g. 'US'.
    """
    return ops.provision_phone(
        get_client(api_key),
        agent_id=agent_id,
        area_code=area_code,
        country_code=country_code,
    )


@function_tool
def send_sms(
    agent_id: str,
    to: str,
    body: str,
    api_key: Optional[str] = None,
) -> str:
    """Send an SMS message from an agent's phone number.

    Args:
        agent_id: The agent to send SMS from.
        to: Recipient phone number (E.164 format).
        body: SMS message text.
    """
    return ops.send_sms(get_client(api_key), agent_id=agent_id, to=to, body=body)


@function_tool
def list_phones(
    agent_id: str,
    api_key: Optional[str] = None,
) -> list[dict]:
    """List phone numbers provisioned for an agent.

    Args:
        agent_id: The agent whose phone numbers to list.
    """
    return ops.list_phones(get_client(api_key), agent_id=agent_id)


# ---------------------------------------------------------------------------
# Address Management
# ---------------------------------------------------------------------------


@function_tool
def create_address(
    agent_id: str,
    type: str,
    street1: str,
    city: str,
    state: str,
    postal_code: str,
    country: str,
    street2: Optional[str] = None,
    label: Optional[str] = None,
    api_key: Optional[str] = None,
) -> dict:
    """Create a billing, shipping, or mailing address for an agent.

    Args:
        agent_id: The agent to create the address for.
        type: Address type: BILLING, SHIPPING, MAILING, REGISTERED.
        street1: Street address line 1.
        city: City.
        state: State/province.
        postal_code: Postal/ZIP code.
        country: ISO 3166-1 alpha-2 country code (e.g. US).
        street2: Street address line 2.
        label: Optional label (e.g. 'Office').
    """
    return ops.create_address(
        get_client(api_key),
        agent_id=agent_id,
        type=type,
        street1=street1,
        city=city,
        state=state,
        postal_code=postal_code,
        country=country,
        street2=street2,
        label=label,
    )


@function_tool
def list_addresses(
    agent_id: str,
    type: Optional[str] = None,
    api_key: Optional[str] = None,
) -> list[dict]:
    """List addresses for an agent.

    Args:
        agent_id: The agent whose addresses to list.
        type: Optional filter by type (BILLING, SHIPPING, etc.).
    """
    return ops.list_addresses(get_client(api_key), agent_id=agent_id, type=type)


@function_tool
def validate_address(
    agent_id: str,
    address_id: str,
    api_key: Optional[str] = None,
) -> dict:
    """Validate and standardize an agent's address via USPS/provider.

    Args:
        agent_id: The agent who owns the address.
        address_id: The address ID to validate.
    """
    return ops.validate_address(
        get_client(api_key), agent_id=agent_id, address_id=address_id
    )


# ---------------------------------------------------------------------------
# Tool Registry
# ---------------------------------------------------------------------------

ALL_TOOLS = [
    # Email / Messaging
    send_email,
    list_messages,
    get_message,
    search_messages,
    # Organization / Agent
    list_organizations,
    create_agent,
    list_agents,
    # Vault
    provision_vault,
    store_credential,
    get_credential,
    list_credentials,
    generate_password,
    # Phone
    provision_phone,
    send_sms,
    list_phones,
    # Address
    create_address,
    list_addresses,
    validate_address,
]


class AnimaToolkit:
    """Toolkit providing the full Anima unified surface for OpenAI Agents SDK."""

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key

    def tools(self) -> list:
        return list(ALL_TOOLS)


def anima_tools() -> list:
    """Return all Anima tools for use with OpenAI Agents SDK."""
    return AnimaToolkit().tools()
