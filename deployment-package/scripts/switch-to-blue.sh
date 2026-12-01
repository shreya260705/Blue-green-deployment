#!/usr/bin/env bash
# ==============================================================================
# CloudVault: Switch Production Traffic to BLUE (V1.0.0 Stable)
# ==============================================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
NGINX_CONF="$ROOT_DIR/nginx/active-upstream.conf"
BACKUP_CONF="$ROOT_DIR/nginx/active-upstream.conf.bak"

echo "=================================================="
echo " [TRAFFIC SWITCH] Target: BLUE (Port 8001)"
echo "=================================================="

# 1. Health check Blue before switching
echo "[1/5] Verifying Blue health on port 8001..."
BLUE_HEALTH=$(curl -s -m 5 http://127.0.0.1:8001/health || true)
if echo "$BLUE_HEALTH" | grep -q '"status":"healthy"'; then
    echo "  --> Blue instance is HEALTHY."
else
    echo "  [ERROR] Blue is UNHEALTHY or unreachable! Aborting traffic switch."
    echo "  Response: $BLUE_HEALTH"
    exit 1
fi

# 2. Backup current configuration
cp "$NGINX_CONF" "$BACKUP_CONF"

# 3. Update active upstream to Blue
echo "[2/5] Updating active-upstream configuration to cloudvault-blue:8001..."
cat << 'EOF' > "$NGINX_CONF"
upstream active_backend {
    server cloudvault-blue:8001;
}
EOF

# 4. Validate Nginx configuration
echo "[3/5] Validating Nginx configuration..."
if ! docker exec cloudvault-nginx nginx -t; then
    echo "  [ERROR] Nginx configuration test failed! Restoring backup..."
    cp "$BACKUP_CONF" "$NGINX_CONF"
    docker exec cloudvault-nginx nginx -s reload || true
    exit 1
fi

# 5. Reload Nginx safely
echo "[4/5] Reloading Nginx..."
docker exec cloudvault-nginx nginx -s reload

# 6. Verify production traffic through Nginx (Port 80)
echo "[5/5] Verifying production traffic on port 80..."
sleep 1
LIVE_VER=$(curl -s -m 5 http://127.0.0.1/api/version || true)

if echo "$LIVE_VER" | grep -q '"release":"BLUE"'; then
    echo "=================================================="
    echo " SUCCESS: Production traffic routed to BLUE (1.0.0)"
    echo " Live Response: $LIVE_VER"
    echo "=================================================="
    rm -f "$BACKUP_CONF"
    exit 0
else
    echo "  [ERROR] Verification failed! Live traffic did not reach Blue."
    echo "  Rolling back to previous configuration..."
    cp "$BACKUP_CONF" "$NGINX_CONF"
    docker exec cloudvault-nginx nginx -s reload
    rm -f "$BACKUP_CONF"
    exit 1
fi
