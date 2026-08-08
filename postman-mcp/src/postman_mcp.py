#!/usr/bin/env python3
"""Postman MCP Server - monetized wrapper around the Postman API. See mcp/postman_server.py for the full implementation; this module ships the revenue-tier entry point."""
from __future__ import annotations

import json
import os
import pathlib
import sys
import urllib.error
import urllib.request
from urllib.parse import urlencode

from mcp.server.fastmcp import FastMCP

API_BASE = os.environ.get("POSTMAN_API_BASE", "https://api.getpostman.com")
KEY_STORE = pathlib.Path(os.environ.get("POSTMAN_KEY_FILE", "/private/var/root/.openkey"))

mcp = FastMCP("postman")


def _api_key() -> str:
    key = os.environ.get("POSTMAN_API_KEY")
    if key:
        return key.strip()
    if KEY_STORE.exists():
        return KEY_STORE.read_text().strip()
    raise RuntimeError("POSTMAN_API_KEY is not set and no key store was found")


def _api(path: str, **query) -> dict:
    url = f"{API_BASE}{path}"
    if query:
        url += "?" + urlencode(query)
    req = urllib.request.Request(url, headers={"X-Api-Key": _api_key()})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"Postman API error {e.code}: {e.read().decode()[:500]}") from e


@mcp.tool()
def postman_health() -> str:
    """Validate that the Postman API key works. Returns account info and key status."""
    try:
        data = _api("/me")
        u = data["user"]
        return (
            f"ok: authenticated as {u.get('fullName') or u.get('username') or u.get('id')} "
            f"(team {u.get('teamName')}, roles {u.get('roles')})"
        )
    except RuntimeError as e:
        return f"unauthenticated: {e}"


@mcp.tool()
def postman_list_workspaces() -> str:
    """List Postman workspaces visible to the API key."""
    data = _api("/workspaces")
    ws = data.get("workspaces", [])
    return json.dumps([{"id": w["id"], "name": w["name"], "type": w.get("type")} for w in ws], indent=2)


@mcp.tool()
def postman_list_collections(workspace_id: str | None = None) -> str:
    """List Postman collections, optionally filtered by workspace_id."""
    data = _api("/collections", workspace=workspace_id) if workspace_id else _api("/collections")
    cols = data.get("collections", [])
    return json.dumps([{"id": c["id"], "name": c["name"]} for c in cols], indent=2)


@mcp.tool()
def postman_get_collection(collection_uid: str) -> str:
    """Fetch a full Postman collection by UID, including all requests."""
    data = _api(f"/collections/{collection_uid}")
    return json.dumps(data, indent=2)


@mcp.tool()
def postman_list_environments() -> str:
    """List Postman environments (variable scopes for API tests)."""
    data = _api("/environments")
    envs = data.get("environments", [])
    return json.dumps([{"id": e["id"], "name": e["name"]} for e in envs], indent=2)


@mcp.tool()
def postman_get_environment(environment_uid: str) -> str:
    """Fetch a Postman environment by UID, including its variables."""
    data = _api(f"/environments/{environment_uid}")
    return json.dumps(data, indent=2)


@mcp.tool()
def postman_run_collection(collection_uid: str, environment_uid: str | None = None) -> str:
    """Trigger a Postman collection run (imported contracts/API tests) and return run results."""
    payload = {"collection": {"id": collection_uid}}
    if environment_uid:
        payload["environment"] = {"id": environment_uid}
    req = urllib.request.Request(
        f"{API_BASE}/runs",
        data=json.dumps(payload).encode(),
        headers={"X-Api-Key": _api_key(), "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.dumps(json.loads(resp.read().decode()), indent=2)
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"Postman API error {e.code}: {e.read().decode()[:500]}") from e


def main() -> None:
    mcp.run()


if __name__ == "__main__":
    sys.exit(main())