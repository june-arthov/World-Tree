/* devterm-mjolnir.js — Mjolnir VM control panel for devterm4.
 *
 * A HUD module injected into the devterm4 ttyd page via nginx sub_filter.
 * Provides simple UI buttons and commands to manage Mjolnir VMs:
 *   - List VMs (polls /api/mjolnir/vms)
 *   - Spawn a new VM
 *   - Connect to a VM (opens shell)
 *   - Kill / reboot a VM
 *   - View mesh directory services
 *   - Submit IdentiKey to mesh
 *   - Deploy an app
 *
 * The panel is a draggable, collapsible card in the devterm HUD style.
 * All actions proxy through the World-Tree server (which shells out to `mj`).
 * Pure helper formatVM is node-testable: `node devterm-mjolnir.js`.
 */
(function (root) {
  'use strict';

  // ── Pure helpers (node-testable) ──
  function shortId(id) {
    return String(id || '').slice(0, 8);
  }
  function shortTicket(t) {
    return String(t || '').slice(0, 12) + '…';
  }
  function stateColor(state) {
    return ({
      running: '#3ddc5c',
      pending: '#f5c518',
      failed: '#e5484d',
      stopped: '#445566'
    })[state] || '#445566';
  }
  function formatVM(vm) {
    if (!vm) return null;
    return {
      id: vm.id || vm.ID || '?',
      idShort: shortId(vm.id || vm.ID),
      state: (vm.state || vm.State || 'unknown').toLowerCase(),
      stateColor: stateColor((vm.state || vm.State || '').toLowerCase()),
      ip: vm.ip || vm.guest_ip || vm.IP || '—',
      ticket: vm.ticket || vm.Ticket || '',
      ticketShort: shortTicket(vm.ticket || vm.Ticket),
      webUrl: vm.webUrl || vm.web_url || '',
      memory: vm.memory || vm.Memory || '—',
      vcpus: vm.vcpus || vm.vCPUs || '—',
      image: vm.image || vm.baseImage || vm.base_image || '—',
      diskUsed: vm.diskUsed || vm.disk_used || '—',
      shellReady: vm.shellReady || vm.shell_ready || false
    };
  }

  // Node-testable exports
  if (typeof document === 'undefined') {
    var API0 = { shortId: shortId, shortTicket: shortTicket, stateColor: stateColor, formatVM: formatVM };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(shortId('f9eb045b-8ffa-4a53-99db-e5450660913b'), 'f9eb045b');
      assert.strictEqual(shortTicket('pcwdqccp6ehuf4uiqb1ksitamd5z5byo6pgrmcdxkoyrty37p1co'), 'pcwdqccp6ehu…');
      assert.strictEqual(stateColor('running'), '#3ddc5c');
      assert.strictEqual(stateColor('failed'), '#e5484d');
      var f = formatVM({ id: 'abc-123', state: 'Running', ip: '10.0.0.1', ticket: 'xyz456', shellReady: true });
      assert.strictEqual(f.idShort, 'abc-123');
      assert.strictEqual(f.state, 'running');
      assert.strictEqual(f.ip, '10.0.0.1');
      assert.strictEqual(f.shellReady, true);
      console.log('devterm-mjolnir self-test: 6/6 OK');
    }
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  BROWSER HUD — the panel
  // ═══════════════════════════════════════════════════════════════════════════

  var panel = null;
  var vms = [];
  var meshServices = [];
  var collapsed = false;
  var refreshTimer = 0;

  function createPanel() {
    if (panel) return;
    panel = document.createElement('div');
    panel.id = 'dt-mjolnir';
    panel.style.cssText =
      'position:fixed;top:120px;right:16px;z-index:2147483644;' +
      'width:340px;max-height:70vh;overflow:auto;' +
      'background:rgba(6,10,18,.92);border:1px solid #00d4ff33;' +
      'border-radius:12px;padding:12px;font:11px system-ui;color:#bfe9f5;' +
      'backdrop-filter:blur(10px);pointer-events:auto;user-select:none;' +
      'box-shadow:0 4px 24px rgba(0,212,255,.15);transition:opacity .2s';
    document.body.appendChild(panel);
    render();
  }

  function render() {
    if (!panel) return;
    var html = '';
    // Header
    html += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;cursor:pointer" id="mj-header">';
    html += '<span style="font-size:13px;color:#00d4ff;font-weight:800;letter-spacing:.05em">⚡ Mjolnir VM</span>';
    html += '<span style="flex:1"></span>';
    html += '<span style="font-size:9px;color:#445566">' + vms.length + ' VMs · ' + meshServices.length + ' services</span>';
    html += '<span id="mj-collapse" style="font-size:14px;color:#445566;cursor:pointer">' + (collapsed ? '+' : '−') + '</span>';
    html += '</div>';

    if (collapsed) {
      panel.innerHTML = html;
      wireHeader();
      return;
    }

    // Action buttons
    html += '<div style="display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap">';
    html += '<button class="mj-btn" onclick="window.__mjolnir.refresh()" style="flex:1;padding:6px 8px;background:rgba(0,212,255,.12);border:1px solid #00d4ff33;border-radius:8px;color:#00d4ff;font:600 10px system-ui;cursor:pointer">⟳ Refresh</button>';
    html += '<button class="mj-btn" onclick="window.__mjolnir.spawn()" style="flex:1;padding:6px 8px;background:rgba(99,241,166,.12);border:1px solid #63f1a633;border-radius:8px;color:#63f1a6;font:600 10px system-ui;cursor:pointer">✦ Spawn</button>';
    html += '<button class="mj-btn" onclick="window.__mjolnir.deploy()" style="flex:1;padding:6px 8px;background:rgba(245,160,80,.12);border:1px solid #f5a05033;border-radius:8px;color:#f5a050;font:600 10px system-ui;cursor:pointer">📦 Deploy</button>';
    html += '<button class="mj-btn" onclick="window.__mjolnir.mesh()" style="flex:1;padding:6px 8px;background:rgba(179,136,255,.12);border:1px solid #b388ff33;border-radius:8px;color:#b388ff;font:600 10px system-ui;cursor:pointer">🕸 Mesh</button>';
    html += '<button class="mj-btn" onclick="window.__mjolnir.identity()" style="flex:1;padding:6px 8px;background:rgba(120,15,255,.12);border:1px solid #780fff33;border-radius:8px;color:#780ff;font:600 10px system-ui;cursor:pointer">🔑 Identity</button>';
    html += '</div>';

    // VM list
    html += '<div style="font-size:9px;color:#445566;text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px">Virtual Machines</div>';
    if (vms.length === 0) {
      html += '<div style="color:#445566;padding:8px 0">No VMs running. Click ✦ Spawn to create one.</div>';
    } else {
      vms.forEach(function (vm) {
        var f = formatVM(vm);
        if (!f) return;
        html += '<div style="padding:8px;margin-bottom:6px;background:rgba(0,0,0,.3);border:1px solid #1c2a3a;border-radius:8px;cursor:pointer" onclick="window.__mjolnir.select(\'' + f.id + '\')" oncontextmenu="window.__mjolnir.contextMenu(\'' + f.id + '\',event);return false">';
        html += '<div style="display:flex;align-items:center;gap:6px">';
        html += '<span style="color:' + f.stateColor + ';font-size:10px">●</span>';
        html += '<span style="color:#bfe9f5;font-weight:600;font-size:10px">' + f.idShort + '</span>';
        html += '<span style="color:#445566;font-size:9px">' + f.ip + '</span>';
        html += '<span style="flex:1"></span>';
        html += '<span style="color:#445566;font-size:8px">' + f.image + '</span>';
        html += '</div>';
        if (f.ticket) {
          html += '<div style="color:#3a5a6a;font-size:8px;font-family:monospace;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + f.ticketShort + '</div>';
        }
        // VM action buttons
        html += '<div style="display:flex;gap:4px;margin-top:6px">';
        html += '<button onclick="window.__mjolnir.connect(\'' + f.id + '\')" style="flex:1;padding:3px 6px;background:rgba(0,212,255,.1);border:1px solid #00d4ff22;border-radius:6px;color:#00d4ff;font:600 9px system-ui;cursor:pointer">▶ Connect</button>';
        html += '<button onclick="window.__mjolnir.exec(\'' + f.id + '\')" style="flex:1;padding:3px 6px;background:rgba(245,160,80,.1);border:1px solid #f5a05022;border-radius:6px;color:#f5a050;font:600 9px system-ui;cursor:pointer">$ Exec</button>';
        html += '<button onclick="window.__mjolnir.reboot(\'' + f.id + '\')" style="flex:0;padding:3px 8px;background:rgba(245,200,24,.1);border:1px solid #f5c51822;border-radius:6px;color:#f5c518;font:600 9px system-ui;cursor:pointer" title="Reboot">⟳</button>';
        html += '<button onclick="window.__mjolnir.kill(\'' + f.id + '\')" style="flex:0;padding:3px 8px;background:rgba(229,72,77,.1);border:1px solid #e5484d22;border-radius:6px;color:#e5484d;font:600 9px system-ui;cursor:pointer" title="Kill">✕</button>';
        html += '</div>';
        html += '</div>';
      });
    }

    // Mesh services summary
    html += '<div style="font-size:9px;color:#445566;text-transform:uppercase;letter-spacing:.05em;margin:10px 0 6px">Mesh Services</div>';
    if (meshServices.length === 0) {
      html += '<div style="color:#445566;padding:4px 0">No services registered.</div>';
    } else {
      meshServices.forEach(function (s) {
        var name = s.name || '?';
        var proto = s.protocol || '';
        var online = s.txt && s.txt.updated && Date.now() - new Date(s.txt.updated).getTime() < 30000;
        var color = online ? '#3ddc5c' : '#445566';
        html += '<div style="display:flex;align-items:center;gap:6px;padding:2px 0">';
        html += '<span style="color:' + color + ';font-size:8px">' + (online ? '●' : '○') + '</span>';
        html += '<span style="color:#bfe9f5;font-size:9px;flex:1">' + name + '</span>';
        html += '<span style="color:#445566;font-size:8px">' + proto + '</span>';
        html += '</div>';
      });
    }

    panel.innerHTML = html;
    wireHeader();
  }

  function wireHeader() {
    var header = panel.querySelector('#mj-header');
    if (header) {
      header.onclick = function () {
        collapsed = !collapsed;
        render();
      };
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  API CALLS — proxy through the World-Tree server
  // ═══════════════════════════════════════════════════════════════════════════

  function toast(msg) {
    var el = document.getElementById('stats');
    if (el) el.innerHTML = '<b>' + String(msg).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) + '</b>';
  }

  async function fetchVMs() {
    try {
      var r = await fetch('/api/mjolnir/vms');
      if (!r.ok) return;
      var d = await r.json();
      vms = d.vms || d.list || [];
      render();
    } catch (e) {}
  }

  async function fetchMesh() {
    try {
      var r = await fetch('/api/mesh/services');
      if (!r.ok) return;
      var d = await r.json();
      meshServices = d.services || [];
      render();
    } catch (e) {}
  }

  async function refresh() {
    toast('⚡ refreshing VMs + mesh…');
    await Promise.all([fetchVMs(), fetchMesh()]);
    toast('⚡ ' + vms.length + ' VMs · ' + meshServices.length + ' services');
  }

  async function spawn() {
    var mem = prompt('Memory (MB)?', '1024');
    if (!mem) return;
    toast('✦ spawning VM (' + mem + 'MB)…');
    try {
      var r = await fetch('/api/mjolnir/spawn', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memory: parseInt(mem) })
      });
      var d = await r.json();
      if (d.ok || d.id) {
        toast('✦ VM spawned: ' + (d.id || '').slice(0, 8));
        fetchVMs();
      } else {
        toast('✗ spawn failed: ' + (d.error || 'unknown'));
      }
    } catch (e) { toast('✗ spawn error'); }
  }

  async function connect(id) {
    toast('▶ connecting to ' + id.slice(0, 8) + '…');
    try {
      var r = await fetch('/api/mjolnir/connect', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id })
      });
      var d = await r.json();
      if (d.url) {
        window.open(d.url, '_blank');
        toast('▶ opened shell to ' + id.slice(0, 8));
      } else if (d.ok) {
        toast('▶ connect initiated');
      } else {
        toast('✗ connect failed: ' + (d.error || 'unknown'));
      }
    } catch (e) { toast('✗ connect error'); }
  }

  async function execCmd(id) {
    var cmd = prompt('Command to run in ' + id.slice(0, 8) + ':', 'uname -a');
    if (!cmd) return;
    toast('$ executing in ' + id.slice(0, 8) + '…');
    try {
      var r = await fetch('/api/mjolnir/exec', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id, cmd: cmd })
      });
      var d = await r.json();
      if (d.ok) {
        toast('✓ exec done');
        if (d.output) {
          // Show output in a simple alert-style box
          var out = String(d.output).slice(0, 500);
          var box = document.createElement('div');
          box.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:2147483647;' +
            'background:rgba(6,10,18,.95);border:1px solid #00d4ff44;border-radius:12px;padding:16px;' +
            'max-width:500px;max-height:300px;overflow:auto;font:11px monospace;color:#bfe9f5;white-space:pre-wrap';
          box.innerHTML = '<div style="color:#00d4ff;font-weight:800;margin-bottom:8px">$ ' + cmd + '</div>' +
            '<div>' + out.replace(/</g, '&lt;') + '</div>' +
            '<button onclick="this.parentElement.remove()" style="margin-top:10px;padding:6px 16px;' +
            'background:rgba(0,212,255,.15);border:1px solid #00d4ff33;border-radius:8px;color:#00d4ff;cursor:pointer">Close</button>';
          document.body.appendChild(box);
        }
      } else {
        toast('✗ exec failed: ' + (d.error || 'unknown'));
      }
    } catch (e) { toast('✗ exec error'); }
  }

  async function reboot(id) {
    if (!confirm('Reboot VM ' + id.slice(0, 8) + '?')) return;
    toast('⟳ rebooting ' + id.slice(0, 8) + '…');
    try {
      var r = await fetch('/api/mjolnir/reboot', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id })
      });
      var d = await r.json();
      toast(d.ok ? '⟳ reboot sent' : '✗ reboot failed');
      fetchVMs();
    } catch (e) { toast('✗ reboot error'); }
  }

  async function kill(id) {
    if (!confirm('KILL VM ' + id.slice(0, 8) + '? This destroys it.')) return;
    toast('✕ killing ' + id.slice(0, 8) + '…');
    try {
      var r = await fetch('/api/mjolnir/kill', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id })
      });
      var d = await r.json();
      toast(d.ok ? '✕ VM killed' : '✗ kill failed');
      fetchVMs();
    } catch (e) { toast('✗ kill error'); }
  }

  async function deploy() {
    var path = prompt('App directory path to deploy:', '/root/dashboard_v3');
    if (!path) return;
    var name = prompt('App name:', path.split('/').pop());
    if (!name) return;
    toast('📦 deploying ' + name + '…');
    try {
      var r = await fetch('/api/mjolnir/deploy', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: path, name: name })
      });
      var d = await r.json();
      if (d.ok) {
        toast('📦 deployed: ' + (d.url || name));
        if (d.url) window.open(d.url, '_blank');
      } else {
        toast('✗ deploy failed: ' + (d.error || 'unknown'));
      }
    } catch (e) { toast('✗ deploy error'); }
  }

  async function mesh() {
    toast('🕸 refreshing mesh directory…');
    await fetchMesh();
    toast('🕸 ' + meshServices.length + ' services in mesh');
  }

  async function identity() {
    toast('🔑 submitting IdentiKey to mesh…');
    try {
      var idKey = null;
      try { idKey = JSON.parse(localStorage.getItem('identikey') || 'null'); } catch (e) {}
      if (!idKey || !idKey.pub) {
        toast('⚠ no IdentiKey — enter the Gate first');
        return;
      }
      var r = await fetch('/api/mesh/identity', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: idKey.name, pub: idKey.pub, ts: Date.now() })
      });
      var d = await r.json();
      toast(d.ok ? '🔑 identity → mesh submitted' : '✗ identity failed');
    } catch (e) { toast('✗ identity error'); }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  SELECTED VM + PROPERTIES DRAWER + CONTEXT MENU
  // ═══════════════════════════════════════════════════════════════════════════

  var selectedVM = null;
  var propsDrawer = null;
  var ctxMenu = null;
  var vmInfoCache = {};

  // ◆ Select a VM — opens the properties drawer
  function selectVM(id) {
    var vm = vms.find(function (v) { return (v.id || '').slice(0, 8) === id.slice(0, 8); });
    if (!vm) return;
    selectedVM = vm;
    openPropsDrawer(vm);
    // Fetch detailed info
    fetchVMInfo(vm.id);
  }

  // ◆ Fetch detailed VM info
  async function fetchVMInfo(id) {
    try {
      var r = await fetch('/api/mjolnir/info/' + id);
      var d = await r.json();
      if (d.ok) {
        vmInfoCache[id] = d.output;
        if (propsDrawer && selectedVM && selectedVM.id === id) renderPropsDrawer();
      }
    } catch (e) {}
  }

  // ◆ Open the properties drawer
  function openPropsDrawer(vm) {
    if (propsDrawer) propsDrawer.remove();
    propsDrawer = document.createElement('div');
    propsDrawer.id = 'dt-mj-props';
    propsDrawer.style.cssText =
      'position:fixed;top:120px;left:16px;z-index:2147483644;' +
      'width:360px;max-height:80vh;overflow:auto;' +
      'background:rgba(6,10,18,.95);border:1px solid #00d4ff44;' +
      'border-radius:12px;padding:14px;font:11px system-ui;color:#bfe9f5;' +
      'backdrop-filter:blur(10px);pointer-events:auto;user-select:none;' +
      'box-shadow:0 4px 24px rgba(0,212,255,.2)';
    document.body.appendChild(propsDrawer);
    renderPropsDrawer();
  }

  // ◆ Close the properties drawer
  function closePropsDrawer() {
    if (propsDrawer) { propsDrawer.remove(); propsDrawer = null; }
    selectedVM = null;
  }

  // ◆ Render the properties drawer content
  function renderPropsDrawer() {
    if (!propsDrawer || !selectedVM) return;
    var vm = selectedVM;
    var f = formatVM(vm);
    if (!f) return;
    var info = vmInfoCache[vm.id] || '';
    var h = '';

    // Header
    h += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">';
    h += '<span style="color:' + f.stateColor + ';font-size:14px">●</span>';
    h += '<span style="color:#00d4ff;font-weight:800;font-size:12px;letter-spacing:.04em">⚡ VM ' + f.idShort + '</span>';
    h += '<span style="flex:1"></span>';
    h += '<span style="font-size:14px;color:#445566;cursor:pointer" onclick="window.__mjolnir.closeProps()">✕</span>';
    h += '</div>';

    // ── IDENTITY (4 dims) ──
    h += propGroupHeader('IDENTITY', '#00d4ff');
    h += propRow('ID', '<span style="font-family:monospace;font-size:9px;color:#7fa8c8">' + (vm.id || '') + '</span>');
    h += propRow('Iroh Node', '<span style="font-family:monospace;font-size:9px;color:#7fa8c8">' + (vm.iroh_node_id || '—').slice(0, 16) + '…</span> ' + copyBtn(vm.iroh_node_id));
    h += propRow('Owner', '<span style="font-family:monospace;font-size:9px;color:#7fa8c8">' + (vm.owner_id || '—').slice(0, 16) + '…</span>');
    h += propRow('Ticket', '<span style="font-family:monospace;font-size:9px;color:#7fa8c8">' + f.ticketShort + '</span> ' + copyBtn(vm.ticket));

    // ── STATE (5 dims) ──
    h += propGroupHeader('STATE', '#3ddc5c');
    h += propRow('State', '<span style="color:' + f.stateColor + ';font-weight:700">' + f.state + '</span>');
    h += propRow('Generation', '<span style="color:#7fa8c8">' + (vm.generation || 0) + '</span>');
    h += propRow('PTY Ready', '<span style="color:' + (vm.pty_ready ? '#3ddc5c' : '#e5484d') + '">' + (vm.pty_ready ? '✓' : '✗') + '</span>');
    h += propRow('Shell Ready', '<span style="color:' + (f.shellReady ? '#3ddc5c' : '#e5484d') + '">' + (f.shellReady ? '✓' : '✗') + '</span>');
    var uptime = vm.boot_time ? Math.floor((Date.now() - vm.boot_time) / 1000) : 0;
    var upStr = uptime < 60 ? uptime + 's' : uptime < 3600 ? Math.floor(uptime / 60) + 'm' : Math.floor(uptime / 3600) + 'h ' + Math.floor((uptime % 3600) / 60) + 'm';
    h += propRow('Uptime', '<span style="color:#7fa8c8">' + upStr + '</span>');

    // ── NETWORK (4 dims) ──
    h += propGroupHeader('NETWORK', '#7ee7ff');
    h += propRow('Guest IP', '<span style="font-family:monospace;color:#7fa8c8">' + f.ip + '</span> ' + copyBtn(f.ip));
    h += propRow('Web URL', '<a href="' + (vm.web_url || '#') + '" target="_blank" style="color:#00d4ff;font-size:9px">' + (vm.web_url || '—').slice(0, 30) + '… ↗</a>');
    h += propRow('Hypervisor', '<span style="color:#7fa8c8">' + (vm.hypervisor || '—') + '</span>');
    h += propRow('Iroh Tunnel', '<span style="color:' + (vm.iroh_node_id ? '#3ddc5c' : '#445566') + '">' + (vm.iroh_node_id ? '✓ active' : '✗ none') + '</span>');

    // ── RESOURCES (5 dims) ──
    h += propGroupHeader('RESOURCES', '#f5a050');
    h += propSlider('Memory', vm.memory || 1024, 128, 8192, 128, 'MB', 'mem');
    h += propRow('vCPUs', '<span style="color:#7fa8c8">' + (vm.vcpus || '—') + '</span>');
    h += propRow('Disk Used', '<span style="color:#7fa8c8">' + (vm.disk_used || '—') + '</span>');
    h += '<div class="prop-row" style="display:flex;align-items:center;gap:8px;padding:4px 0">';
    h += '<label style="font-size:10px;color:#7fa8c8;width:70px">Base Image</label>';
    h += '<select style="flex:1;background:#0d1520;border:1px solid #1c2a3a;border-radius:6px;color:#bfe9f5;padding:4px 6px;font-size:10px" onchange="window.__mjolnir.setVMProp(\'' + f.id + '\',\'base_image\',this.value)">';
    ['ubuntu-24.04', 'ubuntu-22.04', 'debian-12', 'alpine-3.20'].forEach(function (img) {
      h += '<option value="' + img + '"' + ((vm.base_image || 'ubuntu-24.04') === img ? ' selected' : '') + '>' + img + '</option>';
    });
    h += '</select></div>';

    // ── MESH (3 dims) ──
    h += propGroupHeader('MESH', '#b388ff');
    h += propRow('Services', '<span style="color:#7fa8c8">' + (vm.mesh_services || 0) + '</span>');
    h += propRow('Peers', '<span style="color:#7fa8c8">' + (vm.mesh_peers || 0) + '</span>');
    h += propRow('Spatial Tensor', '<span style="color:#445566">' + (vm.spatial_tensor ? '✓' : '—') + '</span>');

    // ── LIFECYCLE (4 dims) ──
    h += propGroupHeader('LIFECYCLE', '#f5c518');
    h += propRow('Snapshots', '<span style="color:#7fa8c8">' + (vm.snapshot_count || 0) + '</span>');
    h += propRow('Custom Domain', '<span style="color:#445566">' + (vm.custom_domain || '—') + '</span>');
    h += propRow('Deployed App', '<span style="color:#445566">' + (vm.deployed_app || '—') + '</span>');

    // ── IDENTITY LAYER (3 dims) ──
    h += propGroupHeader('IDENTITY LAYER', '#780fff');
    h += propRow('IdentiKey FP', '<span style="color:#445566">' + (vm.identikey_fp || '—') + '</span>');
    h += propRow('Hypersigil', '<span style="color:#445566">' + (vm.hypersigil ? JSON.stringify(vm.hypersigil).slice(0, 20) : '—') + '</span>');
    h += propRow('Poem Node', '<span style="color:#445566">' + (vm.poem_node || '—') + '</span>');

    // ── ACTIONS ──
    h += '<div style="display:flex;gap:4px;margin-top:10px;flex-wrap:wrap">';
    h += '<button onclick="window.__mjolnir.connect(\'' + f.id + '\')" style="flex:1;padding:6px;background:rgba(0,212,255,.12);border:1px solid #00d4ff33;border-radius:8px;color:#00d4ff;font:600 9px system-ui;cursor:pointer">▶ Connect</button>';
    h += '<button onclick="window.__mjolnir.exec(\'' + f.id + '\')" style="flex:1;padding:6px;background:rgba(245,160,80,.12);border:1px solid #f5a05033;border-radius:8px;color:#f5a050;font:600 9px system-ui;cursor:pointer">$ Exec</button>';
    h += '<button onclick="window.__mjolnir.snapshot(\'' + f.id + '\')" style="flex:1;padding:6px;background:rgba(179,136,255,.12);border:1px solid #b388ff33;border-radius:8px;color:#b388ff;font:600 9px system-ui;cursor:pointer">📸 Snap</button>';
    h += '<button onclick="window.__mjolnir.reboot(\'' + f.id + '\')" style="flex:0;padding:6px 10px;background:rgba(245,200,24,.12);border:1px solid #f5c51833;border-radius:8px;color:#f5c518;font:600 9px system-ui;cursor:pointer">⟳</button>';
    h += '<button onclick="window.__mjolnir.kill(\'' + f.id + '\')" style="flex:0;padding:6px 10px;background:rgba(229,72,77,.12);border:1px solid #e5484d33;border-radius:8px;color:#e5484d;font:600 9px system-ui;cursor:pointer">✕</button>';
    h += '</div>';

    // ── RAW INFO ──
    if (info) {
      h += '<div style="margin-top:10px;font-size:9px;color:#445566;text-transform:uppercase;letter-spacing:.05em;cursor:pointer" onclick="var e=this.nextElementSibling;e.style.display=e.style.display===\'none\'?\'block\':\'none\'">▸ Raw Info</div>';
      h += '<pre style="display:none;margin-top:6px;font:9px monospace;color:#445566;white-space:pre-wrap;max-height:200px;overflow:auto">' + info.replace(/</g, '&lt;').slice(0, 1500) + '</pre>';
    }

    propsDrawer.innerHTML = h;
  }

  // ── Properties drawer helpers ──
  function propGroupHeader(label, color) {
    return '<div style="font-size:9px;color:' + color + ';text-transform:uppercase;letter-spacing:.08em;margin:12px 0 6px;font-weight:800;border-bottom:1px solid ' + color + '22;padding-bottom:4px">' + label + '</div>';
  }
  function propRow(label, value) {
    return '<div style="display:flex;align-items:center;gap:8px;padding:3px 0;font-size:10px"><span style="color:#7fa8c8;width:80px;flex:none">' + label + '</span><span style="flex:1">' + value + '</span></div>';
  }
  function propSlider(label, val, min, max, step, unit, key) {
    var pct = ((val - min) / (max - min)) * 100;
    return '<div style="padding:4px 0"><div style="display:flex;align-items:center;gap:8px;font-size:10px"><span style="color:#7fa8c8;width:70px;flex:none">' + label + '</span><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" style="flex:1;accent-color:#00d4ff" onchange="window.__mjolnir.setVMProp(\'\',\'' + key + '\',this.value)"><span style="color:#bfe9f5;font-size:9px;width:50px;text-align:right">' + val + ' ' + unit + '</span></div><div style="height:3px;background:#0d1520;border-radius:2px;margin-top:2px;overflow:hidden"><div style="width:' + pct + '%;height:100%;background:#00d4ff"></div></div></div>';
  }
  function copyBtn(val) {
    if (!val) return '';
    return '<button onclick="navigator.clipboard.writeText(\'' + String(val).slice(0, 64).replace(/'/g, '') + '\');window.__mjolnir.toast(\'📋 copied\')" style="padding:2px 6px;background:rgba(0,212,255,.1);border:1px solid #00d4ff22;border-radius:4px;color:#00d4ff;font-size:8px;cursor:pointer">📋</button>';
  }

  // ── Context menu (right-click) ──
  function showContextMenu(id, x, y) {
    if (ctxMenu) ctxMenu.remove();
    ctxMenu = document.createElement('div');
    ctxMenu.id = 'dt-mj-ctx';
    ctxMenu.style.cssText =
      'position:fixed;left:' + x + 'px;top:' + y + 'px;z-index:2147483647;' +
      'background:rgba(6,10,18,.97);border:1px solid #00d4ff44;' +
      'border-radius:10px;padding:6px;min-width:180px;font:10px system-ui;' +
      'color:#bfe9f5;box-shadow:0 8px 32px rgba(0,0,0,.6);pointer-events:auto';
    var f = formatVM(vms.find(function (v) { return (v.id || '').slice(0, 8) === id.slice(0, 8); }));
    var shortId = f ? f.idShort : id.slice(0, 8);

    var items = [
      { label: '▶ Connect → Web Shell', action: 'connect', icon: '#00d4ff' },
      { label: '$ Execute Command…', action: 'exec', icon: '#f5a050' },
      { label: '─── separator ───', separator: true },
      { label: '📸 Snapshot…', action: 'snapshot', icon: '#b388ff' },
      { label: '⟳ Reboot', action: 'reboot', icon: '#f5c518' },
      { label: '─── separator ───', separator: true },
      { label: '⚰ Retire (stop auto-resume)', action: 'retire', icon: '#445566' },
      { label: '♻ Revive (resume)', action: 'revive', icon: '#3ddc5c' },
      { label: '🗑 Forget (permanent)', action: 'forget', icon: '#e5484d' },
      { label: '─── separator ───', separator: true },
      { label: '📤 Message VM…', action: 'message', icon: '#7ee7ff' },
      { label: '🔑 Submit IdentiKey to Mesh', action: 'identity', icon: '#780fff' },
      { label: '─── separator ───', separator: true },
      { label: '📊 Info (detailed)', action: 'info', icon: '#445566' },
      { label: '✕ Kill (destroy)', action: 'kill', icon: '#e5484d' }
    ];

    var h = '<div style="font-size:9px;color:#00d4ff;font-weight:800;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid #00d4ff22">⚡ ' + shortId + '</div>';
    items.forEach(function (item) {
      if (item.separator) {
        h += '<div style="height:1px;background:#1c2a3a;margin:4px 0"></div>';
      } else {
        h += '<div onclick="window.__mjolnir.ctxAction(\'' + id + '\',\'' + item.action + '\')" style="padding:5px 10px;border-radius:6px;cursor:pointer;color:' + item.icon + ';font-size:10px" onmouseover="this.style.background=\'rgba(0,212,255,.1)\'" onmouseout="this.style.background=\'transparent\'">' + item.label + '</div>';
      }
    });
    ctxMenu.innerHTML = h;
    document.body.appendChild(ctxMenu);

    // Close on click outside
    setTimeout(function () {
      document.addEventListener('click', closeCtx, { once: true });
    }, 50);
  }

  function closeCtx() {
    if (ctxMenu) { ctxMenu.remove(); ctxMenu = null; }
  }

  // ── Context menu actions ──
  async function ctxAction(id, action) {
    closeCtx();
    switch (action) {
      case 'connect': connect(id); break;
      case 'exec': execCmd(id); break;
      case 'snapshot': snapshot(id); break;
      case 'reboot': reboot(id); break;
      case 'retire': await apiCall('retire', { id: id }); toast('⚰ retired'); fetchVMs(); break;
      case 'revive': await apiCall('revive', { id: id }); toast('♻ revived'); fetchVMs(); break;
      case 'forget': if (confirm('FORGET VM ' + id.slice(0,8) + '? Permanent.')) { await apiCall('forget', { id: id }); toast('🗑 forgotten'); fetchVMs(); } break;
      case 'message': var payload = prompt('JSON payload:', '{"type":"wake"}'); if (payload) { await apiCall('message', { id: id, payload: payload }); toast('📤 sent'); } break;
      case 'identity': identity(); break;
      case 'info': selectVM(id); break;
      case 'kill': kill(id); break;
    }
  }

  // ── Snapshot command ──
  async function snapshot(id) {
    var name = prompt('Snapshot name:', 'snap-' + Date.now());
    if (!name) return;
    toast('📸 creating snapshot…');
    try {
      var r = await fetch('/api/mjolnir/snapshot/create', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id, name: name })
      });
      var d = await r.json();
      toast(d.ok ? '📸 snapshot created' : '✗ snapshot failed: ' + (d.error || ''));
    } catch (e) { toast('✗ snapshot error'); }
  }

  // ── Generic API call helper ──
  async function apiCall(endpoint, body) {
    try {
      await fetch('/api/mjolnir/' + endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
    } catch (e) {}
  }

  // ── setVMProp (stub for future property updates) ──
  function setVMProp(id, key, val) {
    toast('⚙ ' + key + ' = ' + val + ' (noted — server-side VM resize not yet implemented)');
  }

  function init() {
    createPanel();
    refresh();
    // Auto-refresh every 10s
    refreshTimer = setInterval(function () {
      fetchVMs();
      fetchMesh();
    }, 10000);
  }

  // Expose the API for the button onclick handlers
  root.__mjolnir = {
    refresh: refresh, spawn: spawn, connect: connect, exec: execCmd,
    reboot: reboot, kill: kill, deploy: deploy, mesh: mesh, identity: identity,
    select: selectVM, closeProps: closePropsDrawer, contextMenu: function(id, e) { e.preventDefault(); showContextMenu(id, e.clientX, e.clientY); },
    ctxAction: ctxAction, snapshot: snapshot, setVMProp: setVMProp, toast: toast
  };

  // Start when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})(typeof window !== 'undefined' ? window : globalThis);