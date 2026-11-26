"""生成 SAE 代码包（ZIP）。

用法：
    py scripts/build_deploy_zip.py

产物：dist/clearbrook-sae.zip，ZIP 根目录直接是运行所需的文件。
"""
from __future__ import annotations

import zipfile
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
OUT_PATH = BASE_DIR / "dist" / "clearbrook-sae.zip"

FILES = (
    "server.py",
    "api.py",
    "db.py",
    "seed.py",
    "security.py",
    "schema.sql",
    "requirements.txt",
)
DIRS = ("static",)
SKIP_PARTS = {"__pycache__", ".DS_Store"}


def iter_dir_files(dirname: str):
    root = BASE_DIR / dirname
    if not root.is_dir():
        raise SystemExit(f"缺少目录：{root}")
    for path in sorted(root.rglob("*")):
        if path.is_file() and not (SKIP_PARTS & set(path.parts)):
            yield path


def main() -> None:
    for name in FILES:
        if not (BASE_DIR / name).is_file():
            raise SystemExit(f"缺少文件：{BASE_DIR / name}")

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUT_PATH, "w", zipfile.ZIP_DEFLATED) as zf:
        for name in FILES:
            zf.write(BASE_DIR / name, name)
        for dirname in DIRS:
            for path in iter_dir_files(dirname):
                zf.write(path, path.relative_to(BASE_DIR).as_posix())

    size_kb = OUT_PATH.stat().st_size / 1024
    print(f"已生成 {OUT_PATH}（{size_kb:.1f} KB）")
    with zipfile.ZipFile(OUT_PATH) as zf:
        for info in zf.infolist():
            print(f"  {info.filename}")


if __name__ == "__main__":
    main()
