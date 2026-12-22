#!/bin/zsh
# Doppelklick: startet die Desktop-Fassung für Zoom- und Teams-App.
cd "$(dirname "$0")/.."
VENV="$HOME/Projects/itsgiving/venv"          # vorhandene Installation des Originals
[ -x "$VENV/bin/python" ] || VENV=".venv"
if [ ! -x "$VENV/bin/python" ]; then
  echo "Erster Start: Python-Pakete werden geladen (rund 1 GB)."
  uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r requirements.txt || exit 1
fi
[ -f local/calibration.json ] || "$VENV/bin/python" desktop/run_business.py --calibrate
"$VENV/bin/python" desktop/run_business.py
