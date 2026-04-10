#!/bin/bash
set -euo pipefail

PROJECT_DIR="/Users/AIcoder/AI Projects/Poly-sniper"
cd "$PROJECT_DIR"

mkdir -p "$PROJECT_DIR/logs"

exec /opt/homebrew/bin/npm run start --silent

