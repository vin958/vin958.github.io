#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
图小盒 · 自动迭代脚本

两个子命令：
  expand  —— 从 data/keywords.csv 取出状态为 new 的关键词，生成“同工具不同参数”的新落地页配置
             （写入 data/extra_pages.json，并把关键词标记为 published；之后跑 build.py 生效）
  report  —— 读取 data/metrics.csv（url,views,clicks → 可从 Cloudflare Web Analytics 导出整理），
             生成 data/report.md：哪些页面有流量值得加深、哪些页面零访问需要改标题或合并

用法：
  python3 scripts/iterate.py expand --limit 2
  python3 scripts/iterate.py report
"""
import argparse
import csv
import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import build as B  # noqa: E402  复用工具分类与 FAQ

DATA = B.DATA_DIR
KW_FILE = DATA / "keywords.csv"
EXTRA_FILE = DATA / "extra_pages.json"
METRICS_FILE = DATA / "metrics.csv"
REPORT_FILE = DATA / "report.md"


def load_json(path, default):
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            return default
    return default


def cmd_expand(limit):
    if not KW_FILE.exists():
        print("未找到 data/keywords.csv，跳过")
        return
    with KW_FILE.open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    extra = load_json(EXTRA_FILE, [])
    existing = {e.get("slug") for e in extra}

    used = 0
    for row in rows:
        if used >= limit:
            break
        if (row.get("status") or "new").strip().lower() != "new":
            continue
        keyword = (row.get("keyword") or "").strip()
        tool = (row.get("tool") or "").strip()
        slug = (row.get("slug") or "").strip().lower()
        if not keyword or tool not in B.STEPS or not slug or slug in existing:
            continue
        cat = (row.get("cat") or "").strip()
        if cat not in B.CATS:
            cat = "compress"
        try:
            params = json.loads(row.get("params") or "{}")
        except Exception:
            params = {}

        name = (row.get("name") or keyword).strip()
        page = {
            "slug": slug,
            "cat": cat,
            "tool": tool,
            "params": params,
            "name": name,
            "short": row.get("short", "在线工具"),
            "h1": row.get("h1") or keyword,
            "title": row.get("title") or f"{keyword}_在线免费工具 - {B.SITE_NAME}",
            "desc": row.get("desc") or f"免费在线{keyword}，浏览器本地处理，图片不上传，支持批量，打开即用。",
            "lede": row.get("desc") or f"在线{keyword}，免费、不上传，打开即用。",
            "body": (
                f"<p>这个页面是「{keyword}」的专用入口：打开即用，参数已经预填好，直接选择图片就能得到结果。</p>"
                f"<p>与前几个页面一样，所有处理都在浏览器本地完成，图片不上传、不排队、没有使用次数限制。</p>"
            ),
            "faqs": [
                [f"{keyword}会上传图片吗？", "不会。处理在浏览器本地完成，页面不包含上传接口。"]
            ],
        }
        extra.append(page)
        existing.add(slug)
        row["status"] = "published"
        row["published_at"] = date.today().isoformat()
        used += 1
        print(f"[expand] + {slug}  ({keyword})")

    if used == 0:
        print("[expand] 队列里没有可用的 new 关键词，保持现状")
        return
    EXTRA_FILE.write_text(json.dumps(extra, ensure_ascii=False, indent=2), encoding="utf-8")
    # 回写 keywords.csv 状态
    fieldnames = list(rows[0].keys()) if rows else []
    for extra_col in ("published_at",):
        if extra_col not in fieldnames:
            fieldnames.append(extra_col)
    with KW_FILE.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        w.writerows(rows)
    print(f"[expand] 新增 {used} 个页面配置 → {EXTRA_FILE}，接着运行 python3 scripts/build.py 生成页面")


def cmd_report():
    if not METRICS_FILE.exists():
        print("未找到 data/metrics.csv")
        return
    with METRICS_FILE.open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    stats = []
    for r in rows:
        url = (r.get("url") or r.get("path") or "").strip()
        if not url:
            continue
        try:
            views = int(float(r.get("views") or r.get("pageviews") or 0))
        except Exception:
            views = 0
        try:
            clicks = int(float(r.get("clicks") or 0))
        except Exception:
            clicks = 0
        stats.append((url, views, clicks))
    stats.sort(key=lambda x: -x[1])
    total = sum(s[1] for s in stats)
    lines = [
        f"# 站点流量复盘（{date.today().isoformat()}）",
        "",
        f"- 统计页面数：{len(stats)}，总浏览量：{total}",
        "",
        "## 有流量页面（优先加深：补 FAQ、加内链、扩充同参数版本）",
        "",
        "| 页面 | 浏览量 | 点击 | 建议 |",
        "| --- | ---: | ---: | --- |",
    ]
    for url, views, clicks in stats:
        if views > 0:
            tip = "TOP 页面：加内链入口（首页/相关工具）并扩充 FAQ" if views >= max(10, total * 0.1) else "保持，观察两周"
            lines.append(f"| {url} | {views} | {clicks} | {tip} |")
    lines += ["", "## 零流量页面（改标题 / 合并 / 换关键词重发）", ""]
    zero = [u for u, v, _ in stats if v == 0]
    if zero:
        lines += [f"- {u}" for u in zero]
    else:
        lines.append("- 暂无")
    lines += [
        "",
        "## 怎么用这份报告",
        "1. 有流量页：把首页和相关工具区优先链接过去，并补充 2-3 条真实问答；",
        "2. 零流量页：先改标题与首屏文案（换更口语化的搜索词），两周后仍为 0 则在 data/keywords.csv 加入新关键词；",
        "3. 把想新增的方向按 keywords.csv 格式填好（status=new），下次定时任务会自动生成并提交搜索引擎。",
    ]
    REPORT_FILE.write_text("\n".join(lines), encoding="utf-8")
    print(f"[report] 已生成 {REPORT_FILE}（{len(stats)} 行，总浏览量 {total}）")


def main():
    ap = argparse.ArgumentParser(description="图小盒自动迭代脚本")
    sub = ap.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("expand", help="从关键词队列扩展新页面")
    e.add_argument("--limit", type=int, default=2, help="本次最多新增几个页面（默认 2）")
    sub.add_parser("report", help="生成流量复盘报告")
    args = ap.parse_args()
    if args.cmd == "expand":
        cmd_expand(args.limit)
    elif args.cmd == "report":
        cmd_report()


if __name__ == "__main__":
    main()