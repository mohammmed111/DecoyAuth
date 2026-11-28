"""Honeyword Generation (RNN & LSTM) with Structure-Constrained Decoding.

DecoyAuth_proj - Task 2 (Part 2: Honeyword Generation Function)

Public API
----------
    generate_honeywords(real_password, num_passwords, model_type="lstm", **options)
        -> List[str]

How complex passwords are handled
---------------------------------
A language model trained on RockYou rarely produces strings like
"Mohammed@2024" (upper + lower + symbol + digits) on its own, so plain
sampling + filtering fails for them. Instead of sampling freely and hoping the
result matches, this module builds a *character-class template* from the real
password and constrains the model while it decodes:

    real password : M o h a m m e d @ 2 0 2 4
    class template: U L L L L L L L S D D D D      (U/L/D/S = upper/lower/digit/symbol)

At every step the model's output distribution is masked to the class required
by the template, then renormalised and sampled. The honeyword's CONTENT comes
from the trained RNN/LSTM, while its STRUCTURE is guaranteed to match the real
password (same class sequence), so an attacker cannot spot the real one from its
shape. Extra realism / robustness features:

  * Length jitter: each letter/digit run may grow or shrink slightly, so
    honeywords do not all have exactly the real password's length.
  * Digit tweaking: digit runs such as years ("2024") or counters ("123456")
    can be perturbed from the real digits instead of sampled from scratch.
  * Optional prefix keeping (keep_prefix): reuse the first k characters of the
    real password (default 0, see the security note below).
  * Characters outside the model vocabulary (Arabic letters, spaces, emoji...)
    are mapped to the closest class (letters -> letters, digits -> digits,
    everything else -> symbols); honeywords are always plain ASCII.
  * Single-character runs (the leading capital of "Mohammed", a lone symbol)
    keep their length, so natural patterns like "Capitalised word" survive.
  * Very short (< min_len) and very long (> max_len) real passwords are
    supported: the allowed length range is widened to include the real length.
  * Batched GPU decoding: candidates are generated in parallel and in several
    rounds (with progressively relaxed settings) until enough valid, unique,
    typo-safe honeywords exist.

Security note: reusing the real password's prefix or digits makes honeywords
more realistic but also more similar to the real password (an attacker could
look for the "centre" of the list). Defaults are conservative (keep_prefix=0,
moderate digit tweaking); tune them and discuss the trade-off in the report.
"""

import json
import os
import random
import warnings
from typing import Dict, List, Optional, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F

from train_models import CharPasswordModel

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


# ==========================================
# 2. Model loading
# ==========================================
def load_model_and_vocab(
    model_path: str = "lstm_model.pt",
    vocab_path: str = "vocab.json",
    device: Optional[torch.device] = None,
) -> Tuple[nn.Module, Dict, torch.device]:
    """Load a trained RNN/LSTM checkpoint and vocabulary metadata."""
    if not os.path.isfile(model_path):
        raise FileNotFoundError(
            f"Model checkpoint '{model_path}' not found. Run train_models.py first."
        )
    if not os.path.isfile(vocab_path):
        raise FileNotFoundError(
            f"Vocabulary file '{vocab_path}' not found. Run data_preprocessing.py first."
        )

    device = device or torch.device("cuda" if torch.cuda.is_available() else "cpu")

    with open(vocab_path, "r", encoding="utf-8") as f:
        vocab_cfg = json.load(f)

    ckpt = torch.load(model_path, map_location=device, weights_only=True)
    model = CharPasswordModel(
        vocab_size=ckpt["vocab_size"],
        model_type=ckpt["model_type"],
        embed_dim=ckpt["embed_dim"],
        hidden_dim=ckpt["hidden_dim"],
        num_layers=ckpt["num_layers"],
        dropout=ckpt["dropout"],
    ).to(device)
    model.load_state_dict(ckpt["state_dict"])
    model.eval()
    return model, vocab_cfg, device


