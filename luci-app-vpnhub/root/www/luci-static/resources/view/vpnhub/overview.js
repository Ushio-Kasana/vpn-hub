'use strict';
'require view';
'require fs';
'require ui';

var BACKEND = '/usr/libexec/vpnhub';
var UPLOAD = '/tmp/vpnhub-upload';
var POLL_MS = 2500;
var BUILD = '2026-12-25.6';

var CSS = ''
	+ '.vpnhub h2 { margin-bottom: .2em }'
	+ '.vpnhub-top { display: flex; flex-wrap: wrap; gap: .6em; margin: .6em 0 1em }'
	+ '.vpnhub-stat { flex: 1 1 160px; border: 1px solid #ccc; border-radius: 6px; padding: .6em .8em }'
	+ '.vpnhub-stat .num { font-size: 1.4em; font-weight: bold; display: block }'
	+ '.vpnhub-stat .lbl { font-size: .85em; color: #777 }'
	+ '.vpnhub-tunnel { border: 1px solid #ccc; border-radius: 6px; padding: .7em .9em; margin-bottom: .8em }'
	+ '.vpnhub-tunnel-head { display: flex; flex-wrap: wrap; align-items: center; gap: .6em }'
	+ '.vpnhub-tunnel-desc { margin-top: .35em; color: #333 }'
	+ '.vpnhub-grow { flex: 1 1 auto }'
	+ '.vpnhub-badge { display: inline-block; padding: .05em .55em; border-radius: 1em; font-size: .85em; font-weight: bold }'
	+ '.vpnhub-up { background: #d8f0d8; color: #1d6b1d }'
	+ '.vpnhub-down { background: #f6d8d8; color: #8a1f1f }'
	+ '.vpnhub-paused { background: #e6e6e6; color: #555 }'
	+ '.vpnhub-off { opacity: .65; background: #fafafa }'
	+ '.vpnhub-type { background: #e6e6f2; color: #333; padding: .05em .55em; border-radius: 1em; font-size: .85em }'
	+ '.vpnhub-muted { color: #777; font-size: .9em }'
	+ '.vpnhub-rate { font-variant-numeric: tabular-nums; white-space: nowrap }'
	+ '.vpnhub-chips { margin-top: .6em; padding-top: .5em; border-top: 1px dashed #ddd }'
	+ '.vpnhub-chip { display: inline-flex; align-items: center; gap: .35em; padding: .2em .6em; margin: .2em .3em .2em 0; border: 1px solid #ccc; border-radius: 1em; cursor: pointer; user-select: none }'
	+ '.vpnhub-chip input { margin: 0 }'
	+ '.vpnhub-default { margin: .4em 0 .8em }'
	+ '.vpnhub-error { color: #b00; min-height: 1.2em }'
	+ '.vpnhub textarea { width: 100%; font-family: monospace }'
	+ '.vpnhub .cbi-value { margin: .4em 0 }';

function getStatus() {
	return fs.exec(BACKEND, [ 'status' ]).then(function(res) {
		if (res.code != 0)
			throw new Error(res.stderr || 'Could not read VPN Hub status.');
		return JSON.parse(res.stdout || '{}');
	});
}

function backend(args) {
	return fs.exec(BACKEND, args).then(function(res) {
		var out = {};
		try { out = JSON.parse(res.stdout || '{}'); } catch (e) { out = {}; }
		if (res.code != 0 || out.ok === false)
			throw new Error(out.error || res.stderr || 'The router did not complete the request.');
		return out;
	});
}

function fmtBytes(n) {
	n = Number(n) || 0;
	var units = [ 'B', 'KB', 'MB', 'GB', 'TB' ];
	var i = 0;
	while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
	return (i ? n.toFixed(1) : String(Math.round(n))) + ' ' + units[i];
}

function fmtRate(bps) {
	return fmtBytes(bps) + '/s';
}

function badge(text, cls) {
	return E('span', { 'class': 'vpnhub-badge ' + cls }, [ text ]);
}

function typeLabel(type) {
	return type === 'openvpn' ? 'OpenVPN' : (type === 'wireguard' ? 'WireGuard' : String(type || 'VPN'));
}

function detectType(text) {
	var t = String(text || '');
	if (/\[Interface\]/i.test(t) && /(PrivateKey|Address)\s*=/i.test(t))
		return 'wireguard';
	if (/\[Peer\]/i.test(t) && /(PublicKey|Endpoint|AllowedIPs)\s*=/i.test(t))
		return 'wireguard';
	if (/(^|\n)\s*(client|tls-client|remote\s|proto\s|dev\s+tun|remote-cert-tls|redirect-gateway)\b/i.test(t) || /<(ca|connection)>/i.test(t))
		return 'openvpn';
	return '';
}

