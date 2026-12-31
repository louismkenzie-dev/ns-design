#!/bin/sh
# Starts NS Design and opens it in your browser. Leave this window open while you work; close it to stop.
cd "$(dirname "$0")"
NODE="$(command -v node || true)"
if [ -z "$NODE" ]; then
  for candidate in /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.volta/bin/node" "$HOME/.local/bin/node"; do
    if [ -x "$candidate" ]; then NODE="$candidate"; break; fi
  done
fi
if [ -z "$NODE" ]; then
  echo "Node.js was not found. Install it from nodejs.org, then double-click this again."
  exit 1
fi
exec "$NODE" server.mjs
