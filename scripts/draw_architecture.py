"""Draw a high-contrast architecture diagram for the README."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "architecture.png"

W, H = 2000, 1480
BG = (255, 255, 255)
INK = (12, 16, 20)
MUTED = (40, 48, 54)
LINE = (20, 28, 32)
ACCENT = (8, 110, 92)
CARD = (245, 248, 247)
OPTIONAL = (232, 246, 241)
WHITE = (255, 255, 255)


def font(size: int, bold: bool = False):
    names = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for name in names:
        path = Path(name)
        if path.exists():
            return ImageFont.truetype(str(path), size)
    return ImageFont.load_default()


def box(draw, xy, fill, outline=LINE, width=4):
    draw.rounded_rectangle(xy, radius=22, fill=fill, outline=outline, width=width)


def text_size(draw, text, face):
    bbox = draw.textbbox((0, 0), text, font=face)
    return bbox[2] - bbox[0], bbox[3] - bbox[1]


def center_lines(draw, xy, lines, face, fill=INK, gap=10):
    x0, y0, x1, y1 = xy
    sizes = [text_size(draw, line, face) for line in lines]
    total = sum(h for _, h in sizes) + gap * (len(lines) - 1)
    y = (y0 + y1 - total) / 2
    for line, (tw, th) in zip(lines, sizes):
        draw.text(((x0 + x1 - tw) / 2, y), line, font=face, fill=fill)
        y += th + gap


def arrow_down(draw, x, y0, y1):
    draw.line([(x, y0), (x, y1 - 18)], fill=ACCENT, width=8)
    draw.polygon([(x, y1), (x - 14, y1 - 24), (x + 14, y1 - 24)], fill=ACCENT)


def step_badge(draw, x, y, number):
    draw.ellipse((x, y, x + 56, y + 56), fill=ACCENT)
    face = font(28, True)
    tw, th = text_size(draw, str(number), face)
    draw.text((x + (56 - tw) / 2, y + (56 - th) / 2 - 2), str(number), font=face, fill=WHITE)


def main():
    image = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(image)
    title = font(54, True)
    subtitle = font(26)
    heading = font(32, True)
    body = font(24)
    label = font(20, True)

    draw.text((70, 40), "HOW'D architecture", font=title, fill=INK)
    draw.text((70, 112), "Point at a finished detail. Replay the original moments that made it.", font=subtitle, fill=MUTED)

    box(draw, (360, 180, 1640, 310), CARD)
    step_badge(draw, 390, 217, 1)
    center_lines(draw, (460, 190, 1610, 300), ["Learner selects a detail", "A drawing, interface, or equation"], heading)

    arrow_down(draw, 1000, 310, 360)

    box(draw, (70, 370, 960, 560), CARD)
    draw.text((100, 392), "WEB DEMO", font=label, fill=ACCENT)
    center_lines(draw, (100, 430, 930, 540), ["Watch real recordings", "Then click a detail yourself", "No account and no API key"], body)

    box(draw, (1040, 370, 1930, 560), CARD)
    draw.text((1070, 392), "CHROME EXTENSION", font=label, fill=ACCENT)
    center_lines(draw, (1070, 430, 1900, 540), ["Scan a YouTube tutorial", "Quick scan or scan from start", "Replay stays on the original video"], body)

    arrow_down(draw, 1000, 560, 610)

    box(draw, (220, 620, 1780, 760), CARD)
    step_badge(draw, 250, 662, 2)
    center_lines(draw, (330, 635, 1750, 745), ["Local vision finds visible changes", "Time and place come from the recording, not from a model"], heading)

    arrow_down(draw, 1000, 760, 810)

    box(draw, (220, 820, 1780, 960), CARD)
    step_badge(draw, 250, 862, 3)
    center_lines(draw, (330, 835, 1750, 945), ["Keep only clips that touch the selection", "The lesson is a playlist of original source intervals"], heading)

    arrow_down(draw, 1000, 960, 1000)
    draw.line([(675, 1000), (1625, 1000)], fill=ACCENT, width=8)
    arrow_down(draw, 675, 1000, 1020)
    arrow_down(draw, 1625, 1000, 1020)

    box(draw, (70, 1020, 1280, 1240), OPTIONAL, outline=ACCENT, width=5)
    draw.text((100, 1044), "OPTIONAL AI  ·  OpenAI", font=label, fill=ACCENT)
    center_lines(
        draw,
        (100, 1088, 1250, 1218),
        [
            "The learner opts in before any crop is sent.",
            "AI may label or rank visible changes.",
            "It never invents timestamps. Replay works if AI is off.",
        ],
        body,
    )

    box(draw, (1320, 1020, 1930, 1240), CARD)
    step_badge(draw, 1350, 1102, 4)
    center_lines(draw, (1420, 1060, 1900, 1200), ["Replay", "Original footage", "Source times stay intact"], heading)

    draw.text((70, 1290), "Rule: recorded pixels own time and place. AI may describe evidence. It cannot invent missing frames.", font=body, fill=INK)
    draw.text((70, 1340), "Live demo: https://how-d.vercel.app", font=body, fill=INK)
    draw.text((70, 1384), "Source: https://github.com/ijatinydv/How-D", font=body, fill=INK)
    draw.text((70, 1428), "Optional hosted guide: https://howd.onrender.com", font=body, fill=INK)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    image.save(OUT, "PNG")
    print(OUT)


if __name__ == "__main__":
    main()
