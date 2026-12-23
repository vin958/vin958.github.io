#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
图小盒 · 搜索引擎推送（可选，由定时工作流调用）

环境变量：
  SITE_URL          站点地址，如 https://img.example.com
  INDEXNOW_KEY      32 位十六进制密钥（IndexNow：Bing / Yandex / Naver 等共享）
  BAIDU_PUSH_TOKEN  百度搜索资源平台「普通收录 → API 提交」的 token（需要站点已验证）

未配置对应变量时自动跳过，不影响工作流其它步骤。
"""
import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITEMAP = next((c for c in (ROOT / "site" / "sitemap.xml", ROOT / "sitemap.xml") if c.exists()), ROOT / "site" / "sitemap.xml")


def site_urls():
    if not SITEMAP.exists():
        return []
    return re.findall(r"<loc>(.*?)</loc>", SITEMAP.read_text(encoding="utf-8"))


def post(url, data, headers, timeout=20):
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        body = resp.read().decode("utf-8", "ignore")
        return resp.status, body[:300]


def push_indexnow(site, key, urls):
    host = urllib.parse.urlparse(site).netloc
    payload = {
        "host": host,
        "key": key,
        "keyLocation": f"{site}/{key}.txt",
        "urlList": urls[:10000],
    }
    status, body = post(
        "https://api.indexnow.org/indexnow",
        json.dumps(payload).encode("utf-8"),
        {"Content-Type": "application/json; charset=utf-8"},
    )
    print(f"[indexnow] HTTP {status} {body}")


def push_baidu(site, token, urls):
    q = urllib.parse.urlencode({"site": site, "token": token})
    status, body = post(
        f"http://data.zz.baidu.com/urls?{q}",
        "\n".join(urls).encode("utf-8"),
        {"Content-Type": "text/plain"},
    )
    print(f"[baidu] HTTP {status} {body}")


def main():
    site = os.environ.get("SITE_URL", "").strip().rstrip("/")
    key = os.environ.get("INDEXNOW_KEY", "").strip()
    token = os.environ.get("BAIDU_PUSH_TOKEN", "").strip()
    urls = site_urls()
    if not site or not urls:
        print("[ping] 未设置 SITE_URL 或没有 sitemap，跳过推送")
        return
    print(f"[ping] 待推送 {len(urls)} 个 URL")
    if key:
        try:
            push_indexnow(site, key, urls)
        except Exception as e:  # noqa: BLE001
            print("[indexnow] 推送失败（忽略）:", e)
    else:
        print("[indexnow] 未配置 INDEXNOW_KEY，跳过")
    if token:
        try:
            push_baidu(site, token, urls)
        except Exception as e:  # noqa: BLE001
            print("[baidu] 推送失败（忽略）:", e)
    else:
        print("[baidu] 未配置 BAIDU_PUSH_TOKEN，跳过")


if __name__ == "__main__":
    main()