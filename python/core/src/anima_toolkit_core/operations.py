"""Framework-agnostic Anima operations.

Each function takes an :class:`anima.Anima` client and returns plain JSON-able
data. The framework packages (LangChain, OpenAI Agents) wrap these with their
own tool schemas and own nothing but that schema — so an SDK change is fixed
here once instead of in every toolkit.
"""

from __future__ import annotations

from typing import Any, Optional

from anima import Anima

SNIPPET_LENGTH = 200


def _snippet(body: Optional[str]) -> str:
    """Build a preview line.

    The SDK's ``MessageOutput`` has no ``snippet`` field, so it is derived from
    the body rather than advertised and then missing.
    """
    text = " ".join((body or "").split())
    return text[:SNIPPET_LENGTH]


def _message_summary(m: Any) -> dict:
    return {
        "id": m.id,
        "from": m.from_address,
        "subject": m.subject,
        "snippet": _snippet(m.body),
        "date": m.created_at,
    }


def _phone_summary(p: Any) -> dict:
    return {
        "id": p.id,
        "phone_number": p.phone_number,
        "ten_dlc_status": p.ten_dlc_status,
        "is_primary": p.is_primary,
    }


def _address_summary(a: Any) -> dict:
    return {
        "id": a.id,
        "type": a.type,
        "street1": a.street1,
        "city": a.city,
        "state": a.state,
        "country": a.country,
        "validated": a.validated,
    }


def _credential_summary(c: Any) -> dict:
    return {"id": c.id, "name": c.name, "type": c.type}


# ---------------------------------------------------------------------------
# Email / Messaging
# ---------------------------------------------------------------------------


def send_email(
    client: Anima, *, agent_id: str, to: list[str], subject: str, body: str
) -> str:
    result = client.messages.send_email(
        agent_id=agent_id, to=to, subject=subject, body=body
    )
    return f"Email sent. Message ID: {result.id}"


def list_messages(client: Anima, *, agent_id: str, limit: int = 20) -> list[dict]:
    # ``.items`` is the first page. Iterating the returned SyncPageIterator
    # directly would auto-paginate and quietly ignore ``limit``.
    page = client.messages.list(agent_id=agent_id, limit=limit)
    return [_message_summary(m) for m in page.items]


def get_message(client: Anima, *, message_id: str) -> dict:
    m = client.messages.get(message_id=message_id)
    return {
        "id": m.id,
        "from": m.from_address,
        "to": m.to_address,
        "subject": m.subject,
        "body": m.body,
        "date": m.created_at,
    }


def search_messages(
    client: Anima, *, agent_id: str, query: str, limit: int = 10
) -> list[dict]:
    page = client.messages.search(agent_id=agent_id, query=query, limit=limit)
    return [_message_summary(m) for m in page.items]


# ---------------------------------------------------------------------------
# Organizations
# ---------------------------------------------------------------------------


def _organization_summary(o: Any) -> dict:
    # Deliberately omits master_key. OrganizationOutput carries the org's
    # master credential, and these summaries are returned to a model.
    return {"id": o.id, "name": o.name, "slug": o.slug, "tier": o.tier}


def list_organizations(client: Anima, *, limit: int = 20) -> list[dict]:
    page = client.organizations.list(limit=limit)
    return [_organization_summary(o) for o in page.items]


# ---------------------------------------------------------------------------
# Agents
# ---------------------------------------------------------------------------


def create_agent(client: Anima, *, org_id: str, name: str, slug: str) -> dict:
    agent = client.agents.create(org_id=org_id, name=name, slug=slug)
    return _agent_summary(agent)


def list_agents(client: Anima, *, limit: int = 20) -> list[dict]:
    page = client.agents.list(limit=limit)
    return [_agent_summary(a) for a in page.items]


def _agent_summary(a: Any) -> dict:
    return {
        "id": a.id,
        "name": a.name,
        "slug": a.slug,
        "status": a.status,
        "emails": [e.email for e in a.email_identities],
    }


# ---------------------------------------------------------------------------
# Vault / Credential Management
# ---------------------------------------------------------------------------


def provision_vault(client: Anima, *, agent_id: str) -> str:
    client.vault.provision(agent_id=agent_id)
    return f"Vault provisioned for agent {agent_id}"


def store_credential(
    client: Anima,
    *,
    agent_id: str,
    name: str,
    type: str,
    username: Optional[str] = None,
    password: Optional[str] = None,
    uris: Optional[list[str]] = None,
    notes: Optional[str] = None,
) -> dict:
    # The SDK groups login fields into a single ``login`` object rather than
    # accepting username/password/uris as top-level keywords.
    login: dict[str, Any] = {}
    if username is not None:
        login["username"] = username
    if password is not None:
        login["password"] = password
    if uris is not None:
        login["uris"] = uris

    kwargs: dict[str, Any] = {}
    if login:
        kwargs["login"] = login
    if notes is not None:
        kwargs["notes"] = notes

    cred = client.vault.create_credential(
        agent_id=agent_id, name=name, type=type, **kwargs
    )
    return _credential_summary(cred)


def get_credential(client: Anima, *, credential_id: str) -> dict:
    cred = client.vault.get_credential(credential_id)
    return {
        **_credential_summary(cred),
        "username": cred.login.username if cred.login else None,
    }


def list_credentials(client: Anima, *, agent_id: str) -> list[dict]:
    creds = client.vault.list_credentials(agent_id=agent_id)
    return [_credential_summary(c) for c in creds]


def generate_password(client: Anima, *, length: int = 20) -> str:
    return client.vault.generate_password(length=length)


# ---------------------------------------------------------------------------
# Phone / SMS
# ---------------------------------------------------------------------------


def provision_phone(
    client: Anima,
    *,
    agent_id: str,
    area_code: Optional[str] = None,
    country_code: Optional[str] = None,
) -> dict:
    phone = client.phones.provision(
        agent_id=agent_id, area_code=area_code, country_code=country_code
    )
    return _phone_summary(phone)


def send_sms(client: Anima, *, agent_id: str, to: str, body: str) -> str:
    msg = client.messages.send_sms(agent_id=agent_id, to=to, body=body)
    return f"SMS sent. Message ID: {msg.id}"


def list_phones(client: Anima, *, agent_id: str) -> list[dict]:
    return [_phone_summary(p) for p in client.phones.list(agent_id=agent_id)]


# ---------------------------------------------------------------------------
# Address Management
# ---------------------------------------------------------------------------


def create_address(
    client: Anima,
    *,
    agent_id: str,
    type: str,
    street1: str,
    city: str,
    state: str,
    postal_code: str,
    country: str,
    street2: Optional[str] = None,
    label: Optional[str] = None,
) -> dict:
    kwargs: dict[str, Any] = {}
    if street2 is not None:
        kwargs["street2"] = street2
    if label is not None:
        kwargs["label"] = label
    addr = client.addresses.create(
        agent_id=agent_id,
        type=type,
        street1=street1,
        city=city,
        state=state,
        postal_code=postal_code,
        country=country,
        **kwargs,
    )
    return _address_summary(addr)


def list_addresses(
    client: Anima, *, agent_id: str, type: Optional[str] = None
) -> list[dict]:
    addrs = client.addresses.list(agent_id=agent_id, type=type)
    return [_address_summary(a) for a in addrs]


def validate_address(client: Anima, *, agent_id: str, address_id: str) -> dict:
    result = client.addresses.validate(address_id, agent_id=agent_id)
    return {
        "valid": result.valid,
        "errors": result.errors,
        "normalized_address": (
            _address_summary(result.normalized_address)
            if result.normalized_address
            else None
        ),
    }
