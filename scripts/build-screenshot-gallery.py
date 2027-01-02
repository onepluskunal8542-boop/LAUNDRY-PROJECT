#!/usr/bin/env python3
"""Build docs/screenshots/redesign/gallery.html from the PNGs in the same folder.

Each screen is embedded as a base64 data URI so the gallery is a single self-contained
file that renders without network access (phone browser, in-app preview, or offline).
Run from anywhere:  python3 scripts/build-screenshot-gallery.py
"""
from __future__ import annotations

import base64
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "docs" / "screenshots" / "redesign"
OUT = SHOTS / "gallery.html"

CAPTIONS = {
    "01": "Login",
    "02": "Home dashboard",
    "03": "Orders list",
    "04": "New order",
    "05": "Order created",
    "06": "Order details",
    "07": "UPI QR on order",
    "08": "Record payment",
    "09": "Payment recorded",
    "10": "Close order",
    "11": "Order closed",
    "12": "Settings",
    "13": "Settings — UPI QR upload",
    "14": "Orders with no results",
    "15": "Network error state",
    "16": "Order search",
    "17": "Reset password",
    "18": "Settings — receipts",
    "19": "Crash recovery screen",
    "20": "Settings — diagnostics",
    "21": "Order details — collect entry point",
    "22": "Payment window — CASH",
    "23": "Payment window — UPI QR (large, uncropped)",
    "24": "UPI verification confirmation",
    "25": "Payment window — fully paid, close order",
    "26": "Payment window — closed, share delivery confirmation",
}


def build() -> pathlib.Path:
    files = sorted(SHOTS.glob("*.png"))
    cards = []
    for path in files:
        key = path.name.split("-", 1)[0]
        caption = CAPTIONS.get(key, path.stem.replace("-", " ").title())
        data = base64.b64encode(path.read_bytes()).decode()
        cards.append(
            f"""
    <figure class="shot">
      <img alt="{caption}" src="data:image/png;base64,{data}" loading="lazy" />
      <figcaption><strong>{key}</strong> {caption}</figcaption>
    </figure>"""
        )

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>LaundryDesk — screen gallery</title>
<style>
  :root {{
    --forest: #173F35;
    --forest-dark: #102E27;
    --ivory: #F7F5EF;
    --gold: #C6A66B;
    --charcoal: #252B29;
    --muted: #68736D;
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0;
    padding: 32px 20px 64px;
    background: var(--ivory);
    color: var(--charcoal);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
  }}
  header {{ max-width: 1180px; margin: 0 auto 28px; }}
  h1 {{ margin: 0 0 6px; font-size: 26px; letter-spacing: -0.4px; }}
  p.sub {{ margin: 0; color: var(--muted); font-size: 14px; }}
  .rule {{ width: 56px; height: 3px; background: var(--gold); margin: 18px 0 0; border-radius: 2px; }}
  .grid {{
    max-width: 1180px;
    margin: 0 auto;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 22px;
  }}
  figure.shot {{
    margin: 0;
    background: #fff;
    border: 1px solid #E8E9E4;
    border-radius: 16px;
    padding: 10px;
    box-shadow: 0 4px 14px rgba(16, 46, 39, 0.06);
  }}
  figure.shot img {{ width: 100%; display: block; border-radius: 10px; }}
  figcaption {{ font-size: 12.5px; color: var(--muted); padding: 10px 4px 2px; }}
  figcaption strong {{ color: var(--forest); }}
</style>
</head>
<body>
  <header>
    <h1>LaundryDesk — screen gallery</h1>
    <p class="sub">{len(files)} captured screens · real data from the live shop · payment window and WhatsApp templates included</p>
    <div class="rule"></div>
  </header>
  <main class="grid">{''.join(cards)}
  </main>
</body>
</html>
"""
    OUT.write_text(html)
    return OUT


if __name__ == "__main__":
    path = build()
    print(f"wrote {path} ({path.stat().st_size / 1024:.0f} KB)")
