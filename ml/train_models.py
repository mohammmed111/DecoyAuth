"""Model Training Pipeline for Honey Password Generation (RNN vs. LSTM).

DecoyAuth_proj - Task 2 (Part 1: Training) - scaled-up version

This script:
1. Loads the preprocessed sequences from `processed_data.npz` and `vocab.json`.
2. Builds and trains two character-level language models:
   - SimpleRNN (`rnn_model.pt`)
   - LSTM (`lstm_model.pt`)
3. Evaluates both models on the validation split (Loss, Accuracy, Perplexity),
   stops early when validation loss stops improving, and reports final TEST
   metrics for the best checkpoint of each model.
4. Saves trained checkpoints, training metrics (`training_history.json`), and a
   comparison plot (`training_comparison.png`).

Scaling notes:
- All sequences live on the GPU as uint8 and are batched by index, which avoids
  DataLoader overhead and keeps RAM/VRAM small even with millions of rows.
- The model class is unchanged, so checkpoints stay compatible with
  generate_honeywords.py.

Usage:
    python train_models.py
    python train_models.py --epochs 40 --batch-size 2048 --hidden-dim 512
    python train_models.py --models lstm
"""

import argparse
import json
import math
import os
import time
from typing import Dict, Iterator, List, Optional, Tuple

import numpy as np
import torch
import torch.nn as nn


# ==========================================
# 1. Model Architecture (RNN & LSTM)
# ==========================================
class CharPasswordModel(nn.Module):
    """Character-level RNN or LSTM model for next-character prediction."""

    def __init__(
        self,
        vocab_size: int,
        model_type: str = "lstm",
        embed_dim: int = 64,
        hidden_dim: int = 256,
        num_layers: int = 2,
        dropout: float = 0.2,
    ) -> None:
        super().__init__()
        self.model_type = model_type.lower()
        self.vocab_size = vocab_size
        self.embed_dim = embed_dim
        self.hidden_dim = hidden_dim
        self.num_layers = num_layers
        self.dropout_rate = dropout

        self.embedding = nn.Embedding(
            num_embeddings=vocab_size,
            embedding_dim=embed_dim,
            padding_idx=0,
        )

        rnn_dropout = dropout if num_layers > 1 else 0.0
        if self.model_type == "lstm":
            self.rnn = nn.LSTM(
                input_size=embed_dim,
                hidden_size=hidden_dim,
                num_layers=num_layers,
                batch_first=True,
                dropout=rnn_dropout,
            )
        elif self.model_type == "rnn":
            self.rnn = nn.RNN(
                input_size=embed_dim,
                hidden_size=hidden_dim,
                num_layers=num_layers,
                nonlinearity="tanh",
                batch_first=True,
                dropout=rnn_dropout,
            )
        else:
            raise ValueError(
                f"Unsupported model_type: {model_type}. Use 'rnn' or 'lstm'."
            )

        self.dropout = nn.Dropout(dropout)
        self.fc = nn.Linear(hidden_dim, vocab_size)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        embedded = self.embedding(x)  # (batch, seq_len, embed_dim)
        output, _ = self.rnn(embedded)  # (batch, seq_len, hidden_dim)
        last_hidden = output[:, -1, :]  # take final time step
        logits = self.fc(self.dropout(last_hidden))  # (batch, vocab_size)
        return logits


# ==========================================
# 2. Data Loading (GPU-resident tensors)
# ==========================================
Split = Tuple[torch.Tensor, torch.Tensor]


def _to_tensor(arr: np.ndarray, device: torch.device) -> torch.Tensor:
    """Store sequences compactly (uint8 when the vocab allows) on the target device."""
    if arr.max() < 256:
        arr = arr.astype(np.uint8, copy=False)
    return torch.from_numpy(np.ascontiguousarray(arr)).to(device)


def load_preprocessed_data(
    device: torch.device,
    npz_path: str = "processed_data.npz",
    vocab_path: str = "vocab.json",
) -> Tuple[Split, Split, Optional[Split], Dict]:
    """Load preprocessed arrays and move them to `device`."""
    if not os.path.isfile(npz_path) or not os.path.isfile(vocab_path):
        raise FileNotFoundError(
            f"Missing '{npz_path}' or '{vocab_path}'. "
            "Please run data_preprocessing.py first."
        )

    with open(vocab_path, "r", encoding="utf-8") as f:
        vocab_cfg = json.load(f)

    data = np.load(npz_path)
    train = (_to_tensor(data["X_train"], device), _to_tensor(data["y_train"], device))
    val = (_to_tensor(data["X_val"], device), _to_tensor(data["y_val"], device))
    test: Optional[Split] = None
    if "X_test" in data.files:  # older npz files do not contain test sequences
        test = (_to_tensor(data["X_test"], device), _to_tensor(data["y_test"], device))

    print(
        f"Loaded datasets -> Train sequences: {len(train[0]):,} | Val sequences: {len(val[0]):,}"
        + (f" | Test sequences: {len(test[0]):,}" if test else "")
    )
    print(
        f"Vocab size: {vocab_cfg['vocab_size']} | Max seq len: {vocab_cfg['max_seq_len']}"
    )
    return train, val, test, vocab_cfg


