# anima-labs-toolkit-core

Framework-agnostic Anima operations shared by the Anima toolkit packages.

Each function takes an `anima.Anima` client and returns plain JSON-able data:

```python
from anima_toolkit_core import get_client, list_messages

client = get_client()
list_messages(client, agent_id="agt_123", limit=10)
```

You normally do not install this directly — install
[`anima-labs-toolkit-langchain`](../langchain/) or
[`anima-labs-toolkit-openai`](../openai-agents/) instead. It exists so that an
SDK change is fixed in one place rather than once per framework integration.
