"""Honeyword Generation (LSTM) with Structure-Constrained Decoding.

DecoyAuth_proj - Honeyword Generation Function (LSTM-only live inference)

Supports:
  * ONNX Runtime + NumPy (`ONNXHoneywordGenerator`, default — using `lstm_model.onnx`, no PyTorch required)
  * PyTorch (`HoneywordGenerator`, optional local mode — using `lstm_model.pt` when explicitly enabled)

Public API
----------
    generate_honeywords(real_password, num_passwords, **options) -> List[str]
"""

from __future__ import annotations

import json
import os
import random
import warnings
from typing import Dict, List, Optional, Tuple, Union

import numpy as np

try:
    import torch
    import torch.nn as nn
    import torch.nn.functional as F
    from train_models import CharPasswordModel

    TORCH_AVAILABLE = True
except ImportError:
    torch = None  # type: ignore[assignment]
    nn = None  # type: ignore[assignment]
    F = None  # type: ignore[assignment]
    CharPasswordModel = None  # type: ignore[assignment]
    TORCH_AVAILABLE = False

try:
    import onnxruntime as ort

    ONNX_AVAILABLE = True
except ImportError:
    ort = None  # type: ignore[assignment]
    ONNX_AVAILABLE = False

# ==========================================
# 1. Character classes & structure helpers
# ==========================================
CLASS_IDS: Dict[str, int] = {"L": 0, "U": 1, "D": 2, "S": 3, "E": 4}
CLASS_END = CLASS_IDS["E"]


def char_class(ch: str) -> str:
    """Return 'L' (lower), 'U' (upper), 'D' (digit) or 'S' (symbol/other).

    Non-ASCII letters/digits (e.g. Arabic) are mapped to the closest class, so the
    honeyword keeps the same shape (letters stay letters) but is written in ASCII.
    """
    if "a" <= ch <= "z":
        return "L"
    if "A" <= ch <= "Z":
        return "U"
    if "0" <= ch <= "9":
        return "D"
    if ch.isascii():
        return "S"
    if ch.isalpha():
        return "U" if ch.isupper() else "L"
    if ch.isdigit():
        return "D"
    return "S"


def split_runs(pwd: str) -> List[Tuple[str, str]]:
    """Split a password into runs of the same class: [(class, text), ...]."""
    runs: List[Tuple[str, str]] = []
    for ch in pwd:
        cls = char_class(ch)
        if runs and runs[-1][0] == cls:
            runs[-1] = (cls, runs[-1][1] + ch)
        else:
            runs.append((cls, ch))
    return runs


def class_signature(pwd: str) -> str:
    """Class sequence of the runs, e.g. 'Mohammed@2024' -> 'ULSD'."""
    return "".join(cls for cls, _ in split_runs(pwd))


def get_char_profile(pwd: str) -> Tuple[bool, bool, bool, bool]:
    """Return character-class signature: (has_lower, has_upper, has_digit, has_symbol)."""
    classes = {char_class(c) for c in pwd}
    return ("L" in classes, "U" in classes, "D" in classes, "S" in classes)


def format_profile(profile: Tuple[bool, bool, bool, bool]) -> str:
    """Format a character-class profile into a short readable tag."""
    labels = []
    if profile[0]:
        labels.append("lower")
    if profile[1]:
        labels.append("UPPER")
    if profile[2]:
        labels.append("digit")
    if profile[3]:
        labels.append("symbol")
    return "+".join(labels) if labels else "other"


def levenshtein_distance(s1: str, s2: str) -> int:
    """Compute Levenshtein edit distance between two strings (for typo-safety)."""
    if len(s1) < len(s2):
        return levenshtein_distance(s2, s1)
    if len(s2) == 0:
        return len(s1)

    prev_row = list(range(len(s2) + 1))
    for i, c1 in enumerate(s1, start=1):
        curr_row = [i]
        for j, c2 in enumerate(s2, start=1):
            insert_cost = prev_row[j] + 1
            delete_cost = curr_row[j - 1] + 1
            replace_cost = prev_row[j - 1] + (c1 != c2)
            curr_row.append(min(insert_cost, delete_cost, replace_cost))
        prev_row = curr_row
    return prev_row[-1]


