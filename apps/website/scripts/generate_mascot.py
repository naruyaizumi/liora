from pathlib import Path
import json
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]
SIZE = 16
PALETTE = {
    ".": (0, 0, 0, 0),
    "o": (8, 13, 20, 255),
    "b": (100, 216, 255, 255),
    "d": (7, 95, 127, 255),
    "l": (165, 232, 255, 255),
    "w": (244, 235, 216, 255),
    "a": (255, 200, 87, 255),
    "m": (94, 224, 160, 255),
    "r": (255, 123, 114, 255),
    "s": (145, 162, 184, 255),
}
STATES = {
    "idle": (2, 500, True),
    "walk": (4, 140, True),
    "run": (4, 90, True),
    "jump": (2, 180, False),
    "climb": (2, 180, True),
    "fall": (2, 140, True),
    "celebrate": (2, 160, True),
    "think": (2, 400, True),
    "speak": (2, 220, True),
    "sleep": (2, 800, True),
    "react": (2, 180, False),
    "rocket": (2, 120, True),
}


def image():
    return [["." for _ in range(SIZE)] for _ in range(SIZE)]


def rect(img, x, y, width, height, color):
    for yy in range(max(0, y), min(SIZE, y + height)):
        for xx in range(max(0, x), min(SIZE, x + width)):
            img[yy][xx] = color


def pixels(img, points, color):
    for x, y in points:
        rect(img, x, y, 1, 1, color)


def draw_tail(img, state, frame, dx, dy):
    wag = (-1, 0, 0, 0)[frame % 4]
    if state == "run":
        rect(img, 10 + dx, 8 + dy, 6, 3, "o")
        rect(img, 11 + dx, 9 + dy, 5, 1, "b")
        rect(img, 14 + dx, 7 + dy, 2, 2, "a")
    elif state == "climb":
        rect(img, 11 + dx, 10 + dy, 4, 6, "o")
        rect(img, 12 + dx, 10 + dy, 2, 5, "d")
        rect(img, 12 + dx, 14 + dy, 2, 2, "a")
    elif state == "fall":
        rect(img, 12 + dx, 1 + dy, 3, 8, "o")
        rect(img, 13 + dx, 2 + dy, 1, 6, "b")
        rect(img, 12 + dx, 1 + dy, 3, 2, "a")
    else:
        x = wag if state in ("idle", "celebrate", "react") else 0
        rect(img, 11 + dx + x, 12 + dy, 5, 3, "o")
        rect(img, 13 + dx + x, 5 + dy, 3, 9, "o")
        rect(img, 10 + dx + x, 3 + dy, 5, 3, "o")
        rect(img, 9 + dx + x, 0 + dy, 3, 4, "o")
        rect(img, 12 + dx + x, 12 + dy, 3, 1, "a")
        rect(img, 14 + dx + x, 6 + dy, 1, 6, "a")
        rect(img, 11 + dx + x, 4 + dy, 3, 1, "a")
        rect(img, 10 + dx + x, 1 + dy, 1, 2, "b")


def draw_rocket(img, frame):
    rect(img, 6, 10, 4, 2, "w")
    rect(img, 4, 12, 8, 2, "o")
    rect(img, 5, 12, 6, 1, "w")
    rect(img, 7, 12, 2, 1, "b")
    rect(img, 2, 12, 3, 2, "d")
    rect(img, 11, 12, 3, 2, "d")
    rect(img, 6, 14, 4, 1, "a" if frame % 2 == 0 else "b")
    pixels(img, ((5, 14), (10, 14)), "r")


def draw_ladder(img):
    rect(img, 0, 1, 1, 15, "s")
    rect(img, 2, 1, 1, 15, "s")
    for y in (2, 5, 8, 11, 14):
        rect(img, 0, y, 3, 1, "s")


