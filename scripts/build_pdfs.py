#!/usr/bin/env python3
"""Generate crisp, live-text vector Devanagari PDFs using headless Chromium."""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import re
import socketserver
import subprocess
import sys
import threading
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import sync_playwright

SIZES = ["A4", "A5", "A6", "A7", "A8"]
CUTOUT_SIZES = ["A7", "A8"]
EXPECTED_MM = {
    "A4": (210.0, 297.0),
    "A5": (148.0, 210.0),
    "A6": (105.0, 148.0),
    "A7": (74.0, 105.0),
    "A8": (52.0, 74.0),
}
DEVA_RE = re.compile(r"[\u0900-\u097F]")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:  # noqa: A002
        pass


def start_static_server(root: Path) -> tuple[socketserver.TCPServer, int]:
    handler = functools.partial(QuietHandler, directory=str(root))
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def verify_pdf(pdf_path: Path, expected_size: str) -> None:
    info = subprocess.run(
        ["pdfinfo", str(pdf_path)],
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    m = re.search(r"Page size:\s+([\d.]+)\s+x\s+([\d.]+)\s+pts", info)
    if not m:
        raise RuntimeError(f"Could not read page size from {pdf_path}: {info}")
    w_mm = float(m.group(1)) * 25.4 / 72.0
    h_mm = float(m.group(2)) * 25.4 / 72.0
    exp_w, exp_h = EXPECTED_MM[expected_size]
    if abs(w_mm - exp_w) > 1.5 or abs(h_mm - exp_h) > 1.5:
        raise RuntimeError(
            f"{pdf_path.name}: expected {exp_w}x{exp_h}mm ({expected_size}), "
            f"got {w_mm:.1f}x{h_mm:.1f}mm"
        )

    text = subprocess.run(
        ["pdftotext", str(pdf_path), "-"],
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    deva_chars = len(DEVA_RE.findall(text))
    if deva_chars < 5:
        raise RuntimeError(
            f"{pdf_path.name}: expected live Devanagari text, found only {deva_chars} chars"
        )
    print(f"[OK] {pdf_path.name}: {w_mm:.1f}x{h_mm:.1f}mm, {deva_chars} live Devanagari chars")


def song_has_roman(s: dict) -> bool:
    return bool(s.get("romanStanzas"))


def song_has_notes(s: dict) -> bool:
    return bool(s.get("summary") or s.get("note") or s.get("pronunciationNotes"))


def build_pdfs(root: Path, out_dir: Path, verify: bool = False) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    songs_dir = out_dir / "songs"
    songs_dir.mkdir(parents=True, exist_ok=True)

    data = json.loads((root / "data" / "shabads.json").read_text(encoding="utf-8"))
    shabads = data["shabads"]
    collections = data["collections"]
    all_ids = [s["id"] for s in shabads]
    gurbani_ids = [s["id"] for s in shabads if (s.get("tradition") or "gurbani") == "gurbani"]
    bhajan_ids = [s["id"] for s in shabads if s.get("tradition") == "bhajan"]

    groups = [
        ("all", all_ids),
        ("gurbani", gurbani_ids),
        ("bhajan", bhajan_ids),
    ]
    for col in collections:
        cid = col["id"]
        cids = [s["id"] for s in shabads if s.get("collection") == cid]
        if cids:
            groups.append((cid, cids))

    httpd, port = start_static_server(root)
    manifest_files: dict[str, str] = {}

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page()
            page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
            page.wait_for_function("() => Boolean(window.GURBANI_DATA && window.__RENDER_PRINT_JOB__)")
            page.evaluate(
                """async () => {
                  if (document.fonts) {
                    await Promise.allSettled([
                      document.fonts.load('400 16px "Noto Serif Devanagari"'),
                      document.fonts.load('700 16px "Noto Serif Devanagari"'),
                      document.fonts.ready
                    ]);
                  }
                }"""
            )
            page.emulate_media(media="print")

            def render_and_save(opts: dict, rel_path: str, manifest_key: str) -> None:
                dest = out_dir / rel_path
                dest.parent.mkdir(parents=True, exist_ok=True)
                page.evaluate("o => window.__RENDER_PRINT_JOB__(o)", opts)
                page.evaluate(
                    "() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"
                )
                page.pdf(
                    path=str(dest),
                    print_background=True,
                    prefer_css_page_size=True,
                )
                manifest_files[manifest_key] = f"pdfs/{rel_path}"

            # 1. Individual song PDFs (A4, A5, A6, A7, A8) + Roman & Notes toggle variants
            for idx, s in enumerate(shabads, 1):
                sid = s["id"]
                has_roman = song_has_roman(s)
                has_notes = song_has_notes(s)
                for size in SIZES:
                    is_pocket = size in CUTOUT_SIZES
                    default_notes = not is_pocket
                    base_opts = {
                        "songIds": [sid],
                        "pageSize": size,
                        "cutout": False,
                        "pageBreak": "flow",
                        "scale": 1,
                        "includeMeta": True,
                        "includeHeader": True,
                    }
                    # Default variant
                    render_and_save(
                        {**base_opts, "includeRoman": False, "includeNotes": default_notes},
                        f"songs/{sid}-{size}.pdf",
                        f"song:{sid}:{size}",
                    )
                    # Roman variant (only for songs that have romanStanzas)
                    if has_roman:
                        render_and_save(
                            {**base_opts, "includeRoman": True, "includeNotes": default_notes},
                            f"songs/{sid}-{size}-roman.pdf",
                            f"song:{sid}:{size}:roman",
                        )
                    # Inverted notes variant (only for songs that have notes/summary)
                    if has_notes:
                        alt_notes = not default_notes
                        notes_tag = "notes" if alt_notes else "no-notes"
                        render_and_save(
                            {**base_opts, "includeRoman": False, "includeNotes": alt_notes},
                            f"songs/{sid}-{size}-{notes_tag}.pdf",
                            f"song:{sid}:{size}:{notes_tag}",
                        )
                        if has_roman:
                            render_and_save(
                                {**base_opts, "includeRoman": True, "includeNotes": alt_notes},
                                f"songs/{sid}-{size}-roman-{notes_tag}.pdf",
                                f"song:{sid}:{size}:roman-{notes_tag}",
                            )
                if idx % 12 == 0 or idx == len(shabads):
                    print(f"Rendered single songs: {idx}/{len(shabads)}")

            # 2. Group PDFs (all, gurbani, bhajan, plus all 8 collections)
            for gname, gids in groups:
                for size in SIZES:
                    is_pocket = size in CUTOUT_SIZES
                    for mode in ("flow", "per-song"):
                        suffix = "" if mode == "flow" else "-per-song"
                        render_and_save(
                            {
                                "songIds": gids,
                                "pageSize": size,
                                "cutout": False,
                                "pageBreak": mode,
                                "scale": 1,
                                "includeMeta": True,
                                "includeRoman": False,
                                "includeNotes": not is_pocket,
                                "includeHeader": True,
                            },
                            f"{gname}-{size}{suffix}.pdf",
                            f"group:{gname}:{size}:{mode}",
                        )
                for size in CUTOUT_SIZES:
                    render_and_save(
                        {
                            "songIds": gids,
                            "pageSize": size,
                            "cutout": True,
                            "pageBreak": "flow",
                            "scale": 1,
                            "includeMeta": True,
                            "includeRoman": False,
                            "includeNotes": False,
                            "includeHeader": True,
                        },
                        f"{gname}-{size}-cutout.pdf",
                        f"group:{gname}:{size}:cutout",
                    )
                print(f"Rendered group PDFs: {gname} ({len(gids)} songs)")

            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()

    manifest = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "count": len(manifest_files),
        "files": manifest_files,
    }
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(manifest_files)} PDFs + manifest.json to {out_dir}")

    if verify:
        sample_id = all_ids[0]
        for size in SIZES:
            verify_pdf(songs_dir / f"{sample_id}-{size}.pdf", size)
        verify_pdf(songs_dir / "main-banjaran-raam-ki-A4-roman.pdf", "A4")
        verify_pdf(out_dir / "all-A4.pdf", "A4")
        verify_pdf(out_dir / "all-A6.pdf", "A6")
        verify_pdf(out_dir / "aarti-bhajan-A5.pdf", "A5")
        verify_pdf(out_dir / "mantras-shlokas-A7-cutout.pdf", "A4")
        verify_pdf(out_dir / "all-A7-cutout.pdf", "A4")
        verify_pdf(out_dir / "all-A8-cutout.pdf", "A4")
        verify_pdf(songs_dir / "om-jai-jagdish-hare-A4.pdf", "A4")
        verify_pdf(songs_dir / "om-jai-jagdish-hare-A6.pdf", "A6")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent.parent)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    build_pdfs(args.root.resolve(), args.out.resolve(), verify=args.verify)
    return 0


if __name__ == "__main__":
    sys.exit(main())
