"""Extract the readable article bodies from Athlune's checked-in legal pages."""

import argparse
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit


class LegalPage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = {}
        self.article = False
        self.block = None
        self.href = None
        self.blocks = []
        self.draft_notice = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta" and attrs.get("name", "").startswith("athlune-legal-"):
            self.meta[attrs["name"]] = attrs.get("content")
        if set(attrs.get("class", "").split()) & {"draft", "review-note"}:
            self.draft_notice = True
        if tag == "article":
            self.article = True
        if self.article and tag in {"h2", "h3", "p", "li"}:
            self.block = {"kind": tag, "parts": []}
        if self.block and tag == "a":
            self.href = attrs.get("href")

    def handle_data(self, data):
        if self.block and data:
            parts = self.block["parts"]
            if parts and parts[-1].get("href") == self.href:
                parts[-1]["text"] += data
            else:
                part = {"text": data}
                if self.href:
                    part["href"] = self.href
                parts.append(part)

    def handle_endtag(self, tag):
        if tag == "a":
            self.href = None
        if self.block and self.block["kind"] == tag:
            self.blocks.append(self.block)
            self.block = None
        if tag == "article":
            self.article = False


def extract(folder, name):
    page = LegalPage()
    page.feed((folder / f"{name}.html").read_text(encoding="utf-8"))
    if not page.blocks:
        raise ValueError(f"No legal article in {name}.html")
    return page


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--published-base", help="Canonical HTTPS site URL from the approved deployment")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    folder = root / "athlune-legal"
    documents = {name: extract(folder, name) for name in ["privacy", "terms"]}
    status = {doc.meta.get("athlune-legal-status") for doc in documents.values()}
    approved = status == {"approved"}
    if not approved and status != {"draft"}:
        parser.error("Privacy and terms must have the same explicit publication status.")
    if approved:
        base = urlsplit(args.published_base or "")
        deletion = extract(folder, "delete-account")
        if base.scheme != "https" or not base.hostname or base.username or base.query or base.fragment:
            parser.error("An approved bundle needs its canonical public HTTPS site.")
        if deletion.meta.get("athlune-legal-status") != "approved" or any(
            doc.draft_notice for doc in [*documents.values(), deletion]
        ):
            parser.error("Resolve all draft and review notices before bundling an approved release.")
    elif args.published_base:
        parser.error("Use a published base only for approved documents.")
    output = {"status": "approved" if approved else "draft"}
    for name, page in documents.items():
        version = page.meta.get("athlune-legal-version") if approved else "draft-3.0.2"
        if approved and not re.fullmatch(r"\d{1,4}\.\d{1,4}\.\d{1,4}", version or ""):
            parser.error(f"Invalid approved version in {name}.html")
        output[name] = {"version": version, "blocks": page.blocks}
        if approved:
            output[name]["url"] = urljoin(args.published_base.rstrip("/") + "/", f"{name}.html")
    if approved:
        output["deletion"] = urljoin(args.published_base.rstrip("/") + "/", "delete-account.html")
    (root / "src/cloud/legalDocuments.json").write_text(
        json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
