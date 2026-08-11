# @anima-labs/toolkit-langchain

[Anima](https://useanima.sh) tools for [LangChain.js](https://js.langchain.com) — give your LangChain agents a real email identity: send, receive, and read email from an agent-owned inbox.

## Install

```bash
npm install @anima-labs/toolkit-langchain @langchain/core
# plus `langchain` if you use createAgent as below
```

Requires LangChain.js 1.x (`@langchain/core >= 1.0`) and Node 20+.

## Setup

Get an API key and an agent at [console.useanima.sh](https://console.useanima.sh) (or via the [Anima CLI](https://docs.useanima.sh)).

```bash
export ANIMA_API_KEY=ak_...
export ANIMA_AGENT_ID=agent_...
```

## Use with a LangChain agent

```ts
import { createAgent } from "langchain";
import { createAnimaTools } from "@anima-labs/toolkit-langchain";

const agent = createAgent({
  model: "openai:gpt-5",
  tools: createAnimaTools(), // reads ANIMA_API_KEY / ANIMA_AGENT_ID
});

const result = await agent.invoke({
  messages: [
    {
      role: "user",
      content: "Check my inbox for new mail and summarize anything important.",
    },
  ],
});
```

Or configure explicitly:

```ts
const tools = createAnimaTools({ apiKey: "ak_...", agentId: "agent_..." });
```

## Tools

| Tool | What it does |
| --- | --- |
| `get_agent` | The agent's identity: name, status, and its email addresses |
| `send_email` | Send an email from the agent's inbox (`to`/`cc`/`bcc`, subject, body) |
| `list_emails` | List received/sent email, newest first, with `direction`/`since`/`limit` filters |
| `get_email` | Read one full email (body + attachment metadata) by message id |

All tools are backed by live Anima API routes and throw on API errors so your agent executor can react.

## Runnable example

[`examples/quickstart.ts`](https://github.com/anima-labs-ai/toolkit/blob/main/node/langchain/examples/quickstart.ts) sends a real email to an address you choose (`ANIMA_TO`) and reads it back from the agent's outbox — using only the tool interface (no model key needed). Anima blocks sending to the agent's own addresses server-side (anti-loop guard), so point it at your personal inbox and watch the email arrive. It runs in this repo's CI against a mock API on every release.

## Docs

Quickstart and full reference: [docs.useanima.sh](https://docs.useanima.sh)
