from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "CloudOps Portal API"
    app_version: str = "1.0.0"
    environment: str = "development"

    database_url: str = "postgresql+asyncpg://cloudops:cloudops_secret@postgres:5432/cloudops"
    redis_url: str = "redis://redis:6379/0"

    mock_aws: bool = True
    aws_region: str = "eu-north-1"
    aws_access_key_id: str | None = None
    aws_secret_access_key: str | None = None

    rate_limit_per_minute: int = 180
    cors_origins: str = "http://localhost:5173,http://localhost:3000,http://localhost"
    auto_seed: bool = True
    jwt_secret: str = "cloudops-portal-dev-jwt-secret-change-in-production"
    admin_password: str = "cloudops"
    allow_demo_switch: bool = True
    require_auth_for_reads: bool = False


settings = Settings()
