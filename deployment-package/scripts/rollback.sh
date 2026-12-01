#!/usr/bin/env bash
# ==============================================================================
# CloudVault: Automated Rollback Script
# Usage: ./scripts/rollback.sh [TARGET_OPTIONAL]
# ==============================================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "=================================================="
echo " CLOUDVAULT AUTOMATED ROLLBACK"
echo "=================================================="

# Determine currently active version
CURRENT_RES=$(curl -s -m 3 http://127.0.0.1/api/version || true)
CURRENT_RELEASE=$(echo "$CURRENT_RES" | grep -o '"release":"[^"]*"' | cut -d'"' -f4 || echo "")

if [ -n "$1" ]; then
    TARGET="${1^^}"
else
    if [ "$CURRENT_RELEASE" = "GREEN" ]; then
        TARGET="BLUE"
    else
        TARGET="GREEN"
    fi
fi

echo "Currently Active Version : ${CURRENT_RELEASE:-UNKNOWN}"
echo "Rolling Back To Target   : $TARGET"

if [ "$TARGET" = "BLUE" ]; then
    SWITCH_SCRIPT="$SCRIPT_DIR/switch-to-blue.sh"
else
    SWITCH_SCRIPT="$SCRIPT_DIR/switch-to-green.sh"
fi

# Execute switch script to target
echo "Executing rollback switch to $TARGET..."
bash "$SWITCH_SCRIPT"

# Verify rollback on live port 80
VERIFY_RES=$(curl -s -m 3 http://127.0.0.1/api/version || true)
if echo "$VERIFY_RES" | grep -q "\"release\":\"$TARGET\""; then
    echo "=================================================="
    echo " ROLLBACK COMPLETED: Production restored to $TARGET"
    echo "=================================================="
    exit 0
else
    echo "  [ERROR] Rollback verification failed! Live version is not $TARGET."
    exit 1
fi
