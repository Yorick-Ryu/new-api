#!/usr/bin/env python3
"""Sync upstream MIT-licensed academic research skills data into web/public/skills-data/.

Fetches:
  - rankings.json
  - history.js (safely parsed from `window.ACADEMIC_SKILLS_HISTORY = ...;` into history.json)

Validates schemas, writes atomically (temp-then-replace with 0644 permissions),
and preserves curated `featured.json` untouched.

Stdlib-only (Python 3.9+).
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

DEFAULT_RANKINGS_URL = (
    "https://raw.githubusercontent.com/kael-odin/awesome-academic-research-skills/main/data/rankings.json"
)
DEFAULT_HISTORY_URL = (
    "https://raw.githubusercontent.com/kael-odin/awesome-academic-research-skills/main/data/history.js"
)
DEFAULT_TIMEOUT = 20.0
USER_AGENT = "beiapi-academic-skills-sync/1.0 (+https://beiapi.cn/skills)"

HISTORY_JS_RE = re.compile(
    r"^\s*(?:window\.)?ACADEMIC_SKILLS_HISTORY\s*=\s*(\{.*\})\s*;?\s*$",
    re.DOTALL,
)
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class SyncError(RuntimeError):
    """Raised when fetching, parsing, or validating upstream data fails."""


def fetch_text(url: str, timeout: float) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json, text/javascript, */*;q=0.8",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            status = getattr(resp, "status", 200)
            if status != 200:
                raise SyncError(f"HTTP {status} fetching {url}")
            raw = resp.read()
    except urllib.error.HTTPError as exc:
        raise SyncError(f"HTTP {exc.code} fetching {url}: {exc.reason}") from exc
    except urllib.error.URLError as exc:
        raise SyncError(f"Network error fetching {url}: {exc.reason}") from exc
    except TimeoutError as exc:
        raise SyncError(f"Timeout ({timeout}s) fetching {url}") from exc

    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise SyncError(f"UTF-8 decode failed for {url}: {exc}") from exc


def parse_rankings(raw: str) -> dict[str, Any]:
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise SyncError(f"Invalid rankings JSON: {exc}") from exc
    validate_rankings(data)
    return data


def parse_history_js(raw: str) -> dict[str, Any]:
    stripped = raw.strip()
    if stripped.startswith("{"):
        json_text = stripped
    else:
        match = HISTORY_JS_RE.match(stripped)
        if not match:
            raise SyncError(
                "history.js does not match expected `window.ACADEMIC_SKILLS_HISTORY = {...};` format"
            )
        json_text = match.group(1)

    try:
        data = json.loads(json_text)
    except json.JSONDecodeError as exc:
        raise SyncError(f"Invalid JSON payload inside history.js: {exc}") from exc
    validate_history(data)
    return data


def _require_nonempty_str(value: Any, field: str) -> None:
    if not isinstance(value, str) or not value.strip():
        raise SyncError(f"Invalid {field}: expected non-empty string")


def _require_int(value: Any, field: str, minimum: int | None = None) -> None:
    if isinstance(value, bool) or not isinstance(value, int):
        raise SyncError(f"Invalid {field}: expected int, got {type(value).__name__}")
    if minimum is not None and value < minimum:
        raise SyncError(f"Invalid {field}: expected >= {minimum}, got {value}")


def _validate_localized_tag(obj: Any, field: str) -> None:
    if not isinstance(obj, dict):
        raise SyncError(f"Invalid {field}: expected object")
    for key in ("id", "zh", "en"):
        _require_nonempty_str(obj.get(key), f"{field}.{key}")


def validate_rankings(data: Any) -> None:
    if not isinstance(data, dict):
        raise SyncError("rankings root must be a JSON object")

    metadata = data.get("metadata")
    if not isinstance(metadata, dict):
        raise SyncError("rankings.metadata must be an object")
    _require_nonempty_str(metadata.get("generated_at"), "rankings.metadata.generated_at")
    _require_int(metadata.get("total"), "rankings.metadata.total", minimum=1)

    items = data.get("items")
    if not isinstance(items, list) or not items:
        raise SyncError("rankings.items must be a non-empty array")
    if len(items) != metadata["total"]:
        raise SyncError(
            f"rankings.metadata.total ({metadata['total']}) != len(items) ({len(items)})"
        )

    seen_repos: set[str] = set()
    for idx, item in enumerate(items):
        prefix = f"rankings.items[{idx}]"
        if not isinstance(item, dict):
            raise SyncError(f"{prefix} must be an object")
        _require_int(item.get("rank"), f"{prefix}.rank", minimum=1)
        repo = item.get("repo")
        _require_nonempty_str(repo, f"{prefix}.repo")
        if "/" not in repo:
            raise SyncError(f"{prefix}.repo must be in owner/name format: {repo!r}")
        if repo in seen_repos:
            raise SyncError(f"Duplicate repo in rankings.items: {repo}")
        seen_repos.add(repo)

        _require_int(item.get("stars"), f"{prefix}.stars", minimum=0)
        url = item.get("url")
        _require_nonempty_str(url, f"{prefix}.url")
        if not (url.startswith("https://") or url.startswith("http://")):
            raise SyncError(f"{prefix}.url must be http(s): {url!r}")

        _validate_localized_tag(item.get("category"), f"{prefix}.category")
        _validate_localized_tag(item.get("trend"), f"{prefix}.trend")

        for list_field in ("agents", "topics"):
            val = item.get(list_field)
            if not isinstance(val, list) or not all(isinstance(x, str) for x in val):
                raise SyncError(f"{prefix}.{list_field} must be a list of strings")


def validate_history(data: Any) -> None:
    if not isinstance(data, dict):
        raise SyncError("history root must be a JSON object")

    metadata = data.get("metadata")
    if not isinstance(metadata, dict):
        raise SyncError("history.metadata must be an object")

    series = data.get("series")
    if not isinstance(series, dict) or not series:
        raise SyncError("history.series must be a non-empty object")

    for repo, points in series.items():
        if not isinstance(repo, str) or "/" not in repo:
            raise SyncError(f"Invalid repo key in history.series: {repo!r}")
        if not isinstance(points, list):
            raise SyncError(f"history.series[{repo!r}] must be an array")
        for idx, pt in enumerate(points):
            if not isinstance(pt, dict):
                raise SyncError(f"history.series[{repo!r}][{idx}] must be an object")
            date_val = pt.get("date")
            if not isinstance(date_val, str) or not DATE_RE.match(date_val):
                raise SyncError(
                    f"history.series[{repo!r}][{idx}].date invalid: {date_val!r}"
                )
            _require_int(
                pt.get("stars"), f"history.series[{repo!r}][{idx}].stars", minimum=0
            )


def check_featured_overlay(featured_path: Path, valid_repos: set[str]) -> list[str]:
    """Validate existing featured.json read-only without modifying it."""
    warnings: list[str] = []
    if not featured_path.exists():
        warnings.append(f"featured.json not found at {featured_path} (preserving absence)")
        return warnings

    try:
        raw = json.loads(featured_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SyncError(f"Existing featured.json is unreadable/invalid JSON: {exc}") from exc

    if not isinstance(raw, dict) or not isinstance(raw.get("items"), list):
        raise SyncError("Existing featured.json must be an object with an `items` array")

    for idx, entry in enumerate(raw["items"]):
        if not isinstance(entry, dict) or not isinstance(entry.get("repo"), str):
            raise SyncError(f"featured.json items[{idx}] missing string `repo`")
        if entry["repo"] not in valid_repos:
            warnings.append(
                f"featured.json repo {entry['repo']!r} not present in current rankings.json"
            )
    return warnings


def atomic_write_json(target: Path, payload: dict[str, Any]) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            dir=target.parent,
            prefix=f".{target.name}.",
            suffix=".tmp",
            delete=False,
        ) as tmp:
            tmp_path = Path(tmp.name)
            tmp.write(serialized)
            tmp.flush()
            os.fsync(tmp.fileno())
        os.chmod(tmp_path, 0o644)
        os.replace(tmp_path, target)
        tmp_path = None
    finally:
        if tmp_path is not None and tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass


def default_output_dir() -> Path:
    repo_root = Path(__file__).resolve().parent.parent
    return repo_root / "web" / "public" / "skills-data"


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Sync MIT-licensed academic research skills data into web/public/skills-data/."
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Fetch, parse, and validate upstream data without writing output files.",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=DEFAULT_TIMEOUT,
        help=f"HTTP timeout in seconds (default: {DEFAULT_TIMEOUT}).",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=default_output_dir(),
        help="Target data directory (default: <repo>/web/public/skills-data).",
    )
    parser.add_argument(
        "--rankings-url",
        default=DEFAULT_RANKINGS_URL,
        help="Upstream rankings.json URL.",
    )
    parser.add_argument(
        "--history-url",
        default=DEFAULT_HISTORY_URL,
        help="Upstream history.js URL.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.timeout <= 0:
        print("Error: --timeout must be positive", file=sys.stderr)
        return 2

    synced_at = (
        dt.datetime.now(dt.timezone.utc)
        .replace(microsecond=0)
        .isoformat()
        .replace("+00:00", "Z")
    )

    try:
        rankings_raw = fetch_text(args.rankings_url, timeout=args.timeout)
        rankings = parse_rankings(rankings_raw)

        history_raw = fetch_text(args.history_url, timeout=args.timeout)
        history = parse_history_js(history_raw)

        rankings["metadata"]["synced_at"] = synced_at
        rankings["metadata"]["upstream_url"] = args.rankings_url
        history["metadata"]["synced_at"] = synced_at
        history["metadata"]["upstream_url"] = args.history_url

        valid_repos = {item["repo"] for item in rankings["items"]}
        featured_path = args.output_dir / "featured.json"
        warnings = check_featured_overlay(featured_path, valid_repos)

        total_points = sum(len(pts) for pts in history["series"].values())
        if args.dry_run:
            print(
                f"[dry-run] Validated rankings ({len(rankings['items'])} repos, "
                f"generated_at={rankings['metadata']['generated_at']}) and history "
                f"({len(history['series'])} repos, {total_points} points). "
                f"No files written."
            )
        else:
            rankings_path = args.output_dir / "rankings.json"
            history_path = args.output_dir / "history.json"
            atomic_write_json(rankings_path, rankings)
            atomic_write_json(history_path, history)
            print(
                f"Synced {len(rankings['items'])} repos -> {rankings_path} and "
                f"{len(history['series'])} series ({total_points} points) -> {history_path} "
                f"(featured.json preserved)."
            )

        for warn in warnings:
            print(f"Warning: {warn}", file=sys.stderr)
        return 0
    except SyncError as exc:
        print(f"Sync failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
