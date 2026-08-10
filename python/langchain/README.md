# anima-labs-toolkit-langchain

Anima tools for [LangChain](https://python.langchain.com/). Provides LangChain `BaseTool` implementations that wrap the Anima SDK for email and agents.

## Installation

```bash
pip install anima-labs-toolkit-langchain
```

## Quick Start

```python
import os
from langchain_openai import ChatOpenAI
from langchain.agents import AgentExecutor, create_openai_tools_agent
from langchain_core.prompts import ChatPromptTemplate
from anima_toolkit_langchain import get_anima_tools

os.environ["ANIMA_API_KEY"] = "sk-..."

tools = get_anima_tools()
llm = ChatOpenAI(model="gpt-4o")

prompt = ChatPromptTemplate.from_messages([
    ("system", "You help users manage their email."),
    ("human", "{input}"),
    ("placeholder", "{agent_scratchpad}"),
])

agent = create_openai_tools_agent(llm, tools, prompt)
executor = AgentExecutor(agent=agent, tools=tools)

result = executor.invoke({"input": "List agents"})
print(result["output"])
```

## Available Tools

| Tool | Description |
|------|-------------|
| `send_email` | Send an email from an agent inbox |
| `list_messages` | List messages in an inbox |
| `get_message` | Get a specific message by ID |
| `search_messages` | Search messages in an inbox |
| `list_organizations` | List organizations you can create agents under |
| `create_agent` | Create a new agent with an email inbox |
| `list_agents` | List existing agents |
| `provision_vault` | Provision an encrypted credential vault |
| `store_credential` | Store an encrypted credential |
| `get_credential` | Retrieve a credential |
| `list_credentials` | List credentials in a vault |
| `generate_password` | Generate a strong random password |
| `provision_phone` | Provision a phone number |
| `send_sms` | Send an SMS from an agent's number |
| `list_phones` | List an agent's phone numbers |
| `create_address` | Create a billing/shipping/mailing address |
| `list_addresses` | List an agent's addresses |
| `validate_address` | Validate and standardize an address |

## Configuration

Set your API key via environment variable:

```bash
export ANIMA_API_KEY=sk-...
```

## Documentation

See [docs.useanima.sh](https://docs.useanima.sh) for the full API reference.
