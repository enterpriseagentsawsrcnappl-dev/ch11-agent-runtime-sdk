"""Model adapter. The runtime only needs `decide`, so every test runs offline.

OfflineModel is deterministic and is the default. BedrockModel calls Amazon Bedrock through the Converse
API when RUNTIME_MODEL_PROVIDER=bedrock; it is not run in tests.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any, Protocol

if TYPE_CHECKING:
    from app.config import Settings


class ModelError(Exception):
    """The model could not produce a usable turn."""


@dataclass(frozen=True)
class ModelTurn:
    kind: str  # "tool" to call a tool, or "answer" to finish the run
    tool: str | None = None
    args: dict[str, Any] = field(default_factory=dict)
    answer: str | None = None
    prompt_tokens: int = 0
    completion_tokens: int = 0


class ChatModel(Protocol):
    name: str

    def decide(self, task: str, observations: list[dict[str, Any]], tools: tuple[str, ...]) -> ModelTurn: ...


class OfflineModel:
    """Rule-based planner: looks up the catalog once if it may, then answers from the result."""

    name = "offline-deterministic-v1"

    def decide(self, task: str, observations: list[dict[str, Any]], tools: tuple[str, ...]) -> ModelTurn:
        prompt_tokens = len(task.split()) + sum(len(str(o).split()) for o in observations)
        if not observations and "catalog.lookup" in tools:
            return ModelTurn(kind="tool", tool="catalog.lookup", args={"query": task},
                             prompt_tokens=prompt_tokens, completion_tokens=3)
        answer = self._answer(task, observations)
        return ModelTurn(kind="answer", answer=answer, prompt_tokens=prompt_tokens,
                         completion_tokens=len(answer.split()))

    @staticmethod
    def _answer(task: str, observations: list[dict[str, Any]]) -> str:
        if not observations:
            return f"No tool was needed for: {task}"
        last = observations[-1]
        if "error" in last:
            return f"The {last['tool']} tool could not finish: {last['error']}"
        matches = last["result"].get("matches", [])
        if not matches:
            return "No catalog items matched your request."
        names = ", ".join(m["name"] for m in matches)
        return f"Found {len(matches)} item(s): {names}."


class BedrockModel:
    """Plans with an Amazon Bedrock model through Converse. Needs AWS credentials; not run offline."""

    name = "bedrock"

    def __init__(self, settings: Settings) -> None:
        import boto3

        self._client = boto3.client("bedrock-runtime", region_name=settings.aws_region)
        self._model_id = settings.bedrock_model_id

    def decide(self, task: str, observations: list[dict[str, Any]], tools: tuple[str, ...]) -> ModelTurn:
        prompt = (
            f"Available tools: {', '.join(tools) or 'none'}. Observations so far: {json.dumps(observations, default=str)}. "
            f"Task: {task}. Reply with JSON only: {{\"tool\": name, \"args\": {{...}}}} to call a tool, "
            "or {\"answer\": text} to finish."
        )
        resp = self._client.converse(
            modelId=self._model_id,
            messages=[{"role": "user", "content": [{"text": prompt}]}],
            inferenceConfig={"maxTokens": 300, "temperature": 0},
        )
        text = resp["output"]["message"]["content"][0]["text"]
        usage = resp.get("usage", {})
        try:
            payload = json.loads(text)
        except json.JSONDecodeError as exc:
            raise ModelError("model reply was not JSON") from exc
        prompt_tokens = int(usage.get("inputTokens", 0))
        completion_tokens = int(usage.get("outputTokens", 0))
        if "tool" in payload:
            return ModelTurn(kind="tool", tool=str(payload["tool"]), args=dict(payload.get("args") or {}),
                             prompt_tokens=prompt_tokens, completion_tokens=completion_tokens)
        if "answer" in payload:
            return ModelTurn(kind="answer", answer=str(payload["answer"]),
                             prompt_tokens=prompt_tokens, completion_tokens=completion_tokens)
        raise ModelError("model reply had neither a tool nor an answer")


def build_model(settings: Settings) -> ChatModel:
    if settings.model_provider == "bedrock":
        return BedrockModel(settings)
    return OfflineModel()