var COUNTRIES = [
	[ 'AU', 'Australia' ], [ 'NZ', 'New Zealand' ], [ 'US', 'United States' ], [ 'CA', 'Canada' ],
	[ 'GB', 'United Kingdom' ], [ 'IE', 'Ireland' ], [ 'DE', 'Germany' ], [ 'FR', 'France' ],
	[ 'NL', 'Netherlands' ], [ 'BE', 'Belgium' ], [ 'CH', 'Switzerland' ], [ 'AT', 'Austria' ],
	[ 'SE', 'Sweden' ], [ 'NO', 'Norway' ], [ 'DK', 'Denmark' ], [ 'FI', 'Finland' ],
	[ 'IS', 'Iceland' ], [ 'IT', 'Italy' ], [ 'ES', 'Spain' ], [ 'PT', 'Portugal' ],
	[ 'PL', 'Poland' ], [ 'CZ', 'Czechia' ], [ 'SK', 'Slovakia' ], [ 'HU', 'Hungary' ],
	[ 'RO', 'Romania' ], [ 'BG', 'Bulgaria' ], [ 'GR', 'Greece' ], [ 'HR', 'Croatia' ],
	[ 'SI', 'Slovenia' ], [ 'RS', 'Serbia' ], [ 'UA', 'Ukraine' ], [ 'EE', 'Estonia' ],
	[ 'LV', 'Latvia' ], [ 'LT', 'Lithuania' ], [ 'LU', 'Luxembourg' ], [ 'TR', 'Turkey' ],
	[ 'IL', 'Israel' ], [ 'AE', 'United Arab Emirates' ], [ 'SA', 'Saudi Arabia' ], [ 'QA', 'Qatar' ],
	[ 'IN', 'India' ], [ 'PK', 'Pakistan' ], [ 'BD', 'Bangladesh' ], [ 'LK', 'Sri Lanka' ],
	[ 'SG', 'Singapore' ], [ 'MY', 'Malaysia' ], [ 'TH', 'Thailand' ], [ 'VN', 'Vietnam' ],
	[ 'ID', 'Indonesia' ], [ 'PH', 'Philippines' ], [ 'JP', 'Japan' ], [ 'KR', 'South Korea' ],
	[ 'TW', 'Taiwan' ], [ 'HK', 'Hong Kong' ], [ 'CN', 'China' ], [ 'ZA', 'South Africa' ],
	[ 'NG', 'Nigeria' ], [ 'KE', 'Kenya' ], [ 'EG', 'Egypt' ], [ 'BR', 'Brazil' ],
	[ 'AR', 'Argentina' ], [ 'CL', 'Chile' ], [ 'CO', 'Colombia' ], [ 'MX', 'Mexico' ], [ 'PE', 'Peru' ]
];

function flagEmoji(code) {
	code = String(code || '').toUpperCase();
	if (!/^[A-Z]{2}$/.test(code))
		return '';
	try {
		return String.fromCodePoint(0x1F1E6 + code.charCodeAt(0) - 65, 0x1F1E6 + code.charCodeAt(1) - 65);
	} catch (e) {
		return '';
	}
}

function countryName(code) {
	code = String(code || '').toUpperCase();
	for (var i = 0; i < COUNTRIES.length; i++)
		if (COUNTRIES[i][0] === code)
			return COUNTRIES[i][1];
	return code;
}

function locationOptions(selected) {
	selected = String(selected || '').toUpperCase();
	var opts = [ E('option', { value: '', selected: !selected ? 'selected' : null }, [ _('No location') ]) ];
	COUNTRIES.forEach(function(c) {
		opts.push(E('option', { value: c[0], selected: selected === c[0] ? 'selected' : null }, [ flagEmoji(c[0]) + ' ' + c[1] ]));
	});
	return opts;
}

function tunnelLabel(t) {
	var name = t.label || t.name || '';
	var flag = t.country ? flagEmoji(t.country) + ' ' : '';
	return flag + name;
}

function tunnelIsOn(t) {
	return !(t.enabled === 0 || t.enabled === false);
}

function tunnelState(t) {
	if (!tunnelIsOn(t))
		return { text: _('Paused'), cls: 'vpnhub-paused' };
	return { text: stateText(t.up), cls: t.up ? 'vpnhub-up' : 'vpnhub-down' };
}

function uplinkOptions(selected, uplinks) {
	selected = selected || '';
	var seen = {};
	var opts = [ E('option', { value: '', selected: !selected ? 'selected' : null }, [ _('Auto (router default connection)') ]) ];
	(uplinks || []).forEach(function(u) {
		var d = u.device || '';
		if (!d || seen[d])
			return;
		seen[d] = true;
		var text = d + (u.gateway ? ' - ' + _('gateway') + ' ' + u.gateway : '');
		opts.push(E('option', { value: d, selected: selected === d ? 'selected' : null }, [ text ]));
	});
	if (selected && !seen[selected])
		opts.push(E('option', { value: selected, selected: 'selected' }, [ selected + ' ' + _('(not active now)') ]));
	return opts;
}

function suggestName(filename) {
	var s = String(filename || '').replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^[^a-z0-9]+/, '').slice(0, 8);
	return s || 'vpn';
}

function stateText(up) {
	return up ? _('Connected') : _('Offline');
}

function card(title, subtitle, body, extra) {
	return E('div', { 'class': 'cbi-section' }, [
		E('div', { 'class': 'vpnhub-tunnel-head' }, [
			E('h3', { 'class': 'vpnhub-grow', style: 'margin:0' }, [ title ]),
			extra || ''
		]),
		subtitle ? E('p', { 'class': 'cbi-section-descr' }, [ subtitle ]) : '',
		body
	]);
}