def draw_fox(state, frame):
    img = image()
    if state == "climb":
        draw_ladder(img)
    if state == "rocket":
        draw_rocket(img, frame)

    dy = {
        "jump": -2,
        "celebrate": -1 - (frame % 2),
        "sleep": 1,
        "rocket": -2,
        "climb": -1,
    }.get(state, 0)
    dx = -1 if state == "run" else 0
    draw_tail(img, state, frame, dx, dy)

    if state not in ("sleep", "rocket"):
        leg_sets = {
            "idle": ((5, 13), (9, 13)),
            "walk": (((4, 13), (10, 12)), ((6, 12), (8, 13)), ((5, 13), (9, 13)), ((10, 13), (4, 12)))[frame % 4],
            "run": (((3, 13), (11, 12)), ((5, 12), (9, 13)), ((4, 13), (10, 12)), ((11, 13), (3, 12)))[frame % 4],
            "jump": ((5, 12), (9, 12)),
            "climb": (((5, 12), (9, 13)), ((5, 13), (9, 12)))[frame % 2],
            "fall": ((3, 13), (11, 13)),
            "celebrate": ((4, 13), (10, 13)),
            "react": ((4, 13), (10, 13)),
        }
        legs = leg_sets.get(state, ((5, 13), (9, 13)))
        for lx, ly in legs:
            rect(img, lx + dx, ly + dy, 2, 3, "o")
            rect(img, lx + dx, ly + dy, 2, 1, "d")

    rect(img, 4 + dx, 9 + dy, 8, 5, "o")
    rect(img, 5 + dx, 10 + dy, 6, 3, "d")
    rect(img, 4 + dx, 9 + dy, 8, 2, "a")
    rect(img, 3 + dx, 10 + dy, 2, 3, "a")

    rect(img, 4 + dx, 0 + dy, 3, 4, "o")
    rect(img, 9 + dx, 0 + dy, 3, 4, "o")
    rect(img, 5 + dx, 1 + dy, 1, 2, "a")
    rect(img, 10 + dx, 1 + dy, 1, 2, "a")
    rect(img, 3 + dx, 2 + dy, 9, 8, "o")
    rect(img, 4 + dx, 3 + dy, 7, 6, "b")
    rect(img, 4 + dx, 8 + dy, 7, 1, "d")
    rect(img, 5 + dx, 6 + dy, 6, 3, "w")
    rect(img, 9 + dx, 6 + dy, 2, 2, "o")

    if state == "sleep" or (state == "idle" and frame % 2 == 1):
        rect(img, 5 + dx, 5 + dy, 2, 1, "o")
        rect(img, 9 + dx, 5 + dy, 2, 1, "o")
    elif state == "celebrate":
        pixels(img, ((5 + dx, 5 + dy), (6 + dx, 4 + dy), (9 + dx, 4 + dy), (10 + dx, 5 + dy)), "o")
    elif state == "think":
        rect(img, 5 + dx, 4 + dy, 2, 2, "o")
        rect(img, 9 + dx, 5 + dy, 2, 2, "o")
    elif state == "react":
        rect(img, 5 + dx, 4 + dy, 2, 3, "w")
        rect(img, 9 + dx, 4 + dy, 2, 3, "w")
        pixels(img, ((5 + dx, 5 + dy), (9 + dx, 5 + dy)), "o")
    else:
        rect(img, 5 + dx, 5 + dy, 2, 2, "o")
        rect(img, 9 + dx, 5 + dy, 2, 2, "o")
        pixels(img, ((5 + dx, 5 + dy), (9 + dx, 5 + dy)), "l")

    if state in ("speak", "fall") and frame % 2 == 0:
        rect(img, 7 + dx, 8 + dy, 3, 2, "o")
        rect(img, 8 + dx, 8 + dy, 1, 1, "r")
    elif state == "think":
        rect(img, 7 + dx, 8 + dy, 3, 1, "s")
    elif state != "sleep":
        rect(img, 8 + dx, 8 + dy, 1, 1, "o")

    if state == "run":
        for y in (4, 7, 10):
            rect(img, 0, y, 3, 1, "m")
    elif state == "fall":
        for y in (3, 6, 9):
            rect(img, 0, y, 3, 1, "s")
    elif state == "think":
        pixels(img, ((13, 2), (14, 1), (13, 0)), "s")
    elif state == "speak":
        pixels(img, ((13, 4), (14, 6), (13, 8)), "a")
    elif state == "sleep":
        pixels(img, ((12, 3), (14, 2), (13, 0)), "s")
    elif state == "react":
        pixels(img, ((1, 2), (14, 1), (1, 8), (14, 8)), "a")
    elif state == "celebrate":
        confetti = ((1, 1), (14, 2), (0, 7), (15, 7))
        for index, (x, y) in enumerate(confetti):
            rect(img, x, y + (frame % 2), 1, 1, ("a", "m", "b")[index % 3])

    return ["".join(row) for row in img]


