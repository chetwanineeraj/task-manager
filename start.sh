#!/usr/bin/env bash
set -euo pipefail

# Resolve script directory even when invoked via symlink (e.g. start.command)
SOURCE="${BASH_SOURCE[0]}"
while [ -L "$SOURCE" ]; do
  DIR="$(cd -P "$(dirname "$SOURCE")" && pwd)"
  SOURCE="$(readlink "$SOURCE")"
  [[ "$SOURCE" != /* ]] && SOURCE="$DIR/$SOURCE"
done
SCRIPT_DIR="$(cd -P "$(dirname "$SOURCE")" && pwd)"
cd "$SCRIPT_DIR"

echo "====================================================================="
echo "  Goal-Driven Task Manager, Reminder & Time Planner"
echo "  BRD v1.1 - macOS Startup Script"
echo "====================================================================="
echo

# 1. Load Homebrew / nvm if node isn't already in PATH (e.g. Finder launch)
if ! command -v node >/dev/null 2>&1; then
  export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
  if [ -s "$HOME/.nvm/nvm.sh" ]; then
    # shellcheck source=/dev/null
    . "$HOME/.nvm/nvm.sh"
  fi
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is not installed or not in PATH!"
  echo "Please install Node.js from https://nodejs.org and try again."
  exit 1
fi

# 2. Check for node_modules, install if missing
if [ ! -d "node_modules" ]; then
  echo "[1/2] Dependencies not found. Running 'npm install'..."
  npm install
  echo "[SUCCESS] Dependencies installed successfully."
  echo
else
  echo "[1/2] Dependencies verified."
fi

# 3. Start Vite development server
echo "[2/2] Launching application (default http://localhost:3000)..."
echo "Press Ctrl+C in this window to stop the server at any time."
echo

exec npm start
