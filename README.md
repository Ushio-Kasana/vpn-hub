# VPN Hub

A simple LuCI app for OpenWrt. One page for VPNs.

- Add a VPN: upload or paste a WireGuard `.conf` or OpenVPN `.ovpn` file.
- Send each device through a VPN, direct, or the default VPN.
- Turn on a kill switch for devices that use a VPN.
- Pause a VPN without deleting it.
- See live speed and totals for each VPN and each device.
- Use a simple page on phones and old TVs: pick a VPN, pick devices, press Connect. No login.
- Turn on Self-management so each visitor changes only their own device, and list **Public manageable devices** (a Chromecast, a shared TV) that anyone can change.

App name: **VPN Hub**. Package name: `luci-app-vpnhub`.

![VPN Hub page in LuCI](docs/screenshot.png)

## Simple page

Turn it on in **Services -> VPN Hub**, in the **Simple page** card. It opens on
its own port (default `8088`): `http://ROUTER_IP:8088/`. It has no password.

With **Self-management** on, a visitor sees only their own device and the
**Public manageable devices** that you tick in the admin page.

| Pick a VPN | Pick devices | Done |
| --- | --- | --- |
| ![Pick a VPN](docs/simple-page.png) | ![Pick devices](docs/simple-page-devices.png) | ![Done](docs/simple-page-done.png) |

The screenshots use sample data (test VPNs and test devices), rendered from the
real simple page.

## Status

`v0.2` — add VPNs, route devices, live counters. Uplink priority and stealth
(`sing-box`) are planned. See [PLAN.md](PLAN.md).

## Requirements

- OpenWrt 25.12.x (`apk` based)
- Root SSH access to the router

Packages:

| Package | Needed for |
| --- | --- |
| `luci-base` | LuCI page and the `rpcd` file-exec call (pulls `rpcd-mod-file`) |
| `pbr` | Per-device policy routing (VPN Hub writes the policies) |
| `kmod-wireguard` + `wireguard-tools` | WireGuard VPNs (kernel module, `wg` command, netifd proto) |
| `openvpn-openssl` | OpenVPN VPNs |
| `firewall4` / `nftables` | Default OpenWrt firewall; VPN Hub adds its traffic counters to it (already installed) |
| `uclient-fetch` | Downloads the installer from GitHub (tiny; the command below adds it) |

`install.sh` installs `luci-base`, `pbr`, `wireguard-tools`, `kmod-wireguard` and `openvpn-openssl` for you.

## Install

Run this in a terminal on your computer: Linux, macOS, or Windows (PowerShell
or Command Prompt, with the built-in OpenSSH Client). Replace the address with
your router's address.

```
ssh root@192.168.1.1 "apk add uclient-fetch && uclient-fetch -q -O - https://raw.githubusercontent.com/Ushio-Kasana/vpn-hub/main/install.sh | sh"
```

The installer:

1. Adds the packages above.
2. Downloads the app files from GitHub.
3. Copies them to the router and keeps your existing settings (`/etc/config/vpnhub`).
4. Enables VPN Hub at boot and restarts `rpcd`.

Then open LuCI and go to **Services -> VPN Hub**. If you were logged in, log
out and log in again. Hard-refresh the page (Cmd+Shift+R on macOS,
Ctrl+Shift+R on Linux or Windows) to skip old cached files.

To update, run the same command again. Your VPNs and rules stay.

A LuCI Software (`.apk`) package is not available yet.

## Development

Copy files from this checkout to a router (the router needs the packages above):

```
sh scripts/deploy.sh root@192.168.1.1
```

`sh install.sh` on the router also works from a copy of this repo, and installs
the packages for you.

## Layout

```
luci-app-vpnhub/root/   files that go to the router, same paths
  usr/share/luci/menu.d/luci-app-vpnhub.json   menu entry
  usr/share/rpcd/acl.d/luci-app-vpnhub.json    access control
  www/luci-static/resources/view/vpnhub/overview.js   the page
  www/vpnhub-simple/    simple page for phones and TVs, plus its CGI
  usr/libexec/vpnhub    backend (shell, returns JSON)
  etc/config/vpnhub     app settings (UCI)
  etc/init.d/vpnhub     re-applies rules and counters at boot
install.sh              installer that runs on the router
scripts/deploy.sh       copy files from a checkout to the router
PLAN.md                 design and milestones
docs/                   screenshots
```

## License

MIT. See [LICENSE](LICENSE).