def iterate_batches(
    split: Split, batch_size: int, shuffle: bool
) -> Iterator[Tuple[torch.Tensor, torch.Tensor]]:
    """Yield (X, y) mini-batches as int64 tensors, indexing GPU-resident data."""
    X, y = split
    n = X.size(0)
    order = (
        torch.randperm(n, device=X.device)
        if shuffle
        else torch.arange(n, device=X.device)
    )
    for start in range(0, n, batch_size):
        idx = order[start : start + batch_size]
        yield X[idx].long(), y[idx].long()


# ==========================================
# 3. Training & Evaluation Loop
# ==========================================
@torch.no_grad()
def evaluate(
    model: nn.Module,
    split: Split,
    criterion: nn.Module,
    batch_size: int,
) -> Tuple[float, float]:
    """Evaluate loss and top-1 next-character accuracy on a split."""
    model.eval()
    total_loss = torch.zeros((), device=split[0].device)
    correct = torch.zeros((), device=split[0].device)
    total = 0

    for xb, yb in iterate_batches(split, batch_size, shuffle=False):
        logits = model(xb)
        total_loss += criterion(logits, yb) * xb.size(0)
        correct += (logits.argmax(dim=1) == yb).sum()
        total += xb.size(0)

    return total_loss.item() / total, correct.item() / total


def train_single_model(
    model_type: str,
    train: Split,
    val: Split,
    test: Optional[Split],
    vocab_cfg: Dict,
    device: torch.device,
    epochs: int = 30,
    batch_size: int = 1024,
    lr: float = 2e-3,
    embed_dim: int = 64,
    hidden_dim: int = 512,
    num_layers: int = 2,
    dropout: float = 0.2,
    patience: int = 4,
    save_path: str = "",
) -> Dict[str, object]:
    """Train a single model (RNN or LSTM), save the best checkpoint, evaluate on test."""
    model = CharPasswordModel(
        vocab_size=vocab_cfg["vocab_size"],
        model_type=model_type,
        embed_dim=embed_dim,
        hidden_dim=hidden_dim,
        num_layers=num_layers,
        dropout=dropout,
    ).to(device)

    n_params = sum(p.numel() for p in model.parameters())
    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=lr)
    scheduler = torch.optim.lr_scheduler.ReduceLROnPlateau(
        optimizer, mode="min", factor=0.5, patience=1
    )

    history: Dict[str, List[float]] = {
        "train_loss": [],
        "train_acc": [],
        "val_loss": [],
        "val_acc": [],
        "val_perplexity": [],
    }

    best_val_loss = float("inf")
    best_epoch = 0
    bad_epochs = 0

    print(f"\n{'=' * 60}")
    print(
        f"Training {model_type.upper()} on {device} | params: {n_params:,} | max {epochs} epochs"
    )
    print(f"{'=' * 60}")

    for epoch in range(1, epochs + 1):
        start_time = time.time()
        model.train()
        running_loss = torch.zeros((), device=device)
        correct = torch.zeros((), device=device)
        total = 0

        for xb, yb in iterate_batches(train, batch_size, shuffle=True):
            optimizer.zero_grad(set_to_none=True)
            logits = model(xb)
            loss = criterion(logits, yb)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
            optimizer.step()

            running_loss += loss.detach() * xb.size(0)
            correct += (logits.argmax(dim=1) == yb).sum()
            total += xb.size(0)

        train_loss = running_loss.item() / total
        train_acc = correct.item() / total
        val_loss, val_acc = evaluate(model, val, criterion, batch_size)
        val_ppl = math.exp(min(val_loss, 20.0))
        scheduler.step(val_loss)

        history["train_loss"].append(round(train_loss, 4))
        history["train_acc"].append(round(train_acc, 4))
        history["val_loss"].append(round(val_loss, 4))
        history["val_acc"].append(round(val_acc, 4))
        history["val_perplexity"].append(round(val_ppl, 2))

        saved_flag = ""
        if val_loss < best_val_loss - 1e-4:
            best_val_loss = val_loss
            best_epoch = epoch
            bad_epochs = 0
            torch.save(
                {
                    "model_type": model_type.lower(),
                    "vocab_size": vocab_cfg["vocab_size"],
                    "max_seq_len": vocab_cfg["max_seq_len"],
                    "embed_dim": embed_dim,
                    "hidden_dim": hidden_dim,
                    "num_layers": num_layers,
                    "dropout": dropout,
                    "best_val_loss": best_val_loss,
                    "best_val_acc": val_acc,
                    "state_dict": model.state_dict(),
                },
                save_path,
            )
            saved_flag = " [Saved Best]"
        else:
            bad_epochs += 1

        print(
            f"Epoch {epoch:02d}/{epochs} ({time.time() - start_time:5.1f}s) | "
            f"Train Loss: {train_loss:.4f} | Train Acc: {train_acc * 100:5.2f}% | "
            f"Val Loss: {val_loss:.4f} | Val Acc: {val_acc * 100:5.2f}% | "
            f"Val PPL: {val_ppl:5.2f} | LR: {optimizer.param_groups[0]['lr']:.1e}{saved_flag}"
        )

        if bad_epochs >= patience:
            print(
                f"Early stopping: no val-loss improvement for {patience} epochs "
                f"(best epoch = {best_epoch})."
            )
            break

    result: Dict[str, object] = dict(history)
    result["best_epoch"] = best_epoch

    # Final, one-time evaluation of the BEST checkpoint on the held-out test split
    if test is not None and os.path.isfile(save_path):
        ckpt = torch.load(save_path, map_location=device, weights_only=True)
        model.load_state_dict(ckpt["state_dict"])
        test_loss, test_acc = evaluate(model, test, criterion, batch_size)
        result["test"] = {
            "loss": round(test_loss, 4),
            "acc": round(test_acc, 4),
            "perplexity": round(math.exp(min(test_loss, 20.0)), 2),
        }
        print(
            f"[{model_type.upper()}] TEST -> Loss: {test_loss:.4f} | "
            f"Acc: {test_acc * 100:.2f}% | PPL: {math.exp(min(test_loss, 20.0)):.2f}"
        )

    return result


