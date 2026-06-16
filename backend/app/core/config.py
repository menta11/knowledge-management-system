from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    PROJECT_NAME: str = "Knowledge Management System"
    VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api/v1"

    APP_ENV: str = "development"  # development | testing | production
    DATABASE_URL: str = "postgresql+asyncpg://kms_user:kms_password@localhost:5432/kms"
    REDIS_URL: str = "redis://localhost:6379/0"

    SECRET_KEY: str = "change-me-to-a-random-secret-key"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    CORS_ORIGINS: list[str] = ["http://localhost:3000"]

    DEFAULT_AI_PROVIDER: str = "openai"
    DEFAULT_AI_MODEL: str = "gpt-5.5"

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()
