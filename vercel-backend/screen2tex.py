"""CPU inference for the Screen2Tex Student 104M ONNX formula model."""

from __future__ import annotations

import json
import os
import re
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image


class Screen2Tex:
    def __init__(self, model_dir: str | Path, cpu_threads: int | None = None):
        self.model_dir = Path(model_dir)
        config = json.loads((self.model_dir / "student_onnx.json").read_text(encoding="utf-8"))
        self.tokens = json.loads((self.model_dir / config["tokenizer"]).read_text(encoding="utf-8"))["tokens"]
        self.layers = int(config["layers"])
        self.heads = int(config["heads"])
        self.head_dim = int(config["d_head"])
        self.max_len = min(1023, int(config["max_len"]) - 1)

        options = ort.SessionOptions()
        options.intra_op_num_threads = cpu_threads or int(os.getenv("ORT_NUM_THREADS", "2"))
        options.inter_op_num_threads = 1
        options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        self.encoder = ort.InferenceSession(
            str(self.model_dir / "encoder.int8.onnx"),
            sess_options=options,
            providers=["CPUExecutionProvider"],
        )
        self.decoder = ort.InferenceSession(
            str(self.model_dir / "decoder.int8.onnx"),
            sess_options=options,
            providers=["CPUExecutionProvider"],
        )
        self.decoder_output_names = [item.name for item in self.decoder.get_outputs()]

    @staticmethod
    def _crop_box(gray: Image.Image, background: float) -> tuple[int, int, int, int] | None:
        image = gray
        ratio = 1.0
        if gray.width * gray.height > 1_000_000:
            ratio = min(1.0, (1_000_000 / (gray.width * gray.height)) ** 0.5)
            image = gray.resize(
                (max(1, round(gray.width * ratio)), max(1, round(gray.height * ratio))),
                Image.Resampling.BOX,
            )

        pixels = np.asarray(image, dtype=np.float32)
        pad_h = (-pixels.shape[0]) % 4
        pad_w = (-pixels.shape[1]) % 4
        padded = np.pad(pixels, ((0, pad_h), (0, pad_w)), constant_values=background)
        blocks = padded.reshape(padded.shape[0] // 4, 4, padded.shape[1] // 4, 4)
        ink = (np.abs(blocks.mean(axis=(1, 3)) - background) > 16) | (
            np.abs(blocks - background).max(axis=(1, 3)) > 48
        )
        rows, cols = np.where(ink)
        if not len(cols):
            return None

        x0 = max(0, int(cols.min() * 4 / ratio))
        x1 = min(gray.width, int((cols.max() + 1) * 4 / ratio))
        y0 = max(0, int(rows.min() * 4 / ratio))
        y1 = min(gray.height, int((rows.max() + 1) * 4 / ratio))
        margin = round(0.1 * min(x1 - x0, y1 - y0) + 2)
        return (
            max(0, x0 - margin),
            max(0, y0 - margin),
            min(gray.width, x1 + margin),
            min(gray.height, y1 + margin),
        )

    @classmethod
    def _prepare_image(cls, image: Image.Image) -> np.ndarray:
        gray = image.convert("L")
        edge = np.concatenate(
            [
                np.asarray(gray)[0, :],
                np.asarray(gray)[-1, :],
                np.asarray(gray)[:, 0],
                np.asarray(gray)[:, -1],
            ]
        )
        background = float(np.median(edge))

        crop = cls._crop_box(gray, background)
        if crop:
            gray = gray.crop(crop)

        scale = min((80_000 / (gray.width * gray.height)) ** 0.5, 3.0)
        scale = max(scale, 32 / gray.height)
        scale = min(scale, 1600 / gray.width)
        width = max(1, round(gray.width * scale))
        height = max(1, round(gray.height * scale))
        gray = gray.resize((width, height), Image.Resampling.BILINEAR)

        padded_width = (gray.width + 15) // 16 * 16
        padded_height = (gray.height + 15) // 16 * 16
        canvas = Image.new("L", (padded_width, padded_height), color=round(background))
        canvas.paste(gray, (0, 0))
        pixels = np.asarray(canvas, dtype=np.float32) / 127.5 - 1.0
        return pixels[None, None, :, :]

    def _tokens_to_latex(self, ids: list[int]) -> str:
        pieces: list[str] = []
        byte_run = bytearray()

        def flush_bytes() -> None:
            if byte_run:
                pieces.append(bytes(byte_run).decode("utf-8", errors="replace"))
                byte_run.clear()

        for token_id in ids:
            token = self.tokens[token_id]
            if token == "<eos>":
                break
            if token.startswith("<0x") and token.endswith(">"):
                try:
                    byte_run.append(int(token[3:-1], 16))
                    continue
                except ValueError:
                    pass

            flush_bytes()
            if token == "<sp>":
                pieces.append(" ")
            elif not (token.startswith("<") and token.endswith(">")):
                pieces.append(token)

        flush_bytes()

        # Control words must be separated from following letters in LaTeX.
        latex = ""
        for piece in pieces:
            if latex and re.search(r"\\[A-Za-z]+$", latex) and piece[:1].isalpha():
                latex += " "
            latex += piece
        return latex.strip()

    def recognize(self, image: Image.Image, beam_width: int = 1, length_penalty: float = 0.6) -> str:
        if beam_width > 1:
            return self.recognize_beam(image, beam_width=beam_width, length_penalty=length_penalty)
        encoded = self.encoder.run(None, {"img": self._prepare_image(image)})
        cross_names = [
            f"cross_{key}{layer}"
            for layer in range(self.layers)
            for key in ("k", "v")
        ]
        cross = dict(zip(cross_names, encoded))
        past = {
            f"past_{key}{layer}": np.empty((1, self.heads, 0, self.head_dim), dtype=np.float32)
            for layer in range(self.layers)
            for key in ("k", "v")
        }

        ids = np.array([[1]], dtype=np.int64)  # <bos>
        generated: list[int] = []
        for step in range(self.max_len):
            outputs = self.decoder.run(
                self.decoder_output_names,
                {"ids": ids, **past, **cross},
            )
            result = dict(zip(self.decoder_output_names, outputs))
            next_id = int(np.argmax(result["logits"][0, -1]))
            if next_id == 2:  # <eos>
                break
            generated.append(next_id)

            # Stop pathological repetition before the output becomes unusable.
            if step >= 127 and step % 32 == 31:
                tail = generated[-256:]
                repeated = False
                for size in range(1, 33):
                    if len(tail) >= size * 4:
                        unit = tail[-size:]
                        if tail[-size * 4 :] == unit * 4:
                            repeated = True
                            break
                if repeated:
                    break

            past = {
                f"past_{key}{layer}": result[f"present_{key}{layer}"]
                for layer in range(self.layers)
                for key in ("k", "v")
            }
            ids = np.array([[next_id]], dtype=np.int64)

        return self._tokens_to_latex(generated)

    def recognize_beam(self, image: Image.Image, beam_width: int = 3, length_penalty: float = 0.6) -> str:
        """Decode alternative token sequences, keeping the highest-scoring completed LaTeX."""
        if beam_width < 2:
            return self.recognize(image)

        encoded = self.encoder.run(None, {"img": self._prepare_image(image)})
        cross_names = [
            f"cross_{key}{layer}"
            for layer in range(self.layers)
            for key in ("k", "v")
        ]
        cross_single = dict(zip(cross_names, encoded))
        past_names = [
            f"past_{key}{layer}"
            for layer in range(self.layers)
            for key in ("k", "v")
        ]
        empty_past = {
            name: np.empty((1, self.heads, 0, self.head_dim), dtype=np.float32)
            for name in past_names
        }
        active = [{"tokens": [], "score": 0.0, "past": empty_past, "next": 1}]
        finished: list[dict] = []

        def normalized_score(beam: dict) -> float:
            return beam["score"] / max(1, len(beam["tokens"])) ** length_penalty

        for _step in range(self.max_len):
            if not active:
                break
            candidates: list[dict] = []

            # The released ONNX graph fixes the cross-attention batch dimension at one.
            for beam in active:
                ids = np.asarray([[beam["next"]]], dtype=np.int64)
                outputs = self.decoder.run(
                    self.decoder_output_names,
                    {"ids": ids, **beam["past"], **cross_single},
                )
                result = dict(zip(self.decoder_output_names, outputs))
                logits = result["logits"][0, -1].astype(np.float64)
                logits -= logits.max()
                log_probs = logits - np.log(np.exp(logits).sum())
                top_ids = np.argpartition(log_probs, -beam_width)[-beam_width:]
                top_ids = top_ids[np.argsort(log_probs[top_ids])[::-1]]
                next_past = {
                    name: result[name.replace("past_", "present_")]
                    for name in past_names
                }

                for token_id in top_ids:
                    token_id = int(token_id)
                    if token_id in (0, 1):
                        continue
                    child = {
                        "tokens": beam["tokens"] + ([] if token_id == 2 else [token_id]),
                        "score": beam["score"] + float(log_probs[token_id]),
                        "past": next_past,
                        "next": token_id,
                    }
                    if token_id == 2:
                        finished.append(child)
                    else:
                        candidates.append(child)

            candidates.sort(key=lambda beam: beam["score"], reverse=True)
            active = candidates[:beam_width]
            if len(finished) > beam_width * 8:
                finished.sort(key=normalized_score, reverse=True)
                finished = finished[:beam_width * 4]

        pool = finished + active
        if not pool:
            return ""
        best = max(pool, key=normalized_score)
        return self._tokens_to_latex(best["tokens"])
