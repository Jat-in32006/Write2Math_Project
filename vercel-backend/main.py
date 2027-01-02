"""Write2Math API using the fine-tuned TexTeller CPU model."""

from __future__ import annotations

import logging
import os
import re
import threading
from concurrent.futures import ThreadPoolExecutor
from http import HTTPStatus
from io import BytesIO
from pathlib import Path

import numpy as np
# Vercel's function filesystem is read-only outside /tmp. Keep all Hugging Face,
# telemetry, and ONNX writable state there before importing either runtime.
os.environ["HOME"] = "/tmp"
os.environ["XDG_CACHE_HOME"] = "/tmp/cache"
os.environ["HF_HOME"] = "/tmp/hf"
os.environ["HF_HUB_CACHE"] = "/tmp/hf/hub"
os.environ["HF_XET_CACHE"] = "/tmp/hf/xet"
os.environ["HF_HUB_DISABLE_XET"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"

from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

from texteller import MODEL_ID, get_engine


app = FastAPI(title="Write2Math TexTeller API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



def _balance_environments(latex: str) -> tuple[str, bool]:
    """Close missing \\begin{...} and drop stray \\end{...} so MathJax can render."""
    out: list[str] = []
    stack: list[str] = []
    position = 0
    changed = False
    while True:
        begin_at = latex.find("\\begin{", position)
        end_at = latex.find("\\end{", position)
        if begin_at == -1 and end_at == -1:
            break
        if begin_at != -1 and (end_at == -1 or begin_at < end_at):
            close = latex.find("}", begin_at + 7)
            if close == -1:
                break
            name = latex[begin_at + 7:close]
            out.append(latex[position:begin_at])
            stack.append(name)
            out.append(latex[begin_at:close + 1])
            position = close + 1
        else:
            close = latex.find("}", end_at + 5)
            if close == -1:
                break
            name = latex[end_at + 5:close]
            out.append(latex[position:end_at])
            if stack and stack[-1] == name:
                stack.pop()
                out.append(latex[end_at:close + 1])
            elif name in stack:
                while stack and stack[-1] != name:
                    out.append("\\end{" + stack.pop() + "}")
                    changed = True
                stack.pop()
                out.append(latex[end_at:close + 1])
            else:
                changed = True
            position = close + 1
    out.append(latex[position:])
    while stack:
        out.append("\\end{" + stack.pop() + "}")
        changed = True
    return "".join(out).strip(), changed


def _recognize(image: Image.Image) -> str:
    latex, _ = _balance_environments(get_engine().recognize(image.convert("RGB")))
    return latex


def _otsu_threshold(gray: np.ndarray) -> int:
    hist = np.bincount(gray.ravel(), minlength=256).astype(np.float64)
    total = hist.sum()
    weighted_total = float((np.arange(256) * hist).sum())
    weight_back = 0.0
    sum_back = 0.0
    best_variance = -1.0
    best_threshold = 160
    for value in range(256):
        weight_back += hist[value]
        if weight_back == 0:
            continue
        weight_fore = total - weight_back
        if weight_fore == 0:
            break
        sum_back += value * hist[value]
        mean_back = sum_back / weight_back
        mean_fore = (weighted_total - sum_back) / weight_fore
        variance = weight_back * weight_fore * (mean_back - mean_fore) ** 2
        if variance > best_variance:
            best_variance = variance
            best_threshold = value
    return int(min(220, max(90, best_threshold)))


def _remove_long_strokes(ink: np.ndarray) -> np.ndarray:
    """Drop notebook ruling, page borders, and long table lines from the mask."""
    height, width = ink.shape
    for row_index in range(height):
        row = ink[row_index]
        if not row.any():
            continue
        padded = np.pad(row.astype(np.int8), (1, 1))
        edges = np.diff(padded)
        starts = np.flatnonzero(edges == 1)
        ends = np.flatnonzero(edges == -1)
        if len(starts) and int(np.max(ends - starts)) >= round(width * 0.45):
            ink[row_index] = False
    for column_index in range(width):
        column = ink[:, column_index]
        if not column.any():
            continue
        padded = np.pad(column.astype(np.int8), (1, 1))
        edges = np.diff(padded)
        starts = np.flatnonzero(edges == 1)
        ends = np.flatnonzero(edges == -1)
        if len(starts) and int(np.max(ends - starts)) >= round(height * 0.45):
            ink[:, column_index] = False
    return ink


def _page_line_crops(image: Image.Image) -> list[tuple[Image.Image, tuple[int, int, int, int]]]:
    """Split a notebook page into handwritten rows and crop each row tightly.

    Each item is the row crop plus its box (left, top, right, bottom) on the page.
    """
    gray = np.asarray(image.convert("L"), dtype=np.uint8)
    height, width = gray.shape
    if height < 2 or width < 2:
        return [(image, (0, 0, image.width, image.height))]
    # A single recognized expression is nearly always wider than it is tall.
    # Page photos, even with desk margins, are square or portrait.
    # Keep that fast path for images with only one line, but do not reject a
    # wider image before checking whether it has several written rows.

    threshold = _otsu_threshold(gray)
    ink = gray <= threshold
    ink = _remove_long_strokes(ink.copy())

    row_ink = ink.sum(axis=1)
    active = row_ink >= max(2, round(width * 0.0015))
    active_rows = np.flatnonzero(active)
    if not len(active_rows):
        return [(image, (0, 0, image.width, image.height))]

    join_gap = max(5, round(height * 0.011))
    groups: list[tuple[int, int]] = []
    start = previous = int(active_rows[0])
    for row in active_rows[1:]:
        row = int(row)
        if row - previous > join_gap:
            groups.append((start, previous + 1))
            start = row
        previous = row
    groups.append((start, previous + 1))

    groups = [
        (top, bottom)
        for top, bottom in groups
        if bottom - top >= max(3, round(height * 0.003))
        and int(row_ink[top:bottom].sum()) >= max(5, round(width * 0.0015))
    ]
    if len(groups) < 2:
        return [(image, (0, 0, image.width, image.height))]

    content_columns = np.flatnonzero(ink.any(axis=0))
    if not len(content_columns):
        return [(image, (0, 0, image.width, image.height))]
    content_width = int(content_columns[-1] - content_columns[0] + 1)

    inks = [int(row_ink[top:bottom].sum()) for top, bottom in groups]
    heights = [bottom - top for top, bottom in groups]
    x_spans: list[tuple[int, int]] = []
    for top, bottom in groups:
        columns = np.flatnonzero(ink[top:bottom].any(axis=0))
        if len(columns):
            x_spans.append((int(columns[0]), int(columns[-1]) + 1))
        else:
            x_spans.append((0, 0))
    widths = [right - left for left, right in x_spans]

    max_height = max(heights)
    max_ink = max(inks)
    min_height = max(5, round(height * 0.008))
    substantial = [
        index for index, (top, bottom) in enumerate(groups)
        if heights[index] >= min_height
        and heights[index] >= round(max_height * 0.12)
        and widths[index] >= max(8, round(content_width * 0.12))
        and inks[index] >= max(8, round(max_ink * 0.03))
    ]
    if len(substantial) < 2:
        return [(image, (0, 0, image.width, image.height))]
    # A single expression can split into row bands (a fraction, a sum with a
    # subscript, or limits on an integral). Split only when the bands are far
    # enough apart to be separate written lines, or when both bands span most
    # of the image width like two full lines on a tightly cropped page.
    # Compare row gaps with the typical glyph height instead of the whole page
    # height, so tightly spaced lines on a full page still count as separate
    # rows. Parts of one expression (a fraction, limits on an integral, matrix
    # rows) sit much closer together than a third of a line height.
    sorted_heights = sorted(heights[index] for index in substantial)
    line_gap = max(6, round(sorted_heights[len(sorted_heights) // 2] * 0.3))
    if len(substantial) == 2:
        gap = groups[substantial[1]][0] - groups[substantial[0]][1]
        if not (
            all(widths[index] >= round(width * 0.7) for index in substantial)
            or gap >= line_gap
        ):
            return [(image, (0, 0, image.width, image.height))]
    if len(substantial) >= 3:
        gaps = [
            groups[substantial[index + 1]][0] - groups[substantial[index]][1]
            for index in range(len(substantial) - 1)
        ]
        if max(gaps, default=0) < line_gap:
            return [(image, (0, 0, image.width, image.height))]

    # Attach dots, accents, and small marks to the closest real line when the
    # mark sits just above or below that line. Ignore stray marks far away.
    substantial_set = set(substantial)
    merged = {index: [groups[index][0], groups[index][1], x_spans[index][0], x_spans[index][1]]
              for index in substantial}
    max_mark_gap = max(8, round(height * 0.025))
    for index, (top, bottom) in enumerate(groups):
        if index in substantial_set:
            continue
        candidates = []
        for target in substantial:
            target_top, target_bottom = groups[target]
            gap = max(0, target_top - bottom, top - target_bottom)
            candidates.append((gap, target))
        if not candidates:
            continue
        gap, target = min(candidates)
        if gap > max_mark_gap:
            continue
        merged[target][0] = min(merged[target][0], top)
        merged[target][1] = max(merged[target][1], bottom)
        if widths[index]:
            merged[target][2] = min(merged[target][2], x_spans[index][0])
            merged[target][3] = max(merged[target][3], x_spans[index][1])

    bands = [tuple(merged[index]) for index in sorted(merged)]
    if len(bands) < 2:
        return [(image, (0, 0, image.width, image.height))]

    crops: list[Image.Image] = []
    for index, (top, bottom, left, right) in enumerate(bands):
        gap_above = top - bands[index - 1][1] if index else height
        gap_below = bands[index + 1][0] - bottom if index + 1 < len(bands) else height
        pad_y = max(6, round((bottom - top) * 0.25))
        crop_top = max(0, top - min(pad_y, max(0, gap_above // 2)))
        crop_bottom = min(height, bottom + min(pad_y, max(0, gap_below // 2)))
        pad_x = max(10, round((bottom - top) * 0.6))
        crop_left = max(0, left - pad_x)
        crop_right = min(width, right + pad_x)
        if crop_right - crop_left < 8:
            crop_left, crop_right = 0, width
        crops.append((
            image.crop((crop_left, crop_top, crop_right, crop_bottom)),
            (crop_left, crop_top, crop_right, crop_bottom),
        ))
    return crops


def _recognize_page(image: Image.Image) -> tuple[str, int, list[list[float]]]:
    rows = _page_line_crops(image)
    if len(rows) > 20:
        raise ValueError("This page has more than 20 written lines. Split it into two images and try again.")
    crops = [crop for crop, _ in rows]
    if len(crops) > 1:
        with ThreadPoolExecutor(max_workers=2) as pool:
            expressions = list(pool.map(_recognize, crops))
    else:
        expressions = [_recognize(crops[0])]
    expressions = [expression.strip() for expression in expressions if expression.strip()]
    if len(expressions) <= 1:
        return (expressions[0] if expressions else ""), len(crops), []
    separator = " " + "\\" * 2 + "\n"
    latex = r"\begin{aligned}" + "\n" + separator.join(expressions) + "\n" + r"\end{aligned}"
    boxes: list[list[float]] = []
    if len(expressions) == len(rows):
        width, height = image.size
        boxes = [
            [
                round(left / width, 4),
                round(top / height, 4),
                round(right / width, 4),
                round(bottom / height, 4),
            ]
            for _, (left, top, right, bottom) in rows
        ]
    return latex, len(expressions), boxes


def _is_structurally_suspicious(latex: str) -> bool:
    return (
        not latex.strip()
        or len(latex) > 5000
        or latex.count("{") != latex.count("}")
        or "<unk>" in latex
    )


@app.get("/")
def root():
    return {
        "message": HTTPStatus.OK.phrase,
        "status-code": HTTPStatus.OK,
        "data": {"model": MODEL_ID, "device": "cpu"},
    }


@app.post("/predict/")
async def predict(file: UploadFile = File(...)) -> str:
    with Image.open(file.file) as image:
        return _recognize(image)


@app.post("/bytes/")
async def predict_from_bytes(file: bytes = File(...)) -> str:
    with Image.open(BytesIO(file)) as image:
        return _recognize(image)


@app.post("/recognize")
async def recognize(file: bytes = File(...)):
    try:
        with Image.open(BytesIO(file)) as image:
            latex, line_count, line_boxes = _recognize_page(image)
    except ValueError as error:
        return {"latex": "", "overall_conf": None, "tokens": [], "candidates": [], "suspicious": True, "possible_clarifications": [], "error": str(error)}
    except Exception as error:
        logging.exception("Screen2Tex recognition failed")
        return {"latex": "", "overall_conf": None, "tokens": [], "candidates": [], "suspicious": True, "possible_clarifications": [], "error": str(error)}
    suspicious = _is_structurally_suspicious(latex)
    return {
        "latex": latex,
        "overall_conf": None,
        "tokens": [],
        "candidates": [latex] if latex else [],
        "suspicious": suspicious,
        "line_count": line_count,
        "line_boxes": line_boxes,
        "possible_clarifications": [],
    }


@app.post("/feedback", status_code=410)
async def feedback():
    return {"success": False, "message": "Ephemeral feedback storage is disabled. Use the app's explicit-consent private feedback endpoint."}
