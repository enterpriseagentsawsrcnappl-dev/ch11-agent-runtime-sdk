"""Test doubles: a scripted model, a controllable clock and a model that always fails."""

from __future__ import annotations

from typing import Any

from app.llm import ModelTurn


class ScriptedModel:
    """Returns the scripted turns in order; the last turn repeats once the script runs out."""

    name = "scripted"

    def __init__(self, turns: list[ModelTurn]) -> None:
        assert turns, "ScriptedModel needs at least one turn"
        self._turns = list(turns)
        self.calls = 0
        self.seen_tools: list[tuple[str, ...]] = []

    def decide(self, task: str, observations: list[dict[str, Any]], tools: tuple[str, ...]) -> ModelTurn:
        self.calls += 1
        self.seen_tools.append(tools)
        if len(self._turns) > 1:
            return self._turns.pop(0)
        return self._turns[0]


class FailingModel:
    name = "failing"

    def decide(self, task: str, observations: list[dict[str, Any]], tools: tuple[str, ...]) -> ModelTurn:
        raise ConnectionError("provider unreachable")


class FakeClock:
    """Each call returns the current time, then advances it by `step` seconds."""

    def __init__(self, step: float = 0.0) -> None:
        self.now = 0.0
        self.step = step

    def __call__(self) -> float:
        current = self.now
        self.now += self.step
        return current


def tool_turn(tool: str = "catalog.lookup", query: str = "widget", tokens: int = 1) -> ModelTurn:
    return ModelTurn(kind="tool", tool=tool, args={"query": query}, prompt_tokens=tokens, completion_tokens=0)


def answer_turn(text: str = "done", prompt: int = 1, completion: int = 1) -> ModelTurn:
    return ModelTurn(kind="answer", answer=text, prompt_tokens=prompt, completion_tokens=completion)
