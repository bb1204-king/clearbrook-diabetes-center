"""密码散列与校验（标准库，pbkdf2-sha256）。"""
from __future__ import annotations

import hashlib
import hmac
import secrets

ITERATIONS = 210_000
_ALGORITHM = "sha256"


def hash_password(password: str, salt: str | None = None) -> tuple[str, str]:
    """返回 (salt_hex, hash_hex)。"""
    salt_bytes = bytes.fromhex(salt) if salt else secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        _ALGORITHM, password.encode("utf-8"), salt_bytes, ITERATIONS
    )
    return salt_bytes.hex(), digest.hex()


def verify_password(password: str, salt_hex: str, hash_hex: str) -> bool:
    try:
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
    except ValueError:
        return False
    actual = hashlib.pbkdf2_hmac(
        _ALGORITHM, password.encode("utf-8"), salt, ITERATIONS
    )
    return hmac.compare_digest(actual, expected)
