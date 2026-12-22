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

    def validate_production_secrets(self) -> None:
        """Fail fast if production starts with default, placeholder, or weak secrets."""
        if self.environment.lower() != "production":
            return

        weak_markers = ("change-in-production", "change_me", "replace-with", "cloudops-portal-dev")
        errors: list[str] = []

        if len(self.jwt_secret) < 32 or any(m in self.jwt_secret.lower() for m in weak_markers):
            errors.append("JWT_SECRET must be a strong random value of at least 32 characters in production.")

        if (
            self.admin_password == "cloudops"
            or len(self.admin_password) < 12
            or any(m in self.admin_password.lower() for m in weak_markers)
        ):
            errors.append("ADMIN_PASSWORD must be overridden (min 12 chars, non-default) in production.")

        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        if "*" in origins:
            errors.append("CORS_ORIGINS must not contain wildcard '*' in production when credentials are enabled.")

        if errors:
            raise RuntimeError("Insecure production configuration detected:\n- " + "\n- ".join(errors))


settings = Settings()
