#!/bin/sh
# VPN Hub installer for OpenWrt 25.12+ (apk based).
#
# Run on the router:
#   apk add uclient-fetch
#   uclient-fetch -q -O - https://raw.githubusercontent.com/Ushio-Kasana/vpn-hub/main/install.sh | sh
#
# Or from a copy of this repo: sh install.sh [path-to-repo]
#
# It installs the packages VPN Hub needs, downloads the app files from GitHub,
# copies them to the router, keeps an existing /etc/config/vpnhub, enables the
# boot script and restarts rpcd.

set -u

REPO="${VPNHUB_REPO:-Ushio-Kasana/vpn-hub}"
BRANCH="${VPNHUB_BRANCH:-main}"
TAR_URL="https://codeload.github.com/$REPO/tar.gz/refs/heads/$BRANCH"
DEPS="luci-base pbr wireguard-tools kmod-wireguard openvpn-openssl"
TMP="/tmp/vpnhub-install.$$"

say() { printf '%s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; rm -rf "$TMP"; exit 1; }

[ "$(id -u)" = "0" ] || die "Run this script as root on the router."

if command -v apk >/dev/null 2>&1; then
	PM="apk"
elif command -v opkg >/dev/null 2>&1; then
	PM="opkg"
else
	die "No apk or opkg found. Run this on OpenWrt."
fi

# Use a local copy of the repo if there is one; else download from GitHub.
SCRIPT_DIR="$(cd "$(dirname "$0")" 2>/dev/null && pwd)"
ROOT=""
for d in "${SCRIPT_DIR:-}" "${1:-}" "$(pwd)"; do
	if [ -n "$d" ] && [ -f "$d/luci-app-vpnhub/root/usr/libexec/vpnhub" ]; then
		ROOT="$d/luci-app-vpnhub/root"
		break
	fi
done

say "Updating package lists..."
if [ "$PM" = "apk" ]; then
	apk update || die "apk update failed. Check the router's internet connection."
else
	opkg update >/dev/null 2>&1 || true
fi

say "Installing packages: $DEPS"
# shellcheck disable=SC2086
if [ "$PM" = "apk" ]; then
	apk add $DEPS || die "Could not install packages. Check the router's internet connection."
else
	opkg install $DEPS || die "Could not install packages. Check the router's internet connection."
fi

if [ -z "$ROOT" ]; then
	# Make sure the router has a tool to download the app files.
	if ! command -v uclient-fetch >/dev/null 2>&1 && ! command -v curl >/dev/null 2>&1 && ! command -v wget >/dev/null 2>&1; then
		say "Installing uclient-fetch (downloader)..."
		if [ "$PM" = "apk" ]; then
			apk add uclient-fetch >/dev/null 2>&1 || true
		else
			opkg install uclient-fetch >/dev/null 2>&1 || true
		fi
	fi

	mkdir -p "$TMP" || die "Could not create $TMP."
	say "Downloading VPN Hub from GitHub ($REPO)..."
	if command -v uclient-fetch >/dev/null 2>&1; then
		uclient-fetch -q -O "$TMP/vpnhub.tar.gz" "$TAR_URL" || die "Download failed. Check the router's internet connection."
	elif command -v curl >/dev/null 2>&1; then
		curl -fsSL -o "$TMP/vpnhub.tar.gz" "$TAR_URL" || die "Download failed. Check the router's internet connection."
	elif command -v wget >/dev/null 2>&1; then
		wget -q -O "$TMP/vpnhub.tar.gz" "$TAR_URL" || die "Download failed. Check the router's internet connection."
	elif busybox --list 2>/dev/null | grep -qx wget; then
		busybox wget -q -O "$TMP/vpnhub.tar.gz" "$TAR_URL" || die "Download failed. Check the router's internet connection."
	else
		die "No download tool found. Install uclient-fetch and run this again."
	fi

	[ -s "$TMP/vpnhub.tar.gz" ] || die "Download failed (empty file)."
	tar -xzf "$TMP/vpnhub.tar.gz" -C "$TMP" || die "Could not unpack the archive."
	for d in "$TMP"/*/luci-app-vpnhub/root; do
		[ -f "$d/usr/libexec/vpnhub" ] && ROOT="$d"
	done
	[ -n "$ROOT" ] || die "VPN Hub files not found in the archive."
fi

say "Installing files..."
( cd "$ROOT" && tar -cf - www usr etc/init.d/vpnhub ) | tar -xf - -C / || die "Could not copy files to the router."
if [ ! -f /etc/config/vpnhub ]; then
	cp "$ROOT/etc/config/vpnhub" /etc/config/vpnhub || die "Could not write /etc/config/vpnhub."
fi
chmod +x /usr/libexec/vpnhub /etc/init.d/vpnhub /www/vpnhub-simple/cgi-bin/vpnhub
/etc/init.d/vpnhub enable 2>/dev/null || true
rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache/* 2>/dev/null
[ -x /etc/init.d/rpcd ] && /etc/init.d/rpcd restart

rm -rf "$TMP"
say ""
say "VPN Hub is installed."
say "Open LuCI -> Services -> VPN Hub."
say "If you were logged in to LuCI, log out and log in again."