def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)


def write_png(path, width, height, rgba):
    raw = b"".join(b"\x00" + bytes(rgba[y * width * 4:(y + 1) * width * 4]) for y in range(height))
    data = b"\x89PNG\r\n\x1a\n"
    data += chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
    data += chunk(b"IDAT", zlib.compress(raw, 9))
    data += chunk(b"IEND", b"")
    path.write_bytes(data)


def main():
    frames = []
    for state, (count, duration, loop) in STATES.items():
        for index in range(count):
            frames.append({
                "state": state,
                "index": index,
                "duration": duration,
                "loop": loop,
                "pixels": draw_fox(state, index),
            })

    columns = 8
    cell = 24
    rows = (len(frames) + columns - 1) // columns
    width = columns * cell
    height = rows * cell
    rgba = bytearray(width * height * 4)
    public_frames = []

    for index, frame in enumerate(frames):
        assert len(frame["pixels"]) == SIZE
        assert all(len(row) == SIZE for row in frame["pixels"])
        cell_x = (index % columns) * cell
        cell_y = (index // columns) * cell
        x = cell_x + 4
        y = cell_y + 4
        for yy, row in enumerate(frame["pixels"]):
            for xx, value in enumerate(row):
                offset = ((y + yy) * width + x + xx) * 4
                rgba[offset:offset + 4] = bytes(PALETTE[value])
        public_frames.append({
            "state": frame["state"],
            "index": frame["index"],
            "duration": frame["duration"],
            "loop": frame["loop"],
            "x": x,
            "y": y,
            "width": SIZE,
            "height": SIZE,
        })

    source = {
        "name": "Lio signal-fox atlas",
        "frameWidth": SIZE,
        "frameHeight": SIZE,
        "palette": {key: "#" + "".join(f"{channel:02x}" for channel in value[:3]) for key, value in PALETTE.items() if key != "."},
        "frames": frames,
    }
    metadata = {
        "name": source["name"],
        "image": "/sprites/liora-mascot.png",
        "frameWidth": SIZE,
        "frameHeight": SIZE,
        "atlasWidth": width,
        "atlasHeight": height,
        "frames": public_frames,
    }

    source_path = ROOT / "src/lib/mascot/sprites.json"
    source_path.parent.mkdir(parents=True, exist_ok=True)
    source_path.write_text(json.dumps(source, indent=4) + "\n", encoding="utf-8")
    public_dir = ROOT / "public/sprites"
    public_dir.mkdir(parents=True, exist_ok=True)
    (public_dir / "liora-mascot-atlas.json").write_text(json.dumps(metadata, indent=4) + "\n", encoding="utf-8")
    write_png(public_dir / "liora-mascot.png", width, height, rgba)
    idle_rgba = bytearray(SIZE * SIZE * 4)
    for yy, row in enumerate(frames[0]["pixels"]):
        for xx, value in enumerate(row):
            offset = (yy * SIZE + xx) * 4
            idle_rgba[offset:offset + 4] = bytes(PALETTE[value])
    write_png(public_dir / "liora-idle.png", SIZE, SIZE, idle_rgba)
    print(f"Generated {len(frames)} frames in {width}x{height} atlas")


if __name__ == "__main__":
    main()
