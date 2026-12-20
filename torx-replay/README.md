# TORX Replay

Replay synthetic agent permissions, compare policy outcomes and inspect a paired HyperNEAT benchmark. Read-only. No live execution.

Published by Igor Holt. The three read-only methods are torx_replay, torx_compare and torx_benchmark. Use the [contract](https://torx-replay.igorholt.chatgpt.site/guide) and [paired CPU evidence](https://torx-replay.igorholt.chatgpt.site/experiment.json). Compare two cases by changing one input. Never use an output as a permission grant.

This plugin uses the public Streamable HTTP endpoint https://torx-replay.igorholt.chatgpt.site/api/mcp. Only synthetic controls go to that server. No credential, shell hook, dependency install, analytics or payment is required. A host may charge for its own inference. The optional local server in the source release runs offline.

[OpenAI](https://torx-replay.igorholt.chatgpt.site/clients/openai) · [GitHub Copilot](https://torx-replay.igorholt.chatgpt.site/clients/copilot) · [Claude](https://torx-replay.igorholt.chatgpt.site/clients/claude) · [Gemini CLI](https://torx-replay.igorholt.chatgpt.site/clients/gemini) · [Grok](https://torx-replay.igorholt.chatgpt.site/clients/grok) · [Cursor](https://torx-replay.igorholt.chatgpt.site/clients/cursor)

[Support](https://torx-replay.igorholt.chatgpt.site/support) · [Tool scope](https://torx-replay.igorholt.chatgpt.site/guide)

## Local verification

Run from the source subdirectory with Node.js 22.12 or later. No npm dependencies.

```sh
node --test tests/*.test.mjs
node stdio.mjs
```

The second command serves MCP over standard input and output. Reproduce the CPU benchmark with Python 3.12 and NumPy 2.3.5 using `python3 hyperneat.py rerun`. The topology fingerprint covers the array shape and little-endian float64 values. No production authorization, attestation or hardware qualification.
