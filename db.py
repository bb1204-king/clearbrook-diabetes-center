"""SQLite 连接与初始化。

部署时可用的环境变量：
    CLEARBROOK_DATA_DIR            数据库目录（默认：项目内 data/）
    CLEARBROOK_JOURNAL_MODE        日志模式（默认 WAL；网络文件系统请用 DELETE）
    CLEARBROOK_SQLITE_SYNCHRONOUS  可选，覆盖 PRAGMA synchronous（如 FULL）
"""
from __future__ import annotations

import os
import sqlite3
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
SCHEMA_PATH = BASE_DIR / "schema.sql"

DATA_DIR = Path(os.environ.get("CLEARBROOK_DATA_DIR") or (BASE_DIR / "data"))
DB_PATH = DATA_DIR / "clearbrook.db"

_JOURNAL_MODES = {"DELETE", "TRUNCATE", "PERSIST", "MEMORY", "WAL", "OFF"}
_SYNCHRONOUS_MODES = {"OFF", "NORMAL", "FULL", "EXTRA"}


def _journal_mode() -> str:
    mode = (os.environ.get("CLEARBROOK_JOURNAL_MODE") or "WAL").strip().upper()
    return mode if mode in _JOURNAL_MODES else "WAL"


def _synchronous() -> str | None:
    mode = (os.environ.get("CLEARBROOK_SQLITE_SYNCHRONOUS") or "").strip().upper()
    return mode if mode in _SYNCHRONOUS_MODES else None


def connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute(f"PRAGMA journal_mode = {_journal_mode()}")
    synchronous = _synchronous()
    if synchronous:
        conn.execute(f"PRAGMA synchronous = {synchronous}")
    conn.execute("PRAGMA busy_timeout = 5000")
    return conn


def init_db(force: bool = False) -> bool:
    """建库并写入演示数据。返回是否执行了种子数据写入。"""
    if force:
        for suffix in ("", "-wal", "-shm"):
            path = DB_PATH.with_name(DB_PATH.name + suffix)
            if path.exists():
                path.unlink()
    conn = connect()
    try:
        schema = SCHEMA_PATH.read_text(encoding="utf-8")
        conn.executescript(schema)
        seeded = False
        count = conn.execute("SELECT COUNT(*) FROM patient").fetchone()[0]
        if count == 0:
            from seed import seed_data

            with conn:
                seed_data(conn)
            seeded = True
        return seeded
    finally:
        conn.close()
