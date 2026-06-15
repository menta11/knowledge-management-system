from abc import ABC, abstractmethod
from typing import AsyncIterator


class BaseAIProvider(ABC):
    """所有 AI Provider 适配器的抽象基类。

    子类必须实现全部抽象方法。构造函数接收统一的配置参数，
    具体的 SDK client 在子类 __init__ 中初始化。
    """

    def __init__(
        self,
        api_key: str | None,
        base_url: str | None,
        default_model: str | None,
        temperature: float | None,
        max_tokens: int | None,
        provider_type: str,
        extra_config: dict,
        default_embedding_model: str | None = None,
    ):
        self.api_key = api_key
        self.base_url = base_url
        self.default_model = default_model
        self.temperature = temperature if temperature is not None else 0.7
        self.max_tokens = max_tokens if max_tokens is not None else 16384
        self.provider_type = provider_type
        self.extra_config = extra_config or {}
        self.default_embedding_model = default_embedding_model

    @abstractmethod
    async def chat(self, messages: list[dict], **kwargs) -> tuple[str, int]:
        """同步式聊天补全。

        Args:
            messages: [{"role": "system"|"user"|"assistant", "content": "..."}]

        Returns:
            (response_text, tokens_used) 元组

        Raises:
            ConnectionError: 网络连接失败
            RuntimeError: API 错误（认证、限流、服务端错误等）
        """

    @abstractmethod
    async def chat_stream(self, messages: list[dict], **kwargs) -> AsyncIterator[str]:
        """流式聊天补全（为未来 SSE 准备）。

        Args:
            messages: 同 chat()

        Yields:
            内容增量文本片段
        """

    @abstractmethod
    async def test_connection(self) -> tuple[bool, str, float, int]:
        """测试 Provider 连接是否可用。

        Returns:
            (success, message, latency_ms, models_count) 元组
        """

    @abstractmethod
    async def fetch_models(self) -> list[dict]:
        """获取 Provider 可用模型列表。

        Returns:
            [{"model_id": str, "display_name": str, "model_type": "chat"|"embedding"|"multimodal"}]
        """

    @abstractmethod
    async def generate_embedding(self, text: str) -> list[float]:
        """生成文本的 embedding 向量。

        Args:
            text: 待编码文本

        Returns:
            浮点数向量列表，不支持时返回空列表
        """
