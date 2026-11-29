#!/usr/bin/env python3
"""Export only explicitly published chapters of the Double Shuffle work.

Requires NOTION_TOKEN, NOTION_DATABASE_ID, NOTION_WORK_PAGE_ID.
Uses Notion-Version 2025-09-03 (data-source query API).
Never exports non-public chapters or Notion IDs/token in website JSON.
"""
from __future__ import annotations
import json
import os
from pathlib import Path
import re
import socket
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "chapters.json"
NOTION_API = "https://api.notion.com/v1/"
NOTION_VERSION = "2025-09-03"
WORK_CODE = "bittersweet"
SAFE_SLUG = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]*\Z")


def clean_id(value):
    return re.sub(r"[^0-9a-f]", "", str(value or "").lower())


def notion(method, path, payload=None):
    raw = json.dumps(payload, ensure_ascii=False).encode() if payload is not None else None
    req_headers = {
        "Authorization": "Bearer " + os.environ["NOTION_TOKEN"].strip(),
        "Notion-Version": NOTION_VERSION,
        "Content-Type": "application/json",
        "User-Agent": "DoubleShufflePublicExporter/2.0",
    }
    for attempt in range(4):
        req = urllib.request.Request(NOTION_API + path.lstrip('/'), data=raw,
                                     headers=req_headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=60) as response:
                return json.load(response)
        except urllib.error.HTTPError as err:
            if err.code not in (429, 500, 502, 503, 504) or attempt == 3:
                raise RuntimeError(f"Notion HTTP {err.code} at {path.split('?')[0]}") from None
            try:
                pause = max(2, min(30, int(err.headers.get('Retry-After', '2'))))
            except (ValueError, TypeError):
                pause = 2
        except (urllib.error.URLError, TimeoutError, socket.timeout, ConnectionError):
            if attempt == 3:
                raise RuntimeError(f"Notion request timed out at {path.split('?')[0]}") from None
            pause = 2 * (attempt + 1)
        print(f"Notion request retry {attempt + 1}/3 (pause {pause}s)", flush=True)
        time.sleep(pause)
    raise RuntimeError("Notion request retry limit")


def pages(method, path):
    result = []
    cursor = None
    while True:
        if method == "POST":
            args = {"page_size": 100}
            if cursor:
                args["start_cursor"] = cursor
            reply = notion("POST", path, args)
        else:
            args = {"page_size": 100}
            if cursor:
                args["start_cursor"] = cursor
            reply = notion("GET", path + '?' + urllib.parse.urlencode(args))
        result.extend(reply.get("results") or [])
        if not reply.get("has_more"):
            return result
        cursor = reply.get("next_cursor")
        if not cursor:
            raise RuntimeError("Notion pagination cursor missing")


def property_of(props, *names):
    return next((props[name] for name in names if name in props), {})


def simple_text(p):
    kind = p.get("type")
    if kind in ("rich_text", "title"):
        return "".join(t.get("plain_text") or "" for t in p.get(kind) or [])
    if kind in ("select", "status"):
        return str((p.get(kind) or {}).get("name") or "")
    if kind == "number" and p.get("number") is not None:
        return str(p["number"])
    return ""


def page_title(props):
    for name in ("文章名稱", "Name", "名稱", "標題"):
        prop = props.get(name, {})
        if prop.get("type") == "title":
            return simple_text(prop).strip()
    return next((simple_text(p).strip() for p in props.values()
                 if p.get("type") == "title"), "")


def is_public_page(page, work_id):
    if page.get("archived") or page.get("in_trash"):
        return False
    props = page.get("properties") or {}
    published = simple_text(property_of(props, "發布狀態", "發佈狀態"))
    if published not in ("已發布", "已發佈"):
        return False
    if property_of(props, "網站公開").get("checkbox") is not True:
        return False
    relation = property_of(props, "所屬作品")
    if relation.get("type") != "relation":
        return False
    return work_id in {clean_id(x.get("id")) for x in relation.get("relation") or []}


