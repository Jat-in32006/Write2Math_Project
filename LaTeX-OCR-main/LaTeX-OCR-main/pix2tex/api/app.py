# Adapted from https://github.com/kingyiusuen/image-to-latex/blob/main/api/app.py

from http import HTTPStatus
from fastapi import FastAPI, File, UploadFile, Form, Body
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
from io import BytesIO
from pix2text import Pix2Text
import json
import os
from PIL import ImageOps, ImageFilter
import re
import torch

model = None
engine = None  # Pix2Text primary engine
app = FastAPI(title='pix2tex API')

# Allow local development frontend access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def read_imagefile(file) -> Image.Image:
    image = Image.open(BytesIO(file))
    return image


def _trim_and_binarize(img: Image.Image) -> Image.Image:
    # Convert to grayscale and increase contrast
    g = img.convert('L')
    g = ImageOps.autocontrast(g)
    # Light blur to reduce speckle, then threshold
    g = g.filter(ImageFilter.MedianFilter(size=3))
    # Otsu-like simple threshold; PIL lacks built-in Otsu, choose mid if needed
    # Compute histogram-based threshold
    hist = g.histogram()
    total = sum(hist)
    cum = 0
    thresh = 180
    for i, h in enumerate(hist):
        cum += h
        if cum >= total * 0.85:  # keep darker 15% as foreground
            thresh = i
            break
    bw = g.point(lambda p, t=thresh: 0 if p < t else 255, mode='L')
    # Slight dilation to strengthen strokes
    bw = bw.filter(ImageFilter.MinFilter(size=3))
    # Trim borders
    # Find bbox of non-white
    inv = ImageOps.invert(bw)
    bbox = inv.getbbox()
    if bbox:
        bw = bw.crop(bbox)
    # Limit max size to avoid extremely large inputs (pix2tex resizer will still run)
    max_side = 1280
    w, h = bw.size
    scale = min(1.0, max_side / max(w, h))
    if scale < 1.0:
        bw = bw.resize((int(w * scale), int(h * scale)), Image.LANCZOS)
    # Ensure RGB for model compatibility
    return bw.convert('RGB')

def _sanitize_latex(s: str) -> str:
    if not s:
        return s
    # Remove array environments entirely
    s = re.sub(r"\\begin\{array\}[\s\S]*?\\end\{array\}", "", s)
    # Remove accents/formatting commands but keep inner content
    to_strip = [
        r"\\tilde\s*\{(.*?)\}", r"\\widetilde\s*\{(.*?)\}", r"\\overline\s*\{(.*?)\}",
        r"\\mathbf\s*\{(.*?)\}", r"\\bf\s*\{(.*?)\}", r"\\mathrm\s*\{(.*?)\}", r"\\mathit\s*\{(.*?)\}",
        r"\\mathsf\s*\{(.*?)\}", r"\\text\s*\{(.*?)\}", r"\\color\s*\{.*?\}\s*\{(.*?)\}",
    ]
    for pat in to_strip:
        s = re.sub(pat, r"\1", s)
    # Remove stray unicode and non-ASCII symbols except basic math punctuation
    s = re.sub(r"[^A-Za-z0-9\\{}\\^_\\-\\+\\=\\(\\)\\[\\]\\/\\.,\\s]", "", s)
    # Collapse multiple commas/spaces
    s = re.sub(r",{2,}", ",", s)
    s = re.sub(r"\s{2,}", " ", s)
    # Balance braces crudely by removing surplus closing braces at end
    open_b = s.count('{')
    close_b = s.count('}')
    if close_b > open_b:
        s = s[:- (close_b - open_b)] or s
    # Trim
    s = s.strip()
    return s

@app.on_event('startup')
async def load_model():
    global model, engine
    if engine is None:
        # Initialize Pix2Text with formula recognition
        engine = Pix2Text(device=None)  # auto-select device; supports 'cpu','cuda','mps'
    if model is None:
        # Keep a minimal placeholder for compatibility with existing helpers (not used for inference now)
        model = object()

@app.get('/')
def root():
    '''Health check.'''
    response = {
        'message': HTTPStatus.OK.phrase,
        'status-code': HTTPStatus.OK,
        'data': {},
    }
    return response

