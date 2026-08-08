# Postman MCP

Revenue-generating MCP server for Postman API operations. Agent-native API QA: list
workspaces and collections, fetch collection definitions, manage environments, and
trigger collection runs from any MCP client.

## Setup

```bash
pip install -e postman-mcp
export POSTMAN_API_KEY=<your postman api key>   # or POSTMAN_KEY_FILE=/path/to/keystore
postman-mcp
```

## Tools

| Tool | Description |
|------|-------------|
| `postman_health` | Validate the Postman API key / account status |
| `postman_list_workspaces` | List Postman workspaces |
| `postman_list_collections` | List collections (optionally per workspace) |
| `postman_get_collection` | Fetch full collection by UID |
| `postman_list_environments` | List environments |
| `postman_get_environment` | Fetch environment variables by UID |
| `postman_run_collection` | Trigger a collection run and return results |

## Revenue Tier

Part of the Genesis Conductor monetized MCP suite. Per-call billing and subscription
tiers are described in the suite `manifest.json`; agent callers are billed in USDC
via the x402 payment protocol when routed through the paid gateway.

## Client Config

```json
{
  "mcpServers": {
    "postman": {
      "command": "python3",
      "args": ["/path/to/postman-mcp/src/postman_mcp.py"],
      "env": {"POSTMAN_API_KEY": "..."}
    }
  }
}
```