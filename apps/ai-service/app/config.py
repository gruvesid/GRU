from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Application
    app_name: str = "SF2D365 AI Service"
    debug: bool = True

    # OpenAI
    openai_api_key: str = ""
    openai_chat_model: str = "gpt-4o"
    openai_embedding_model: str = "text-embedding-3-small"

    # ChromaDB
    chroma_host: str = "localhost"
    chroma_port: int = 8001

    # Database
    database_url: str = "postgresql://sf2d365:sf2d365_local@localhost:5432/sf2d365"

    # Redis
    redis_url: str = "redis://localhost:6379"

    # API Gateway
    api_url: str = "http://localhost:4000"

    class Config:
        env_file = "../../.env"
        env_file_encoding = "utf-8"
        extra = "ignore"


settings = Settings()
