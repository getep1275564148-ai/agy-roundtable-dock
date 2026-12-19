#!/usr/bin/env sh
set -eu
SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
INSTALL_JS="$SCRIPT_DIR/scripts/install.mjs"

if command -v node >/dev/null 2>&1; then
  exec node "$INSTALL_JS" "$@"
fi

for CAND in \
  "/Applications/Antigravity.app/Contents/MacOS/Antigravity" \
  "/usr/bin/antigravity" \
  "/opt/Antigravity/antigravity"
do
  if [ -x "$CAND" ]; then
    ELECTRON_RUN_AS_NODE=1 exec "$CAND" "$INSTALL_JS" "$@"
  fi
done

echo "Error: Neither node (>=18) nor Antigravity binary was found." >&2
exit 1
