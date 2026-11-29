"""Pure converters between the assistant's neutral chat messages and each provider's wire format.

Neutral message shapes:
  {"role": "user" | "assistant", "content": str, "tool_calls": [{"id", "name", "arguments"}]?}
  {"role": "tool", "tool_call_id": str, "name": str, "content": str}
Nothing here performs I/O; it only reshapes data.
"""

from __future__ import annotations

import json
from typing import Any

# ---------- Anthropic Messages API ----------


def _anthropic_assistant(m: dict) -> dict:
    """An assistant turn; with tool calls it becomes text + tool_use blocks."""
    if not (m["role"] == "assistant" and m.get("tool_calls")):
        return {"role": m["role"], "content": m["content"]}
    blocks: list[dict] = [{"type": "text", "text": m["content"]}] if m.get("content") else []
    blocks += [{"type": "tool_use", "id": t["id"], "name": t["name"], "input": t["arguments"]} for t in m["tool_calls"]]
    return {"role": "assistant", "content": blocks}


def anthropic_messages(messages: list[dict]) -> list[dict]:
    """Neutral messages -> Anthropic messages (consecutive tool results become one user turn)."""
    wire: list[dict] = []
    results: list[dict] = []
    for m in messages:
        if m["role"] == "tool":
            results.append({"type": "tool_result", "tool_use_id": m["tool_call_id"], "content": m["content"]})
            continue
        if results:
            wire.append({"role": "user", "content": results})
            results = []
        wire.append(_anthropic_assistant(m))
    if results:
        wire.append({"role": "user", "content": results})
    return wire


# ---------- Google Gemini ----------
_GEMINI_SCHEMA_KEYS = {"type", "properties", "items", "required", "description", "enum"}


def gemini_schema(schema: dict) -> dict:
    """Keep only the OpenAPI subset Gemini accepts (drops minItems/maxItems and similar)."""
    out: dict[str, Any] = {}
    for k, v in schema.items():
        if k not in _GEMINI_SCHEMA_KEYS:
            continue
        if k == "properties":
            out[k] = {name: gemini_schema(sub) for name, sub in v.items()}
        elif k == "items":
            out[k] = gemini_schema(v)
        else:
            out[k] = v
    return out


def _gemini_model_turn(m: dict) -> dict | None:
    parts: list[dict] = [{"text": m["content"]}] if m.get("content") else []
    parts += [{"functionCall": {"name": t["name"], "args": t["arguments"]}} for t in m.get("tool_calls", [])]
    return {"role": "model", "parts": parts} if parts else None


def gemini_contents(messages: list[dict]) -> list[dict]:
    """Neutral messages -> Gemini `contents` (consecutive tool results become one user turn)."""
    contents: list[dict] = []
    responses: list[dict] = []
    for m in messages:
        if m["role"] == "tool":
            responses.append(
                {"functionResponse": {"name": m.get("name", "tool"), "response": {"result": m["content"]}}}
            )
            continue
        if responses:
            contents.append({"role": "user", "parts": responses})
            responses = []
        turn = (
            _gemini_model_turn(m) if m["role"] == "assistant" else {"role": "user", "parts": [{"text": m["content"]}]}
        )
        if turn:
            contents.append(turn)
    if responses:
        contents.append({"role": "user", "parts": responses})
    return contents


def gemini_tools(tools: list[dict]) -> list[dict]:
    """Tool definitions -> Gemini functionDeclarations."""
    decls = []
    for t in tools:
        d: dict[str, Any] = {"name": t["name"], "description": t["description"]}
        if t["input_schema"].get("properties"):
            d["parameters"] = gemini_schema(t["input_schema"])
        decls.append(d)
    return [{"functionDeclarations": decls}]


# ---------- OpenAI-compatible (xAI Grok, Groq) ----------
def _openai_tool_call(t: dict) -> dict:
    return {
        "id": t["id"],
        "type": "function",
        "function": {"name": t["name"], "arguments": json.dumps(t["arguments"])},
    }


def openai_messages(system: str, messages: list[dict]) -> list[dict]:
    """Neutral messages -> OpenAI-style chat messages, system prompt first."""
    wire: list[dict] = [{"role": "system", "content": system}]
    for m in messages:
        if m["role"] == "tool":
            wire.append({"role": "tool", "tool_call_id": m["tool_call_id"], "content": m["content"]})
        elif m["role"] == "assistant" and m.get("tool_calls"):
            wire.append(
                {
                    "role": "assistant",
                    "content": m.get("content") or None,
                    "tool_calls": [_openai_tool_call(t) for t in m["tool_calls"]],
                }
            )
        else:
            wire.append({"role": m["role"], "content": m["content"]})
    return wire


def openai_tools(tools: list[dict]) -> list[dict]:
    """Tool definitions -> OpenAI function tools."""
    return [
        {
            "type": "function",
            "function": {"name": t["name"], "description": t["description"], "parameters": t["input_schema"]},
        }
        for t in tools
    ]


def parse_openai_arguments(raw: str | None) -> dict:
    """Tool-call arguments arrive as a JSON string; malformed or non-object JSON becomes an empty dict."""
    try:
        args = json.loads(raw or "{}")
    except json.JSONDecodeError:
        return {}
    return args if isinstance(args, dict) else {}
