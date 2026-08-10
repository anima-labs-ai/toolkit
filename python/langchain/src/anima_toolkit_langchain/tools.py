from __future__ import annotations

from functools import partial
from typing import Callable, Optional, Type

from anima_toolkit_core import get_client
from anima_toolkit_core import operations as ops
from langchain_core.tools import BaseTool, StructuredTool
from pydantic import BaseModel, Field

# ---------------------------------------------------------------------------
# LLM-facing argument schemas
#
# These are the only thing this package owns. Everything the tools actually do
# lives in anima_toolkit_core.operations, shared with the other toolkits.
# ---------------------------------------------------------------------------


class SendEmailInput(BaseModel):
    agent_id: str = Field(description="The agent whose inbox to send from")
    to: list[str] = Field(description="List of recipient email addresses")
    subject: str = Field(description="Email subject line")
    body: str = Field(description="Email body text")


class ListMessagesInput(BaseModel):
    agent_id: str = Field(description="The agent whose inbox to read")
    limit: int = Field(default=20, description="Max number of messages to return")


class GetMessageInput(BaseModel):
    message_id: str = Field(description="The message ID to retrieve")


class SearchMessagesInput(BaseModel):
    agent_id: str = Field(description="The agent whose inbox to search")
    query: str = Field(description="Search query string")
    limit: int = Field(default=10, description="Max number of results")


class ListOrganizationsInput(BaseModel):
    limit: int = Field(default=20, description="Max number of organizations to return")


class CreateAgentInput(BaseModel):
    org_id: str = Field(description="The organization to create the agent under")
    name: str = Field(description="Display name for the agent")
    slug: str = Field(
        description="URL-safe identifier, unique within the organization"
    )


class ListAgentsInput(BaseModel):
    limit: int = Field(default=20, description="Max number of agents to return")


class ProvisionVaultInput(BaseModel):
    agent_id: str = Field(description="The agent to provision a vault for")


class StoreCredentialInput(BaseModel):
    agent_id: str = Field(description="The agent whose vault to store in")
    name: str = Field(description="Name/label for the credential")
    type: str = Field(description="Credential type: login, secure_note, card, identity")
    username: Optional[str] = Field(default=None, description="Username (for login type)")
    password: Optional[str] = Field(default=None, description="Password (for login type)")
    uris: Optional[list[str]] = Field(default=None, description="Associated URIs")
    notes: Optional[str] = Field(default=None, description="Free-form notes")


class GetCredentialInput(BaseModel):
    credential_id: str = Field(description="The credential ID to retrieve")


class ListCredentialsInput(BaseModel):
    agent_id: str = Field(description="The agent whose vault to list")


class GeneratePasswordInput(BaseModel):
    length: int = Field(default=20, description="Password length")


class ProvisionPhoneInput(BaseModel):
    agent_id: str = Field(description="The agent to provision a phone for")
    area_code: Optional[str] = Field(
        default=None, description="Preferred area code, e.g. '415'"
    )
    country_code: Optional[str] = Field(
        default=None, description="ISO country code, e.g. 'US'"
    )


class SendSmsInput(BaseModel):
    agent_id: str = Field(description="The agent to send SMS from")
    to: str = Field(description="Recipient phone number (E.164 format)")
    body: str = Field(description="SMS message text")


class ListPhonesInput(BaseModel):
    agent_id: str = Field(description="The agent whose phone numbers to list")


class CreateAddressInput(BaseModel):
    agent_id: str = Field(description="The agent to create the address for")
    type: str = Field(description="Address type: BILLING, SHIPPING, MAILING, REGISTERED")
    street1: str = Field(description="Street address line 1")
    street2: Optional[str] = Field(default=None, description="Street address line 2")
    city: str = Field(description="City")
    state: str = Field(description="State/province")
    postal_code: str = Field(description="Postal/ZIP code")
    country: str = Field(description="ISO 3166-1 alpha-2 country code (e.g. US)")
    label: Optional[str] = Field(default=None, description="Optional label (e.g. 'Office')")


