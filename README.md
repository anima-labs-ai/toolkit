# Anima Toolkit

Framework integrations for [Anima](https://docs.useanima.sh) — the AI agent identity platform. Give your agents real-world identity: email, phone/SMS, credential vault, and addresses.

## Available Integrations

### Node.js / TypeScript

| Package | Framework | Install |
|---------|-----------|---------|
| [@anima-labs/toolkit-langchain](./node/langchain/) | LangChain.js | `npm install @anima-labs/toolkit-langchain` |
| [@anima-labs/toolkit-vercel-ai](./node/vercel-ai/) | Vercel AI SDK | not yet published |
| [@anima-labs/toolkit-codex](./codex/) | OpenAI Codex / Function Calling | not yet published |
| [@anima-labs/opencode-plugin](./opencode/) | OpenCode | not yet published |

The Vercel AI and OpenCode packages are thin framework adapters over
[@anima-labs/toolkit-core](./node/core/), which holds the shared SDK calls.
`codex` is standalone — it ships tool schemas only and makes no SDK calls.
`node/langchain` is separate again: a focused email-only surface with its own
SDK pin and toolchain, not part of the shared core or the workspace.

### Python

| Package | Framework | Install |
|---------|-----------|---------|
| [anima-labs-toolkit-openai](./python/openai-agents/) | OpenAI Agents SDK | not yet published |
| [anima-labs-toolkit-langchain](./python/langchain/) | LangChain | not yet published |

Both Python packages are thin framework adapters over
[anima-labs-toolkit-core](./python/core/), which holds the shared SDK calls.

### Agent Platforms

| Integration | Platform | Setup |
|------------|----------|-------|
| [SKILL.md](./openclaw/) | OpenClaw | Copy `SKILL.md` to skills directory |
| [Cowork](./cowork/) | Claude Cowork | MCP config (deferred — API not yet public) |

### Protocol

| Package | Protocol | Details |
|---------|----------|---------|
| [@anima-labs/mcp](https://github.com/anima-labs-ai/mcp) | Model Context Protocol | 50+ tools, stdio + HTTP transports |
| [SKILL.md](https://github.com/anima-labs-ai/skill) | Claude Code Skill | Native Claude Code integration |

## Quick Example

```typescript
// LangChain.js
import { createAgent } from "langchain";
import { createAnimaTools } from "@anima-labs/toolkit-langchain";

const agent = createAgent({
  model: "openai:gpt-5",
  tools: createAnimaTools(), // reads ANIMA_API_KEY / ANIMA_AGENT_ID
});

const result = await agent.invoke({
  messages: [{ role: "user", content: "Check my inbox and summarize new mail." }],
});
```

A runnable end-to-end example (real email send + read-back through the tool
interface) lives at [`node/langchain/examples/quickstart.ts`](./node/langchain/examples/quickstart.ts)
and runs in CI against a mock API on every release.

## Unified Tool Surface

The integrations converge on a shared tool surface across the Anima platform.
`@anima-labs/toolkit-langchain` currently ships the email tools (`get_agent`,
`send_email`, `list_emails`, `get_email`); the rest of the surface below is the
target for the remaining integrations:

### Agent Management
- `create_agent` — Create a new AI agent with email identity
- `list_agents` — List existing agents

### Email
- `send_email` — Send an email from an agent inbox
- `list_messages` — List messages in an inbox
- `search_messages` — Search messages across inboxes

### Credential Vault
- `provision_vault` — Set up encrypted storage
- `store_credential` — Save logins, API keys, secrets
- `get_credential` / `list_credentials` — Retrieve credentials
- `generate_password` — Create strong random passwords

### Phone / SMS
- `provision_phone` — Get a phone number for an agent
- `send_sms` — Send SMS messages
- `list_phones` — List provisioned numbers

### Addresses
- `create_address` — Create billing/shipping/mailing addresses
- `list_addresses` — List agent addresses
- `validate_address` — Validate via USPS/provider

## Documentation

Full API reference and guides at **[docs.useanima.sh](https://docs.useanima.sh)**.

## License

MIT

## Development

```bash
bun install                       # workspace install for all Node packages
bun run --filter '*' build        # build node/core, then the adapters
bun run typecheck                 # tsc across every Node package
node scripts/check_tool_parity.mjs

pip install ./python/core
python scripts/check_sdk_contract.py python/core/src/anima_toolkit_core/operations.py
```

`check_sdk_contract.py` resolves every SDK call site against the installed
`anima-labs` — arguments *and* the attributes read off return values. A
toolkit is only correct relative to one SDK version, and a passing build
proves neither half.
