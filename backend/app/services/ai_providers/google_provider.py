from app.services.ai_providers.openai_provider import OpenAICompatibleProvider

GOOGLE_DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/"
GOOGLE_DEFAULT_MODEL = "gemini-3.5-flash"
GOOGLE_DEFAULT_EMBEDDING_MODEL = "text-embedding-004"


class GoogleProvider(OpenAICompatibleProvider):
    """Google Gemini 适配器，通过 OpenAI 兼容端点接入。

    Google 提供了 OpenAI 兼容的 API 端点，因此直接继承
    OpenAICompatibleProvider，仅覆盖默认配置。
    """

    def __init__(self, **kwargs):
        # 如果用户没有指定 base_url，使用 Google 的 OpenAI 兼容端点
        if not kwargs.get("base_url"):
            kwargs["base_url"] = GOOGLE_DEFAULT_BASE_URL
        super().__init__(**kwargs)
        # 覆盖默认模型为 Gemini
        if not self.default_model or self.default_model == "gpt-4o":
            self.default_model = GOOGLE_DEFAULT_MODEL
        # 覆盖默认 embedding 模型为 Google 的 text-embedding-004
        if not self.default_embedding_model:
            self.default_embedding_model = GOOGLE_DEFAULT_EMBEDDING_MODEL

    async def generate_embedding(self, text: str) -> list[float]:
        embedding_model = self.default_embedding_model or GOOGLE_DEFAULT_EMBEDDING_MODEL
        try:
            response = await self.client.embeddings.create(
                model=embedding_model,
                input=text,
            )
            return response.data[0].embedding
        except Exception:
            return []
