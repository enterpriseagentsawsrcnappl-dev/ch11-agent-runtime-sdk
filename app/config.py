"""Runtime settings, read from environment variables (12-factor). Prefix: RUNTIME_."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="RUNTIME_", extra="ignore")

    store_backend: str = "memory"            # "memory" (tests, local demo), "postgres" or "dynamodb"
    database_url: str | None = None          # used when store_backend is postgres
    dynamodb_table: str = "agent-run-events" # used when store_backend is dynamodb
    model_provider: str = "offline"          # "offline" (deterministic) or "bedrock"
    bedrock_model_id: str = "anthropic.claude-3-5-haiku-20241022-v1:0"
    metrics_provider: str = "null"           # "null" or "cloudwatch"
    aws_region: str = "us-east-1"


@lru_cache
def get_settings() -> Settings:
    return Settings()
