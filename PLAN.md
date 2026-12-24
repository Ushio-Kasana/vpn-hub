# VPN Hub — design and plan

## Goal

One simple page in LuCI to manage VPNs on an OpenWrt router:

1. Add a VPN: upload or paste a config file, or a share link.
2. Pick a default: send all devices direct, or all through a tunnel.
3. Pick per-device rules: device A -> tunnel 1, device B -> direct.
4. Pick internet sources (uplinks) and their priority.

Need at least: WireGuard, OpenVPN, stealth.

## How it works

VPN Hub is a **front end**. It does not implement VPN protocols. It drives
parts that OpenWrt already has, and hides their many settings behind
one page.

| Part | On the router | Job |
| --- | --- | --- |
| UI | LuCI page (JavaScript), `overview.js` | one page, three cards |
| Backend | `/usr/libexec/vpnhub` (shell, JSON in/out) | read state, write config, reload services |
| App state | `/etc/config/vpnhub` (UCI) | uplinks, tunnels, rules |
| WireGuard | `network` UCI + `wireguard-tools` | tunnel `wg0`, `wg1`, ... |
| OpenVPN | `openvpn` UCI + `/etc/openvpn/<name>.conf` | tunnel process |
| Stealth | `sing-box` config, service | tunnel that looks like normal HTTPS |
| Per-device routing | `pbr` (`pbr` UCI) | device -> tunnel policies |
| Uplink order | route `metric` on WAN interfaces | 1 = main, 2 = backup |
| Failover | `mwan3` (optional) | move to backup when main is down |

### Why reuse PBR and netifd instead of writing our own routing

Routing per device on OpenWrt is hard. You need firewall marks, extra
routing tables, and DNS handling. `pbr` does all of this and is already in
the official feed. Our backend writes `pbr` policies
from VPN Hub rules. The user never has to see them.

Lesson from the first manual setup: `Route Allowed IPs` on a WireGuard peer
did not add the default route on OpenWrt 25.12.7 (the handshake worked, but
`ip route` had no route into `wg0`). For "all devices through VPN", the app
must add the two half-default routes itself (`0.0.0.0/1` and `128.0.0.0/1`
via the tunnel) or use a PBR policy for `0.0.0.0/0`. Do not rely on netifd.

## UI (one page)

```
VPN Hub

[ Internet sources ]
  #1  eth0 (WAN)      192.168.1.2   up     [Move up] [Move down]
  #2  eth1 (USB 4G)   -             down

[ VPN tunnels ]                          [ + Add VPN ]
  wg0   WireGuard   Connected   [Edit] [Delete]
  ovpn1 OpenVPN     Down        [Edit] [Delete]

[ Devices ]                   Default for new devices: ( Direct  v )
  Laptop      192.168.1.10  aa:bb:..   ( Direct  v )
  Phone       192.168.1.11  cc:dd:..   ( wg0     v )
```

Add VPN flow (one modal):

1. Type: WireGuard / OpenVPN / Stealth.
2. Drop or pick a file (`.conf`, `.ovpn`), or paste text, or paste a link.
3. Name (default from file name).
4. Save. The app does:
   - parse the file,
   - create the UCI sections,
   - add the tunnel to the `wan` firewall zone,
   - restart only what changed.

## App state: `/etc/config/vpnhub`

```
config vpnhub 'config'
	option enabled '1'
	option default_tunnel ''        # '' = direct, else tunnel name
	option strict_killswitch '0'    # 1 = no internet for devices if tunnel down

config uplink
	option interface 'wan'
	option priority '1'

config tunnel
	option name 'wg0'
	option type 'wireguard'         # wireguard | openvpn | singbox
	option enabled '1'
	option source 'imported'        # imported | manual

config rule
	option mac 'aa:bb:cc:dd:ee:ff'
	option tunnel 'wg0'             # '' = direct
	option enabled '1'
```

Tunnel details stay in the native configs (`network`, `openvpn`,
`sing-box`). `vpnhub` only stores names and links. That way other LuCI
pages and `pbr` still work, and removing VPN Hub does not break the network.

