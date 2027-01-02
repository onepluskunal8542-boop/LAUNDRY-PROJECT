"""Generate LaundryDesk brand assets deterministically (no external image sources)."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).parent
FOREST = (23, 63, 53, 255)       # #173F35
FOREST_DARK = (16, 46, 39, 255)  # #102E27
WHITE = (255, 255, 255, 255)
GOLD = (198, 166, 107, 255)      # #C6A66B
SS = 4  # supersampling factor


def shirt_polygon(scale: float, cx: float, cy: float) -> list[tuple[float, float]]:
    """A simple, recognisable T-shirt outline centred at (cx, cy)."""
    pts = [
        (-0.34, -0.28), (-0.16, -0.38), (-0.09, -0.28), (0.09, -0.28),
        (0.16, -0.38), (0.34, -0.28), (0.44, -0.06), (0.31, 0.02),
        (0.26, -0.07), (0.26, 0.38), (-0.26, 0.38), (-0.26, -0.07),
        (-0.31, 0.02), (-0.44, -0.06),
    ]
    return [(cx + x * scale, cy + y * scale) for x, y in pts]


def make_icon(size: int = 1024, rounded: bool = True, bg: tuple = FOREST) -> Image.Image:
    s = size * SS
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if rounded:
        d.rounded_rectangle((0, 0, s - 1, s - 1), radius=int(s * 0.22), fill=bg)
    else:
        d.rectangle((0, 0, s - 1, s - 1), fill=bg)

    cx, cy, scale = s / 2, s * 0.51, s * 0.95
    d.polygon(shirt_polygon(scale, cx, cy), fill=WHITE)
    # Small laundry token tag accent on the shirt
    tag = (cx + scale * 0.08, cy + scale * 0.10, cx + scale * 0.19, cy + scale * 0.22)
    d.rounded_rectangle(tag, radius=int(s * 0.014), fill=FOREST)
    d.ellipse((cx + scale * 0.115, cy + scale * 0.145, cx + scale * 0.155, cy + scale * 0.185), fill=GOLD)
    return img.resize((size, size), Image.Resampling.LANCZOS)


def make_splash() -> Image.Image:
    w, h = 1080 * SS, 1920 * SS
    img = Image.new("RGBA", (w, h), FOREST)
    icon = make_icon(int(240 * SS), rounded=True, bg=FOREST)
    iw, ih = icon.size
    img.alpha_composite(icon, ((w - iw) // 2, int(h * 0.42) - ih // 2))
    return img.resize((1080, 1920), Image.Resampling.LANCZOS)


def main() -> None:
    make_icon().save(OUT / "icon.png")
    make_icon(rounded=False, bg=FOREST_DARK).save(OUT / "adaptive-icon.png")
    make_icon(size=48, rounded=True).save(OUT / "favicon.png")
    make_splash().save(OUT / "splash.png")
    (OUT / "logo.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">'
        '<rect width="128" height="128" rx="28" fill="#173F35"/>'
        '<path d="M43 30 L55 24 Q64 31 73 24 L85 30 L101 43 L91 56 L84 50 L84 101 L44 101 L44 50 L37 56 L27 43 Z" fill="#FFFFFF"/>'
        '<rect x="72" y="58" width="14" height="14" rx="3" fill="#173F35"/>'
        '<circle cx="79" cy="65" r="3" fill="#C6A66B"/>'
        '</svg>\n',
        encoding="utf-8",
    )
    print("Brand assets written to", OUT)


if __name__ == "__main__":
    main()