class ListAddressesInput(BaseModel):
    agent_id: str = Field(description="The agent whose addresses to list")
    type: Optional[str] = Field(default=None, description="Filter by type (BILLING, SHIPPING, etc.)")


class ValidateAddressInput(BaseModel):
    agent_id: str = Field(description="The agent who owns the address")
    address_id: str = Field(description="The address ID to validate")


# ---------------------------------------------------------------------------
# Tool Registry
# ---------------------------------------------------------------------------

#: (name, description, args schema, core operation).
TOOL_SPECS: list[tuple[str, str, Type[BaseModel], Callable]] = [
    # Email / Messaging
    (
        "send_email",
        "Send an email from an Anima agent inbox",
        SendEmailInput,
        ops.send_email,
    ),
    (
        "list_messages",
        "List messages in an agent's inbox",
        ListMessagesInput,
        ops.list_messages,
    ),
    (
        "get_message",
        "Get a specific message by ID",
        GetMessageInput,
        ops.get_message,
    ),
    (
        "search_messages",
        "Search messages in an agent's inbox",
        SearchMessagesInput,
        ops.search_messages,
    ),
    # Organization / Agent
    (
        "list_organizations",
        "List organizations you can create agents under. Call this first if "
        "you need an org_id for create_agent.",
        ListOrganizationsInput,
        ops.list_organizations,
    ),
    (
        "create_agent",
        "Create a new Anima agent with an email inbox",
        CreateAgentInput,
        ops.create_agent,
    ),
    (
        "list_agents",
        "List existing Anima agents",
        ListAgentsInput,
        ops.list_agents,
    ),
    # Vault
    (
        "provision_vault",
        "Provision an encrypted credential vault for an agent",
        ProvisionVaultInput,
        ops.provision_vault,
    ),
    (
        "store_credential",
        "Store an encrypted credential in the agent's vault",
        StoreCredentialInput,
        ops.store_credential,
    ),
    (
        "get_credential",
        "Retrieve a credential from an agent's vault",
        GetCredentialInput,
        ops.get_credential,
    ),
    (
        "list_credentials",
        "List all credentials in the agent's vault",
        ListCredentialsInput,
        ops.list_credentials,
    ),
    (
        "generate_password",
        "Generate a strong random password",
        GeneratePasswordInput,
        ops.generate_password,
    ),
    # Phone
    (
        "provision_phone",
        "Provision a phone number for an agent. You cannot request a specific "
        "number — the carrier allocates one matching the area/country code.",
        ProvisionPhoneInput,
        ops.provision_phone,
    ),
    (
        "send_sms",
        "Send an SMS message from an agent's phone number",
        SendSmsInput,
        ops.send_sms,
    ),
    (
        "list_phones",
        "List phone numbers provisioned for an agent",
        ListPhonesInput,
        ops.list_phones,
    ),
    # Address
    (
        "create_address",
        "Create a billing, shipping, or mailing address for an agent",
        CreateAddressInput,
        ops.create_address,
    ),
    (
        "list_addresses",
        "List addresses for an agent",
        ListAddressesInput,
        ops.list_addresses,
    ),
    (
        "validate_address",
        "Validate and standardize an agent's address via USPS/provider",
        ValidateAddressInput,
        ops.validate_address,
    ),
]


class AnimaToolkit:
    """LangChain toolkit providing the full Anima unified surface."""

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key

    def get_tools(self) -> list[BaseTool]:
        """Return all Anima tools as LangChain BaseTool instances."""
        client = get_client(self.api_key)
        return [
            StructuredTool.from_function(
                func=partial(operation, client),
                name=name,
                description=description,
                args_schema=schema,
            )
            for name, description, schema, operation in TOOL_SPECS
        ]


def get_anima_tools(api_key: Optional[str] = None) -> list[BaseTool]:
    """Return all Anima tools as LangChain Tool instances."""
    return AnimaToolkit(api_key).get_tools()