@app.post('/predict/')
async def predict(file: UploadFile = File(...)) -> str:
    """Predict the LaTeX code from an image file using Pix2Text."""
    global engine
    image = Image.open(file.file)
    image = _trim_and_binarize(image)
    # Pix2Text returns list of dicts with 'type' and 'text'; extract LaTeX parts
    results = engine.recognize(image, resized_shape=700, mfr_batch_size=1)
    formulas = [r['text'] for r in results if r.get('type') in ('isolated', 'embedding')]
    if formulas:
        return ' '.join(formulas)
    # fallback to any text
    return ' '.join([r.get('text','') for r in results]).strip()

@app.post('/bytes/')
async def predict_from_bytes(file: bytes = File(...)) -> str:
    """Predict the LaTeX code from a byte array using Pix2Text."""
    global engine
    image = Image.open(BytesIO(file))
    image = _trim_and_binarize(image)
    results = engine.recognize(image, resized_shape=700, mfr_batch_size=1)
    formulas = [r['text'] for r in results if r.get('type') in ('isolated', 'embedding')]
    if formulas:
        return ' '.join(formulas)
    return ' '.join([r.get('text','') for r in results]).strip()

@app.post('/recognize')
async def recognize(file: bytes = File(...)):
    """Recognize LaTeX from raw image bytes and return JSON."""
    global model
    image = Image.open(BytesIO(file))
    img_rgb = image.convert('RGB')
    img_proc = _trim_and_binarize(img_rgb)

    # Run Pix2Text on both original and preprocessed images
    def p2t_latex(img: Image.Image):
        out = engine.recognize(img, resized_shape=700, mfr_batch_size=1)
        formulas = [r['text'] for r in out if r.get('type') in ('isolated', 'embedding')]
        if formulas:
            return ' '.join(formulas)
        return ' '.join([r.get('text','') for r in out]).strip()

    try:
        latex_raw = p2t_latex(img_rgb)
    except Exception:
        latex_raw = ""
    try:
        latex_proc = p2t_latex(img_proc)
    except Exception:
        latex_proc = ""

    # Multi-scale on preprocessed image
    multi_candidates = []
    for s in (0.75, 1.0, 1.25):
        try:
            if s == 1.0:
                img_s = img_proc
            else:
                w, h = img_proc.size
                img_s = img_proc.resize((max(1, int(w*s)), max(1, int(h*s))), Image.LANCZOS)
            ms = p2t_latex(img_s)
            if ms:
                multi_candidates.append(ms)
        except Exception:
            pass

    candidates = [l for l in {latex_raw, latex_proc, *multi_candidates} if l]

    def suspicious(s: str) -> bool:
        if not s:
            return True
        long = len(s) > 120
        has_array = '\\begin{array' in s
        too_many_braces = s.count('{') + s.count('}') > 60
        return long or has_array or too_many_braces

    # Heuristic scoring: prefer shorter, no array, balanced-ish braces
    def score(s: str) -> int:
        if not s:
            return 10**9
        sc = 0
        sc += len(s)
        if '\\begin{array' in s:
            sc += 500
        brace_diff = abs(s.count('{') - s.count('}'))
        sc += brace_diff * 50
        return sc

    chosen = min(candidates, key=score) if candidates else ""
    is_suspicious = suspicious(chosen)
    clarifications = []
    if is_suspicious:
        # Offer other candidates as clarifications, sorted by score
        clarifications = [c for c in sorted(candidates, key=score) if c != chosen][:3]
        if not clarifications:
            # Generate a sanitized fallback suggestion
            sanitized = _sanitize_latex(chosen)
            if sanitized and sanitized != chosen and len(sanitized) < len(chosen):
                clarifications = [sanitized]

    return {
        "latex": chosen,
        "overall_conf": None,
        "tokens": [],
        "candidates": candidates,
        "suspicious": is_suspicious,
        "possible_clarifications": clarifications,
    }

FEEDBACK_FILE = os.path.join(os.path.dirname(__file__), 'feedback_store.json')

def _append_feedback(entry: dict):
    data = []
    if os.path.exists(FEEDBACK_FILE):
        try:
            with open(FEEDBACK_FILE, 'r', encoding='utf-8') as f:
                data = json.load(f)
                if not isinstance(data, list):
                    data = []
        except Exception:
            data = []
    data.append(entry)
    with open(FEEDBACK_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

@app.post('/feedback')
async def feedback(payload: dict = Body(...)):
    """Store user correction for adaptive learning (basic persistence)."""
    required = {"userId", "photoId", "initialLatex", "correctedLatex"}
    if not required.issubset(payload.keys()):
        return {"success": False, "message": "Missing required fields."}
    _append_feedback(payload)
    return {"success": True, "message": "Feedback stored."}
