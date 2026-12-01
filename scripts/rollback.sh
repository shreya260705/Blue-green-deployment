#!/usr/bin/env bash
# ==============================================================================
# CloudVault: Automated Rollback Script
# Usage: ./scripts/rollback.sh [BLUE|GREEN]
# ==============================================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
UPSTREAM_FILE="$ROOT_DIR/nginx/active-upstream.conf"

echo "=================================================="
echo " CLOUDVAULT AUTOMATED ROLLBACK"
echo "=================================================="

# Detect currently active release from Nginx upstream
# Do not depend on the production API because it may be unavailable
# when the active release has failed.
if [ ! -f "$UPSTREAM_FILE" ]; then
    echo "[ERROR] Nginx upstream config not found:"
    echo "        $UPSTREAM_FILE"
    exit 1
fi

ACTIVE_UPSTREAM=$(grep -Eo 'cloudvault-(blue|green):800[12]' "$UPSTREAM_FILE" || true)

case "$ACTIVE_UPSTREAM" in
    cloudvault-blue:8001)
        CURRENT_RELEASE="BLUE"
        ;;
    cloudvault-green:8002)
        CURRENT_RELEASE="GREEN"
        ;;
    *)
        echo "[ERROR] Unable to identify active release from Nginx upstream."
        echo "Detected value: ${ACTIVE_UPSTREAM:-EMPTY}"
        echo "Aborting rollback safely."
        exit 1
        ;;
esac

# Select rollback target
if [ -n "${1:-}" ]; then
    TARGET="${1^^}"

    if [ "$TARGET" != "BLUE" ] && [ "$TARGET" != "GREEN" ]; then
        echo "[ERROR] Invalid rollback target: $TARGET"
        echo "Target must be BLUE or GREEN."
        exit 1
    fi

    if [ "$TARGET" = "$CURRENT_RELEASE" ]; then
        echo "[ERROR] Target $TARGET is already active."
        echo "Refusing unnecessary rollback."
        exit 1
    fi
else
    # Automatic rollback: choose the opposite release
    if [ "$CURRENT_RELEASE" = "GREEN" ]; then
        TARGET="BLUE"
    else
        TARGET="GREEN"
    fi
fi

echo "Currently Active Version : $CURRENT_RELEASE"
echo "Rolling Back To Target  : $TARGET"

# Select existing switch script
if [ "$TARGET" = "BLUE" ]; then
    SWITCH_SCRIPT="$SCRIPT_DIR/switch-to-blue.sh"
else
    SWITCH_SCRIPT="$SCRIPT_DIR/switch-to-green.sh"
fi

if [ ! -f "$SWITCH_SCRIPT" ]; then
    echo "[ERROR] Switch script not found: $SWITCH_SCRIPT"
    exit 1
fi

# Execute traffic switch
echo "Executing rollback switch to $TARGET..."
bash "$SWITCH_SCRIPT"

# Verify rollback using production API after switching
VERIFY_RES=$(curl -s -m 3 http://127.0.0.1/api/version || true)

if echo "$VERIFY_RES" | grep -q "\"release\":\"$TARGET\""; then
    echo "=================================================="
    echo " ROLLBACK COMPLETED: Production restored to $TARGET"
    echo "=================================================="
    exit 0
else
    echo "[ERROR] Rollback verification failed! Live version is not $TARGET."
    echo "Response: ${VERIFY_RES:-EMPTY}"
    exit 1
fi
