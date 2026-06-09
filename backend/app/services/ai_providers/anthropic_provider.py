import time
from typing import AsyncIterator

import anthropic

from app.services.ai_providers.base import BaseAIProvider

# Anthropic 已知模型列表（Anthropic 没有列出模型的公共 API）
KNOWN_MODELS: list[dict] = [
    {"model_id": "claude-sonnet-6-20260514", "display_name": "Claude Sonnet 6", "model_type": "chat"},
    {"model_id": "claude-sonnet-5-20250514", "display_name": "Claude Sonnet 5", "model_type": "chat"},
    {"model_id": "claude-sonnet-4-20250514", "display_name": "Claude Sonnet 4", "model_type": "chat"},
    {"model_id": "claude-3-7-sonnet-20250219", "display_name": "Claude 3.7 Sonnet", "model_type": "chat"},
    {"model_id": "claude-3-5-sonnet-20241022", "display_name": "Claude 3.5 Sonnet", "model_type": "chat"},
    {"model_id": "claude-3-5-haiku-20241022", "display_name": "Claude 3.5 Haiku", "model_type": "chat"},
]


class AnthropicProvider(BaseAIProvider):
    """Anthropic Claude 适配器。"""

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.default_model = self.default_model or "claude-sonnet-6-20260514"
        self.client = anthropic.AsyncAnthropic(
            api_key=self.api_key,
            base_url=self.base_url,  # None 时使用 SDK 默认值
            timeout=60.0,
        )

    @staticmethod
    def _split_system_message(messages: list[dict]) -> tuple[str | None, list[dict]]:
        """从 messages 中提取 system prompt（Anthropic API 要求 system 作为独立参数）。"""
        system_prompt = None
        filtered = []
        for m in messages:
            if m["role"] == "system":
                system_prompt = m["content"]
            else:
                filtered.append(m)
        return system_prompt, filtered

    async def chat(self, messages: list[dict], **kwargs) -> tuple[str, int]:
        model = kwargs.pop("model", None) or self.default_model
        system_prompt, filtered_messages = self._split_system_message(messages)

        try:
            create_kwargs: dict = {
                "model": model,
                "max_tokens": kwargs.pop("max_tokens", self.max_tokens),
                "messages": filtered_messages,
            }
            if kwargs.get("temperature") is not None:
                create_kwargs["temperature"] = kwargs.pop("temperature")
            elif self.temperature is not None:
                create_kwargs["temperature"] = self.temperature
            if system_prompt:
                create_kwargs["system"] = system_prompt

            response = await self.client.messages.create(**create_kwargs)
            content = response.content[0].text if response.content else ""
            tokens_used = (response.usage.input_tokens or 0) + (response.usage.output_tokens or 0)
            return content, tokens_used
        except anthropic.APIConnectionError as e:
            raise ConnectionError(f"无法连接到 Anthropic: {e}") from e
        except anthropic.RateLimitError as e:
            raise RuntimeError(f"Anthropic 请求频率超限: {e}") from e
        except anthropic.APIStatusError as e:
            raise RuntimeError(f"Anthropic API 错误 ({e.status_code}): {e.message}") from e

    async def chat_stream(self, messages: list[dict], **kwargs) -> AsyncIterator[str]:
        model = kwargs.pop("model", None) or self.default_model
        system_prompt, filtered_messages = self._split_system_message(messages)

        stream_kwargs: dict = {
            "model": model,
            "max_tokens": kwargs.pop("max_tokens", self.max_tokens),
            "messages": filtered_messages,
        }
        if system_prompt:
            stream_kwargs["system"] = system_prompt

        async with self.client.messages.stream(**stream_kwargs) as stream:
            async for text in stream.text_stream:
                yield text

    async def test_connection(self) -> tuple[bool, str, float, int]:
        start = time.monotonic()
        try:
            await self.client.messages.create(
                model=self.default_model,
                max_tokens=1,
                messages=[{"role": "user", "content": "Hi"}],
            )
            latency_ms = (time.monotonic() - start) * 1000
            return True, "连接成功", latency_ms, len(KNOWN_MODELS)
        except Exception as e:
            latency_ms = (time.monotonic() - start) * 1000
            return False, str(e), latency_ms, 0

    async def fetch_models(self) -> list[dict]:
        return KNOWN_MODELS

    async def generate_embedding(self, text: str) -> list[float]:
        # Anthropic 不提供 embedding API
        return []
