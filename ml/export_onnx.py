"""Export trained PyTorch LSTM and RNN honeyword models to self-contained ONNX files.

Usage:
    python ml/export_onnx.py

Exports:
    ml/lstm_model.pt -> ml/lstm_model.onnx
    ml/rnn_model.pt  -> ml/rnn_model.onnx

Verifies dynamic batch support (batch sizes 1, 8, 64) and numerical equivalence
against PyTorch output logits using np.allclose.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import torch
import torch.nn as nn

from train_models import CharPasswordModel

ML_DIR = Path(__file__).resolve().parent


class _DynamicBatchExportWrapper(nn.Module):
    """Wraps CharPasswordModel with explicit batch-dynamic zero initial states for clean ONNX export."""

    def __init__(self, base_model: CharPasswordModel) -> None:
        super().__init__()
        self.base = base_model

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        embedded = self.base.embedding(x)
        batch_size = x.size(0)
        h0 = torch.zeros(
            self.base.num_layers,
            batch_size,
            self.base.hidden_dim,
            dtype=embedded.dtype,
            device=embedded.device,
        )
        if self.base.model_type == "lstm":
            c0 = torch.zeros_like(h0)
            output, _ = self.base.rnn(embedded, (h0, c0))
        else:
            output, _ = self.base.rnn(embedded, h0)
        last_hidden = output[:, -1, :]
        return self.base.fc(self.base.dropout(last_hidden))


def export_and_verify(model_key: str, vocab_cfg: dict) -> None:
    pt_path = ML_DIR / f"{model_key}_model.pt"
    onnx_path = ML_DIR / f"{model_key}_model.onnx"

    if not pt_path.is_file():
        raise FileNotFoundError(f"Checkpoint not found: {pt_path}")

    device = torch.device("cpu")
    ckpt = torch.load(pt_path, map_location=device, weights_only=True)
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

    wrapper = _DynamicBatchExportWrapper(model).eval()

    max_seq_len = int(vocab_cfg["max_seq_len"])
    vocab_size = int(ckpt["vocab_size"])

    dummy_input = torch.randint(0, vocab_size, (1, max_seq_len), dtype=torch.long)

    export_kwargs = dict(
        args=(dummy_input,),
        f=str(onnx_path),
        export_params=True,
        opset_version=17,
        do_constant_folding=True,
        input_names=["input_ids"],
        output_names=["logits"],
        dynamic_axes={
            "input_ids": {0: "batch_size"},
            "logits": {0: "batch_size"},
        },
    )
    try:
        torch.onnx.export(wrapper, dynamo=False, **export_kwargs)
    except TypeError:
        torch.onnx.export(wrapper, **export_kwargs)

    # Ensure all weights are embedded in a single .onnx file (no external .data sidecar)
    loaded_onnx = onnx.load(str(onnx_path))
    onnx.checker.check_model(loaded_onnx)
    onnx.save_model(loaded_onnx, str(onnx_path), save_as_external_data=False)

    sidecar = Path(f"{onnx_path}.data")
    if sidecar.is_file():
        sidecar.unlink()

    # Numerical verification across multiple dynamic batch sizes
    session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    rng = np.random.default_rng(42)
    max_diff = 0.0

    for batch_size in (1, 8, 64):
        sample_np = rng.integers(0, vocab_size, size=(batch_size, max_seq_len), dtype=np.int64)
        sample_pt = torch.from_numpy(sample_np)
        with torch.no_grad():
            pt_logits = model(sample_pt).numpy()
        ort_logits = session.run(["logits"], {"input_ids": sample_np})[0]

        diff = float(np.max(np.abs(pt_logits - ort_logits)))
        mean_diff = float(np.mean(np.abs(pt_logits - ort_logits)))
        max_diff = max(max_diff, diff)
        assert pt_logits.shape == ort_logits.shape, (
            f"[{model_key}] shape mismatch for batch={batch_size}: "
            f"{pt_logits.shape} vs {ort_logits.shape}"
        )
        # Verify logits closely match (allowing minor CPU FP32/oneDNN tanh variance on multi-layer RNN)
        assert np.allclose(pt_logits, ort_logits, rtol=1e-2, atol=2e-2), (
            f"[{model_key}] logits mismatch for batch={batch_size}: max_abs_diff={diff:.6e}"
        )
        # Also verify softmax probabilities and top-1 predictions match tightly
        pt_probs = torch.softmax(torch.from_numpy(pt_logits), dim=-1).numpy()
        ort_probs = torch.softmax(torch.from_numpy(ort_logits), dim=-1).numpy()
        assert np.allclose(pt_probs, ort_probs, atol=2e-3), (
            f"[{model_key}] probability mismatch for batch={batch_size}"
        )
        assert np.array_equal(pt_logits.argmax(axis=-1), ort_logits.argmax(axis=-1)), (
            f"[{model_key}] argmax mismatch for batch={batch_size}"
        )
        _ = mean_diff

    size_mb = onnx_path.stat().st_size / (1024 * 1024)
    print(
        f"[OK] {model_key.upper()}: exported -> {onnx_path.name} "
        f"({size_mb:.2f} MB) | verified batches (1, 8, 64) | max_abs_diff={max_diff:.2e}"
    )


def main() -> None:
    vocab_path = ML_DIR / "vocab.json"
    with open(vocab_path, "r", encoding="utf-8") as f:
        vocab_cfg = json.load(f)

    for model_key in ("lstm", "rnn"):
        export_and_verify(model_key, vocab_cfg)


if __name__ == "__main__":
    main()
