"""Filesystem helpers: lock + atomic write."""

from __future__ import annotations

import json
import os
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, List, Union

JsonValue = Union[Dict[str, Any], List[Any]]

try:
    import fcntl  # type: ignore
except Exception:  # pragma: no cover
    fcntl = None


@contextmanager
def file_lock(lock_path: Path):
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    with lock_path.open("a+", encoding="utf-8") as lock_file:
        if fcntl is not None:
            fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX)
        try:
            yield
        finally:
            if fcntl is not None:
                fcntl.flock(lock_file.fileno(), fcntl.LOCK_UN)


def atomic_write_text(path: Path, content: str, encoding: str = "utf-8") -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding=encoding) as temp_fp:
            temp_fp.write(content)
        os.replace(temp_name, str(path))
    finally:
        if os.path.exists(temp_name):
            os.unlink(temp_name)


def atomic_write_json(path: Path, data: JsonValue) -> None:
    content = json.dumps(data, ensure_ascii=False, indent=2)
    atomic_write_text(path, content, encoding="utf-8")


def write_with_retry(path: Path, writer_fn, retries: int = 3, base_delay_ms: int = 20) -> None:
    last_error = None
    for attempt in range(retries):
        try:
            writer_fn(path)
            return
        except OSError as exc:
            last_error = exc
            if attempt == retries - 1:
                break
            sleep_ms = base_delay_ms * (2**attempt)
            time.sleep(sleep_ms / 1000.0)
    if last_error:
        raise last_error


def atomic_write_text_with_retry(path: Path, content: str, encoding: str = "utf-8") -> None:
    write_with_retry(path, lambda p: atomic_write_text(p, content, encoding=encoding))


def atomic_write_json_with_retry(path: Path, data: JsonValue) -> None:
    write_with_retry(path, lambda p: atomic_write_json(p, data))


def read_json_or_default(path: Path, default: JsonValue) -> JsonValue:
    if not path.exists():
        return default
    try:
        with path.open("r", encoding="utf-8") as fp:
            data = json.load(fp)
        return data if isinstance(data, type(default)) else default
    except Exception:
        return default