return view.extend({
	load: function() {
		return getStatus();
	},

	render: function(initial) {
		var root = E('div', { 'class': 'vpnhub', id: 'vpnhub-root' });
		var prev = {};
		var timer = null;

		function rateFor(key, rx, tx) {
			var now = Date.now();
			var p = prev[key];
			prev[key] = { t: now, rx: Number(rx) || 0, tx: Number(tx) || 0 };
			if (!p || now <= p.t)
				return { rx: 0, tx: 0 };
			var dt = (now - p.t) / 1000;
			if (dt <= 0)
				return { rx: 0, tx: 0 };
			return {
				rx: Math.max(0, (Number(rx) - p.rx) / dt),
				tx: Math.max(0, (Number(tx) - p.tx) / dt)
			};
		}

		function setText(sel, text) {
			var el = root.querySelector(sel);
			if (el)
				el.textContent = text;
		}

		// Shared by the page and by the Add VPN window.
		function setNote(text) {
			var n = root.querySelector('[data-sum="note"]');
			if (n)
				n.textContent = text;
		}

		function updateStats(st) {
			var tunnels = st.tunnels || [];
			var devices = st.devices || [];
			var tn = 0, tt = 0, tunTotal = 0, devTotal = 0;

			tunnels.forEach(function(t) {
				var name = t.name || '';
				var r = rateFor('tun:' + name, t.rx, t.tx);
				tn += r.rx; tt += r.tx;
				tunTotal += (Number(t.rx) || 0) + (Number(t.tx) || 0);
				var key = name.replace(/"/g, '');
				setText('[data-tun-rx="' + key + '"]', fmtRate(r.rx));
				setText('[data-tun-tx="' + key + '"]', fmtRate(r.tx));
				setText('[data-tun-total="' + key + '"]', 'Total \u2193 ' + fmtBytes(t.rx) + '  \u2191 ' + fmtBytes(t.tx));
				var stEl = root.querySelector('[data-tun-state="' + key + '"]');
				if (stEl) {
					var ts = tunnelState(t);
					stEl.textContent = ts.text;
					stEl.className = 'vpnhub-badge ' + ts.cls;
				}
			});

			devices.forEach(function(d) {
				var mac = d.mac || '';
				var r = rateFor('dev:' + mac, d.rx, d.tx);
				devTotal += (Number(d.rx) || 0) + (Number(d.tx) || 0);
				var key = mac.replace(/"/g, '');
				setText('[data-dev-rx="' + key + '"]', fmtRate(r.rx));
				setText('[data-dev-tx="' + key + '"]', fmtRate(r.tx));
				setText('[data-dev-total="' + key + '"]', '\u2193 ' + fmtBytes(d.rx) + '  \u2191 ' + fmtBytes(d.tx));
			});

			setText('[data-sum="vpn-rate"]', fmtRate(tn + tt));
			setText('[data-sum="vpn-total"]', fmtBytes(tunTotal));
			setText('[data-sum="lan-total"]', fmtBytes(devTotal));
			setText('[data-sum="tunnels"]', tunnels.length + ' (' + tunnels.filter(function(t) { return t.up; }).length + ' up)');
			setText('[data-sum="devices"]', String(devices.length));
			setText('[data-sum="updated"]', new Date().toLocaleTimeString());
		}

		function openAddModal(refresh, uplinks) {
			var typeSel = E('select', { 'class': 'cbi-input-select' }, [
				E('option', { value: 'auto' }, [ _('Auto-detect') ]),
				E('option', { value: 'wireguard' }, [ 'WireGuard (.conf)' ]),
				E('option', { value: 'openvpn' }, [ 'OpenVPN (.ovpn)' ])
			]);
			var typeHint = E('div', { 'class': 'cbi-value-description' });
			var nameIn = E('input', {
				'class': 'cbi-input-text', type: 'text', maxlength: 8,
				placeholder: 'myvpn', style: 'width:12em'
			});
			var displayIn = E('input', {
				'class': 'cbi-input-text', type: 'text', maxlength: 40,
				placeholder: _('e.g. Work VPN'), style: 'width:20em'
			});
			var descIn = E('input', {
				'class': 'cbi-input-text', type: 'text', maxlength: 160,
				placeholder: _('Optional note, e.g. for streaming or work'), style: 'width:24em'
			});
			var locSel = E('select', { 'class': 'cbi-input-select' }, locationOptions(''));
			var uplinkSel = E('select', { 'class': 'cbi-input-select' }, uplinkOptions('', uplinks));
			var textIn = E('textarea', {
				'class': 'cbi-input-textarea', rows: 8,
				placeholder: '[Interface]\nPrivateKey = ...\nAddress = ...\n\n[Peer]\nPublicKey = ...\nEndpoint = host:51820\nAllowedIPs = 0.0.0.0/0'
			});
			var fileStatus = E('span', { 'class': 'vpnhub-muted' });
			var workEl = E('p', { 'class': 'vpnhub-muted', style: 'min-height:1.2em' });
			var errEl = E('p', { 'class': 'vpnhub-error' });
			var saveBtn, cancelBtn, guard = null;

			function updateTypeHint() {
				var d = detectType(textIn.value);
				if (d)
					typeHint.textContent = _('Detected') + ': ' + typeLabel(d);
				else
					typeHint.textContent = textIn.value.trim() ? _('Could not detect the type. Pick it above.') : '';
			}

			function showText(text) {
				textIn.value = text;
				updateTypeHint();
			}

			function loadFile(f) {
				if (!f || !window.FileReader)
					return;
				var reader = new window.FileReader();
				reader.onload = function() {
					showText(String(reader.result || ''));
					fileStatus.textContent = ' ' + _('Loaded') + ': ' + f.name + ' (' + f.size + ' ' + _('bytes') + ')';
					if (!nameIn.value.trim())
						nameIn.value = suggestName(f.name);
				};
				reader.onerror = function() {
					fileStatus.textContent = '';
					errEl.textContent = _('Could not read the file. Paste the config text instead.');
				};
				reader.readAsText(f);
			}

			textIn.addEventListener('input', updateTypeHint);

			var fileIn = E('input', {
				type: 'file',
				change: function(ev) {
					var f = ev.target.files && ev.target.files[0];
					loadFile(f);
				}
			});

			function readPickedFile() {
				// Read the file again at save time in case the first read is slow or missed.
				return new Promise(function(resolve, reject) {
					var f = fileIn.files && fileIn.files[0];
					if (!f) { resolve(''); return; }
					if (!window.FileReader) { reject(new Error(_('This browser cannot read files. Paste the config text instead.'))); return; }
					var reader = new window.FileReader();
					reader.onload = function() { resolve(String(reader.result || '')); };
					reader.onerror = function() { reject(new Error(_('Could not read the file.'))); };
					reader.readAsText(f);
				});
			}

			function setBusy(busy, msg) {
				saveBtn.disabled = busy;
				cancelBtn.disabled = busy;
				workEl.textContent = busy ? (msg || '') : '';
			}

			function failMsg(text) {
				if (guard) {
					window.clearTimeout(guard);
					guard = null;
				}
				setNote('');
				setBusy(false);
				errEl.textContent = text;
			}

			function addError(e) {
				var msg = (e && e.message) ? e.message : String(e);
				if (/timed out/i.test(msg))
					msg = _('The router took too long to answer. Reload the page to check the VPN list.');
				failMsg(msg);
			}

			function save() {
				var chosenType = typeSel.value;
				var rawName = nameIn.value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
				var addedName = '';
				errEl.textContent = '';
				setBusy(true, _('Sending the config to the router...'));
				if (guard)
					window.clearTimeout(guard);
				// Show a message even if the browser request never settles.
				guard = window.setTimeout(function() {
					guard = null;
					setBusy(false);
					errEl.textContent = _('The router did not answer. Reload the page to check the VPN list.');
				}, 30000);

				var textPromise = (textIn.value && textIn.value.trim())
					? Promise.resolve(textIn.value)
					: readPickedFile();

				textPromise.then(function(text) {
					var type = chosenType;
					if (type === 'auto')
						type = detectType(text);
					var name = rawName;
					if (!name && fileIn.files && fileIn.files[0])
						name = suggestName(fileIn.files[0].name);
					if (!/^[a-z0-9][a-z0-9_]{0,7}$/.test(name)) {
						failMsg(_('Name must be 1 to 8 letters, numbers or _.'));
						return;
					}
					if (!text.trim()) {
						failMsg(_('Pick a config file or paste the config text.'));
						return;
					}
					if (!type) {
						failMsg(_('Could not detect the VPN type. Pick WireGuard or OpenVPN above.'));
						return;
					}
					addedName = name;
					textIn.value = text;
					// Keep the window open until the router answers, so an error stays visible.
					var label = displayIn.value.trim();
					var desc = descIn.value.trim();
					var country = locSel.value;
					var uplink = uplinkSel.value;
					setNote(_('Adding VPN') + ' "' + name + '" ...');
					return fs.write(UPLOAD, text, 0o600).then(function() {
						setBusy(true, _('The router is adding the VPN...'));
						return fs.exec(BACKEND, [ 'tunnel-add', type, name, label, desc, country, uplink ]);
					}).then(function(res) {
						var out = null;
						try { out = JSON.parse(res.stdout || ''); } catch (e) { out = null; }
						// Only a clear ok:true from the router counts as success.
						if (res.code != 0 || !out || out.ok !== true) {
							var msg = (out && out.error) || (res.stderr ? String(res.stderr).trim() : '');
							if (!msg && res.stdout)
								msg = String(res.stdout).trim().slice(0, 300);
							if (!msg)
								msg = _('The router did not add the VPN.') + (res.code != 0 ? ' (error ' + res.code + ')' : '');
							throw new Error(msg);
						}
						// The router saved the VPN. It reloads the network in the background.
					}).then(function() {
						if (guard) {
							window.clearTimeout(guard);
							guard = null;
						}
						ui.hideModal();
						return refresh();
					}).then(function() {
						setNote(_('VPN added') + ' "' + addedName + '". ' + _('It connects in a few seconds.'));
					}).catch(addError);
				}).catch(addError);
			}

			saveBtn = E('button', {
				'class': 'cbi-button cbi-button-positive',
				click: save
			}, [ _('Add VPN') ]);
			// cancelBtn is created below with the footer buttons.

			var body = [
				E('p', { 'class': 'cbi-section-descr' }, [
					_('Pick a WireGuard .conf or OpenVPN .ovpn file, or paste its text. ' +
					  'The VPN is added and connected by the router. Then pick the devices that use it.')
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, [ _('Type') ]),
					E('div', { 'class': 'cbi-value-field' }, [ typeSel, typeHint ])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, [ _('Short name') ]),
					E('div', { 'class': 'cbi-value-field' }, [
						nameIn,
						E('div', { 'class': 'cbi-value-description' }, [ _('1 to 8 letters, numbers or _. Used inside the router and in the address.') ])
					])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, [ _('Display name') ]),
					E('div', { 'class': 'cbi-value-field' }, [
						displayIn,
						E('div', { 'class': 'cbi-value-description' }, [ _('Name shown on this page. You can change it later.') ])
					])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, [ _('Description') ]),
					E('div', { 'class': 'cbi-value-field' }, [ descIn ])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, [ _('Location') ]),
					E('div', { 'class': 'cbi-value-field' }, [
						locSel,
						E('div', { 'class': 'cbi-value-description' }, [ _('Optional. Shows a country flag on the VPN card.') ])
					])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, [ _('Internet connection') ]),
					E('div', { 'class': 'cbi-value-field' }, [
						uplinkSel,
						E('div', { 'class': 'cbi-value-description' }, [ _('Which internet connection this VPN uses to reach its server. Auto uses the router default connection.') ])
					])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, [ _('Config file') ]),
					E('div', { 'class': 'cbi-value-field' }, [ fileIn, fileStatus ])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, [ _('Config text') ]),
					E('div', { 'class': 'cbi-value-field' }, [ textIn ])
				]),
				workEl,
				errEl,
				E('div', { 'class': 'right' }, [
					cancelBtn = E('button', { 'class': 'btn', click: ui.hideModal }, [ _('Cancel') ]),
					' ',
					saveBtn
				])
			];
			ui.showModal(_('Add VPN'), body);
		}

		function paint(st) {
			var tunnels = st.tunnels || [];
			var devices = st.devices || [];
			var uplinks = st.uplinks || [];
			var defTunnel = st.default_tunnel || '';

			function refresh() {
				return getStatus().then(function(next) {
					prev = {};
					while (root.firstChild)
						root.removeChild(root.firstChild);
					paint(next);
				}).catch(function(e) {
					alert((e && e.message) ? e.message : String(e));
				});
			}

			function setRule(mac, value, label) {
				setNote(_('Saving') + ': ' + (label || mac) + ' (' + mac + ') \u2192 ' + (value || 'default') + ' ...');
				return backend([ 'rule-set', mac, value || 'default' ]).then(refresh).catch(function(e) {
					alert((e && e.message) ? e.message : String(e));
					return refresh();
				});
			}

			function setDefault(value) {
				setNote(_('Saving default') + ': ' + (value || 'direct') + ' ...');
				return backend([ 'default-set', value || 'direct' ]).then(refresh).catch(function(e) {
					alert((e && e.message) ? e.message : String(e));
					return refresh();
				});
			}

			function setKillswitch(on) {
				setNote(_('Saving kill switch') + ': ' + (on ? _('On') : _('Off')) + ' ...');
				return backend([ 'killswitch-set', on ? '1' : '0' ]).then(refresh).catch(function(e) {
					alert((e && e.message) ? e.message : String(e));
					return refresh();
				});
			}

			function toggleTunnel(name, on) {
				setNote((on ? _('Enabling VPN') : _('Disabling VPN')) + ': ' + name + ' ...');
				return backend([ 'tunnel-enable', name, on ? '1' : '0' ]).then(refresh).catch(function(e) {
					alert((e && e.message) ? e.message : String(e));
					return refresh();
				});
			}

			function setGuest(name, on) {
				setNote((on ? _('Showing VPN to guests') : _('Hiding VPN from guests')) + ': ' + name + ' ...');
				return backend([ 'tunnel-guest', name, on ? '1' : '0' ]).then(refresh).catch(function(e) {
					alert((e && e.message) ? e.message : String(e));
					return refresh();
				});
			}

			function deleteTunnel(name) {
				if (!window.confirm(_('Delete VPN') + ' "' + name + '"?'))
					return;
				backend([ 'tunnel-delete', name ]).then(refresh).catch(function(e) {
					alert((e && e.message) ? e.message : String(e));
				});
			}

			function openEditModal(t) {
				var labelIn = E('input', {
					'class': 'cbi-input-text', type: 'text', maxlength: 40,
					value: t.label || '', placeholder: _('e.g. Work VPN'), style: 'width:20em'
				});
				var descIn = E('input', {
					'class': 'cbi-input-text', type: 'text', maxlength: 160,
					value: t.description || '', placeholder: _('Optional note, e.g. for streaming or work'), style: 'width:24em'
				});
				var locSel = E('select', { 'class': 'cbi-input-select' }, locationOptions(t.country || ''));
				var upSel = E('select', { 'class': 'cbi-input-select' }, uplinkOptions(t.uplink || '', uplinks));
				var errEl = E('p', { 'class': 'vpnhub-error' });
				var saveBtn;

				function save() {
					errEl.textContent = '';
					saveBtn.disabled = true;
					backend([ 'tunnel-update', t.name, labelIn.value.trim(), descIn.value.trim(), locSel.value, upSel.value ]).then(function() {
						ui.hideModal();
						return refresh();
					}).catch(function(e) {
						saveBtn.disabled = false;
						errEl.textContent = (e && e.message) ? e.message : String(e);
					});
				}

				saveBtn = E('button', { 'class': 'cbi-button cbi-button-positive', click: save }, [ _('Save') ]);

				ui.showModal(_('Edit VPN') + ': ' + (t.label || t.name), [
					E('p', { 'class': 'cbi-section-descr' }, [
						_('Display name, description and location only change this page. Internet connection changes the path to the VPN server.')
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, [ _('Display name') ]),
						E('div', { 'class': 'cbi-value-field' }, [ labelIn ])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, [ _('Description') ]),
						E('div', { 'class': 'cbi-value-field' }, [ descIn ])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, [ _('Location') ]),
						E('div', { 'class': 'cbi-value-field' }, [ locSel ])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, [ _('Internet connection') ]),
						E('div', { 'class': 'cbi-value-field' }, [
							upSel,
							E('div', { 'class': 'cbi-value-description' }, [ _('Which internet connection this VPN uses to reach its server. Auto uses the router default connection.') ])
						])
					]),
					errEl,
					E('div', { 'class': 'right' }, [
						E('button', { 'class': 'btn', click: ui.hideModal }, [ _('Cancel') ]),
						' ',
						saveBtn
					])
				]);
			}

			root.appendChild(E('style', [ CSS ]));

			root.appendChild(E('div', { 'class': 'vpnhub-tunnel-head' }, [
				E('h2', { 'class': 'vpnhub-grow' }, [ _('VPN Hub') ]),
				E('button', {
					'class': 'cbi-button cbi-button-add',
					click: function() { openAddModal(refresh, uplinks); }
				}, [ _('+ Add VPN') ])
			]));
			root.appendChild(E('p', { 'class': 'cbi-section-descr' }, [
				_('Add a VPN, then choose which devices go through it. Usage updates every few seconds.')
			]));
			root.appendChild(E('p', { 'class': 'vpnhub-muted', style: 'min-height:1.2em', 'data-sum': 'note' }, [ '' ]));

			// summary strip
			root.appendChild(E('div', { 'class': 'vpnhub-top' }, [
				E('div', { 'class': 'vpnhub-stat' }, [
					E('span', { 'class': 'num', 'data-sum': 'tunnels' }, [ tunnels.length + ' (' + tunnels.filter(function(t) { return t.up; }).length + ' up)' ]),
					E('span', { 'class': 'lbl' }, [ _('VPNs') ])
				]),
				E('div', { 'class': 'vpnhub-stat' }, [
					E('span', { 'class': 'num', 'data-sum': 'devices' }, [ String(devices.length) ]),
					E('span', { 'class': 'lbl' }, [ _('Devices') ])
				]),
				E('div', { 'class': 'vpnhub-stat' }, [
					E('span', { 'class': 'num', 'data-sum': 'vpn-rate' }, [ '0 B/s' ]),
					E('span', { 'class': 'lbl' }, [ _('VPN speed now') ])
				]),
				E('div', { 'class': 'vpnhub-stat' }, [
					E('span', { 'class': 'num', 'data-sum': 'vpn-total' }, [ '0 B' ]),
					E('span', { 'class': 'lbl' }, [ _('VPN traffic since boot') ])
				])
			]));

			// --- tunnels ---
			var tunnelNodes = tunnels.map(function(t) {
				var name = t.name || '';
				var key = name.replace(/"/g, '');
				var isOn = tunnelIsOn(t);
				var isGuest = !(t.guest === 0 || t.guest === false);
				var ts = tunnelState(t);

				var details = [];
				if (t.endpoint)
					details.push(_('Server') + ': ' + t.endpoint);
				if (t.dns)
					details.push(_('DNS') + ': ' + t.dns);
				if (t.uplink)
					details.push(_('Internet connection') + ': ' + t.uplink);
				if (t.interface)
					details.push(_('Interface') + ': ' + t.interface);

				var titleLine = [
					E('strong', [ tunnelLabel(t) ]), ' '
				];
				if (t.label && t.label !== name)
					titleLine.push(E('span', { 'class': 'vpnhub-muted' }, [ '(' + name + ')' ]), ' ');
				titleLine.push(
					E('span', { 'class': 'vpnhub-type' }, [ typeLabel(t.type) ]), ' ',
					E('span', { 'class': 'vpnhub-badge ' + ts.cls, 'data-tun-state': key }, [ ts.text ])
				);

				return E('div', { 'class': 'vpnhub-tunnel' + (isOn ? '' : ' vpnhub-off') }, [
					E('div', { 'class': 'vpnhub-tunnel-head' }, [
						E('div', { 'class': 'vpnhub-grow' }, titleLine),
						E('div', { 'class': 'vpnhub-rate', style: 'text-align:right' }, [
							'Live \u2193 ', E('span', { 'data-tun-rx': key }, [ '0 B/s' ]),
							'  \u2191 ', E('span', { 'data-tun-tx': key }, [ '0 B/s' ]),
							E('div', { 'class': 'vpnhub-muted', 'data-tun-total': key }, [ 'Total \u2193 ' + fmtBytes(t.rx) + '  \u2191 ' + fmtBytes(t.tx) ])
						]),
						E('button', {
							'class': 'cbi-button ' + (isGuest ? 'cbi-button-action' : 'cbi-button-neutral'),
							title: _('Show or hide this VPN on the simple guest page'),
							click: function() { setGuest(name, !isGuest); }
						}, [ isGuest ? _('Guests: On') : _('Guests: Off') ]),
						E('button', {
							'class': 'cbi-button ' + (isOn ? 'cbi-button-neutral' : 'cbi-button-positive'),
							click: function() { toggleTunnel(name, !isOn); }
						}, [ isOn ? _('Disable') : _('Enable') ]),
						E('button', {
							'class': 'cbi-button cbi-button-action',
							click: function() { openEditModal(t); }
						}, [ _('Edit') ]),
						E('button', {
							'class': 'cbi-button cbi-button-remove',
							click: function() { deleteTunnel(name); }
						}, [ _('Delete') ])
					]),
					t.description ? E('div', { 'class': 'vpnhub-tunnel-desc' }, [ t.description ]) : '',
					details.length ? E('div', { 'class': 'vpnhub-muted', style: 'margin-top:.2em' }, [ details.join('  \u00b7  ') ]) : ''
				]);
			});

			root.appendChild(card(
				_('VPNs'),
				_('All enabled VPNs stay connected at the same time. Use Disable to pause one without deleting it. Choose which devices use them in the Devices table below.'),
				tunnelNodes.length ? E('div', {}, tunnelNodes) : E('p', [ E('em', [ _('No VPNs yet. Click "+ Add VPN" to upload a WireGuard or OpenVPN config.') ]) ])
			));

			// --- rotation: swap devices between a list of VPNs on a timer ---
			var rotList = String(st.rotation || '').split(/\s+/).filter(function(x) { return !!x; });
			var rotTunnels = tunnels.filter(function(t) { return tunnelIsOn(t); });
			var rotCur = st.rotation_current || '';
			var rotCurT = tunnels.filter(function(t) { return t.name === rotCur; })[0];
			var rotIntIn = E('input', {
				'class': 'cbi-input-text', type: 'number', min: 1, max: 1440,
				value: String(st.rotation_interval || '30'), style: 'width:6em'
			});
			var rotErr = E('p', { 'class': 'vpnhub-error' });
			var rotSaveBtn = E('button', { 'class': 'cbi-button cbi-button-positive' }, [ _('Save rotation') ]);
			var rotChips = rotTunnels.map(function(t) {
				var cb = E('input', {
					type: 'checkbox', value: t.name,
					checked: rotList.indexOf(t.name) >= 0 ? 'checked' : null
				});
				return E('label', { 'class': 'vpnhub-chip' }, [ cb, tunnelLabel(t) ]);
			});
			rotSaveBtn.addEventListener('click', function() {
				var interval = String(rotIntIn.value || '').trim();
				if (!/^[0-9]{1,4}$/.test(interval) || Number(interval) < 1 || Number(interval) > 1440) {
					rotErr.textContent = _('Interval must be 1 to 1440 minutes.');
					return;
				}
				var picked = [];
				rotChips.forEach(function(lbl) {
					var cb = lbl.querySelector('input');
					if (cb && cb.checked)
						picked.push(cb.value);
				});
				rotErr.textContent = '';
				rotSaveBtn.disabled = true;
				setNote(_('Saving the rotation list') + ' ...');
				backend([ 'rotate-config', interval ].concat(picked)).then(function() {
					return refresh();
				}).then(function() {
					setNote(_('Rotation list saved.'));
				}).catch(function(e) {
					rotSaveBtn.disabled = false;
					rotErr.textContent = (e && e.message) ? e.message : String(e);
					setNote('');
				});
			});
			var rotStatus = rotList.length
				? E('p', { 'class': 'vpnhub-muted' }, [
					_('Now on') + ': ' + (rotCurT ? tunnelLabel(rotCurT) : (rotCur || _('none'))) +
					'  \u00b7  ' + _('Changes every') + ' ' + String(st.rotation_interval || '30') + ' ' + _('minutes')
				])
				: E('p', { 'class': 'vpnhub-muted' }, [ _('No rotation list yet. Pick two or more VPNs below.') ]);
			root.appendChild(card(
				_('VPN rotation'),
				_('Pick the VPNs to rotate through and the time between changes. Then set a device, or the default for guests, to "Rotate through VPN list" in the Devices table.'),
				E('div', {}, [
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, [ _('VPNs in the list') ]),
						E('div', { 'class': 'cbi-value-field' }, [
							rotChips.length ? E('div', {}, rotChips) : E('em', [ _('No enabled VPNs.') ])
						])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, [ _('Change every (minutes)') ]),
						E('div', { 'class': 'cbi-value-field' }, [ rotIntIn ])
					]),
					rotStatus,
					rotErr,
					E('div', { 'class': 'right' }, [ rotSaveBtn ])
				])
			));

			// --- devices / clients ---
			var defaultSel = E('select', {
				'class': 'cbi-input-select',
				change: function(ev) { setDefault(ev.target.value); }
			}, [
				E('option', { value: '', selected: !defTunnel ? 'selected' : null }, [ _('Direct (no VPN)') ]),
				E('option', { value: 'rotate', selected: defTunnel === 'rotate' ? 'selected' : null }, [ _('Rotate through VPN list') ])
			].concat(tunnels.map(function(t) {
				return E('option', { value: t.name, selected: defTunnel === t.name ? 'selected' : null }, [ tunnelLabel(t) ]);
			})));

			var defT = tunnels.filter(function(t) { return t.name === defTunnel; })[0];
			var defLabel = defTunnel === 'rotate'
				? _('Rotate through VPN list')
				: (defT ? tunnelLabel(defT) : _('Direct'));
			var deviceRows = devices.map(function(d) {
				var mac = d.mac || '';
				var key = mac.replace(/"/g, '');
				var rowLabel = d.hostname || d.ip || mac;
				var sel = E('select', {
					'class': 'cbi-input-select',
					change: function(ev) { setRule(mac, ev.target.value, rowLabel); }
				}, [
					E('option', { value: '', selected: !d.rule ? 'selected' : null }, [ _('Follow default') + ' (' + defLabel + ')' ]),
					E('option', { value: 'direct', selected: d.rule === 'direct' ? 'selected' : null }, [ _('Direct (no VPN)') ]),
					E('option', { value: 'rotate', selected: d.rule === 'rotate' ? 'selected' : null }, [ _('Rotate through VPN list') ])
				].concat(tunnels.map(function(t) {
					return E('option', { value: t.name, selected: d.rule === t.name ? 'selected' : null }, [ tunnelLabel(t) ]);
				})));

				return [
					E('strong', [ d.hostname || _('Unknown') ]),
					d.ip || '-',
					E('code', [ mac || '-' ]),
					sel,
					E('span', { 'class': 'vpnhub-rate', 'data-dev-rx': key }, [ '0 B/s' ]),
					E('span', { 'class': 'vpnhub-rate', 'data-dev-tx': key }, [ '0 B/s' ]),
					E('span', { 'class': 'vpnhub-rate', 'data-dev-total': key }, [ '\u2193 ' + fmtBytes(d.rx) + '  \u2191 ' + fmtBytes(d.tx) ])
				];
			});

			var devBody = [
				E('div', { 'class': 'vpnhub-default' }, [
					E('strong', [ _('Default for all devices:') ]), ' ',
					defaultSel,
					E('span', { 'class': 'vpnhub-muted' }, [ '  ' + _('Devices without their own rule follow this, including guests.') ])
				]),
				E('div', { 'class': 'vpnhub-default' }, [
					E('label', { style: 'cursor:pointer' }, [
						E('input', {
							type: 'checkbox',
							checked: st.strict_killswitch ? 'checked' : null,
							change: function(ev) { setKillswitch(ev.target.checked); }
						}),
						' ',
						E('strong', [ _('Kill switch') ])
					]),
					E('span', { 'class': 'vpnhub-muted' }, [
						'  ' + _('If the VPN goes down, devices set to use it lose internet until the VPN is back. They do not fall back to normal internet. Direct devices are not affected.')
					])
				]),
				deviceRows.length ? E('table', { 'class': 'table' }, [
					E('tr', { 'class': 'tr table-titles' }, [
						E('th', { 'class': 'th' }, [ _('Device') ]),
						E('th', { 'class': 'th' }, [ _('IP address') ]),
						E('th', { 'class': 'th' }, [ _('MAC address') ]),
						E('th', { 'class': 'th' }, [ _('Goes through') ]),
						E('th', { 'class': 'th' }, [ _('Live') + ' \u2193' ]),
						E('th', { 'class': 'th' }, [ _('Live') + ' \u2191' ]),
						E('th', { 'class': 'th' }, [ _('Total \u2193 \u2191') ])
					])
				].concat(deviceRows.map(function(cells) {
					return E('tr', { 'class': 'tr' }, cells.map(function(c) {
						return E('td', { 'class': 'td' }, [ c ]);
					}));
				}))) : E('p', [ E('em', [ _('No devices found. Connect a device to your network and it appears here.') ]) ]),
				E('p', { 'class': 'vpnhub-muted' }, [
					_('Download = \u2193, upload = \u2191. Totals count since the router started. Last update: '),
					E('span', { 'data-sum': 'updated' }, [ '-' ])
				])
			];

			root.appendChild(card(
				_('Devices'),
				_('Every device on your network, its VPN route, and its live traffic.'),
				E('div', {}, devBody)
			));

			// --- uplinks (read-only for now) ---
			var upRows = uplinks.map(function(u, i) {
				return E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td' }, [ String(i + 1) ]),
					E('td', { 'class': 'td' }, [ E('code', [ u.device || '?' ]) ]),
					E('td', { 'class': 'td' }, [ u.gateway || '-' ]),
					E('td', { 'class': 'td' }, [ String(u.metric != null ? u.metric : 0) ]),
					E('td', { 'class': 'td' }, [ badge(_('Active'), 'vpnhub-up') ])
				]);
			});
			root.appendChild(card(
				_('Internet sources'),
				_('Connections the router can use for internet. The lowest number has the highest priority.'),
				upRows.length ? E('table', { 'class': 'table' }, [
					E('tr', { 'class': 'tr table-titles' }, [
						E('th', { 'class': 'th' }, [ _('Priority') ]),
						E('th', { 'class': 'th' }, [ _('Interface') ]),
						E('th', { 'class': 'th' }, [ _('Gateway') ]),
						E('th', { 'class': 'th' }, [ _('Metric') ]),
						E('th', { 'class': 'th' }, [ _('State') ])
					])
				].concat(upRows)) : E('p', [ E('em', [ _('No default route found.') ]) ])
			));

			// --- simple page: separate page for phones and TVs on its own port ---
			var simpleOn = st.simple_enabled === 1 || st.simple_enabled === '1';
			var simplePort = String(st.simple_port || '8088');
			var simpleCheck = E('input', {
				type: 'checkbox',
				checked: simpleOn ? 'checked' : null
			});
			var selfManageOn = st.self_manage === 1 || st.self_manage === '1';
			var selfManageCheck = E('input', {
				type: 'checkbox',
				checked: selfManageOn ? 'checked' : null
			});
			var simplePortIn = E('input', {
				'class': 'cbi-input-text', type: 'number', min: 1, max: 65535,
				value: simplePort, style: 'width:7em'
			});
			var stPublic = st.public_devices || [];
			function isPublicMac(mac) {
				var m = String(mac || '').toLowerCase();
				for (var pi = 0; pi < stPublic.length; pi++)
					if (String(stPublic[pi] || '').toLowerCase() === m) return true;
				return false;
			}
			var publicChecks = [];
			var publicBox = E('div', { 'class': 'cbi-value', style: selfManageOn ? '' : 'display:none' }, [
				E('label', { 'class': 'cbi-value-title' }, [ _('Public manageable devices') ]),
				E('div', { 'class': 'cbi-value-field' }, [
					devices.length
						? E('div', {}, devices.map(function(d) {
							var cb = E('input', { type: 'checkbox', checked: isPublicMac(d.mac) ? 'checked' : null });
							publicChecks.push({ mac: d.mac, cb: cb });
							return E('label', { style: 'display:block; cursor:pointer; padding:.1em 0' }, [
								cb, ' ', (d.hostname || _('Unknown')), ' ',
								E('span', { 'class': 'vpnhub-muted' }, [ (d.ip || '') + '  ' + (d.mac || '') ])
							]);
						}))
						: E('span', { 'class': 'vpnhub-muted' }, [ _('No devices found. Connect a device to your network and it appears here.') ]),
					E('div', { 'class': 'cbi-value-description' }, [
						_('Anyone who opens the simple page can also pick these devices, for example a Chromecast or a shared TV. Click Save to apply.')
					])
				])
			]);
			selfManageCheck.addEventListener('change', function() {
				publicBox.style.display = selfManageCheck.checked ? '' : 'none';
			});
			var simpleUrlEl = E('div', { 'class': 'vpnhub-muted', style: 'margin-top:.4em' }, [
				simpleOn
					? _('Open on your TV or phone') + ': http://' + (window.location.hostname || 'router') + ':' + simplePort + '/'
					: _('The simple page is off.')
			]);
			var simpleErr = E('p', { 'class': 'vpnhub-error' });
			var simpleSaveBtn = E('button', { 'class': 'cbi-button cbi-button-positive' }, [ _('Save') ]);
			simpleSaveBtn.addEventListener('click', function() {
				var on = simpleCheck.checked;
				var port = String(simplePortIn.value || '').trim();
				if (!/^[0-9]{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
					simpleErr.textContent = _('Port must be a number from 1 to 65535.');
					return;
				}
				simpleErr.textContent = '';
				simpleSaveBtn.disabled = true;
				setNote(_('Saving the simple page settings') + ' ...');
				var pubMacs = [];
				for (var pc = 0; pc < publicChecks.length; pc++)
					if (publicChecks[pc].cb.checked) pubMacs.push(publicChecks[pc].mac);
				backend([ 'self-manage', selfManageCheck.checked ? '1' : '0' ]).then(function() {
					return backend([ 'public-devices' ].concat(pubMacs));
				}).then(function() {
					return backend([ 'simple-config', on ? '1' : '0', port ]);
				}).then(function() {
					return refresh();
				}).then(function() {
					setNote(_('Simple page settings saved. The router web server restarts in a second.'));
				}).catch(function(e) {
					simpleSaveBtn.disabled = false;
					simpleErr.textContent = (e && e.message) ? e.message : String(e);
					setNote('');
				});
			});
			root.appendChild(card(
				_('Simple page'),
				_('A separate simple page for phones and TVs. No password. Pick a VPN, pick devices, then Connect. It opens on its own port.'),
				E('div', {}, [
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, [ _('Enable') ]),
						E('div', { 'class': 'cbi-value-field' }, [
							E('label', { style: 'cursor:pointer' }, [
								simpleCheck, ' ', E('strong', [ _('Show the simple page') ])
							])
						])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, [ _('Port') ]),
						E('div', { 'class': 'cbi-value-field' }, [
							simplePortIn,
							E('div', { 'class': 'cbi-value-description' }, [ _('For example 8088. Do not use the LuCI port (usually 80 or 443).') ])
						])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, [ _('Self-management') ]),
						E('div', { 'class': 'cbi-value-field' }, [
							E('label', { style: 'cursor:pointer' }, [
								selfManageCheck, ' ', E('strong', [ _('Each visitor manages only their own device') ])
							]),
							E('div', { 'class': 'cbi-value-description' }, [ _('On: a visitor sees and changes only the device they are using, plus the public manageable devices below. Off: a visitor sees every device on the network.') ])
						])
					]),
					publicBox,
					simpleUrlEl,
					simpleErr,
					E('div', { 'class': 'right' }, [ simpleSaveBtn ])
				])
			));

			root.appendChild(E('p', { 'class': 'vpnhub-muted', style: 'margin-top:1em' }, [ 'VPN Hub build ' + BUILD ]));

			// first paint of the live numbers (rates start at 0)
			updateStats(st);
		}

		paint(initial);

		timer = setInterval(function() {
			if (!document.body || !document.body.contains(root)) {
				clearInterval(timer);
				return;
			}
			getStatus().then(function(st) {
				updateStats(st);
			}).catch(function() { /* keep the page usable if one poll fails */ });
		}, POLL_MS);

		return root;
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