def rich_text(block):
    kind = block.get("type") or ""
    content = block.get(kind, {}) or {}
    return "".join(x.get("plain_text") or "" for x in content.get("rich_text") or [])


COLORS = {"default", "gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"}
COLORS |= {c + "_background" for c in COLORS if c != "default"}


def safe_color(value):
    return value if isinstance(value, str) and value in COLORS else "default"


def rich_runs(items):
    result = []
    for item in items:
        ann = item.get("annotations") or {}
        run = {"text": item.get("plain_text") or ""}
        for key in ("bold", "italic", "underline", "strikethrough", "code"):
            if ann.get(key) is True:
                run[key] = True
        run["color"] = safe_color(ann.get("color"))
        # Do not export internal Notion mention/page links.
        url = item.get("href") if item.get("type") == "text" else None
        if isinstance(url, str):
            try:
                parsed = urllib.parse.urlsplit(url)
                if parsed.scheme in ("http", "https") and parsed.hostname and not parsed.username and not parsed.password:
                    if parsed.hostname not in ("notion.so", "notion.site") and not parsed.hostname.endswith((".notion.so", ".notion.site")):
                        run["href"] = url
            except ValueError:
                pass
        result.append(run)
    return result


def body_blocks(parent_id, depth=0):
    if depth > 10:
        raise ValueError("Too many nested Notion blocks")
    result = []
    supported = {"paragraph", "heading_1", "heading_2", "heading_3", "quote",
                 "callout", "code", "toggle", "bulleted_list_item",
                 "numbered_list_item", "to_do", "divider"}
    for block in pages("GET", f"blocks/{parent_id}/children"):
        kind = block.get("type") or ""
        if kind not in supported and kind not in ("column_list", "column"):
            raise ValueError(f"Unsupported Notion block type: {kind}; refusing incomplete publication")
        children = body_blocks(block["id"], depth + 1) if block.get("has_children") else []
        if kind not in supported:
            result.extend(children)
            continue
        data = block.get(kind) or {}
        row = {"type": kind, "runs": rich_runs(data.get("rich_text") or []), "color": safe_color(data.get("color"))}
        if kind == "to_do":
            row["checked"] = data.get("checked") is True
        if children:
            row["children"] = children
        result.append(row)
    return result


def plain_blocks(blocks):
    result = []
    for block in blocks:
        kind = block["type"]
        line = "".join(r["text"] for r in block["runs"])
        if kind in ("bulleted_list_item", "numbered_list_item"):
            line = "• " + line
        if kind == "to_do":
            line = ("☑ " if block.get("checked") else "☐ ") + line
        if kind == "divider":
            line = "——"
        result.append(line)
        if block.get("children"):
            result.append(plain_blocks(block["children"]))
    return "\n\n".join(result)


def body_text(parent_id, depth=0):
    return plain_blocks(body_blocks(parent_id, depth))


def youtube_video_id(value):
    """Accept only known YouTube video URL formats, never arbitrary embeds."""
    try:
        u = urllib.parse.urlsplit(str(value or '').strip())
        if u.scheme != 'https' or u.username or u.password or u.port not in (None, 443):
            return None
        host = u.hostname
        parts = u.path.strip('/').split('/')
        if host == 'youtu.be' and len(parts) == 1:
            video = parts[0]
        elif host in ('youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com') and u.path == '/watch':
            video = urllib.parse.parse_qs(u.query).get('v', [''])[0]
        elif host in ('youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com') and len(parts) == 2 and parts[0] in ('embed', 'shorts', 'live'):
            video = parts[1]
        else:
            return None
        return video if re.fullmatch(r'[A-Za-z0-9_-]{11}', video) else None
    except (ValueError, TypeError):
        return None