def _tweak_digit_run(digits: str, rng: random.Random) -> str:
    """Perturb a run of digits so it still looks natural (years / counters / PINs)."""
    n = len(digits)
    if n == 4 and 1900 <= int(digits) <= 2099:  # looks like a year
        for _ in range(10):
            new_year = int(digits) + rng.choice([-5, -4, -3, -2, -1, 1, 2, 3, 4, 5])
            if 1900 <= new_year <= 2099:
                return str(new_year)
    for _ in range(10):  # otherwise resample the last few digits
        k = rng.randint(1, max(1, (n + 1) // 2))
        tail = "".join(rng.choice("0123456789") for _ in range(k))
        new = digits[: n - k] + tail
        if new != digits:
            return new
    return digits


def _jitter_choices(jitter: int) -> List[int]:
    return list(range(-jitter, jitter + 1)) + [0] * (jitter + 1)


def _build_template_common(
    allowed_chars: set,
    real: str,
    runs: List[Tuple[str, str]],
    rng: random.Random,
    jitter: int,
    digit_tweak_prob: float,
    keep_prefix: int,
    lo: int,
    hi: int,
    tolerance: int,
) -> Tuple[List[str], Dict[int, str]]:
    """Build one class template (+ forced characters) for a single candidate."""
    real_classes = [cls for cls, text in runs for _ in text]
    choices = _jitter_choices(jitter)

    classes: List[str] = []
    forced: Dict[int, str] = {}
    for _ in range(25):
        classes, forced = [], {}
        for cls, text in runs:
            n = len(text)
            if cls == "D" and n >= 2 and rng.random() < digit_tweak_prob:
                for k, ch in enumerate(_tweak_digit_run(text, rng)):
                    forced[len(classes) + k] = ch
                classes.extend("D" * n)
                continue
            if (
                cls != "S" and n >= 2
            ):  # symbols and single-char runs keep their length
                n = max(1, n + rng.choice(choices))
            classes.extend(cls * n)
        if lo <= len(classes) <= hi and abs(len(classes) - len(real)) <= tolerance:
            break
    else:  # could not satisfy the length limits -> keep the exact structure
        classes, forced = list(real_classes), {}

    if keep_prefix > 0:
        k = min(keep_prefix, len(real), len(classes))
        if classes[:k] == real_classes[:k]:
            for p in range(k):
                if real[p] in allowed_chars:
                    forced[p] = real[p]
    return classes, forced


# ==========================================
# 2. Model loading (PyTorch & ONNX)
# ==========================================
def load_vocab(vocab_path: str = "vocab.json") -> Dict:
    if not os.path.isfile(vocab_path):
        raise FileNotFoundError(
            f"Vocabulary file '{vocab_path}' not found. Run data_preprocessing.py first."
        )
    with open(vocab_path, "r", encoding="utf-8") as f:
        return json.load(f)


def load_model_and_vocab(
    model_path: str = "lstm_model.pt",
    vocab_path: str = "vocab.json",
    device=None,
):
    """Load the trained PyTorch LSTM checkpoint and vocabulary metadata."""
    if not TORCH_AVAILABLE:
        raise RuntimeError(
            "PyTorch is not installed in this environment. Use ONNXHoneywordGenerator instead."
        )
    if not os.path.isfile(model_path):
        raise FileNotFoundError(
            f"LSTM model checkpoint '{model_path}' not found. Run train_models.py first."
        )

    device = device or torch.device("cuda" if torch.cuda.is_available() else "cpu")
    vocab_cfg = load_vocab(vocab_path)

    ckpt = torch.load(model_path, map_location=device, weights_only=True)
    if str(ckpt.get("model_type", "lstm")).lower() != "lstm":
        raise ValueError("Only the LSTM model checkpoint is supported for live inference.")
    model = CharPasswordModel(
        vocab_size=ckpt["vocab_size"],
        model_type="lstm",
        embed_dim=ckpt["embed_dim"],
        hidden_dim=ckpt["hidden_dim"],
        num_layers=ckpt["num_layers"],
        dropout=ckpt["dropout"],
    ).to(device)
    model.load_state_dict(ckpt["state_dict"])
    model.eval()
    return model, vocab_cfg, device


# ==========================================
# 3A. PyTorch Honeyword Generator (LSTM)
# ==========================================
class HoneywordGenerator:
    """Structure-constrained honeyword generator on top of the trained PyTorch LSTM."""

    def __init__(self, model, vocab_cfg: Dict, device) -> None:
        if not TORCH_AVAILABLE:
            raise RuntimeError("PyTorch is required for HoneywordGenerator.")
        self.model = model.eval()
        self.device = device
        self.vocab: List[str] = vocab_cfg["vocab"]
        self.char2idx: Dict[str, int] = {c: i for i, c in enumerate(self.vocab)}
        self.max_seq_len = int(vocab_cfg["max_seq_len"])

        self.pad_idx = self.char2idx[vocab_cfg.get("pad_token", "<PAD>")]
        self.start_idx = self.char2idx[vocab_cfg["start_token"]]
        self.end_idx = self.char2idx[vocab_cfg["end_token"]]
        specials = {self.pad_idx, self.start_idx, self.end_idx}

        self.allowed_chars = {c for i, c in enumerate(self.vocab) if i not in specials}

        masks = torch.zeros(len(CLASS_IDS), len(self.vocab), dtype=torch.bool)
        for idx, ch in enumerate(self.vocab):
            if idx in specials:
                continue
            masks[CLASS_IDS[char_class(ch)], idx] = True
        masks[CLASS_END, self.end_idx] = True
        self.class_masks = masks.to(device)

    def _sample_batch(
        self,
        templates: List[Tuple[List[str], Dict[int, str]]],
        temperature: float,
        generator,
    ) -> List[str]:
        batch = len(templates)
        lengths = [len(classes) for classes, _ in templates]
        steps = max(lengths)

        cls_ids = torch.full((batch, steps + 1), CLASS_END, dtype=torch.long)
        forced_ids = torch.full((batch, steps), -1, dtype=torch.long)
        for b, (classes, forced) in enumerate(templates):
            cls_ids[b, : len(classes)] = torch.tensor([CLASS_IDS[c] for c in classes])
            for pos, ch in forced.items():
                forced_ids[b, pos] = self.char2idx[ch]
        cls_ids = cls_ids.to(self.device)
        forced_ids = forced_ids.to(self.device)

        ctx = torch.zeros(batch, self.max_seq_len, dtype=torch.long, device=self.device)
        ctx[:, -1] = self.start_idx
        out = torch.zeros(batch, steps, dtype=torch.long, device=self.device)
        temperature = max(temperature, 1e-3)

        with torch.no_grad():
            for t in range(steps):
                logits = self.model(ctx) / temperature
                logits = logits.masked_fill(~self.class_masks[cls_ids[:, t]], float("-inf"))
                probs = F.softmax(logits, dim=-1)
                nxt = torch.multinomial(probs, 1, generator=generator).squeeze(1)
                nxt = torch.where(forced_ids[:, t] >= 0, forced_ids[:, t], nxt)
                out[:, t] = nxt
                ctx = torch.cat([ctx[:, 1:], nxt.unsqueeze(1)], dim=1)

        rows = out.cpu().tolist()
        return [
            "".join(self.vocab[i] for i in row[:n]) for row, n in zip(rows, lengths)
        ]

    def generate(
        self,
        real_password: str,
        num_passwords: int,
        temperature: float = 0.85,
        min_len: int = 6,
        max_len: int = 16,
        min_edit_distance: int = 2,
        length_jitter: int = 1,
        length_tolerance: int = 3,
        digit_tweak_prob: float = 0.3,
        keep_prefix: int = 0,
        include_real: bool = False,
        max_rounds: int = 12,
        seed: Optional[int] = None,
    ) -> List[str]:
        if not real_password:
            raise ValueError("real_password must not be empty.")
        if num_passwords <= 0:
            return [real_password] if include_real else []

        rng: random.Random = (
            random.Random(seed) if seed is not None else random.SystemRandom()
        )
        generator = None
        if seed is not None:
            generator = torch.Generator(device=self.device)
            generator.manual_seed(seed)

        runs = split_runs(real_password)
        lo = min(min_len, len(real_password))
        hi = max(max_len, len(real_password))

        seen = {real_password}
        honeywords: List[str] = []

        for round_idx in range(max_rounds):
            need = num_passwords - len(honeywords)
            if need <= 0:
                break

            relaxed = round_idx >= max_rounds // 2
            jitter = length_jitter + (1 if relaxed else 0)
            temp = min(temperature + (0.15 if relaxed else 0.0), 1.3)
            batch_size = min(max(64, need * 6), 8192)

            templates = [
                _build_template_common(
                    self.allowed_chars,
                    real_password,
                    runs,
                    rng,
                    jitter,
                    digit_tweak_prob,
                    keep_prefix,
                    lo,
                    hi,
                    length_tolerance + (1 if relaxed else 0),
                )
                for _ in range(batch_size)
            ]

            for cand in self._sample_batch(templates, temp, generator):
                if len(honeywords) >= num_passwords:
                    break
                if cand in seen or not (lo <= len(cand) <= hi):
                    continue
                if levenshtein_distance(real_password, cand) < min_edit_distance:
                    continue
                seen.add(cand)
                honeywords.append(cand)

        if len(honeywords) < num_passwords:
            warnings.warn(
                f"Only {len(honeywords)}/{num_passwords} honeywords could be generated "
                f"for this password (try a larger length_jitter or lower min_edit_distance)."
            )

        if include_real:
            sweetwords = honeywords + [real_password]
            rng.shuffle(sweetwords)
            return sweetwords
        return honeywords


# ==========================================
# 3B. ONNX Runtime + NumPy Honeyword Generator
# ==========================================
class ONNXHoneywordGenerator:
    """Structure-constrained honeyword generator running on ONNX Runtime + NumPy only."""

    def __init__(self, onnx_path: str, vocab_cfg: Dict) -> None:
        if not ONNX_AVAILABLE:
            raise RuntimeError("onnxruntime is required for ONNXHoneywordGenerator.")
        if not os.path.isfile(onnx_path):
            raise FileNotFoundError(
                f"ONNX model '{onnx_path}' not found. Run ml/export_onnx.py first."
            )

        sess_opts = ort.SessionOptions()
        sess_opts.intra_op_num_threads = 2
        sess_opts.inter_op_num_threads = 1
        self.session = ort.InferenceSession(
            onnx_path,
            sess_options=sess_opts,
            providers=["CPUExecutionProvider"],
        )
        self.input_name = self.session.get_inputs()[0].name
        self.output_name = self.session.get_outputs()[0].name

        self.vocab: List[str] = vocab_cfg["vocab"]
        self.char2idx: Dict[str, int] = {c: i for i, c in enumerate(self.vocab)}
        self.max_seq_len = int(vocab_cfg["max_seq_len"])

        self.pad_idx = self.char2idx[vocab_cfg.get("pad_token", "<PAD>")]
        self.start_idx = self.char2idx[vocab_cfg["start_token"]]
        self.end_idx = self.char2idx[vocab_cfg["end_token"]]
        specials = {self.pad_idx, self.start_idx, self.end_idx}

        self.allowed_chars = {c for i, c in enumerate(self.vocab) if i not in specials}

        masks = np.zeros((len(CLASS_IDS), len(self.vocab)), dtype=bool)
        for idx, ch in enumerate(self.vocab):
            if idx in specials:
                continue
            masks[CLASS_IDS[char_class(ch)], idx] = True
        masks[CLASS_END, self.end_idx] = True
        self.class_masks = masks

    def _sample_batch(
        self,
        templates: List[Tuple[List[str], Dict[int, str]]],
        temperature: float,
        np_rng: np.random.Generator,
    ) -> List[str]:
        batch = len(templates)
        lengths = [len(classes) for classes, _ in templates]
        steps = max(lengths)

        cls_ids = np.full((batch, steps + 1), CLASS_END, dtype=np.int64)
        forced_ids = np.full((batch, steps), -1, dtype=np.int64)
        for b, (classes, forced) in enumerate(templates):
            cls_ids[b, : len(classes)] = [CLASS_IDS[c] for c in classes]
            for pos, ch in forced.items():
                forced_ids[b, pos] = self.char2idx[ch]

        ctx = np.zeros((batch, self.max_seq_len), dtype=np.int64)
        ctx[:, -1] = self.start_idx
        out = np.zeros((batch, steps), dtype=np.int64)
        temperature = max(temperature, 1e-3)

        for t in range(steps):
            logits = self.session.run(
                [self.output_name],
                {self.input_name: ctx},
            )[0].astype(np.float64)
            logits = logits / temperature

            allowed_mask = self.class_masks[cls_ids[:, t]]
            logits = np.where(allowed_mask, logits, -1e30)

            # Numerically stable softmax
            max_logits = np.max(logits, axis=-1, keepdims=True)
            exp_logits = np.where(allowed_mask, np.exp(logits - max_logits), 0.0)
            probs = exp_logits / np.sum(exp_logits, axis=-1, keepdims=True)

            # Vectorized categorical sampling across the batch
            cdf = np.cumsum(probs, axis=-1)
            cdf[:, -1] = 1.0
            u = np_rng.random((batch, 1))
            nxt = np.argmax(cdf >= u, axis=-1).astype(np.int64)

            nxt = np.where(forced_ids[:, t] >= 0, forced_ids[:, t], nxt)
            out[:, t] = nxt
            ctx = np.concatenate([ctx[:, 1:], nxt[:, None]], axis=1)

        return [
            "".join(self.vocab[int(i)] for i in row[:n])
            for row, n in zip(out, lengths)
        ]

    def generate(
        self,
        real_password: str,
        num_passwords: int,
        temperature: float = 0.85,
        min_len: int = 6,
        max_len: int = 16,
        min_edit_distance: int = 2,
        length_jitter: int = 1,
        length_tolerance: int = 3,
        digit_tweak_prob: float = 0.3,
        keep_prefix: int = 0,
        include_real: bool = False,
        max_rounds: int = 12,
        seed: Optional[int] = None,
    ) -> List[str]:
        if not real_password:
            raise ValueError("real_password must not be empty.")
        if num_passwords <= 0:
            return [real_password] if include_real else []

        rng: random.Random = (
            random.Random(seed) if seed is not None else random.SystemRandom()
        )
        np_rng = np.random.default_rng(seed)

        runs = split_runs(real_password)
        lo = min(min_len, len(real_password))
        hi = max(max_len, len(real_password))

        seen = {real_password}
        honeywords: List[str] = []

        for round_idx in range(max_rounds):
            need = num_passwords - len(honeywords)
            if need <= 0:
                break

            relaxed = round_idx >= max_rounds // 2
            jitter = length_jitter + (1 if relaxed else 0)
            temp = min(temperature + (0.15 if relaxed else 0.0), 1.3)
            # Keep CPU batch compact for low-RAM Render instances (512 MB)
            batch_size = min(max(32, need * 4), 256)

            templates = [
                _build_template_common(
                    self.allowed_chars,
                    real_password,
                    runs,
                    rng,
                    jitter,
                    digit_tweak_prob,
                    keep_prefix,
                    lo,
                    hi,
                    length_tolerance + (1 if relaxed else 0),
                )
                for _ in range(batch_size)
            ]

            for cand in self._sample_batch(templates, temp, np_rng):
                if len(honeywords) >= num_passwords:
                    break
                if cand in seen or not (lo <= len(cand) <= hi):
                    continue
                if levenshtein_distance(real_password, cand) < min_edit_distance:
                    continue
                seen.add(cand)
                honeywords.append(cand)

        if len(honeywords) < num_passwords:
            warnings.warn(
                f"Only {len(honeywords)}/{num_passwords} honeywords could be generated "
                f"for this password (try a larger length_jitter or lower min_edit_distance)."
            )

        if include_real:
            sweetwords = honeywords + [real_password]
            rng.shuffle(sweetwords)
            return sweetwords
        return honeywords


# ==========================================
# 4. Unified Functional API (LSTM-Only: ONNX Default, Optional PyTorch)
# ==========================================
GeneratorType = Union[HoneywordGenerator, ONNXHoneywordGenerator]
_GENERATORS: Dict[Tuple[str, str, str], GeneratorType] = {}


def get_generator(
    model_path: Optional[str] = None,
    vocab_path: str = "vocab.json",
    backend: Optional[str] = None,
) -> GeneratorType:
    """Load (once) and cache the LSTM honeyword generator (ONNX default; PyTorch if explicitly enabled)."""
    env_backend = os.environ.get("DECOYAUTH_ENGINE", "").strip().lower()
    chosen_backend = (backend or env_backend).strip().lower()

    if chosen_backend == "pytorch":
        if not TORCH_AVAILABLE:
            raise RuntimeError(
                "PyTorch mode was explicitly enabled, but torch is not installed."
            )
    else:
        if not ONNX_AVAILABLE:
            raise RuntimeError(
                "onnxruntime is required for default LSTM ONNX inference."
            )
        chosen_backend = "onnx"

    ext = "onnx" if chosen_backend == "onnx" else "pt"
    path = model_path or f"lstm_model.{ext}"
    key = (chosen_backend, os.path.abspath(path), os.path.abspath(vocab_path))

    if key not in _GENERATORS:
        if chosen_backend == "onnx":
            vocab_cfg = load_vocab(vocab_path)
            _GENERATORS[key] = ONNXHoneywordGenerator(path, vocab_cfg)
        else:
            model, vocab_cfg, device = load_model_and_vocab(path, vocab_path)
            _GENERATORS[key] = HoneywordGenerator(model, vocab_cfg, device)

    return _GENERATORS[key]


def generate_honeywords(
    real_password: str,
    num_passwords: int,
    model_path: Optional[str] = None,
    vocab_path: str = "vocab.json",
    backend: Optional[str] = None,
    **options,
) -> List[str]:
    """Return `num_passwords` LSTM honeywords for `real_password` (Structure-Constrained Decoding + Edit Distance >= 2)."""
    generator = get_generator(model_path=model_path, vocab_path=vocab_path, backend=backend)
    return generator.generate(real_password, num_passwords, **options)


# ==========================================
# 5. CLI Testing (LSTM Only)
# ==========================================
if __name__ == "__main__":
    sample_password = input("Enter a real password to test (default:Mohammed@2024): ")
    sample_password = sample_password.strip("\r\n") or "Mohammed@2024"

    count_str = input("Enter number of honeywords to generate (default: 19): ").strip()
    num_decoys = int(count_str) if count_str.isdigit() and int(count_str) > 0 else 19

    print(
        f"\nTarget structure: {class_signature(sample_password)} "
        f"({format_profile(get_char_profile(sample_password))}) | Length: {len(sample_password)}"
    )

    use_pytorch = os.environ.get("DECOYAUTH_ENGINE", "").strip().lower() == "pytorch" and TORCH_AVAILABLE
    backend_name = "pytorch" if use_pytorch else "onnx"
    ckpt_file = "lstm_model.pt" if use_pytorch else "lstm_model.onnx"

    if not os.path.isfile(ckpt_file):
        print(f"\n[LSTM] Model '{ckpt_file}' not found.")
    else:
        decoys = generate_honeywords(
            sample_password,
            num_decoys,
            model_path=ckpt_file,
            backend=backend_name,
        )

        target_sig = class_signature(sample_password)
        matched = sum(1 for hw in decoys if class_signature(hw) == target_sig)
        print(f"\n{'=' * 60}")
        print(f"[LSTM Model ({backend_name.upper()})] Real Password: {sample_password}")
        print(
            f"Generated {len(decoys)} Honeywords (Structure Match: {matched}/{len(decoys)}):"
        )
        for idx, hw in enumerate(decoys, start=1):
            dist = levenshtein_distance(sample_password, hw)
            print(
                f"  {idx:02d}. {hw:<20} (Edit Dist = {dist:2d} | {class_signature(hw)})"
            )