# ==========================================
# 4. Comparison Plot (Optional Matplotlib)
# ==========================================
def save_comparison_plot(
    histories: Dict[str, Dict[str, object]],
    out_path: str = "training_comparison.png",
) -> None:
    """Plot Validation Loss and Validation Accuracy for the trained models."""
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        print("Note: matplotlib not installed; skipping training_comparison.png.")
        return

    fig, axes = plt.subplots(1, 2, figsize=(12, 4.5), dpi=150)
    markers = {"rnn": "o", "lstm": "s"}

    for name, hist in histories.items():
        epochs = range(1, len(hist["val_loss"]) + 1)
        axes[0].plot(
            epochs,
            hist["val_loss"],
            marker=markers.get(name, "o"),
            label=f"{name.upper()} Val Loss",
        )
        axes[1].plot(
            epochs,
            [a * 100 for a in hist["val_acc"]],
            marker=markers.get(name, "o"),
            label=f"{name.upper()} Val Acc",
        )

    axes[0].set_title("Validation Loss (Lower is Better)")
    axes[0].set_xlabel("Epoch")
    axes[0].set_ylabel("Cross-Entropy Loss")
    axes[1].set_title("Validation Next-Char Accuracy (Higher is Better)")
    axes[1].set_xlabel("Epoch")
    axes[1].set_ylabel("Accuracy (%)")
    for ax in axes:
        ax.grid(True, linestyle="--", alpha=0.4)
        ax.legend()

    plt.tight_layout()
    plt.savefig(out_path)
    plt.close()
    print(f"Saved comparison plot: {out_path}")


# ==========================================
# Main Execution
# ==========================================
def main() -> None:
    parser = argparse.ArgumentParser(description="Train RNN/LSTM honeyword models")
    parser.add_argument("--epochs", type=int, default=30)
    parser.add_argument("--batch-size", type=int, default=1024)
    parser.add_argument("--lr", type=float, default=2e-3)
    parser.add_argument("--hidden-dim", type=int, default=512)
    parser.add_argument("--embed-dim", type=int, default=64)
    parser.add_argument("--num-layers", type=int, default=2)
    parser.add_argument("--dropout", type=float, default=0.2)
    parser.add_argument("--patience", type=int, default=4)
    parser.add_argument(
        "--models", nargs="+", default=["rnn", "lstm"], choices=["rnn", "lstm"]
    )
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Using device: {device}")
    if device.type == "cuda":
        print(f"GPU: {torch.cuda.get_device_name(0)}")
        torch.backends.cudnn.benchmark = True

    train, val, test, vocab_cfg = load_preprocessed_data(device)

    histories: Dict[str, Dict[str, object]] = {}
    for model_type in args.models:
        histories[model_type] = train_single_model(
            model_type=model_type,
            train=train,
            val=val,
            test=test,
            vocab_cfg=vocab_cfg,
            device=device,
            epochs=args.epochs,
            batch_size=args.batch_size,
            lr=args.lr,
            embed_dim=args.embed_dim,
            hidden_dim=args.hidden_dim,
            num_layers=args.num_layers,
            dropout=args.dropout,
            patience=args.patience,
            save_path=f"{model_type}_model.pt",
        )

    with open("training_history.json", "w", encoding="utf-8") as f:
        json.dump(histories, f, indent=2)

    save_comparison_plot(histories, "training_comparison.png")

    print("\nTraining complete! Saved artifacts:")
    for model_type in args.models:
        print(f"  - {model_type}_model.pt")
    print("  - training_history.json")
    print("  - training_comparison.png (if matplotlib is installed)")


if __name__ == "__main__":
    main()
