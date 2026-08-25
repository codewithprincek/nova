#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$ROOT/.tools/llama-b10566"
BIN="$DIR/llama-server"
MODEL="$ROOT/models/llama3.2.gguf"

if [[ ! -x "$BIN" ]]; then
  echo "llama-server missing at $BIN" >&2
  exit 1
fi
if [[ ! -e "$MODEL" ]]; then
  echo "Model missing at $MODEL" >&2
  echo "Expected local llama3.2 GGUF (or a symlink to ~/.ollama blobs)." >&2
  exit 1
fi

export LD_LIBRARY_PATH="$DIR:${LD_LIBRARY_PATH:-}"
THREADS="$(nproc)"
exec "$BIN" \
  -m "$MODEL" \
  --host 127.0.0.1 \
  --port 8787 \
  -c 4096 \
  -t "$THREADS" \
  --alias llama3.2 \
  --jinja
