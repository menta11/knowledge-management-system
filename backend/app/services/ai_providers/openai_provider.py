import time
from typing import AsyncIterator

import openai

from app.services.ai_providers.base import BaseAIProvider

# 各 provider_type 的默认 base_url
DEFAULT_BASE_URLS: dict[str, str] = {
    "openai": "https://api.openai.com/v1",
    "deepseek": "https://api.deepseek.com/v1",
    "ollama": "http://localhost:11434/v1",
}
# openai_compatible 没有默认值，必须由用户提供

# 各 provider_type 的默认模型
DEFAULT_MODELS: dict[str, str] = {
    "openai": "gpt-5.5",
    "deepseek": "deepseek-v4",
    "ollama": "llama3",
    "openai_compatible": "gpt-3.5-turbo",
}


def _classify_model(model_id: str) -> str:
    """根据模型 ID 中的关键词推断模型类型。"""
    lower = model_id.lower()
    if any(kw in lower for kw in ("embed", "bge-", "e5-")):
        return "embedding"
    if any(kw in lower for kw in ("vision", "dall-e", "image", "whisper", "tts")):
        return "multimodal"
    return "chat"


class OpenAICompatibleProvider(BaseAIProvider):
    """OpenAI 兼容适配器，覆盖 openai / deepseek / ollama / openai_compatible 四种类型。"""

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        effective_base_url = self.base_url or DEFAULT_BASE_URLS.get(self.provider_type)
        effective_model = self.default_model or DEFAULT_MODELS.get(self.provider_type, "gpt-4o")
        self.default_model = effective_model

        self.client = openai.AsyncOpenAI(
            api_key=self.api_key or "not-needed",  # Ollama 不需要真实 key
            base_url=effective_base_url,
            timeout=60.0,
        )

    async def chat(self, messages: list[dict], **kwargs) -> tuple[str, int]:
        model = kwargs.pop("model", None) or self.default_model
        try:
            response = await self.client.chat.completions.create(
                model=model,
                messages=messages,
                temperature=kwargs.pop("temperature", self.temperature),
                max_tokens=kwargs.pop("max_tokens", self.max_tokens),
            )
            content = response.choices[0].message.content or ""
            tokens_used = response.usage.total_tokens if response.usage else 0
            return content, tokens_used
        except openai.APIConnectionError as e:
            raise ConnectionError(f"无法连接到 {self.provider_type}: {e}") from e
        except openai.RateLimitError as e:
            raise RuntimeError(f"{self.provider_type} 请求频率超限: {e}") from e
        except openai.APIStatusError as e:
            raise RuntimeError(f"{self.provider_type} API 错误 ({e.status_code}): {e.message}") from e

    async def chat_stream(self, messages: list[dict], **kwargs) -> AsyncIterator[str]:
        model = kwargs.pop("model", None) or self.default_model
        stream = await self.client.chat.completions.create(
            model=model,
            messages=messages,
            temperature=kwargs.pop("temperature", self.temperature),
            max_tokens=kwargs.pop("max_tokens", self.max_tokens),
            stream=True,
        )
        async for chunk in stream:
            delta = chunk.choices[0].delta.content
            if delta:
                yield delta

    async def test_connection(self) -> tuple[bool, str, float, int]:
        start = time.monotonic()
        try:
            # 发送最小 chat 请求验证连通性（不依赖 /models 接口，部分代理不支持）
            await self.client.chat.completions.create(
                model=self.default_model,
                max_tokens=1,
                messages=[{"role": "user", "content": "Hi"}],
            )
            latency_ms = (time.monotonic() - start) * 1000

            # 尝试获取模型列表（失败不影响连接判定，只影响 models_count）
            try:
                models = await self.fetch_models()
                models_count: int | None = len(models)
            except Exception:
                models_count = None

            return True, "连接成功", latency_ms, models_count
        except Exception as e:
            latency_ms = (time.monotonic() - start) * 1000
            return False, str(e), latency_ms, 0

    async def fetch_models(self) -> list[dict]:
        response = await self.client.models.list()
        models = []
        for m in response.data:
            model_type = _classify_model(m.id)
            models.append({
                "model_id": m.id,
                "display_name": m.id,
                "model_type": model_type,
            })
        return models

    async def generate_embedding(self, text: str) -> list[float]:
        embedding_model = self.extra_config.get(
            "embedding_model",
            "text-embedding-3-small",
        )
        try:
            response = await self.client.embeddings.create(
                model=embedding_model,
                input=text,
            )
            return response.data[0].embedding
        except Exception:
            return []
