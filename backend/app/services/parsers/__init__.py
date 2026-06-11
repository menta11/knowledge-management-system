"""文档解析器注册表 — 按文件扩展名分发到对应解析器。"""

import os
from dataclasses import dataclass


# ── 数据结构 ──────────────────────────────────────────────────────


@dataclass
class ParsedDocument:
    """解析器统一输出"""
    title: str          # 默认取文件名去扩展名
    content_html: str   # 归一化后的 HTML


# ── 自定义异常 ────────────────────────────────────────────────────


class UnsupportedFormatError(ValueError):
    """不支持的文件扩展名"""
    def __init__(self, ext: str):
        super().__init__(f"不支持的文件格式: {ext}")


class ParseError(ValueError):
    """通用解析失败"""
    def __init__(self, message: str = ""):
        super().__init__(f"解析失败: {message}" if message else "解析失败")


class EmptyContentError(ParseError):
    """提取不到文本内容（如扫描版 PDF）"""
    def __init__(self):
        super().__init__("无法提取文本内容（疑似扫描版 PDF，暂不支持 OCR）")


# ── 扩展名 → content_type 映射 ─────────────────────────────────────


_EXT_TO_CONTENT_TYPE = {
    "md": "markdown", "markdown": "markdown",
    "txt": "plain_text",
    "docx": "docx",
    "pdf": "pdf",
    "xlsx": "xlsx",
    "pptx": "pptx",
    "html": "html", "htm": "html",
}


def _content_type_for_ext(filename: str) -> str | None:
    ext = os.path.splitext(filename)[1].lstrip(".").lower()
    # 如果 splitext 没有返回扩展名（直接传了 ext），把整个参数当扩展名
    if not ext and "." not in filename:
        ext = filename.lower()
    return _EXT_TO_CONTENT_TYPE.get(ext)


# ── 注册表 ────────────────────────────────────────────────────────


_PARSER_REGISTRY: dict[str, callable] = {}


def _register(exts: list[str]):
    """装饰器：将解析器函数注册到指定扩展名"""
    def decorator(fn):
        for ext in exts:
            _PARSER_REGISTRY[ext] = fn
        return fn
    return decorator


def parse(filename: str, raw: bytes) -> ParsedDocument:
    """按扩展名分发到对应解析器"""
    ext = os.path.splitext(filename)[1].lstrip(".").lower()
    parser = _PARSER_REGISTRY.get(ext)
    if not parser:
        raise UnsupportedFormatError(ext)
    return parser(filename, raw)


# 确保所有解析器模块被导入以触发 @_register
from app.services.parsers import text, docx, pdf, office, html  # noqa: E402,F401