def soundtrack_from_properties(props):
    link = property_of(props, '音樂連結')
    video = youtube_video_id(link.get('url')) if link.get('type') == 'url' else None
    if not video:
        if link.get('url'):
            print('Warning: unsupported music URL; exporting chapter without music', flush=True)
        return None
    title = simple_text(property_of(props, '音樂名稱')).strip() or '本篇閱讀配樂'
    loop = property_of(props, '循環播放')
    return {'title': title, 'videoId': video, 'loop': loop.get('type') == 'checkbox' and loop.get('checkbox') is True}


def exported_chapter(page):
    props = page.get("properties") or {}
    slug = simple_text(property_of(props, "網站章節識別碼", "章節識別碼", "Slug", "slug")).strip()
    if not SAFE_SLUG.fullmatch(slug):
        raise ValueError("Published chapter needs a safe 網站章節識別碼")
    title = page_title(props)
    if not title:
        raise ValueError("Published chapter has no title")
    blocks = body_blocks(page["id"])
    content = plain_blocks(blocks)
    if not content.strip():
        raise ValueError("Published chapter has no readable body: check Notion page blocks")
    cp = property_of(props, "CP／配對", "CP / 配對", "CP/配對")
    cps = [x.get("name", "") for x in cp.get("multi_select") or []] if cp.get("type") == "multi_select" else []
    number = property_of(props, "章節順序").get("number")
    rating = simple_text(property_of(props, "閱讀分級"))
    return {
        "id": slug,
        "order": number if isinstance(number, (int, float)) else 999,
        "title": title,
        "content": content,
        "blocks": blocks,
        "cp": cps,
        "soundtrack": soundtrack_from_properties(props),
        "rating": "18+" if rating == "18+" else "一般",
        "published": True,
        "status": "已發佈",
    }


def resolve_data_source(database_id):
    configured = clean_id(os.environ.get("NOTION_DATA_SOURCE_ID", ""))
    if configured:
        if len(configured) != 32:
            raise RuntimeError("NOTION_DATA_SOURCE_ID must be 32 hex characters")
        return configured
    db = notion("GET", "databases/" + database_id)
    sources = db.get("data_sources") or []
    if len(sources) != 1:
        raise RuntimeError("Cannot choose Notion data source automatically; set NOTION_DATA_SOURCE_ID secret")
    return clean_id(sources[0].get("id"))


def main():
    for name in ("NOTION_TOKEN", "NOTION_DATABASE_ID", "NOTION_WORK_PAGE_ID"):
        if not os.environ.get(name, "").strip():
            raise RuntimeError(f"Missing Actions secret: {name}")
    db_id = clean_id(os.environ["NOTION_DATABASE_ID"])
    work_id = clean_id(os.environ["NOTION_WORK_PAGE_ID"])
    if len(db_id) != 32 or len(work_id) != 32:
        raise RuntimeError("Database ID or work page ID is invalid")
    work = notion("GET", "pages/" + work_id)
    work_code = simple_text(property_of(work.get("properties") or {}, "作品識別碼"))
    if work_code.strip() != WORK_CODE:
        raise RuntimeError("Work page 作品識別碼 is not bittersweet; stopped for safety")
    source_id = resolve_data_source(db_id)
    records = pages("POST", f"data_sources/{source_id}/query")
    selected = [p for p in records if is_public_page(p, work_id)]
    print(f"Database records: {len(records)}; public Double Shuffle chapters: {len(selected)}", flush=True)
    if not selected:
        raise RuntimeError("No published/visible chapters: not overwriting public data with empty JSON")
    output = []
    for n, page in enumerate(selected, 1):
        print(f"Reading published chapter {n}/{len(selected)}", flush=True)
        output.append(exported_chapter(page))
    output.sort(key=lambda x: (x["order"], x["title"]))
    slugs = [x["id"] for x in output]
    if len(slugs) != len(set(slugs)):
        raise RuntimeError("Duplicate chapter ID; stopped")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    temp = OUTPUT.with_suffix(".json.tmp")
    temp.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(OUTPUT)
    print(f"Published Double Shuffle chapters exported: {len(output)}", flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("Sync failed:", error)
        raise SystemExit(1)