# ==========================================
# 3. Honeyword generator
# ==========================================
class HoneywordGenerator:
    """Structure-constrained honeyword generator on top of a trained RNN/LSTM."""

    def __init__(self, model: nn.Module, vocab_cfg: Dict, device: torch.device) -> None:
        self.model = model.eval()
        self.device = device
        self.vocab: List[str] = vocab_cfg["vocab"]
        self.char2idx: Dict[str, int] = {c: i for i, c in enumerate(self.vocab)}
        self.max_seq_len = int(vocab_cfg["max_seq_len"])

        self.pad_idx = self.char2idx[vocab_cfg.get("pad_token", "<PAD>")]
        self.start_idx = self.char2idx[vocab_cfg["start_token"]]
        self.end_idx = self.char2idx[vocab_cfg["end_token"]]
        specials = {self.pad_idx, self.start_idx, self.end_idx}

        # Characters that may appear inside a password (never the special tokens)
        self.allowed_chars = {c for i, c in enumerate(self.vocab) if i not in specials}

        # class_masks[class_id] -> bool mask over the vocabulary
        masks = torch.zeros(len(CLASS_IDS), len(self.vocab), dtype=torch.bool)
        for idx, ch in enumerate(self.vocab):
            if idx in specials:
                continue
            masks[CLASS_IDS[char_class(ch)], idx] = True
        masks[CLASS_END, self.end_idx] = True
        self.class_masks = masks.to(device)

    # ---------- template construction ----------
    @staticmethod
    def _jitter_choices(jitter: int) -> List[int]:
        return list(range(-jitter, jitter + 1)) + [0] * (jitter + 1)

    def _build_template(
        self,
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
        choices = self._jitter_choices(jitter)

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
                    if real[p] in self.allowed_chars:
                        forced[p] = real[p]
        return classes, forced

    # ---------- batched constrained sampling ----------
    @torch.no_grad()
    def _sample_batch(
        self,
        templates: List[Tuple[List[str], Dict[int, str]]],
        temperature: float,
        generator: Optional[torch.Generator],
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

    # ---------- public generation ----------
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
        """Generate `num_passwords` honeywords for `real_password`.

        Args:
            real_password: The user's actual password (sugarword).
            num_passwords: Number of honeywords to return.
            temperature: Sampling randomness (0.7-1.0 balances realism/diversity).
            min_len / max_len: Allowed honeyword length. Widened automatically so
                the real password's own length is always inside the range.
            min_edit_distance: Minimum Levenshtein distance to the real password
                (typo-safety: a mistyped real password must not hit a honeyword).
            length_jitter: Max change (+/-) in length of each letter/digit run.
            length_tolerance: Max total length difference from the real password.
            digit_tweak_prob: Chance that a digit run (len >= 2) is perturbed from
                the real digits instead of being sampled from the model.
            keep_prefix: Reuse the first k real characters (0 = off, safest).
            include_real: Return the real password mixed in (shuffled).
            max_rounds: Safety cap on generation rounds.
            seed: Optional seed for reproducible output (tests/demos only; leave
                None in real use so OS randomness is used).
        """
        if not real_password:
            raise ValueError("real_password must not be empty.")
        if num_passwords <= 0:
            return [real_password] if include_real else []

        rng: random.Random = (
            random.Random(seed) if seed is not None else random.SystemRandom()
        )
        generator: Optional[torch.Generator] = None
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

            relaxed = round_idx >= max_rounds // 2  # widen the search in later rounds
            jitter = length_jitter + (1 if relaxed else 0)
            temp = min(temperature + (0.15 if relaxed else 0.0), 1.3)
            batch_size = min(max(64, need * 6), 8192)

            templates = [
                self._build_template(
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
# 4. Simple functional API (what the task asks for)
# ==========================================
_GENERATORS: Dict[Tuple[str, str], HoneywordGenerator] = {}


def get_generator(
    model_type: str = "lstm",
    model_path: Optional[str] = None,
    vocab_path: str = "vocab.json",
) -> HoneywordGenerator:
    """Load (once) and cache a generator for the chosen model."""
    path = model_path or f"{model_type.lower()}_model.pt"
    key = (os.path.abspath(path), os.path.abspath(vocab_path))
    if key not in _GENERATORS:
        model, vocab_cfg, device = load_model_and_vocab(path, vocab_path)
        _GENERATORS[key] = HoneywordGenerator(model, vocab_cfg, device)
    return _GENERATORS[key]


def generate_honeywords(
    real_password: str,
    num_passwords: int,
    model_type: str = "lstm",
    model_path: Optional[str] = None,
    vocab_path: str = "vocab.json",
    **options,
) -> List[str]:
    """Return `num_passwords` honeywords for `real_password`.

    Example:
        >>> generate_honeywords("Mohammed@2024", 10)
        >>> generate_honeywords("ahmed1999", 20, model_type="rnn", temperature=0.9)

    `options` are forwarded to HoneywordGenerator.generate (temperature, min_len,
    max_len, min_edit_distance, length_jitter, length_tolerance, digit_tweak_prob,
    keep_prefix, include_real, max_rounds, seed).
    """
    generator = get_generator(model_type, model_path, vocab_path)
    return generator.generate(real_password, num_passwords, **options)


# ==========================================
# 5. Demo & Side-by-Side Model Testing
# ==========================================
if __name__ == "__main__":
    sample_password = input("Enter a real password to test (default:Mohammed@2024): ")
    sample_password = sample_password.strip("\r\n") or "Mohammed@2024"

    count_str = input("Enter number of honeywords to generate (default: 20): ").strip()
    num_decoys = int(count_str) if count_str.isdigit() and int(count_str) > 0 else 20

    print(
        f"\nTarget structure: {class_signature(sample_password)} "
        f"({format_profile(get_char_profile(sample_password))}) | Length: {len(sample_password)}"
    )

    for label, ckpt_file in [("RNN", "rnn_model.pt"), ("LSTM", "lstm_model.pt")]:
        if not os.path.isfile(ckpt_file):
            print(f"\n[{label}] Checkpoint '{ckpt_file}' not found. Skipping.")
            continue

        decoys = generate_honeywords(
            sample_password,
            num_decoys,
            model_type=label.lower(),
            model_path=ckpt_file,
        )

        target_sig = class_signature(sample_password)
        matched = sum(1 for hw in decoys if class_signature(hw) == target_sig)
        print(f"\n{'=' * 60}")
        print(f"[{label} Model] Real Password: {sample_password}")
        print(
            f"Generated {len(decoys)} Honeywords (Structure Match: {matched}/{len(decoys)}):"
        )
        for idx, hw in enumerate(decoys, start=1):
            dist = levenshtein_distance(sample_password, hw)
            print(
                f"  {idx:02d}. {hw:<20} (Edit Dist = {dist:2d} | {class_signature(hw)})"
            )
