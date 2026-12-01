#!/usr/bin/env bash
# ==============================================================================
# CloudVault: Automated Blue-Green Deployment Script
# Usage: ./scripts/deploy.sh [BLUE|GREEN]
# ==============================================================================
set -e

TARGET="${1^^}" # Convert to uppercase

if [ "$TARGET" != "BLUE" ] && [ "$TARGET" != "GREEN" ]; then
    echo "Usage: $0 [BLUE|GREEN]"
    echo "Example: $0 GREEN"
    exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if [ "$TARGET" = "BLUE" ]; then
    PORT=8001
    CONTAINER="cloudvault-blue"
    SWITCH_SCRIPT="$SCRIPT_DIR/switch-to-blue.sh"
else
    PORT=8002
    CONTAINER="cloudvault-green"
    SWITCH_SCRIPT="$SCRIPT_DIR/switch-to-green.sh"
fi

echo "=================================================="
echo " DEPLOYMENT WORKFLOW: Target $TARGET"
echo "=================================================="

# 1. Ensure target container is running / built
echo "[Step 1/4] Ensuring container $CONTAINER is running..."
docker compose -f "$ROOT_DIR/docker/docker-compose.yml" up -d "$CONTAINER"

# 2. Wait for health endpoint to report healthy
echo "[Step 2/4] Waiting for $CONTAINER on port $PORT to become healthy..."
MAX_RETRIES=15
COUNT=0
HEALTHY=false

while [ $COUNT -lt $MAX_RETRIES ]; do
    RESPONSE=$(curl -s -m 2 "http://127.0.0.1:$PORT/health" || true)
    if echo "$RESPONSE" | grep -q '"status":"healthy"'; then
        HEALTHY=true
        break
    fi
    echo "  Waiting for $CONTAINER ($COUNT/$MAX_RETRIES)..."
    sleep 2
    COUNT=$((COUNT + 1))
done

if [ "$HEALTHY" = false ]; then
    echo "  [ERROR] $CONTAINER failed health checks on port $PORT within timeout!"
    echo "  Deployment aborted. Live traffic remains unchanged."
    exit 1
fi
echo "  --> $CONTAINER is HEALTHY."

# 3. Switch live traffic to target
echo "[Step 3/4] Promoting $TARGET to receive live production traffic..."
bash "$SWITCH_SCRIPT"

# 4. Final verification through Nginx
echo "[Step 4/4] Final verification through Nginx proxy..."
FINAL_VER=$(curl -s -m 5 http://127.0.0.1/api/version || true)
if echo "$FINAL_VER" | grep -q "\"release\":\"$TARGET\""; then
    echo "=================================================="
    echo " DEPLOYMENT SUCCESSFUL: $TARGET is now LIVE on Port 80"
    echo "=================================================="
    exit 0
else
    echo "  [ERROR] Final verification failed! Expected $TARGET but got: $FINAL_VER"
    echo "  Triggering automatic rollback..."
    bash "$SCRIPT_DIR/rollback.sh"
    exit 1
fi
