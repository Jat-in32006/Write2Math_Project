import json
import os
import re
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import onnxruntime as ort
from huggingface_hub import hf_hub_download
from PIL import Image
from tokenizers import Tokenizer

MODEL_ID = 'J2006/write2math-texteller-finetuned-v6'
_engine = None
_lock = threading.Lock()


def _has_horizontal_underbar(image):
    gray = np.asarray(image.convert('L'), dtype=np.uint8)
    ink = gray < 175
    ys, xs = np.nonzero(ink)
    if not len(xs):
        return False
    left, right = int(xs.min()), int(xs.max())
    top, bottom = int(ys.min()), int(ys.max())
    width = right - left + 1
    height = bottom - top + 1
    if width < 8 or height < 8:
        return False

    # An underline should form a long, mostly horizontal run below the glyph.
    # This check is only used for a prediction containing one isolated letter.
    required_run = max(8, round(width * 0.55))
    lower_start = top + round(height * 0.62)
    for row in ink[lower_start:bottom + 1, left:right + 1]:
        edges = np.diff(np.pad(row.astype(np.int8), (1, 1)))
        starts = np.flatnonzero(edges == 1)
        ends = np.flatnonzero(edges == -1)
        if len(starts) and len(ends) and int(np.max(ends - starts)) >= required_run:
            return True
    return False


class TexTeller:
    def __init__(self):
        def fetch(name):
            return hf_hub_download(
                MODEL_ID,
                name,
                token=os.getenv('HF_MODEL_TOKEN'),
                local_dir='/tmp/texteller-cache/downloads',
            )
        def assemble(filename, count, prefix='', local_name=None):
            target = Path('/tmp/texteller-cache/assembled') / (local_name or filename)
            if target.is_file() and target.stat().st_size > 0:
                return str(target)
            target.parent.mkdir(parents=True, exist_ok=True)
            temporary = target.with_suffix(target.suffix + '.tmp')
            def fetch_chunk(index):
                return Path(fetch(f'{prefix}{filename}.{index:03d}.part'))
            # The quantized weights are split into 40 Hub files to stay below
            # per-file upload limits. Fetch concurrently to fit cold start.
            with ThreadPoolExecutor(max_workers=4) as pool:
                chunks = pool.map(fetch_chunk, range(count))
            with temporary.open('wb') as output:
                for chunk in chunks:
                    with chunk.open('rb') as source:
                        while data := source.read(1024 * 1024):
                            output.write(data)
                    # Keep only the assembled model in /tmp. Vercel's writable
                    # filesystem cannot hold both the 367 MB model and all chunks.
                    chunk.unlink(missing_ok=True)
            temporary.replace(target)
            return str(target)
        opts = ort.SessionOptions()
        # The decoder makes one small ONNX call per generated token. One CPU
        # thread avoids per-token thread-pool overhead; profiling on the same
        # quantized artifacts showed 1 thread was substantially faster here.
        opts.intra_op_num_threads = 1
        opts.inter_op_num_threads = 1
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        # Zero-length past tensors at the first decoder step corrupt buffers
        # when ORT reuses CPU arena memory on some CPUs; disable the arena.
        opts.enable_cpu_mem_arena = False
        self.encoder = ort.InferenceSession(assemble('encoder.int8.onnx', 11), opts, providers=['CPUExecutionProvider'])
        # Cross-attention keys and values depend only on the image encoding.
        # Precompute them once per line instead of on every generated token.
        self.cross_kv = ort.InferenceSession(assemble('cross_kv.int8.onnx', 3), opts, providers=['CPUExecutionProvider'])
        # Per-channel weights with 7-bit range (reduce_range). Full 8-bit
        # per-channel weights saturate on AVX2-only CPUs (no VNNI) and produce
        # garbage output on Vercel. The 7-bit range avoids that saturation.
        self.decoder = ort.InferenceSession(assemble('decoder_step_pcr.int8.onnx', 26, prefix='pcr/', local_name='decoder_step_pcr_v6.int8.onnx'), opts, providers=['CPUExecutionProvider'])
        self.decoder_output_names = [output.name for output in self.decoder.get_outputs()]
        self.layers = (len(self.decoder.get_inputs()) - 2) // 4
        self.tokenizer = Tokenizer.from_file(fetch('tokenizer.json'))
        self.config = json.loads(Path(fetch('generation_config.json')).read_text())
        import shutil
        shutil.rmtree('/tmp/texteller-cache/downloads', ignore_errors=True)
        self.start = self.config.get('decoder_start_token_id', self.config.get('bos_token_id', 0))
        self.end = self.config.get('eos_token_id') or 2

    def recognize(self, image):
        gray = image.convert('L')
        # Match the fixed size ViT processor used in fine tuning.
        gray = gray.resize((448, 448), Image.Resampling.BICUBIC)
        pixels = (np.asarray(gray, dtype=np.float32) / 255.0 - 0.9545467) / 0.15394445
        encoded = self.encoder.run(['encoded'], {'pixels': pixels[None, None, :, :]})[0]
        cross = self.cross_kv.run(None, {'encoded': encoded})
        layers = self.layers
        feeds = {
            'input_ids': np.zeros((1, 1), dtype=np.int64),
            'position': np.zeros((1,), dtype=np.int64),
        }
        empty = np.empty((1, 16, 0, 64), dtype=np.float32)
        for index in range(layers):
            feeds[f'past_k_{index}'] = empty
            feeds[f'past_v_{index}'] = empty
            feeds[f'cross_k_{index}'] = cross[index]
            feeds[f'cross_v_{index}'] = cross[layers + index]
        ids = [int(self.start)]
        last_id = ids[0]
        for position in range(512):
            feeds['input_ids'][0, 0] = last_id
            feeds['position'][0] = position
            outputs = self.decoder.run(self.decoder_output_names, feeds)
            next_id = int(np.argmax(outputs[0][0, -1]))
            if next_id == self.end:
                break
            ids.append(next_id)
            for index in range(layers):
                feeds[f'past_k_{index}'] = outputs[1 + index]
                feeds[f'past_v_{index}'] = outputs[1 + layers + index]
            last_id = next_id
            if len(ids) > 80 and ids[-20:] == ids[-40:-20] == ids[-60:-40]:
                break
        result = self.tokenizer.decode(ids[1:], skip_special_tokens=True).strip()
        # The decoder may emit only one side of the display delimiters. Strip
        # outer markers independently so a stray closing \] is never rendered.
        result = re.sub(r'^\\\[|^\\\(', '', result).strip()
        result = re.sub(r'\\\]$|\\\)$', '', result).strip()
        isolated_underbar = re.fullmatch(r'\\underline\{([A-Za-z])\}', result)
        if isolated_underbar and not _has_horizontal_underbar(image):
            result = isolated_underbar.group(1)
        return result


def get_engine():
    global _engine
    if _engine is None:
        with _lock:
            if _engine is None:
                _engine = TexTeller()
    return _engine
