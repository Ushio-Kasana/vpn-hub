#!/bin/sh
# Copy VPN Hub files from this checkout to an OpenWrt router over SSH.
# Usage: sh scripts/deploy.sh root@ROUTER_IP
#    or: ROUTER=root@ROUTER_IP sh scripts/deploy.sh
# Copies files only. For packages and a full install, use install.sh.

set -e

ROUTER="${1:-${ROUTER:-}}"
if [ -z "$ROUTER" ]; then
	echo "Usage: sh scripts/deploy.sh root@ROUTER_IP"
	echo "   or: ROUTER=root@ROUTER_IP sh scripts/deploy.sh"
	exit 1
fi

BUILD="2026-12-25.4"
BASE="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$BASE/luci-app-vpnhub/root"

# Ask for the password only once.
SSH_OPTS="-o ControlMaster=auto -o ControlPath=/tmp/vpnhub-ssh-%r@%h:%p -o ControlPersist=60"

echo "Deploying VPN Hub (build $BUILD) to $ROUTER ..."

# OpenWrt has no sftp-server, so scp fails. Use tar over ssh instead.
# shellcheck disable=SC2086
COPYFILE_DISABLE=1 tar -C "$SRC" -cf - www usr etc/init.d/vpnhub | ssh $SSH_OPTS "$ROUTER" 'tar -xf - -C /'

# Keep the existing app config if the router already has one.
# shellcheck disable=SC2086
if ! ssh $SSH_OPTS "$ROUTER" '[ -f /etc/config/vpnhub ]'; then
	# shellcheck disable=SC2086
	ssh $SSH_OPTS "$ROUTER" 'cat > /etc/config/vpnhub' < "$SRC/etc/config/vpnhub"
fi

# shellcheck disable=SC2086
ssh $SSH_OPTS "$ROUTER" "chmod +x /usr/libexec/vpnhub /etc/init.d/vpnhub /www/vpnhub-simple/cgi-bin/vpnhub; /etc/init.d/vpnhub enable 2>/dev/null; rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache/*; /etc/init.d/rpcd restart; if grep -q '$BUILD' /usr/libexec/vpnhub && grep -q '$BUILD' /www/luci-static/resources/view/vpnhub/overview.js; then echo \"Router files updated (build $BUILD).\"; else echo \"ERROR: router files are not the new build.\"; exit 1; fi; echo \"VPN Hub deployed. Log out, log in again, then hard-refresh the page.\""

# shellcheck disable=SC2086
ssh $SSH_OPTS -O exit "$ROUTER" 2>/dev/null || true