## Backend API (`/usr/libexec/vpnhub`)

One executable. First argument is the command. Output is JSON.

| Command | Input | Output |
| --- | --- | --- |
| `status` | - | uplinks, tunnels (up/down), devices, rules, default |
| `tunnel-add` | JSON: `{type, name, config}` | `{ok}` or `{error}` |
| `tunnel-delete` | JSON: `{name}` | `{ok}` |
| `rule-set` | JSON: `{mac, tunnel}` | `{ok}` |
| `rule-delete` | JSON: `{mac}` | `{ok}` |
| `default-set` | JSON: `{tunnel}` | `{ok}` |
| `uplink-priority` | JSON: `{order: ["wan","wan2"]}` | `{ok}` |
| `apply` | - | commits UCI, reloads network/firewall/pbr/openvpn |

The UI calls the script with `fs.exec()` (LuCI's file exec). The ACL file
gives execute permission for this one path only.

## Behaviour rules

- **No DNS leak:** for a device in a tunnel, DNS must use that tunnel.
  PBR `dns_policy` does this (send device DNS to the tunnel's DNS). When
  "Direct", DNS stays on the WAN. In "all devices via tunnel" mode, set
  dnsmasq to send DNS to the tunnel DNS. Test: `dnsleaktest.com`.
- **Tunnel down:** default = device falls back to direct (PBR default).
  With `strict_killswitch=1`, device has no internet instead.
- **Delete tunnel:** remove its PBR rules, firewall zone entry, routes,
  and the tunnel's config. Never leave dangling rules.
- **One tunnel per device.** A device has one dropdown.
- **Uplink priority:** lower metric wins. `mwan3` only when the user turns
  on "automatic failover".

## Milestones

- **M0 — scaffold (now).** Project folder, menu entry, ACL, backend
  `status` command, read-only page with three cards, deploy script.
- **M1 — tunnels.** `tunnel-add` / `tunnel-delete` for WireGuard
  (parse `[Interface]` + `[Peer]`) and OpenVPN (write `.conf`, uci
  instance). Firewall zone auto-add. Show up/down. Test the handshake on the router.
- **M2 — per-device rules.** Device list (DHCP leases + ARP), dropdown per
  device, default selector. Generate PBR policies + DNS policies. Test
  with `api.ipify.org` from two devices. Kill-switch toggle.
- **M3 — uplinks.** Uplink list from default routes + WAN interfaces.
  Priority via metric. Optional `mwan3` failover.
- **M4 — stealth.** `sing-box` driver: import a share link or JSON
  (VLESS+Reality, Trojan, Shadowsocks). This gives "looks like HTTPS".
  Check if AmneziaWG is in the feed then.
- **M5 — package and publish.** OpenWrt package Makefile, build `.apk`
  with the OpenWrt SDK in GitHub Actions, attach to a GitHub release,
  public repo with README, screenshots and install steps.

## Testing

On a test router:

1. `sh scripts/deploy.sh root@192.168.1.1`
2. Open `http://192.168.1.1` -> Services -> VPN Hub.
3. `ssh root@192.168.1.1 /usr/libexec/vpnhub status` — compare with the page.
4. Import a WireGuard `.conf` and check the `wg show` handshake.
5. Device A -> `curl https://api.ipify.org` shows the VPN IP; device B
   shows the normal ISP IP.
6. After M4: check that a stealth tunnel connects and carries traffic.

## Risks and limits

- Low-power routers (for example 1 GB RAM) need a light page (no heavy
  polling).
- OpenVPN is slower than WireGuard on low-power routers. Say so in the UI.
- Stealth is a moving target. `sing-box` may change config format between
  versions. Pin the version in the package dependencies.
- Two VPN drivers writing to `wan` zone and `pbr` can conflict. The backend
  must own its own entries and clean them on delete.
- `Route Allowed IPs` on 25.12.7 did not install the route. Do not use it
  for the "all devices" path.
