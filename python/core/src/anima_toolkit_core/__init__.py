"""Framework-agnostic Anima toolkit operations."""

from __future__ import annotations

import os
from typing import Optional

from anima import Anima

from .operations import (
    create_address,
    create_agent,
    generate_password,
    get_credential,
    get_message,
    list_addresses,
    list_agents,
    list_credentials,
    list_messages,
    list_organizations,
    list_phones,
    provision_phone,
    provision_vault,
    search_messages,
    send_email,
    send_sms,
    store_credential,
    validate_address,
)


def get_client(api_key: Optional[str] = None) -> Anima:
    return Anima(api_key=api_key or os.environ.get("ANIMA_API_KEY"))


__all__ = [
    "get_client",
    "create_address",
    "create_agent",
    "generate_password",
    "get_credential",
    "get_message",
    "list_addresses",
    "list_agents",
    "list_credentials",
    "list_messages",
    "list_organizations",
    "list_phones",
    "provision_phone",
    "provision_vault",
    "search_messages",
    "send_email",
    "send_sms",
    "store_credential",
    "validate_address",
]
