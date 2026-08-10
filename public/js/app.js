// ==========================================================================
// World-Tree OS Client Side Code (SPA Logic, APIs & WebSockets) - English Upgraded
// ==========================================================================

// ── Supabase DECOMMISSIONED 2026-07-17 (owner directive). The server no longer verifies Supabase
// tokens (server/auth.js), the bundle is no longer loaded by any page, and this legacy dashboard
// (public/index.html) is nginx-redirected to /gateway/. Constants blanked so the guarded init below
// stays inert even if the page is reached directly — no calls to the dead host. ──
const SUPABASE_URL = '';
const SUPABASE_KEY = '';

let supabase = null;
let useSupabase = false;
try {
  // Supabase UMD bundle exposes `supabase` global, but we shadow it with our client instance.
  if (typeof window.supabase !== 'undefined' && window.supabase.createClient) {
    supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    useSupabase = true;
    console.log('Supabase Auth initialized.');
    // Keep vps_token in lockstep with the Supabase session. The SDK silently
    // refreshes the access_token (~hourly); without mirroring it here the stored
    // token goes stale and the next /api/* call 401s → forced re-login loop.
    supabase.auth.onAuthStateChange((event, session) => {
      if (session && session.access_token) {
        localStorage.setItem('vps_token', session.access_token);
      } else if (event === 'SIGNED_OUT') {
        localStorage.removeItem('vps_token');
        localStorage.removeItem('vps_user');
      }
    });
  } else {
    console.warn('Supabase SDK not loaded — login will error instead of using the legacy fake-token path (which loops).');
  }
} catch (err) {
  console.warn('Supabase init failed:', err);
}

// ──────────────────────────────────────────────────────────────────────────
// Fetch wrapper: auto-inject Authorization: Bearer <vps_token> for every
// same-origin /api/* request. Hard-auth mode on the server rejects anything
// missing this header. 401 responses redirect back to login.
// ──────────────────────────────────────────────────────────────────────────
(function patchFetchForAuth() {
  const origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    init = init || {};
    let url = '';
    try { url = typeof input === 'string' ? input : (input && input.url) || ''; } catch {}
    const isApi = url.startsWith('/api/') || url.includes(window.location.host + '/api/');
    if (isApi) {
      const token = localStorage.getItem('vps_token');
      if (token) {
        const headers = new Headers(init.headers || (typeof input !== 'string' && input.headers) || {});
        if (!headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
        init.headers = headers;
      }
    }
    return origFetch(input, init).then(resp => {
      if (isApi && resp.status === 401) {
        console.warn('[fetch] 401 from', url, '— forcing re-login');
        localStorage.removeItem('vps_token');
        localStorage.removeItem('vps_user');
        if (typeof router !== 'undefined' && router.navigate) router.navigate('login');
      }
      return resp;
    });
  };
})();

// Global state variables
let currentUser = null;
let socket = null;
let cpuChart = null;
let ramChart = null;
let chartLabels = [];
let cpuData = [];
let ramData = [];
const maxChartPoints = 15;
let activeFilePath = null;
let currentFileDir = ''; // Track current directory in file manager
let gameServersState = {};
let kanbanTasksState = [];
let salesLogsState = [];
let storeSettingsState = { online: true, webhookUrl: "", packages: {} };
let s3ConfigState = { endpoint: "", bucketName: "", accessKey: "", secretKey: "", syncInterval: "manual" };

// Multiplayer Room State
let currentRoomSlug = null;
let currentRoomData = null;
let myPlayerId = null;
let remoteAvatars = {}; // { playerId: { mesh, nameLabel, targetPos, targetRot, animState } }
let roomChatMessages = [];
let roomChatUnread = 0;
let roomChatOpen = false;
let roomUserListOpen = false;
let playerMoveBroadcastInterval = null;
let lastBroadcastTime = 0;
const BROADCAST_INTERVAL_MS = 33; // ~30fps

// Avatar Configuration
let avatarConfig = JSON.parse(localStorage.getItem('worldtree_avatar') || 'null') || {
  displayName: 'Explorer',
  bodyColor: '#6366f1',
  outfit: 'default',
  accessory: 'none',
  modelUrl: null,   // /workspace/avatars/<filename>.glb — overrides procedural avatar
  modelScale: 1.0,  // scale factor for imported GLB
};
function saveAvatarConfig() {
  try { localStorage.setItem('worldtree_avatar', JSON.stringify(avatarConfig)); } catch {}
}

// Player name shown in rooms — sync with the logged-in account unless the user
// typed a custom avatar name. The stock default 'Explorer' counts as unset.
function getAccountPlayerName() {
  if (currentUser) {
    if (currentUser.displayName) return currentUser.displayName;
    if (currentUser.username) return currentUser.username.charAt(0).toUpperCase() + currentUser.username.slice(1);
    if (currentUser.email) {
      const pfx = currentUser.email.split('@')[0];
      return pfx.charAt(0).toUpperCase() + pfx.slice(1);
    }
  }
  return 'Explorer';
}
function getPlayerDisplayName() {
  const n = (avatarConfig.displayName || '').trim();
  if (n && n !== 'Explorer') return n;
  return getAccountPlayerName();
}

// ==========================================================================
// 1. AUTHENTICATION & SESSION MANAGEMENT
// ==========================================================================

function checkSession() {
  const token = localStorage.getItem('vps_token');
  const userJson = localStorage.getItem('vps_user');
  
  if (token && userJson) {
    currentUser = JSON.parse(userJson);
    // Migrate identities cached before the 2026-06-10 role fix: old login code
    // stamped a demo role title as the NAME. Rebuild from account fields.
    const LEGACY_ROLE_NAMES = ['System Administrator & Lead Dev', 'Gameplay Programmer', 'Database & Core Backend Engineer', 'Asset Modder & Level Artist'];
    if (currentUser && LEGACY_ROLE_NAMES.includes(currentUser.name)) {
      const pfx = currentUser.username || (currentUser.email ? currentUser.email.split('@')[0] : '');
      currentUser.name = currentUser.displayName || (pfx ? pfx.charAt(0).toUpperCase() + pfx.slice(1) : currentUser.name);
      try { localStorage.setItem('vps_user', JSON.stringify(currentUser)); } catch {}
    }
    updateUserProfileUI();
    return true;
  }
  return false;
}

function updateUserProfileUI() {
  if (!currentUser) return;
  
  // Update sidebar profile
  document.getElementById('user-avatar-display').textContent = currentUser.avatar;
  document.getElementById('user-name-display').textContent = currentUser.name;
  document.getElementById('user-role-display').textContent = currentUser.role;
  
  // Set terminal user context. These elements may be absent now — the SSH Console
  // tab is a ttyd iframe, so the legacy exec-terminal nodes were removed. Guard
  // them: an unguarded null.textContent threw here and aborted the init promise
  // chain, which prevented connectWebSocket() from ever running (rooms = dead).
  const _termUser = document.getElementById('term-user-display');
  if (_termUser) _termUser.textContent = currentUser.username;
  const _termPrompt = document.getElementById('terminal-prompt-user');
  if (_termPrompt) _termPrompt.textContent = `${currentUser.username}@vps:~$`;

  // Dynamically synchronize the task assignee selection dropdown with the Firebase domain
  const assigneeSelect = document.getElementById('task-assignee');
  if (assigneeSelect) {
    const isFirebase = localStorage.getItem('vps_token') && localStorage.getItem('vps_token').startsWith('firebase-token-');
    const domain = (isFirebase && currentUser.email) ? currentUser.email.split('@')[1] : 'worldtreeos.com';
    
    const team = [
      { id: 'admin', name: 'System Administrator & Lead Dev' },
      { id: 'dev1', name: 'Gameplay Programmer' },
      { id: 'dev2', name: 'Database & Core Backend Engineer' },
      { id: 'designer', name: 'Asset Modder & Level Artist' }
    ];

    assigneeSelect.innerHTML = '';
    team.forEach(member => {
      const option = document.createElement('option');
      option.value = member.id;
      option.textContent = `${member.name} (${member.id}@${domain})`;
      assigneeSelect.appendChild(option);
    });
  }
}

function buildUserFromSupabase(user) {
  const roleMapping = {
    admin: { name: 'System Administrator & Lead Dev', role: 'System Administrator & Lead Dev', avatar: '👑', color: '#ff4b4b' },
    dev1: { name: 'Gameplay Programmer', role: 'Gameplay Programmer', avatar: '💻', color: '#00f2fe' },
    dev2: { name: 'Database & Core Backend Engineer', role: 'Database & Core Backend Engineer', avatar: '🌐', color: '#b92bff' },
    designer: { name: 'Asset Modder & Level Artist', role: 'Asset Modder & Level Artist', avatar: '🎨', color: '#39ff14' }
  };
  const email = (user.email || '').toLowerCase();
  const emailPrefix = email.split('@')[0] || 'member';
  let matchedRole = null;
  if      (emailPrefix.includes('admin'))    matchedRole = 'admin';
  else if (emailPrefix.includes('dev1'))     matchedRole = 'dev1';
  else if (emailPrefix.includes('dev2'))     matchedRole = 'dev2';
  else if (emailPrefix.includes('designer')) matchedRole = 'designer';
  const meta = user.user_metadata || {};
  // Google OAuth populates full_name / name / avatar_url / picture.
  const displayName = meta.display_name || meta.full_name || meta.name
    || (emailPrefix.charAt(0).toUpperCase() + emailPrefix.slice(1));
  const mapped = matchedRole ? roleMapping[matchedRole] : null;
  return {
    username: emailPrefix,
    name: displayName,
    role: meta.role || (mapped ? mapped.role : 'Workspace Member'),
    avatar: meta.avatar || (mapped ? mapped.avatar : '🧑‍💻'),
    color: meta.color || (mapped ? mapped.color : '#00f2fe'),
    email: user.email,
    displayName: displayName,
    avatarUrl: meta.avatar_url || meta.picture || null,
    supabaseUserId: user.id,
  };
}

async function signInWithGoogle() {
  const errorAlert = document.getElementById('login-error');
  const errorMessage = document.getElementById('error-message');
  if (!useSupabase || !supabase) {
    if (errorMessage) errorMessage.textContent = 'Auth service failed to load. Disable any ad/privacy blocker for this site, then hard-reload (Ctrl+Shift+R).';
    if (errorAlert) errorAlert.classList.remove('hidden');
    return;
  }
  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname }
    });
    if (error) throw error;
  } catch (e) {
    console.error('Google OAuth error:', e);
    if (errorMessage) errorMessage.textContent = e.message || 'Google sign-in failed';
    if (errorAlert) errorAlert.classList.remove('hidden');
  }
}

async function handleLogin(event) {
  event.preventDefault();
  const emailInput = document.getElementById('login-email');
  const passwordInput = document.getElementById('login-password');
  const errorAlert = document.getElementById('login-error');
  const errorMessage = document.getElementById('error-message');
  
  const email = emailInput.value.trim();
  const password = passwordInput.value;
  
  if (!email) {
    errorMessage.textContent = 'Please enter your developer email.';
    errorAlert.classList.remove('hidden');
    return;
  }

  const roleMapping = {
    admin: { name: 'System Administrator & Lead Dev', role: 'System Administrator & Lead Dev', avatar: '👑', color: '#ff4b4b' },
    dev1: { name: 'Gameplay Programmer', role: 'Gameplay Programmer', avatar: '💻', color: '#00f2fe' },
    dev2: { name: 'Database & Core Backend Engineer', role: 'Database & Core Backend Engineer', avatar: '🌐', color: '#b92bff' },
    designer: { name: 'Asset Modder & Level Artist', role: 'Asset Modder & Level Artist', avatar: '🎨', color: '#39ff14' }
  };

  if (useSupabase) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const user = data.user;
      const session = data.session;

      // Identity comes from the ACCOUNT, not a demo prefix table.
      // Priority: Supabase user_metadata (role/avatar/color) > legacy email-prefix
      // mapping (only on exact match — no fake 'dev1' default) > neutral fallback.
      const emailPrefix = email.split('@')[0].toLowerCase();
      let matchedRole = null;
      if      (emailPrefix.includes('admin'))    matchedRole = 'admin';
      else if (emailPrefix.includes('dev1'))     matchedRole = 'dev1';
      else if (emailPrefix.includes('dev2'))     matchedRole = 'dev2';
      else if (emailPrefix.includes('designer')) matchedRole = 'designer';
      const meta = user.user_metadata || {};
      const displayName = meta.display_name
        || emailPrefix.charAt(0).toUpperCase() + emailPrefix.slice(1);
      const mapped = matchedRole ? roleMapping[matchedRole] : null;

      const userObj = {
        username: emailPrefix,
        name: displayName,
        role: meta.role || (mapped ? mapped.role : 'Workspace Member'),
        avatar: meta.avatar || (mapped ? mapped.avatar : '🧑‍💻'),
        color: meta.color || (mapped ? mapped.color : '#00f2fe'),
        email: user.email,
        displayName: displayName,
        supabaseUserId: user.id,
      };

      localStorage.setItem('vps_token', session.access_token);
      localStorage.setItem('vps_user', JSON.stringify(userObj));
      currentUser = userObj;

      errorAlert.classList.add('hidden');
      updateUserProfileUI();
      initWebSocket();
      router.navigate('dashboard');
      passwordInput.value = '';
    } catch (authError) {
      console.error('Supabase auth error:', authError);
      errorMessage.textContent = authError.message || 'Authentication failed';
      errorAlert.classList.remove('hidden');
    }
  } else {
    // Supabase SDK unavailable (blocked by a browser extension, CDN failure, or
    // offline). Do NOT fall back to /api/auth/login — it mints a non-JWT token
    // (`token-<user>-<ts>`) that the hard-auth gate rejects on the very next
    // /api/* call, producing an endless login → 401 → login bounce. Fail loudly.
    console.error('Supabase SDK not available; refusing the legacy fake-token login that would loop.');
    errorMessage.textContent = 'Auth service failed to load. Disable any ad/privacy blocker for this site, then hard-reload (Ctrl+Shift+R).';
    errorAlert.classList.remove('hidden');
  }
}

function handleLogout() {
  localStorage.removeItem('vps_token');
  localStorage.removeItem('vps_user');
  currentUser = null;

  // Tear down Supabase session (clears refresh token + auth cookies on their end)
  if (useSupabase && supabase) {
    supabase.auth.signOut().catch(err => console.warn('Supabase signOut error:', err));
  }

  if (socket) socket.close();

  router.navigate('login');
}

// ==========================================================================
// 2. REAL-TIME WEBSOCKET SYNC CONNECTION
// ==========================================================================

let _wsReconnectAttempt = 0;
let _wsReconnectTimer = null;
let _wsIntentionalClose = false;
let _wsConsecutiveAuthFails = 0;
let _wsConnectionAuthed = false;
const _WS_MAX_AUTH_FAILS = 3;

function _wsBackoffMs() {
  // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 30s max
  return Math.min(30000, 1000 * Math.pow(2, Math.min(_wsReconnectAttempt, 5)));
}

// Single source of truth for connection-status UI: the dashboard sidebar pill
// (#ws-status-*) AND the in-room chip (#room-conn-chip). level = green|yellow|red.
function _setWsStatus(level, label) {
  const dot = document.getElementById('ws-status-dot');
  const txt = document.getElementById('ws-status-text');
  if (dot) dot.className = 'pulse-dot ' + level;
  if (txt) txt.textContent = label;
  const chip = document.getElementById('room-conn-chip');
  if (chip) {
    chip.dataset.level = level;
    const lbl = chip.querySelector('.rcc-label');
    if (lbl) lbl.textContent =
      level === 'red'    ? 'Offline — tap to reconnect' :
      level === 'yellow' ? 'Reconnecting…' : 'Connected';
    // Chip is noise when healthy — only surface it while not synced.
    chip.style.display = (level === 'green') ? 'none' : 'flex';
  }
}

// Manual, session-preserving reconnect. No page reload, no logout — keeps the
// vps_token. Safe from a button tap or a wake-up event. Pass force=true to
// rebuild the socket even if it looks open (zombie sockets after mobile resume).
function reconnectNow(force) {
  if (!localStorage.getItem('vps_token')) return;
  if (!force && socket && socket.readyState === WebSocket.OPEN && _wsConnectionAuthed) return;
  _wsReconnectAttempt = 0;
  _wsConsecutiveAuthFails = 0;
  if (_wsReconnectTimer) { clearTimeout(_wsReconnectTimer); _wsReconnectTimer = null; }
  _setWsStatus('yellow', 'RECONNECTING');
  initWebSocket();
}
window.reconnectNow = reconnectNow;

// ── Mobile/background wake-up ────────────────────────────────────────────────
// Mobile browsers freeze the page (and throttle the backoff timer) when
// backgrounded — the WS dies silently and the user is stranded on OFFLINE with
// no fast recovery. Re-establish the instant the tab returns or the network
// comes back. Debounced so the burst of events a single un-background fires
// doesn't stack sockets.
let _wakeReconnectAt = 0;
function _wakeReconnect() {
  if (!localStorage.getItem('vps_token')) return;
  const now = Date.now();
  if (now - _wakeReconnectAt < 2000) return;
  _wakeReconnectAt = now;
  // Socket verifiably alive → leave it. Anything else (closed/closing/null) → rebuild.
  if (socket && socket.readyState === WebSocket.OPEN && _wsConnectionAuthed) return;
  reconnectNow(true);
}
if (!window._wsWakeWired) {
  window._wsWakeWired = true;
  window.addEventListener('online', _wakeReconnect);
  window.addEventListener('pageshow', _wakeReconnect);
  window.addEventListener('focus', _wakeReconnect);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) _wakeReconnect(); });
}

function initWebSocket() {
  if (!localStorage.getItem('vps_token')) return;

  // Prevent stacking: if a socket is already open or pending, drop it first.
  // Mark the OLD socket as intentionally closed (per-socket flag) so its
  // onclose doesn't trigger a reconnect loop.
  if (socket && (socket.readyState === WebSocket.CONNECTING || socket.readyState === WebSocket.OPEN)) {
    socket._intentionallyClosed = true;
    try { socket.close(1000, 'replaced'); } catch {}
  }
  // Also guard against double-init within the same animation frame
  if (window._wsInitInFlight) return;
  window._wsInitInFlight = true;
  setTimeout(() => { window._wsInitInFlight = false; }, 0);

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}`;

  _wsIntentionalClose = false;
  _wsConnectionAuthed = false;
  socket = new WebSocket(wsUrl);
  const _thisSocket = socket;

  socket.onopen = () => {
    _setWsStatus('yellow', 'AUTHENTICATING');
    // NOTE: do NOT reset reconnect counters here — only when 'init' arrives
    // (i.e. server actually accepted our token). Resetting on TCP open lets a
    // never-authenticating loop hammer the server every 5s.
    const token = localStorage.getItem('vps_token');
    if (!token) {
      _wsIntentionalClose = true;
      try { socket.close(); } catch {}
      return;
    }
    socket.send(JSON.stringify({ type: 'auth', token }));

    // If we were in a room before the disconnect, ask the server to resync us.
    if (currentRoomSlug) {
      setTimeout(() => {
        if (socket && socket.readyState === WebSocket.OPEN && _wsConnectionAuthed) {
          const _rejoinSocket = socket, _rejoinSlug = currentRoomSlug;
          _myIdentity().then((identity) => {
            // Re-check EVERYTHING live, including currentRoomSlug itself — a leaveRoom() during the
            // sign() await nulls it, and the pre-existing safety net (this used to read
            // currentRoomSlug directly at send time, so a null slug hit the server's `data.slug`
            // guard and got dropped) must not quietly disappear just because slug is now captured
            // one line earlier for the closure.
            if (_rejoinSocket !== socket || socket.readyState !== WebSocket.OPEN || !_wsConnectionAuthed || currentRoomSlug !== _rejoinSlug) return;
            try {
              socket.send(JSON.stringify({
                type: 'room-rejoin',
                slug: _rejoinSlug,
                name: getPlayerDisplayName(),
                avatar: avatarConfig || null,
                identity
              }));
            } catch (e) { /* raced closed between the check and send */ }
          });
        }
      }, 500);
    }
  };

  socket.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      
      // Successful auth → server sends 'init'. Reset backoff + fail counters.
      if (data && data.type === 'init') {
        _wsReconnectAttempt = 0;
        _wsConsecutiveAuthFails = 0;
        _wsConnectionAuthed = true;
        _setWsStatus('green', 'SYNC ACTIVE');
      }

      switch (data.type) {
        case 'init':
          // Set server data
          gameServersState = data.gameServers;
          kanbanTasksState = data.kanbanTasks;
          renderGameServers(gameServersState);
          renderKanbanTasks(kanbanTasksState);
          renderChatMessages(data.chatMessages);
          
          // Set storefront and S3 data
          if (data.salesLogs) {
            salesLogsState = data.salesLogs;
            renderSalesLogs();
          }
          if (data.storeSettings) {
            storeSettingsState = data.storeSettings;
            renderStoreSettings();
            renderCatalogPricing();
          }
          if (data.s3Config) {
            s3ConfigState = data.s3Config;
            renderS3Config();
          }
          break;
          
        case 'chat-message':
          appendChatMessage(data.message);
          updateChatBadge();
          break;
          
        case 'update-tasks':
          kanbanTasksState = data.tasks;
          renderKanbanTasks(kanbanTasksState);
          break;
          
        case 'server-state-update':
          gameServersState = data.gameServers;
          renderGameServers(gameServersState);
          break;

        case 'shop-purchase-broadcast':
          salesLogsState = data.salesLogs;
          renderSalesLogs();
          showStorefrontNotification(data.sale);
          break;
          
        case 'shop-settings-update':
          storeSettingsState = data.storeSettings;
          renderStoreSettings();
          renderCatalogPricing();
          break;

        // === ROOM MULTIPLAYER MESSAGES ===
        case 'room-joined':
          onRoomJoined(data);
          break;
        case 'room-rejoined':
          // Reconnect resync — refresh roster + scene without remounting the HUD
          console.log('[WS] room rejoined:', data.slug);
          // Defensive: rejoin means we ARE in the room, so room-only toolbars
          // (CSS-gated to body.room-open) must stay visible after a reconnect.
          document.body.classList.add('room-open');
          (data.players || []).forEach(p => onRemotePlayerJoin(p));
          if (typeof loadAndApplyRoomScene === 'function') loadAndApplyRoomScene(data.slug);
          if (typeof _restoreRoomHdri === 'function') setTimeout(() => _restoreRoomHdri(data.slug), 200);
          break;
        case 'room-rejoin-failed':
          console.warn('[WS] room rejoin failed:', data.reason);
          showNotification?.('Room', 'Resync failed (' + data.reason + ') — leaving room');
          currentRoomSlug = null;
          break;
        case 'player-rejoin':
          console.log('[WS] peer rejoined:', data.playerId);
          break;
        case 'auth-required':
          // Server says we sent something before authing — retry handshake
          {
            const t = localStorage.getItem('vps_token');
            if (t && socket && socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: 'auth', token: t }));
            }
          }
          break;
        case 'auth-failed':
          console.warn('[WS] auth failed:', data.reason);
          _wsIntentionalClose = true;
          localStorage.removeItem('vps_token');
          localStorage.removeItem('vps_user');
          if (typeof router !== 'undefined' && router.navigate) router.navigate('login');
          break;
        case 'room-error':
          showNotification('Room Error', data.message, true);
          break;
        case 'player-join':
          onRemotePlayerJoin(data.player);
          break;
        case 'player-leave':
          onRemotePlayerLeave(data.playerId);
          break;
        case 'player-move':
          onRemotePlayerMove(data);
          break;
        case 'room-chat':
          onRoomChatMessage(data);
          break;
        case 'player-emote':
          onRemotePlayerEmote(data);
          break;
        case 'room-object-sync':
          onRoomObjectSync(data);
          break;
        case 'whiteboard-spawn':
          _onRemoteWhiteboardSpawn(data);
          break;
        case 'whiteboard-stroke':
          _onRemoteWhiteboardStroke(data);
          break;
        case 'whiteboard-clear':
          _onRemoteWhiteboardClear();
          break;
        case 'whiteboard-remove':
          _onRemoteWhiteboardRemove();
          break;
        case 'room-object-claim':
          if (data.playerId !== myPlayerId) _showRemoteClaim(data.uuid, data.playerId, data.color, data.name);
          break;
        case 'room-object-release':
          _hideRemoteClaim(data.uuid);
          break;
        case 'whiteboard-already-active':
          // Server rejected our spawn — another peer already owns the board.
          // Auto-spawn locally using the existing board's position/orientation
          // so we can see + draw on it.
          if (typeof _onRemoteWhiteboardSpawn === 'function') {
            _onRemoteWhiteboardSpawn(data);
          }
          break;
        case 'room-hdri-set':
          _onRemoteHdriSet(data);
          break;
        case 'room-scene-refresh':
          // Server signals the scene changed — refetch via streamed REST instead
          // of receiving the full scene inline over WS.
          if (currentRoomSlug && data.slug === currentRoomSlug) {
            loadAndApplyRoomScene(data.slug);
            showNotification('Room Scene Updated', 'Another player pushed a new scene.');
          }
          break;
        case 'room-scene-update':
          // Another player just pushed a new scene via "Save → Room". Apply live.
          if (currentRoomSlug) {
            console.log('[WorldTree] Room scene updated by another player — re-applying');
            applyRoomSceneData(data.scene);
            showNotification('Room Scene Updated', 'Another player pushed a new scene.');
          }
          break;
        // ── WebRTC voice signaling ─────────────────────────────────────
        case 'voice-peers':
          // Server responded to our voice-join with the list of existing voice
          // peers. Initiate offers to all of them.
          (data.peers || []).forEach(uid => { if (uid !== myPlayerId) _initiateOfferTo(uid); });
          break;
        case 'voice-peer-joined':
          // A new voice peer joined. They will send US an offer (lower-uid rule
          // is moot — server forwards their offer when they're ready). No
          // action needed here.
          console.log('[Voice] peer joined:', data.uid);
          break;
        case 'voice-peer-left':
          detachVoicePeer(data.uid);
          showNotification('Voice', 'A peer left voice chat');
          break;
        case 'voice-offer':
          if (voiceEnabled) _handleVoiceOffer(data);
          break;
        case 'voice-answer':
          if (voiceEnabled) _handleVoiceAnswer(data);
          break;
        case 'voice-ice':
          if (voiceEnabled) _handleVoiceIce(data);
          break;
        case 'remote-avatar-changed':
          // Another player updated their avatar config → respawn their mesh
          if (remoteAvatars[data.playerId]) {
            const oldPos = remoteAvatars[data.playerId].mesh.position.clone();
            const oldWt1 = remoteAvatars[data.playerId].mesh.userData.wt1 || null;   // PP-peer: identity is stable across an avatar-only change, carry it forward
            removeRemoteAvatarMesh(data.playerId);
            delete remoteAvatars[data.playerId];
            // Re-spawn with new config
            onRemotePlayerJoin({ id: data.playerId, name: data.avatar?.displayName || 'Guest', avatar: data.avatar, wt1: oldWt1, position: oldPos });
          }
          break;
      }
    } catch (e) {
      console.error('Error parsing WS message:', e);
    }
  };

  socket.onclose = (ev) => {
    _setWsStatus('red', 'OFFLINE');
    // Per-socket intentional flag: socket replaced by newer init call
    if (_thisSocket && _thisSocket._intentionallyClosed) return;
    if (_wsIntentionalClose) return;

    // Hard auth-fail (close code 4401) — stop retrying, prompt re-login
    if (ev && ev.code === 4401) {
      console.warn('[WS] auth rejected — token expired or invalid');
      localStorage.removeItem('vps_token');
      localStorage.removeItem('vps_user');
      if (typeof router !== 'undefined' && router.navigate) router.navigate('login');
      return;
    }

    // A disconnect BEFORE auth completes is almost always a transient connection
    // problem (server restart, page-load race, network blip) — NOT a bad token.
    // Genuine auth rejection arrives as close code 4401 (handled above). So we keep
    // reconnecting with backoff and KEEP the session, instead of forcing a logout
    // on connection hiccups (that was bouncing users to the login screen).
    if (!_wsConnectionAuthed) {
      _wsConsecutiveAuthFails += 1;
      if (_wsConsecutiveAuthFails === _WS_MAX_AUTH_FAILS) {
        console.warn('[WS] ' + _wsConsecutiveAuthFails + ' pre-auth disconnects — server unreachable? still retrying, token kept.');
      }
    }

    const delay = _wsBackoffMs();
    console.log('[WS] disconnected, reconnecting in', delay, 'ms (attempt', _wsReconnectAttempt + 1, ', authFails', _wsConsecutiveAuthFails, ')');
    if (_wsReconnectTimer) clearTimeout(_wsReconnectTimer);
    _wsReconnectTimer = setTimeout(() => {
      _wsReconnectAttempt += 1;
      initWebSocket();
    }, delay);
  };

  socket.onerror = (err) => {
    console.error('WebSocket Error:', err);
  };
}

// ==========================================================================
// 3. DASHBOARD ROUTING & TAB NAVIGATION
// ==========================================================================

// Tab references — initialized after DOM is ready
let tabs, contents, topbarTitle, topbarSubtitle;

document.addEventListener('DOMContentLoaded', () => {
  tabs = document.querySelectorAll('.nav-item');
  contents = document.querySelectorAll('.tab-content');
  topbarTitle = document.getElementById('topbar-title');
  topbarSubtitle = document.getElementById('topbar-subtitle');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
    const tabName = tab.getAttribute('data-tab');

    // The room is a full-screen, body-level overlay (#room-viewport-host /
    // #room-hud-overlay) plus floating z-9000+ controls — none of it lives in a
    // tab-content, so switching tabs alone leaves it pinned over the dashboard.
    // Exit the room cleanly when navigating away via the nav. leaveRoom() sets
    // currentRoomSlug=null before its own rooms-tab click, so this won't recurse.
    if (typeof currentRoomSlug !== 'undefined' && currentRoomSlug && typeof leaveRoom === 'function') {
      leaveRoom();
    }

    // Toggle active class on tab buttons
    tabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    
    // Toggle active class on contents
    contents.forEach(content => {
      content.classList.remove('active');
      if (content.id === `tab-${tabName}`) {
        content.classList.add('active');
      }
    });

    // Update Topbar Headers
    updateTopbarHeader(tabName);
    
    // Trigger specific tab loading triggers
    if (tabName === 'files') {
      loadFileList(currentFileDir);
    } else if (tabName === 'overview') {
      fetchSystemStats();
    } else if (tabName === 'console') {
      // SSH console is now the ttyd PTY iframe (#devterm-frame); the old
      // exec-terminal input is gone, so guard the legacy focus call.
      setTimeout(() => document.getElementById('terminal-input')?.focus(), 100);
    } else if (tabName === 'builder') {
      initBuilderEngine();
    } else if (tabName === 'rooms') {
      loadRoomBrowser();
    } else if (tabName === 'shop') {
      fetchShopSettings();
    } else if (tabName === 'cloud') {
      fetchS3Config();
      fetchSystemStats();
      renderS3Files();
    }
  });
  });
}); // end DOMContentLoaded for tab nav

function updateTopbarHeader(tabName) {
  switch (tabName) {
    case 'overview':
      topbarTitle.textContent = 'VPS Real-Time Monitoring';
      topbarSubtitle.textContent = 'Tracking system CPU cycles, RAM load allocation, Uptime stats, and active players.';
      break;
    case 'files':
      topbarTitle.textContent = 'Workspace File Manager';
      topbarSubtitle.textContent = 'Read, write, edit, and create folders inside game servers safely.';
      break;
    case 'console':
      topbarTitle.textContent = 'SSH Web Terminal';
      topbarSubtitle.textContent = 'Run shell commands and monitor background server runtime logs.';
      break;
    case 'board':
      topbarTitle.textContent = 'Team Work Planner';
      topbarSubtitle.textContent = 'Map design checkpoints, allocate items to teammates, and coordinate progress.';
      break;
    case 'settings':
      topbarTitle.textContent = 'VPS & Portal Settings';
      topbarSubtitle.textContent = 'Configure VPS active connection mapping and review system permissions.';
      break;
    case 'builder':
      topbarTitle.textContent = '3D Scene Animator & Game Publisher';
      topbarSubtitle.textContent = 'Design geometries, configure materials, animate with keyframes, and test interactive game physics.';
      break;
    case 'shop':
      topbarTitle.textContent = 'Storefront Webshop Manager';
      topbarSubtitle.textContent = 'Track storefront transactions, configure product catalogs, and coordinate webhooks in real-time.';
      break;
    case 'cloud':
      topbarTitle.textContent = 'Cloud Inventory & Storage Console';
      topbarSubtitle.textContent = 'Sync workspace assets to external S3 buckets and optimize VPS storage space constraints.';
      break;
    case 'rooms':
      topbarTitle.textContent = 'Multiplayer Rooms';
      topbarSubtitle.textContent = 'Create, browse, and join live 3D multiplayer rooms with real-time avatar sync.';
      break;
    case 'library':
      topbarTitle.textContent = 'Inventory — Shared Files';
      topbarSubtitle.textContent = 'Upload any file to the shared community pool, browse by category, and download.';
      loadLibrary();
      break;
  }
}

// ==========================================================================
// 4. REAL-TIME VPS RESOURCES & SERVER CONTROLLER
// ==========================================================================

async function fetchSystemStats() {
  const refreshIcon = document.getElementById('refresh-icon');
  refreshIcon.style.animation = 'floatOrb 1s linear';
  
  try {
    const response = await fetch('/api/system/stats');
    const stats = await response.json();
    
    // Update Text
    document.getElementById('cpu-percent').textContent = `${stats.cpu}%`;
    document.getElementById('cpu-load-detail').textContent = `Load Averages: ${stats.loadAverage.map(n => n.toFixed(2)).join(', ')}`;
    document.getElementById('cpu-bar').style.width = `${stats.cpu}%`;
    
    document.getElementById('ram-percent').textContent = `${stats.ram.percentage}%`;
    document.getElementById('ram-details').textContent = `${stats.ram.used} / ${stats.ram.total} GB Allocated`;
    document.getElementById('ram-bar').style.width = `${stats.ram.percentage}%`;
    
    document.getElementById('disk-percent').textContent = `${stats.disk.percentage}%`;
    document.getElementById('disk-details').textContent = `${stats.disk.used} / ${stats.disk.total} GB Used`;
    document.getElementById('disk-bar').style.width = `${stats.disk.percentage}%`;
    
    // Cloud Analyzer dynamic values
    const storageLocalText = document.getElementById('storage-local-text');
    const storageLocalBar = document.getElementById('storage-local-bar');
    const storageLocalWarning = document.getElementById('storage-local-warning');
    if (storageLocalText && storageLocalBar) {
      storageLocalText.textContent = `${stats.disk.used} GB / ${stats.disk.total} GB`;
      storageLocalBar.style.width = `${stats.disk.percentage}%`;
      
      if (stats.disk.percentage >= 95) {
        storageLocalBar.style.background = 'linear-gradient(90deg, #f97316, #ef4444)';
        storageLocalBar.style.boxShadow = '0 0 8px rgba(239, 68, 68, 0.5)';
        if (storageLocalWarning) {
          storageLocalWarning.textContent = '⚠️ Storage critical! Offload files to Cloud.';
          storageLocalWarning.style.color = '#ef4444';
        }
      } else {
        storageLocalBar.style.background = 'linear-gradient(90deg, #00f2fe, #39ff14)';
        storageLocalBar.style.boxShadow = '0 0 8px rgba(0, 242, 254, 0.4)';
        if (storageLocalWarning) {
          storageLocalWarning.textContent = '✓ Storage levels safe.';
          storageLocalWarning.style.color = '#39ff14';
        }
      }
    }
    
    document.getElementById('vps-os').textContent = stats.platform;
    
    // Uptime conversion
    const days = Math.floor(stats.uptime / (3600*24));
    const hrs = Math.floor((stats.uptime % (3600*24)) / 3600);
    document.getElementById('vps-uptime').textContent = `${days} days, ${hrs} hours`;
    
    // Update Charts
    updateCharts(stats.cpu, stats.ram.percentage);
    
  } catch (error) {
    console.error('Error fetching VPS stats:', error);
  } finally {
    setTimeout(() => { refreshIcon.style.animation = ''; }, 1000);
  }
}

function initDashboardMetrics() {
  const ctxCpu = document.getElementById('cpuChart').getContext('2d');
  const ctxRam = document.getElementById('ramChart').getContext('2d');
  
  chartLabels = Array.from({length: maxChartPoints}, (_, i) => '');
  cpuData = Array(maxChartPoints).fill(0);
  ramData = Array(maxChartPoints).fill(0);

  const activeCyan = getComputedStyle(document.body).getPropertyValue('--accent-color').trim() || '#0ea5e9';
  const activePurple = getComputedStyle(document.body).getPropertyValue('--accent-secondary').trim() || '#a855f7';

  const chartConfig = (label, color, dataArr) => ({
    type: 'line',
    data: {
      labels: chartLabels,
      datasets: [{
        label: label,
        data: dataArr,
        borderColor: color,
        borderWidth: 2,
        pointRadius: 0,
        fill: true,
        backgroundColor: color.replace('1)', '0.04)'),
        tension: 0.4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { display: false },
        y: {
          min: 0,
          max: 100,
          grid: { color: 'rgba(255, 255, 255, 0.02)' },
          ticks: { color: '#475569', font: { size: 9, family: 'Inter' } }
        }
      }
    }
  });

  if (cpuChart) cpuChart.destroy();
  if (ramChart) ramChart.destroy();

  cpuChart = new Chart(ctxCpu, chartConfig('CPU', activePurple, cpuData));
  ramChart = new Chart(ctxRam, chartConfig('RAM', activeCyan, ramData));

  fetchSystemStats();
  // Load panel data via REST if WebSocket isn't connected
  setTimeout(loadDashboardDataViaREST, 500);
}


// REST fallback: load dashboard panel data when WebSocket is not connected
// (e.g. unauthenticated visitors). WS init message normally provides this data.
async function loadDashboardDataViaREST() {
  if (socket && socket.readyState === WebSocket.OPEN && _wsConnectionAuthed) return; // WS active, skip
  try {
    const [serversRes, kanbanRes, shopRes, filesRes] = await Promise.allSettled([
      fetch('/api/servers'),
      fetch('/api/kanban'),
      fetch('/api/public/shop'),
      fetch('/api/public/files')
    ]);
    if (serversRes.status === 'fulfilled' && serversRes.value.ok) {
      gameServersState = await serversRes.value.json();
      if (typeof renderGameServers === 'function') renderGameServers(gameServersState);
    }
    if (kanbanRes.status === 'fulfilled' && kanbanRes.value.ok) {
      const kanbanData = await kanbanRes.value.json();
      if (Array.isArray(kanbanData)) { kanbanTasksState = kanbanData; if (typeof renderKanbanTasks === 'function') renderKanbanTasks(kanbanTasksState); }
    }
    if (shopRes.status === 'fulfilled' && shopRes.value.ok) {
      const shopData = await shopRes.value.json();
      storeSettingsState = Object.assign(storeSettingsState, shopData);
      if (typeof renderStoreSettings === 'function') renderStoreSettings();
      if (typeof renderCatalogPricing === 'function') renderCatalogPricing();
    }
    if (filesRes.status === 'fulfilled' && filesRes.value.ok) {
      const fileData = await filesRes.value.json();
      if (fileData.success && typeof renderFileList === 'function') renderFileList(fileData.files);
    }
  } catch (e) { console.warn('[REST fallback] Error loading dashboard data:', e); }
}

function updateCharts(cpuVal, ramVal) {
  cpuData.push(cpuVal);
  cpuData.shift();
  
  ramData.push(ramVal);
  ramData.shift();
  
  cpuChart.update('none');
  ramChart.update('none');
}

// System poll loops
setInterval(() => {
  if (currentUser && document.getElementById('tab-overview').classList.contains('active')) {
    fetchSystemStats();
  }
}, 3000);

// Server Control UI rendering
function renderGameServers(servers) {
  const container = document.getElementById('servers-list');
  container.innerHTML = '';
  
  Object.keys(servers).forEach(id => {
    const server = servers[id];
    
    let cardClass = 'server-card glass-panel ' + server.status;
    let iconName = 'play';
    let btnText = 'Start Server';
    let btnClass = 'btn-primary';
    
    if (server.status === 'running') {
      iconName = 'square';
      btnText = 'Stop Server';
      btnClass = 'btn-secondary';
    } else if (server.status === 'restarting') {
      iconName = 'rotate-cw';
      btnText = 'Restarting...';
      btnClass = 'btn-secondary';
    }
    
    let uptimeDisplay = 'Offline';
    if (server.status === 'running') {
      const min = Math.floor(server.uptime / 60);
      const sec = server.uptime % 60;
      uptimeDisplay = `${min}m ${sec}s`;
    }

    const card = document.createElement('div');
    card.className = cardClass;
    card.innerHTML = `
      <div class="s-header">
        <div class="s-info">
          <h4>${server.name}</h4>
          <p>Port: ${server.port}</p>
        </div>
        <span class="status-pill">${server.status}</span>
      </div>
      <div class="s-body">
        <div class="s-stat">
          <span>Active Players</span>
          <span>${server.players} / ${server.maxPlayers}</span>
        </div>
        <div class="s-stat">
          <span>Uptime Counter</span>
          <span>${uptimeDisplay}</span>
        </div>
      </div>
      <div class="s-footer">
        <button onclick="controlGameServer('${id}', '${server.status === 'running' ? 'stop' : 'start'}')" class="btn ${btnClass} btn-sm glow-btn">
          <i data-lucide="${iconName}"></i>
          <span>${btnText}</span>
        </button>
        <button onclick="controlGameServer('${id}', 'restart')" class="btn btn-secondary btn-sm" ${server.status === 'stopped' ? 'disabled' : ''}>
          <i data-lucide="refresh-cw"></i>
          <span>Restart</span>
        </button>
      </div>
    `;
    container.appendChild(card);
  });
  
  lucide.createIcons();
}

async function controlGameServer(serverId, action) {
  try {
    const response = await fetch('/api/servers/control', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serverId, action })
    });
    
    const result = await response.json();
    if (result.success) {
      gameServersState[serverId] = result.server;
      renderGameServers(gameServersState);
    }
  } catch (error) {
    console.error('Server control action error:', error);
  }
}

// ==========================================================================
// 4b. INVENTORY — shared community file upload/download
// ==========================================================================

let libraryFilter = 'all';
const LIBRARY_CATS = [['all', '📦 All'], ['model', '🧊 3D'], ['image', '🖼 Images'], ['audio', '🔊 Audio'],
  ['video', '🎬 Video'], ['archive', '🗜 Archives'], ['document', '📄 Docs'], ['other', '❔ Other']];

async function loadLibrary() {
  const grid = document.getElementById('library-grid');
  const tabsEl = document.getElementById('library-tabs');
  if (!grid || !tabsEl) return;
  grid.innerHTML = '<div class="library-empty">loading…</div>';
  try {
    const res = await fetch('/api/public/library/media');
    const data = await res.json();
    renderLibraryTabs(tabsEl, data.counts || {});
    renderLibraryGrid(grid, (data.items || []).filter(it => libraryFilter === 'all' || it.kind === libraryFilter));
  } catch (e) {
    grid.innerHTML = '<div class="library-empty">library unreachable</div>';
  }
}

function renderLibraryTabs(tabsEl, counts) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  tabsEl.innerHTML = '';
  LIBRARY_CATS.forEach(([key, label]) => {
    const n = key === 'all' ? total : (counts[key] || 0);
    const btn = document.createElement('div');
    btn.className = 'library-tab' + (libraryFilter === key ? ' active' : '');
    btn.textContent = label + (n ? ' ' + n : '');
    btn.onclick = () => { libraryFilter = key; loadLibrary(); };
    tabsEl.appendChild(btn);
  });
}

function formatBytes(n) { return n > 1e6 ? (n / 1048576).toFixed(1) + 'MB' : Math.round(n / 1024) + 'KB'; }

function renderLibraryGrid(grid, items) {
  if (!items.length) { grid.innerHTML = '<div class="library-empty">no files yet — drop something below ⬇</div>'; return; }
  grid.innerHTML = '';
  const ICON = { model: '🧊', image: '🖼', audio: '🔊', video: '🎬', archive: '🗜', document: '📄', other: '❔' };
  items.forEach(it => {
    const card = document.createElement('div');
    card.className = 'library-card';
    card.title = it.name;
    const thumb = document.createElement('div');
    thumb.className = 'library-thumb';
    if (it.kind === 'image') { const img = document.createElement('img'); img.src = it.url; img.loading = 'lazy'; thumb.appendChild(img); }
    else thumb.textContent = ICON[it.kind] || '❔';
    const name = document.createElement('div');
    name.className = 'library-name';
    name.textContent = it.name.replace(/^\d+-/, '');
    const meta = document.createElement('div');
    meta.className = 'library-meta';
    meta.textContent = it.kind + ' · ' + formatBytes(it.size);
    const dl = document.createElement('a');
    dl.className = 'btn btn-sm btn-cyber';
    dl.href = it.url;
    dl.setAttribute('download', '');
    dl.textContent = '⬇ Download';
    card.appendChild(thumb); card.appendChild(name); card.appendChild(meta); card.appendChild(dl);
    grid.appendChild(card);
  });
}

function uploadLibraryFiles(fileList) {
  const files = [...(fileList || [])];
  if (!files.length) return;
  let done = 0;
  files.forEach(f => {
    const reader = new FileReader();
    reader.onload = () => {
      const b64 = String(reader.result).split(',')[1] || '';
      fetch('/api/public/library/upload', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: f.name, mime: f.type || '', dataBase64: b64 }),
      }).then(r => r.json()).then(j => {
        done++;
        if (!j || !j.success) console.warn('[library] upload failed:', f.name, j && j.error);
        if (done === files.length) loadLibrary();
      }).catch(() => { done++; if (done === files.length) loadLibrary(); });
    };
    reader.readAsDataURL(f);
  });
}

function libraryDropHandlers() {
  const drop = document.getElementById('library-drop');
  const input = document.getElementById('library-file-input');
  if (!drop || !input || drop.dataset.wired) return;
  drop.dataset.wired = '1';
  drop.onclick = () => input.click();
  input.onchange = () => { uploadLibraryFiles(input.files); input.value = ''; };
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('hot'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('hot'); }));
  drop.addEventListener('drop', e => { if (e.dataTransfer.files && e.dataTransfer.files.length) uploadLibraryFiles(e.dataTransfer.files); });
}

document.addEventListener('DOMContentLoaded', libraryDropHandlers);

// ==========================================================================
// 5. FILE MANAGER & CODE EDITOR ACTIONS
// ==========================================================================

async function loadFileList(dirPath) {
  if (dirPath !== undefined) {
    currentFileDir = dirPath;
  }
  const container = document.getElementById('file-tree-container');
  container.innerHTML = '<li class="loading-text">Listing VPS workspace...</li>';
  
  try {
    const queryParam = currentFileDir ? `?path=${encodeURIComponent(currentFileDir)}` : '';
    const response = await fetch(`/api/files${queryParam}`);
    const result = await response.json();
    
    if (result.success) {
      container.innerHTML = '';
      
      // Show breadcrumb / back button if inside a subdirectory
      if (currentFileDir) {
        const backLi = document.createElement('li');
        backLi.className = 'directory back-dir';
        backLi.innerHTML = `<i data-lucide="arrow-left"></i><span>.. (back)</span>`;
        backLi.style.cursor = 'pointer';
        backLi.onclick = () => {
          const parentDir = currentFileDir.includes('/') ? currentFileDir.substring(0, currentFileDir.lastIndexOf('/')) : '';
          loadFileList(parentDir);
        };
        container.appendChild(backLi);
      }
      
      const sortedFiles = result.files.sort((a, b) => {
        if (a.isDir && !b.isDir) return -1;
        if (!a.isDir && b.isDir) return 1;
        return a.name.localeCompare(b.name);
      });
      
      if (sortedFiles.length === 0 && !currentFileDir) {
        container.innerHTML = '<li class="loading-text">Workspace is empty</li>';
        return;
      }

      sortedFiles.forEach(file => {
        const li = document.createElement('li');
        li.className = file.isDir ? 'directory' : 'file';
        
        let icon = file.isDir ? 'folder' : 'file-text';
        if (file.name.endsWith('.lua')) icon = 'file-code';
        if (file.name.endsWith('.json')) icon = 'file-json';
        if (file.name.endsWith('.properties') || file.name.endsWith('.cfg')) icon = 'settings';
        if (file.name.endsWith('.js')) icon = 'file-code';
        if (file.name.endsWith('.html') || file.name.endsWith('.css')) icon = 'file-code';
        if (file.name.endsWith('.md') || file.name.endsWith('.txt')) icon = 'file-text';
        
        li.innerHTML = `
          <i data-lucide="${icon}"></i>
          <span>${file.name}</span>
        `;
        
        if (file.isDir) {
          li.style.cursor = 'pointer';
          li.onclick = () => loadFileList(file.relativePath);
        } else {
          li.onclick = () => selectFile(file.relativePath);
          if (activeFilePath === file.relativePath) {
            li.classList.add('active-file');
          }
        }
        container.appendChild(li);
      });
      
      lucide.createIcons();
    }
  } catch (error) {
    console.error('Error loading files:', error);
    container.innerHTML = '<li class="loading-text text-red">Failed to read workspace tree.</li>';
  }
}

const textEditor = document.getElementById('code-editor-textarea');
const lineNumbersDiv = document.getElementById('editor-line-numbers');

// app.js loads in <head> (before the body is parsed), so these elements may
// not exist yet at top-level execution. Guard to avoid throwing here — an
// uncaught throw aborts the rest of app.js, leaving builderScene/builderCamera
// permanently in the Temporal Dead Zone and flooding every module with errors.
if (textEditor) {
  textEditor.addEventListener('input', updateLineNumbers);
  textEditor.addEventListener('scroll', () => {
    if (lineNumbersDiv) lineNumbersDiv.scrollTop = textEditor.scrollTop;
  });
}

function updateLineNumbers() {
  const text = textEditor.value;
  const lines = text.split('\n');
  const count = lines.length;
  
  let lineNumbersHtml = '';
  for (let i = 1; i <= count; i++) {
    lineNumbersHtml += `<span>${i}</span>`;
  }
  lineNumbersDiv.innerHTML = lineNumbersHtml;
}

async function selectFile(filePath) {
  const listItems = document.querySelectorAll('#file-tree-container li');
  listItems.forEach(li => {
    li.classList.remove('active-file');
    if (li.querySelector('span').textContent === filePath.split('/').pop()) {
      li.classList.add('active-file');
    }
  });

  activeFilePath = filePath;
  const activeFilenameEl = document.getElementById('active-filename');
  const saveBtn = document.getElementById('save-file-btn');
  const deleteBtn = document.getElementById('delete-file-btn');
  const saveStatus = document.getElementById('file-save-status');
  
  activeFilenameEl.textContent = 'Reading VPS file...';
  textEditor.value = 'Fetching data payload...';
  textEditor.disabled = true;
  saveBtn.disabled = true;
  if (deleteBtn) deleteBtn.disabled = true;
  saveStatus.textContent = '';

  try {
    const response = await fetch(`/api/files/content?path=${encodeURIComponent(filePath)}`);
    const result = await response.json();
    
    if (result.success) {
      activeFilenameEl.textContent = filePath;
      textEditor.value = result.content;
      textEditor.disabled = false;
      saveBtn.disabled = false;
      if (deleteBtn) deleteBtn.disabled = false;
      
      const fileSizeKb = (new Blob([result.content]).size / 1024).toFixed(2);
      document.getElementById('editor-file-size').textContent = `Size: ${fileSizeKb} KB`;
      updateLineNumbers();
    } else {
      activeFilenameEl.textContent = 'Failed to load file';
      textEditor.value = result.error;
    }
  } catch (error) {
    console.error('Error fetching file content:', error);
    activeFilenameEl.textContent = 'Failed to load file';
    textEditor.value = 'Error reading connection stream.';
  }
}

async function saveActiveFile() {
  if (!activeFilePath) return;
  
  const saveBtn = document.getElementById('save-file-btn');
  const saveStatus = document.getElementById('file-save-status');
  
  saveBtn.disabled = true;
  saveStatus.style.color = 'var(--text-muted)';
  saveStatus.textContent = 'Writing packet...';

  try {
    const response = await fetch('/api/files/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: activeFilePath,
        content: textEditor.value
      })
    });
    
    const result = await response.json();
    if (result.success) {
      saveStatus.style.color = 'var(--color-success)';
      saveStatus.textContent = 'PAYLOAD WRITTEN!';
      
      const fileSizeKb = (new Blob([textEditor.value]).size / 1024).toFixed(2);
      document.getElementById('editor-file-size').textContent = `Size: ${fileSizeKb} KB`;
      
      setTimeout(() => { saveStatus.textContent = ''; }, 3000);
    } else {
      saveStatus.style.color = 'var(--color-danger)';
      saveStatus.textContent = 'Write Rejected.';
    }
  } catch (error) {
    console.error('Error saving file:', error);
    saveStatus.style.color = 'var(--color-danger)';
    saveStatus.textContent = 'Connection Error.';
  } finally {
    saveBtn.disabled = false;
  }
}

// File Manager: Reset and lock code editor layout
function clearEditor() {
  activeFilePath = null;
  document.getElementById('active-filename').textContent = 'Open a file from the list to start editing';
  const textEditor = document.getElementById('code-editor-textarea');
  textEditor.value = '';
  textEditor.disabled = true;
  document.getElementById('save-file-btn').disabled = true;
  const deleteBtn = document.getElementById('delete-file-btn');
  if (deleteBtn) deleteBtn.disabled = true;
  document.getElementById('editor-file-size').textContent = 'Size: 0.00 KB';
  document.getElementById('editor-line-numbers').innerHTML = '<span>1</span>';
}

// File Manager: Toggle the upload dropdown menu
function toggleUploadMenu() {
  const menu = document.getElementById('upload-dropdown-menu');
  menu.classList.toggle('hidden');
  
  // Close on outside click
  if (!menu.classList.contains('hidden')) {
    setTimeout(() => {
      document.addEventListener('click', function closeMenu(e) {
        if (!e.target.closest('.upload-dropdown')) {
          menu.classList.add('hidden');
          document.removeEventListener('click', closeMenu);
        }
      });
    }, 10);
  }
}

// File Manager: Trigger the hidden multi-file input dialog
function triggerFileUpload() {
  document.getElementById('upload-dropdown-menu').classList.add('hidden');
  document.getElementById('file-uploader').click();
}

// File Manager: Trigger the hidden folder input dialog
function triggerFolderUpload() {
  document.getElementById('upload-dropdown-menu').classList.add('hidden');
  document.getElementById('folder-uploader').click();
}

// Helper: determine if a file should be treated as binary
function isFileBinary(file) {
  const textExtensions = ['.txt', '.md', '.lua', '.json', '.properties', '.cfg', '.js', '.html', '.css', '.xml', '.yaml', '.yml', '.sh', '.bat', '.py', '.rb', '.java', '.c', '.cpp', '.h', '.sql', '.csv', '.log', '.ini', '.toml', '.env'];
  const name = file.name.toLowerCase();
  if (file.type && file.type.startsWith('text/')) return false;
  for (const ext of textExtensions) {
    if (name.endsWith(ext)) return false;
  }
  return true;
}

// Helper: read a single file and return its content + metadata
function readFileContent(file) {
  return new Promise((resolve, reject) => {
    const binary = isFileBinary(file);
    const reader = new FileReader();
    
    reader.onload = (e) => {
      let content = e.target.result;
      if (binary) {
        content = btoa(
          new Uint8Array(content)
            .reduce((data, byte) => data + String.fromCharCode(byte), '')
        );
      }
      resolve({ content, isBinary: binary });
    };
    reader.onerror = reject;
    
    if (binary) {
      reader.readAsArrayBuffer(file);
    } else {
      reader.readAsText(file);
    }
  });
}

// File Manager: Handle multiple files / folder selection and upload sequentially
async function uploadSelectedFiles(event) {
  const files = Array.from(event.target.files);
  if (!files.length) return;

  const saveStatus = document.getElementById('file-save-status');
  const total = files.length;
  let uploaded = 0;
  let failed = 0;

  if (saveStatus) {
    saveStatus.style.color = 'var(--text-muted)';
    saveStatus.textContent = `Uploading 0/${total}...`;
  }

  for (const file of files) {
    // Determine the relative path: use webkitRelativePath for folders, else just filename
    let relativePath = file.webkitRelativePath || file.name;
    
    // Prepend current directory if we're browsing inside a subdirectory
    if (currentFileDir) {
      relativePath = currentFileDir + '/' + relativePath;
    }

    try {
      const { content, isBinary } = await readFileContent(file);
      
      const response = await fetch('/api/files/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: relativePath,
          content: content,
          isBinary: isBinary
        })
      });

      const result = await response.json();
      if (result.success) {
        uploaded++;
      } else {
        failed++;
        console.error(`Upload failed for ${relativePath}:`, result.error);
      }
    } catch (error) {
      failed++;
      console.error(`Upload error for ${relativePath}:`, error);
    }

    if (saveStatus) {
      saveStatus.style.color = 'var(--text-muted)';
      saveStatus.textContent = `Uploading ${uploaded + failed}/${total}...`;
    }
  }

  // Final status
  if (saveStatus) {
    if (failed === 0) {
      saveStatus.style.color = 'var(--color-success)';
      saveStatus.textContent = `✓ ${uploaded} file${uploaded > 1 ? 's' : ''} uploaded!`;
    } else {
      saveStatus.style.color = 'var(--color-warning)';
      saveStatus.textContent = `${uploaded} uploaded, ${failed} failed`;
    }
    setTimeout(() => { saveStatus.textContent = ''; }, 4000);
  }

  // Refresh file tree
  loadFileList(currentFileDir);
  
  // Reset inputs
  event.target.value = '';
}

// File Manager: Request verification and execute deletion
async function deleteActiveFile() {
  if (!activeFilePath) return;
  
  const confirmDelete = confirm(`Are you sure you want to delete "${activeFilePath}" from your VPS workspace?`);
  if (!confirmDelete) return;

  const saveStatus = document.getElementById('file-save-status');
  if (saveStatus) {
    saveStatus.style.color = 'var(--text-muted)';
    saveStatus.textContent = 'Deleting...';
  }

  try {
    const response = await fetch('/api/files/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: activeFilePath })
    });
    
    const result = await response.json();
    if (result.success) {
      if (saveStatus) {
        saveStatus.style.color = 'var(--color-success)';
        saveStatus.textContent = 'DELETED SUCCESSFULLY!';
        setTimeout(() => { saveStatus.textContent = ''; }, 3000);
      }
      clearEditor();
      loadFileList();
    } else {
      if (saveStatus) {
        saveStatus.style.color = 'var(--color-danger)';
        saveStatus.textContent = 'Delete Failed.';
      }
    }
  } catch (error) {
    console.error('Delete action failed:', error);
    if (saveStatus) {
      saveStatus.style.color = 'var(--color-danger)';
      saveStatus.textContent = 'Delete Error.';
    }
  }
}

// ==========================================================================
// 6. SSH TERMINAL SIMULATOR
// ==========================================================================

let activeTerminalDirName = '~/game-workspace';

async function executeTerminalCommand(event) {
  event.preventDefault();
  const inputEl = document.getElementById('terminal-input');
  const cmd = inputEl.value;
  inputEl.value = '';
  
  if (!cmd.trim()) return;

  const bodyOutput = document.getElementById('terminal-body-output');
  
  const promptUser = `${currentUser ? currentUser.username : 'admin'}@vps:${activeTerminalDirName}$`;
  const echoLine = document.createElement('div');
  echoLine.className = 'term-line command-echo';
  echoLine.textContent = `${promptUser} ${cmd}`;
  bodyOutput.appendChild(echoLine);
  
  try {
    const response = await fetch('/api/terminal/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: cmd })
    });
    
    const result = await response.json();
    
    if (result.currentDirName) {
      activeTerminalDirName = result.currentDirName;
    }
    
    if (result.output === 'CLEAR_SCREEN') {
      bodyOutput.innerHTML = '';
      return;
    }

    if (result.output) {
      const outputLine = document.createElement('div');
      outputLine.className = 'term-line output';
      outputLine.textContent = result.output;
      bodyOutput.appendChild(outputLine);
    }
    
  } catch (error) {
    console.error('Terminal error:', error);
    const errorLine = document.createElement('div');
    errorLine.className = 'term-line error';
    errorLine.textContent = 'Terminal Error: Connection rejected by shell executor.';
    bodyOutput.appendChild(errorLine);
  }
  
  bodyOutput.scrollTop = bodyOutput.scrollHeight;
}

function sendTerminalShortcut(cmd) {
  const inputEl = document.getElementById('terminal-input');
  inputEl.value = cmd;
  document.getElementById('terminal-form').dispatchEvent(new Event('submit'));
}

// ==========================================================================
// 7. KANBAN WORKBOARD
// ==========================================================================

let draggedTaskId = null;

function allowDrop(ev) {
  ev.preventDefault();
}

function drag(ev, taskId) {
  draggedTaskId = taskId;
  ev.dataTransfer.setData("text", taskId);
}

function handleDrop(ev, targetStatus) {
  ev.preventDefault();
  const id = ev.dataTransfer.getData("text") || draggedTaskId;
  if (!id) return;
  
  let changed = false;
  kanbanTasksState = kanbanTasksState.map(task => {
    if (task.id === id && task.status !== targetStatus) {
      task.status = targetStatus;
      changed = true;
    }
    return task;
  });
  
  if (changed) {
    syncTasksToWSServer();
  }
  draggedTaskId = null;
}

function moveTaskManual(taskId, newStatus) {
  kanbanTasksState = kanbanTasksState.map(task => {
    if (task.id === taskId) {
      task.status = newStatus;
    }
    return task;
  });
  syncTasksToWSServer();
}

function deleteTask(taskId) {
  kanbanTasksState = kanbanTasksState.filter(task => task.id !== taskId);
  syncTasksToWSServer();
}

// ──────────────────────────────────────────────────────────────────────────
// Task detail popup — view + edit a single kanban task
// ──────────────────────────────────────────────────────────────────────────
function openTaskDetailModal(taskId) {
  closeTaskDetailModal();
  const task = kanbanTasksState.find(t => t.id === taskId);
  if (!task) return;

  const ASSIGNEES = [
    { id: 'admin',    label: 'Admin',    avatar: 'crown',   color: '#ff4b4b' },
    { id: 'dev1',     label: 'Dev 1',    avatar: 'laptop',  color: '#00f2fe' },
    { id: 'dev2',     label: 'Dev 2',    avatar: 'globe',   color: '#a18cd1' },
    { id: 'designer', label: 'Designer', avatar: 'palette', color: '#39ff14' }
  ];
  const STATUSES = [
    { id: 'todo',        label: 'To Do' },
    { id: 'in-progress', label: 'In Progress' },
    { id: 'done',        label: 'Done' }
  ];

  const overlay = document.createElement('div');
  overlay.id = 'task-detail-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:center;justify-content:center;font-family:Inter,sans-serif;';

  const assigneeOptions = ASSIGNEES.map(a =>
    `<option value="${a.id}"${a.id === task.assignee ? ' selected' : ''}>${a.label} (${a.id})</option>`
  ).join('');
  const statusOptions = STATUSES.map(s =>
    `<option value="${s.id}"${s.id === task.status ? ' selected' : ''}>${s.label}</option>`
  ).join('');

  overlay.innerHTML =
    '<div style="background:#121214;border:1px solid #38383d;border-radius:12px;padding:24px;width:520px;max-width:92vw;max-height:84vh;overflow:auto;color:#e5e5e7;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">' +
        '<div style="font-size:0.72rem;color:#707074;letter-spacing:0.08em;text-transform:uppercase;">Task · ' + task.id + '</div>' +
        '<button id="td-close" style="background:transparent;border:none;color:#b0b0b3;font-size:1.5rem;cursor:pointer;line-height:1;">&times;</button>' +
      '</div>' +
      '<label style="font-size:0.78rem;color:#b0b0b3;display:block;margin-bottom:6px;">Title</label>' +
      '<input id="td-title" type="text" style="width:100%;padding:8px 10px;background:#1a1a1d;border:1px solid #38383d;color:#e5e5e7;border-radius:4px;box-sizing:border-box;font-size:0.95rem;margin-bottom:12px;">' +
      '<label style="font-size:0.78rem;color:#b0b0b3;display:block;margin-bottom:6px;">Description</label>' +
      '<textarea id="td-desc" rows="5" style="width:100%;padding:8px 10px;background:#1a1a1d;border:1px solid #38383d;color:#e5e5e7;border-radius:4px;box-sizing:border-box;font-size:0.88rem;margin-bottom:12px;resize:vertical;font-family:Inter,sans-serif;"></textarea>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:18px;">' +
        '<div>' +
          '<label style="font-size:0.78rem;color:#b0b0b3;display:block;margin-bottom:6px;">Status</label>' +
          '<select id="td-status" style="width:100%;padding:8px 10px;background:#1a1a1d;border:1px solid #38383d;color:#e5e5e7;border-radius:4px;font-size:0.88rem;">' + statusOptions + '</select>' +
        '</div>' +
        '<div>' +
          '<label style="font-size:0.78rem;color:#b0b0b3;display:block;margin-bottom:6px;">PIC / Assignee</label>' +
          '<select id="td-assignee" style="width:100%;padding:8px 10px;background:#1a1a1d;border:1px solid #38383d;color:#e5e5e7;border-radius:4px;font-size:0.88rem;">' + assigneeOptions + '</select>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;gap:8px;justify-content:space-between;">' +
        '<button id="td-delete" style="background:#b06868;color:#fff;border:none;border-radius:4px;padding:8px 14px;cursor:pointer;font-size:0.82rem;">Delete</button>' +
        '<div style="display:flex;gap:8px;">' +
          '<button id="td-cancel" style="background:#2a2a2d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;padding:8px 14px;cursor:pointer;font-size:0.82rem;">Cancel</button>' +
          '<button id="td-save" style="background:#6b9a7e;color:#fff;border:none;border-radius:4px;padding:8px 18px;cursor:pointer;font-size:0.82rem;font-weight:600;">Save</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  document.body.appendChild(overlay);

  overlay.querySelector('#td-title').value = task.title || '';
  overlay.querySelector('#td-desc').value = task.desc || '';

  overlay.querySelector('#td-close').onclick = closeTaskDetailModal;
  overlay.querySelector('#td-cancel').onclick = closeTaskDetailModal;
  overlay.onclick = (e) => { if (e.target === overlay) closeTaskDetailModal(); };

  overlay.querySelector('#td-save').onclick = () => {
    const newTitle = overlay.querySelector('#td-title').value.trim();
    const newDesc = overlay.querySelector('#td-desc').value.trim();
    const newStatus = overlay.querySelector('#td-status').value;
    const newAssignee = overlay.querySelector('#td-assignee').value;
    if (!newTitle) { alert('Title required'); return; }
    kanbanTasksState = kanbanTasksState.map(t => {
      if (t.id !== taskId) return t;
      return { ...t, title: newTitle, desc: newDesc, status: newStatus, assignee: newAssignee };
    });
    syncTasksToWSServer();
    closeTaskDetailModal();
  };

  overlay.querySelector('#td-delete').onclick = () => {
    if (!confirm('Delete task "' + task.title + '"?')) return;
    deleteTask(taskId);
    closeTaskDetailModal();
  };

  setTimeout(() => overlay.querySelector('#td-title')?.focus(), 50);
}

function closeTaskDetailModal() {
  document.getElementById('task-detail-overlay')?.remove();
}

function syncTasksToWSServer() {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({
      type: 'update-tasks',
      tasks: kanbanTasksState
    }));
  } else {
    renderKanbanTasks(kanbanTasksState);
  }
}

function renderKanbanTasks(tasks) {
  const lanes = {
    'todo': document.getElementById('lane-todo'),
    'in-progress': document.getElementById('lane-in-progress'),
    'done': document.getElementById('lane-done')
  };
  
  const counts = {
    'todo': document.getElementById('count-todo'),
    'in-progress': document.getElementById('count-in-progress'),
    'done': document.getElementById('count-done')
  };

  Object.keys(lanes).forEach(k => {
    lanes[k].innerHTML = '';
    counts[k].textContent = '0';
  });

  const membersAvatar = {
    admin: { avatar: '👑', color: '#ff4b4b', label: 'Admin' },
    dev1: { avatar: '💻', color: '#00f2fe', label: 'Dev 1' },
    dev2: { avatar: '🌐', color: '#a18cd1', label: 'Dev 2' },
    designer: { avatar: '🎨', color: '#39ff14', label: 'Designer' }
  };

  // Build PIC display name from Firebase user info if available
  function getAssigneeDisplay(assigneeId) {
    const isFirebase = localStorage.getItem('vps_token') && localStorage.getItem('vps_token').startsWith('firebase-token-');
    const storedUser = localStorage.getItem('vps_user');
    let email = '';
    if (isFirebase && storedUser) {
      try {
        const userObj = JSON.parse(storedUser);
        email = userObj.email || '';
      } catch(e) {}
    }
    const domain = email ? email.split('@')[1] : 'worldtreeos.com';
    const details = membersAvatar[assigneeId] || { avatar: '👤', color: '#fff', label: assigneeId };
    return { ...details, displayName: `${details.label} (${assigneeId}@${domain})` };
  }

  let counters = { 'todo': 0, 'in-progress': 0, 'done': 0 };

  tasks.forEach(task => {
    counters[task.status]++;
    
    const card = document.createElement('div');
    card.className = 'task-card';
    card.draggable = true;
    card.dataset.taskId = task.id;
    card.style.cursor = 'pointer';
    card.ondragstart = (e) => drag(e, task.id);
    card.onclick = (e) => {
      if (e.target.closest('.btn-task-action')) return;
      openTaskDetailModal(task.id);
    };
    
    let actionButtons = '';
    if (task.status === 'todo') {
      actionButtons += `<button onclick="moveTaskManual('${task.id}', 'in-progress')" class="btn-task-action" title="Start working"><i data-lucide="arrow-right"></i></button>`;
    } else if (task.status === 'in-progress') {
      actionButtons += `<button onclick="moveTaskManual('${task.id}', 'todo')" class="btn-task-action" title="Move back to Todo"><i data-lucide="arrow-left"></i></button>`;
      actionButtons += `<button onclick="moveTaskManual('${task.id}', 'done')" class="btn-task-action" title="Complete task"><i data-lucide="check"></i></button>`;
    } else if (task.status === 'done') {
      actionButtons += `<button onclick="moveTaskManual('${task.id}', 'in-progress')" class="btn-task-action" title="Restore task"><i data-lucide="rotate-ccw"></i></button>`;
    }
    
    const assignDetails = getAssigneeDisplay(task.assignee);

    card.innerHTML = `
      <h5>${task.title}</h5>
      <p>${task.desc}</p>
      <div class="task-footer">
        <div class="task-assignee">
          <div class="avatar-mini" style="border: 1px solid ${assignDetails.color}">${assignDetails.avatar}</div>
          <span>PIC: ${assignDetails.displayName}</span>
        </div>
        <div class="task-actions">
          ${actionButtons}
          <button onclick="deleteTask('${task.id}')" class="btn-task-action delete" title="Delete"><i data-lucide="trash-2"></i></button>
        </div>
      </div>
    `;
    
    lanes[task.status].appendChild(card);
  });

  Object.keys(counts).forEach(k => {
    counts[k].textContent = counters[k];
  });

  lucide.createIcons();
}

function showAddTaskModal() {
  document.getElementById('task-modal').classList.remove('hidden');
}

function closeAddTaskModal() {
  document.getElementById('task-modal').classList.add('hidden');
  document.getElementById('task-form').reset();
}

// Theme Selection Controller
function selectTheme(themeName, save = true) {
  // Remove old theme classes while keeping utility classes
  const bodyClasses = Array.from(document.body.classList);
  bodyClasses.forEach(cls => {
    if (cls.startsWith('theme-')) document.body.classList.remove(cls);
  });
  
  if (themeName === 'ghost') {
    document.body.classList.remove('cyber-grid');
  } else {
    document.body.classList.add('cyber-grid');
  }
  document.body.classList.add(`theme-${themeName}`);
  
  const themeCards = document.querySelectorAll('.theme-card');
  themeCards.forEach(card => {
    card.classList.remove('active');
    if (card.id === `theme-${themeName}`) {
      card.classList.add('active');
    }
  });
  
  if (save) {
    localStorage.setItem('vps_theme', themeName);
  }

  // Redraw charts with new theme accent colors after CSS vars settle
  setTimeout(() => {
    if (cpuChart && ramChart) {
      const style = getComputedStyle(document.body);
      const accentColor     = style.getPropertyValue('--accent-color').trim();
      const accentSecondary = style.getPropertyValue('--accent-secondary').trim();

      cpuChart.data.datasets[0].borderColor = accentSecondary;
      cpuChart.data.datasets[0].backgroundColor = hexToRgba(accentSecondary, 0.06);
      ramChart.data.datasets[0].borderColor = accentColor;
      ramChart.data.datasets[0].backgroundColor = hexToRgba(accentColor, 0.06);

      cpuChart.update('none');
      ramChart.update('none');
    }
  }, 50);
}

// Helper: convert CSS hex color to rgba string
function hexToRgba(hex, alpha) {
  const match = hex.replace('#', '').match(/.{1,2}/g);
  if (!match || match.length < 3) return `rgba(99,102,241,${alpha})`;
  const [r, g, b] = match.map(v => parseInt(v, 16));
  return `rgba(${r},${g},${b},${alpha})`;
}

function handleAddTask(event) {
  event.preventDefault();
  
  const title = document.getElementById('task-title').value;
  const desc = document.getElementById('task-desc').value;
  const assignee = document.getElementById('task-assignee').value;
  const status = document.getElementById('task-lane').value;
  
  const newTask = {
    id: `task-${Date.now()}`,
    title,
    desc,
    assignee,
    status
  };
  
  kanbanTasksState.push(newTask);
  syncTasksToWSServer();
  closeAddTaskModal();
}

// ==========================================================================
// 8. REAL-TIME TEAM CHAT WINDOW & DRAWER
// ==========================================================================

let unreadMessagesCount = 0;

function toggleChatDrawer() {
  const drawer = document.getElementById('chat-drawer');
  drawer.classList.toggle('open');
  
  if (drawer.classList.contains('open')) {
    unreadMessagesCount = 0;
    updateChatBadge();
    
    setTimeout(() => {
      const chatList = document.getElementById('chat-messages-list');
      chatList.scrollTop = chatList.scrollHeight;
    }, 100);
  }
}

function updateChatBadge() {
  const badge = document.getElementById('chat-toggle-badge').querySelector('.chat-count');
  if (unreadMessagesCount > 0) {
    badge.textContent = unreadMessagesCount;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}

function sendChatMessage(event) {
  event.preventDefault();
  const inputEl = document.getElementById('chat-input');
  const text = inputEl.value;
  inputEl.value = '';
  
  if (!text.trim() || !currentUser) return;
  
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({
      type: 'chat-message',
      sender: currentUser.username,
      text: text
    }));
  }
}

function renderChatMessages(messages) {
  const container = document.getElementById('chat-messages-list');
  container.innerHTML = '';
  
  if (messages.length === 0) {
    container.innerHTML = '<div class="chat-loading">No message logs.</div>';
    return;
  }
  
  messages.forEach(msg => appendChatMessage(msg, false));
}

function appendChatMessage(msg, scroll = true) {
  const container = document.getElementById('chat-messages-list');
  
  const loader = container.querySelector('.chat-loading');
  if (loader) loader.remove();

  const isOwn = currentUser && msg.sender === currentUser.username;
  
  const membersAvatar = {
    admin: { name: 'System Administrator & Lead Dev', avatar: '👑', color: '#ff4b4b' },
    dev1: { name: 'Gameplay Programmer', avatar: '💻', color: '#00f2fe' },
    dev2: { name: 'Database & Core Backend Engineer', avatar: '🌐', color: '#a18cd1' },
    designer: { name: 'Asset Modder & Level Artist', avatar: '🎨', color: '#39ff14' }
  };
  
  const profile = membersAvatar[msg.sender] || { name: msg.sender, avatar: '👤', color: '#fff' };
  
  const bubble = document.createElement('div');
  bubble.className = `message-bubble ${isOwn ? 'own' : ''}`;
  
  const time = new Date(msg.timestamp);
  const formattedTime = time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  bubble.innerHTML = `
    <div class="msg-avatar" style="border: 1px solid ${profile.color}">${profile.avatar}</div>
    <div class="msg-content">
      <span class="msg-sender" style="color: ${profile.color}">${profile.name}</span>
      <div class="msg-text-wrapper">${msg.text}</div>
      <span class="msg-time">${formattedTime}</span>
    </div>
  `;
  
  container.appendChild(bubble);
  
  const drawer = document.getElementById('chat-drawer');
  if (scroll) {
    if (!drawer.classList.contains('open') && !isOwn) {
      unreadMessagesCount++;
    }
    container.scrollTop = container.scrollHeight;
  }
}

// Global Cursor Spotlight Coordinate Calculator
document.addEventListener('mousemove', (e) => {
  const hoverables = document.querySelectorAll('.glass-panel, .metric-card, .server-card, .task-card');
  hoverables.forEach(el => {
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    el.style.setProperty('--mouse-x', `${x}px`);
    el.style.setProperty('--mouse-y', `${y}px`);
  });
});

// Check session on load
window.addEventListener('DOMContentLoaded', async () => {
  // Purge incompatible legacy tokens (pre-Supabase Firebase + legacy fake
  // `token-…`). They can never pass the hard-auth gate, so leaving them would
  // route into the dashboard and immediately 401-bounce back to login.
  const _t = localStorage.getItem('vps_token');
  if (_t && (_t.startsWith('firebase-token-') || _t.startsWith('token-'))) {
    localStorage.removeItem('vps_token');
    localStorage.removeItem('vps_user');
  }
  // Refresh the stored access_token from Supabase's auto-refreshing session, so a
  // reload after the ~1h token lifetime doesn't carry an expired token into the
  // first /api/* call. No valid session → clear and stay on the login screen.
  if (useSupabase && supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      if (data && data.session && data.session.access_token) {
        localStorage.setItem('vps_token', data.session.access_token);
        // OAuth return (Google etc.): SDK set the token but vps_user isn't built
        // yet. Construct it from the session user so checkSession() routes in.
        if (!localStorage.getItem('vps_user') && data.session.user) {
          const userObj = buildUserFromSupabase(data.session.user);
          localStorage.setItem('vps_user', JSON.stringify(userObj));
          currentUser = userObj;
          try { history.replaceState({}, document.title, window.location.pathname); } catch (e) {}
          // OAuth return paints the landing page before this async getSession
          // resolves; route into the dashboard explicitly (a manual refresh did
          // this only because localStorage was already populated by then).
          updateUserProfileUI();
          if (typeof router !== 'undefined' && router.navigate) router.navigate('dashboard');
        }
      } else {
        localStorage.removeItem('vps_token');
        localStorage.removeItem('vps_user');
      }
    } catch (e) { console.warn('getSession on load failed:', e); }
  }
  if (checkSession()) {
    initWebSocket();
  }
});

// ==========================================================================
// 9. THREE.JS 3D SCENE ANIMATOR & GAME ENGINE IMPLEMENTATION
// ==========================================================================

var builderScene = null;
var builderCamera = null;
var builderRenderer = null;
var builderControls = null;
var builderObjects = [];
var builderSelected = null;
let builderPlayMode = false;
let builderAnimationId = null;
let builderKeys = {};
let timelineFrame = 0;
let timelinePlaying = false;
let timelineInterval = null;
let timelineKeyframes = {}; // { objectUuid: { frame: { position, rotation, scale } } }
let builderTransformControls = null;

// Physics states for Play Mode jumping
let playerVelocityY = 0;
const gravityConstant = 0.015;
const jumpVelocity = 0.28;
let playerOnGround = true;
let builderAudioListener = null;

function initBuilderEngine() {
  const container = document.getElementById('canvas-container');
  if (!container) return;

  // If already initialized, just update size and return
  if (builderRenderer) {
    onBuilderWindowResize();
    return;
  }

  // 1. Create Scene & set black glass background
  builderScene = new THREE.Scene();
  builderScene.background = new THREE.Color(0x05070f);
  builderScene.fog = new THREE.FogExp2(0x05070f, 0.015);

  // 2. Camera Setup
  builderCamera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.01, 1000);
  builderCamera.position.set(6, 6, 10);
  
  builderAudioListener = new THREE.AudioListener();
  builderCamera.add(builderAudioListener);

  // 3. Renderer Setup — maxed for desktop quality
  // 3. Renderer Setup - robust context creation with fallback.
  // Firefox / hardware-accel-off / weak GPU otherwise throw an uncaught
  // "Error creating WebGL context" that kills the whole room join.
  builderRenderer = (function () {
    var attempts = [
      { antialias: true,  alpha: true, powerPreference: 'high-performance', stencil: false, logarithmicDepthBuffer: false },
      { antialias: true,  alpha: true, powerPreference: 'default',          stencil: false, failIfMajorPerformanceCaveat: false },
      { antialias: false, alpha: true, powerPreference: 'default',          failIfMajorPerformanceCaveat: false }
    ];
    for (var i = 0; i < attempts.length; i++) {
      try {
        var r = new THREE.WebGLRenderer(attempts[i]);
        if (r && r.getContext()) { if (i > 0) console.warn('[builder] WebGL fell back to attempt ' + i); return r; }
      } catch (e) { console.warn('[builder] WebGL attempt ' + i + ' failed: ' + (e && e.message)); }
    }
    return null;
  })();
  // Expose engine globals — many feature modules reference window.builderCamera /
  // window.builderScene / window.builderRenderer / window.camera. They're module
  // `let`s here, so those refs were undefined → raycaster.setFromCamera(mouse,
  // undefined) threw in loops (e.g. bot-possession wireBillboards). This makes
  // those modules' raycasts actually work instead of crashing.
  window.builderScene = builderScene;
  window.builderCamera = builderCamera;
  window.camera = builderCamera;
  window.builderRenderer = builderRenderer;
  if (!builderRenderer) {
    console.error('[builder] WebGL unavailable - no context could be created');
    container.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;height:100%;color:#cbd5e1;font-family:system-ui;text-align:center;padding:24px;">' +
        '<div style="font-weight:600;font-size:1rem;">3D unavailable - WebGL could not start</div>' +
        '<div style="font-size:0.85rem;opacity:0.85;max-width:440px;line-height:1.5;">' +
          'Turn on hardware acceleration, then reload.<br>' +
          'Firefox: Settings &rarr; General &rarr; Performance &rarr; enable "Use hardware acceleration", ' +
          'or set <code style="color:#7dd3fc;">webgl.force-enabled=true</code> in ' +
          '<code style="color:#7dd3fc;">about:config</code> and restart.' +
        '</div>' +
      '</div>';
    return;
  }
  builderRenderer.setSize(container.clientWidth, container.clientHeight);
  // Cap pixel ratio at 2 to balance 4K/Retina sharpness vs. shader cost
  builderRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  builderRenderer.shadowMap.enabled = true;
  builderRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
  builderRenderer.shadowMap.autoUpdate = true;
  // Tone mapping + color space for physically-correct HDRI / PBR materials
  builderRenderer.outputEncoding = THREE.sRGBEncoding;          // r128 legacy name
  if ('outputColorSpace' in builderRenderer) builderRenderer.outputColorSpace = THREE.SRGBColorSpace; // newer alias if present
  builderRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  builderRenderer.toneMappingExposure = 1.0;
  builderRenderer.physicallyCorrectLights = true;
  // Enable WebXR (immersive-vr / immersive-ar). Required for Oculus/Quest/Vive/etc detection.
  builderRenderer.xr.enabled = true;
  builderRenderer.xr.setReferenceSpaceType('local-floor');
  container.appendChild(builderRenderer.domElement);

  // 4. Orbit Controls
  builderControls = new THREE.OrbitControls(builderCamera, builderRenderer.domElement);
  builderControls.enableDamping = true;
  builderControls.dampingFactor = 0.05;
  builderControls.maxPolarAngle = Math.PI / 2 - 0.01; // Don't go below ground
  builderControls.minDistance = 0.1;  // Allow very close zoom for detail inspection
  builderControls.maxDistance = 200;  // Allow far zoom out for overview
  builderControls.target.set(0, 1, 0);

  // 4.5. Transform Controls (Gizmo)
  builderTransformControls = new THREE.TransformControls(builderCamera, builderRenderer.domElement);
  builderTransformControls.size = 0.75;
  builderTransformControls.addEventListener('change', () => {
    if (builderRenderer && builderScene && builderCamera) {
      builderRenderer.render(builderScene, builderCamera);
    }
  });
  builderTransformControls.addEventListener('dragging-changed', (event) => {
    if (builderControls) {
      builderControls.enabled = !event.value;
    }
    if (!event.value) {
      saveSceneToVPS();
    }
  });
  builderScene.add(builderTransformControls);

  // 5. Lighting Setup — hemisphere sky/ground fill + key + soft rim
  const hemiLight = new THREE.HemisphereLight(0xdee9ff, 0x1a1a22, 0.55);
  hemiLight.position.set(0, 30, 0);
  builderScene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.18);
  builderScene.add(ambientLight);

  const mainLight = new THREE.DirectionalLight(0xfff4e2, 1.6);
  mainLight.position.set(10, 18, 8);
  mainLight.castShadow = true;
  mainLight.shadow.mapSize.width = 2048;
  mainLight.shadow.mapSize.height = 2048;
  mainLight.shadow.camera.near = 0.5;
  mainLight.shadow.camera.far = 80;
  mainLight.shadow.camera.left = -25;
  mainLight.shadow.camera.right = 25;
  mainLight.shadow.camera.top = 25;
  mainLight.shadow.camera.bottom = -25;
  mainLight.shadow.bias = -0.0005;
  mainLight.shadow.normalBias = 0.02;
  mainLight.shadow.radius = 4;
  builderScene.add(mainLight);

  // Soft rim from opposite side prevents flat-shaded backs on PBR materials
  const rimLight = new THREE.DirectionalLight(0xa8c4ff, 0.5);
  rimLight.position.set(-12, 10, -10);
  builderScene.add(rimLight);

  // 6. Ground & Grids
  const gridHelper = new THREE.GridHelper(30, 30, 0x818cf8, 0x1e293b);
  gridHelper.position.y = 0.01;
  builderScene.add(gridHelper);

  const groundGeo = new THREE.PlaneGeometry(50, 50);
  const groundMat = new THREE.MeshStandardMaterial({ 
    color: 0x0a0c16, 
    roughness: 0.85, 
    metalness: 0.1,
    shadowSide: THREE.DoubleSide
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  builderScene.add(ground);

  // 7. Raycaster Object Selection
  const raycaster = new THREE.Raycaster();
  const mouseCoords = new THREE.Vector2();

  builderRenderer.domElement.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;

    if (builderPlayMode) {
      const rect = builderRenderer.domElement.getBoundingClientRect();
      mouseCoords.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouseCoords.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouseCoords, builderCamera);
      const intersects = raycaster.intersectObjects(builderObjects, true);

      if (intersects.length > 0) {
        let rootObj = intersects[0].object;
        while (rootObj.parent && rootObj.parent !== builderScene) {
          rootObj = rootObj.parent;
        }
        if (rootObj.userData && rootObj.userData.triggerType === 'click') {
          executeObjectTriggerAction(rootObj);
        }
      }
      return;
    }

    const rect = builderRenderer.domElement.getBoundingClientRect();
    mouseCoords.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseCoords.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouseCoords, builderCamera);
    // Find intersections among custom spawned objects
    const intersects = raycaster.intersectObjects(builderObjects, true);

    if (intersects.length > 0) {
      let rootObj = intersects[0].object;
      // Climb up hierarchy to find direct child of scene
      while (rootObj.parent && rootObj.parent !== builderScene) {
        rootObj = rootObj.parent;
      }
      selectBuilderObject(rootObj);
    }
  });

  // Double-click to select and focus camera on object
  builderRenderer.domElement.addEventListener('dblclick', (event) => {
    if (event.button !== 0 || builderPlayMode) return;

    const rect = builderRenderer.domElement.getBoundingClientRect();
    mouseCoords.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseCoords.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouseCoords, builderCamera);
    const intersects = raycaster.intersectObjects(builderObjects, true);

    if (intersects.length > 0) {
      let rootObj = intersects[0].object;
      while (rootObj.parent && rootObj.parent !== builderScene) {
        rootObj = rootObj.parent;
      }
      selectBuilderObject(rootObj);
      focusCameraOnSelected();
    }
  });

  // 8. Capture keyboard keys for Play Mode movement and design mode shortcuts
  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    builderKeys[key] = true;
    
    if (!builderPlayMode && builderTransformControls) {
      const activeEl = document.activeElement;
      const isInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable);
      if (!isInput) {
        if (e.ctrlKey && key === 'd') {
          if (builderSelected) cloneBuilderObject(builderSelected);
          e.preventDefault();
        } else if (e.ctrlKey && key === 's') {
          toggleGizmoSnapping();
          e.preventDefault();
        } else if (!e.ctrlKey && !builderKeys['control']) {
          if (key === 'w') {
            setGizmoMode('translate');
            e.preventDefault();
          } else if (key === 'e') {
            setGizmoMode('rotate');
            e.preventDefault();
          } else if (key === 'r') {
            setGizmoMode('scale');
            e.preventDefault();
          } else if (key === 'f') {
            focusCameraOnSelected();
            e.preventDefault();
          }
        }
      }
    }
  });
  window.addEventListener('keyup', (e) => {
    builderKeys[e.key.toLowerCase()] = false;
  });

  // 9. Initial window resize handle
  window.addEventListener('resize', onBuilderWindowResize);

  // 11. Start loop
  animateBuilder();

  // 10. Restore scene layout from VPS database (legacy /api/builder/scene).
  // When entering a multiplayer room, the room's own scene is loaded by
  // loadAndApplyRoomScene() instead — we skip the legacy starter-demo spawn
  // so rooms start empty unless explicitly set.
  loadSceneFromVPS().then(success => {
    if (!success && !currentRoomSlug) {
      // Only spawn demo content when NOT entering a room (i.e. standalone
      // builder context, which no longer exists in the new iframe-based UI
      // but the engine init can still be triggered from other code paths).
      rebuildOutliner();
    }
  });

  // Initialize and populate the content browser listing
  refreshContentBrowser();
}

function onBuilderWindowResize() {
  const container = document.getElementById('canvas-container');
  if (!container || !builderRenderer) return;

  builderCamera.aspect = container.clientWidth / container.clientHeight;
  builderCamera.updateProjectionMatrix();
  builderRenderer.setSize(container.clientWidth, container.clientHeight);
}

function animateBuilder() {
  // Use renderer.setAnimationLoop when WebXR session is active (XR requires it).
  // Fall back to requestAnimationFrame otherwise.
  if (builderRenderer && builderRenderer.xr && builderRenderer.xr.isPresenting) {
    // setAnimationLoop already drives this function — don't double-schedule
  } else {
    builderAnimationId = requestAnimationFrame(animateBuilder);
  }

  // 0. TWEEN.js update (drives easing-based animations)
  if (window.TWEEN && typeof window.TWEEN.update === 'function') window.TWEEN.update();

  // 1. Damping controls update
  if (!builderPlayMode && builderControls) {
    builderControls.update();
  }

  // 2. Autonomous rotates & custom user spin speeds & emissive pulse & particle systems
  const time = Date.now() * 0.001;
  builderObjects.forEach(obj => {
    if (obj.userData) {
      if (obj.userData.autoSpinX) obj.rotation.x += obj.userData.autoSpinX * 0.02;
      if (obj.userData.autoSpinY) obj.rotation.y += obj.userData.autoSpinY * 0.02;
      if (obj.userData.autoSpinZ) obj.rotation.z += obj.userData.autoSpinZ * 0.02;

      // Glow pulsing animation modulation
      if (obj.material && obj.userData.glowPulse && obj.userData.glowPulse !== 'none') {
        let pulseVal = 1.0;
        if (obj.userData.glowPulse === 'slow') {
          pulseVal = (Math.sin(time * 2.0) + 1.2) * 0.5;
        } else if (obj.userData.glowPulse === 'fast') {
          pulseVal = (Math.sin(time * 6.0) + 1.2) * 0.5;
        } else if (obj.userData.glowPulse === 'strobe') {
          pulseVal = (Math.sin(time * 25.0) > 0) ? 1.5 : 0.0;
        }
        const baseIntensity = obj.userData.baseEmissiveIntensity !== undefined ? obj.userData.baseEmissiveIntensity : 1.0;
        obj.material.emissiveIntensity = baseIntensity * pulseVal;
      }

      // Particle update
      if (obj.userData.isParticleEmitter) {
        updateParticleEmitter(obj, false);
      }

      // Motion Animation Presets
      if (obj.userData.motionPreset && obj.userData.motionPreset !== 'none') {
        const mp = obj.userData.motionPreset;
        const baseY = obj.userData.motionBaseY !== undefined ? obj.userData.motionBaseY : obj.position.y;
        const baseX = obj.userData.motionBaseX !== undefined ? obj.userData.motionBaseX : obj.position.x;
        const baseZ = obj.userData.motionBaseZ !== undefined ? obj.userData.motionBaseZ : obj.position.z;
        const speed = obj.userData.motionSpeed || 1.0;
        const amplitude = obj.userData.motionAmplitude || 1.0;
        
        if (mp === 'float') {
          obj.position.y = baseY + Math.sin(time * speed * 1.5) * amplitude * 0.3;
        } else if (mp === 'bounce') {
          obj.position.y = baseY + Math.abs(Math.sin(time * speed * 3)) * amplitude * 0.5;
        } else if (mp === 'orbit') {
          obj.position.x = baseX + Math.cos(time * speed) * amplitude * 2;
          obj.position.z = baseZ + Math.sin(time * speed) * amplitude * 2;
        } else if (mp === 'sway') {
          obj.rotation.z = Math.sin(time * speed * 2) * amplitude * 0.3;
        } else if (mp === 'pulse-scale') {
          const s = 1 + Math.sin(time * speed * 2) * amplitude * 0.15;
          obj.scale.set(s, s, s);
        } else if (mp === 'walk') {
          obj.position.y = baseY + Math.abs(Math.sin(time * speed * 6)) * 0.08;
          obj.position.z = baseZ + Math.sin(time * speed * 0.8) * amplitude * 2;
          obj.rotation.y = Math.sin(time * speed * 0.8) > 0 ? 0 : Math.PI;
        } else if (mp === 'run') {
          obj.position.y = baseY + Math.abs(Math.sin(time * speed * 10)) * 0.12;
          obj.position.z = baseZ + Math.sin(time * speed * 1.5) * amplitude * 3;
          obj.rotation.y = Math.sin(time * speed * 1.5) > 0 ? 0 : Math.PI;
        } else if (mp === 'patrol') {
          const patrolT = (time * speed * 0.5) % (Math.PI * 2);
          obj.position.x = baseX + Math.sin(patrolT) * amplitude * 3;
          obj.position.z = baseZ + Math.cos(patrolT) * amplitude * 3;
          obj.rotation.y = Math.atan2(Math.cos(patrolT), -Math.sin(patrolT));
        } else if (mp === 'shake') {
          obj.position.x = baseX + (Math.random() - 0.5) * amplitude * 0.05;
          obj.position.z = baseZ + (Math.random() - 0.5) * amplitude * 0.05;
        } else if (mp === 'pendulum') {
          obj.rotation.z = Math.sin(time * speed * 2) * amplitude * 0.8;
        }
      }
      if (obj.userData.entityType === 'character') {
        animateCharacterLimbs(obj, obj.userData.motionPreset || 'none', time, obj.userData.motionSpeed || 1.0, obj.userData.motionAmplitude || 1.0);
      }
    }
  });

  // 3. Play Mode movement & physics
  if (builderPlayMode) {
    updatePlayModePhysics();
  }

  // 4. Render
  if (builderRenderer && builderScene && builderCamera) {
    builderRenderer.render(builderScene, builderCamera);
  }
}

function checkAABBCollision(objA, objB) {
  const boxA = new THREE.Box3().setFromObject(objA);
  const boxB = new THREE.Box3().setFromObject(objB);
  return boxA.intersectsBox(boxB);
}

function updatePlayModePhysics() {
  // Skip entirely when room player movement system owns WASD — otherwise both
  // systems read the same keys and move two things at once.
  if (typeof _roomMovementActive !== 'undefined' && _roomMovementActive) return;
  const speed = 0.08;
  let moveX = 0;
  let moveZ = 0;

  const camDir = new THREE.Vector3();
  builderCamera.getWorldDirection(camDir);
  camDir.y = 0;
  camDir.normalize();

  const camRight = new THREE.Vector3();
  camRight.crossVectors(camDir, new THREE.Vector3(0, 1, 0)).normalize();

  if (builderKeys['w'] || builderKeys['arrowup']) {
    moveX += camDir.x * speed;
    moveZ += camDir.z * speed;
  }
  if (builderKeys['s'] || builderKeys['arrowdown']) {
    moveX -= camDir.x * speed;
    moveZ -= camDir.z * speed;
  }
  if (builderKeys['a'] || builderKeys['arrowleft']) {
    moveX -= camRight.x * speed;
    moveZ -= camRight.z * speed;
  }
  if (builderKeys['d'] || builderKeys['arrowright']) {
    moveX += camRight.x * speed;
    moveZ += camRight.z * speed;
  }

  // Gravity & Bouncing for all physics objects in 3D
  builderObjects.forEach(obj => {
    if (obj.userData && obj.userData.physicsEnabled && (obj !== builderSelected || !builderPlayMode)) {
      if (obj.userData.velocityY === undefined) obj.userData.velocityY = 0;
      if (obj.userData.velocityX === undefined) obj.userData.velocityX = 0;
      if (obj.userData.velocityZ === undefined) obj.userData.velocityZ = 0;

      // Apply gravity
      obj.userData.velocityY -= gravityConstant;

      // Apply horizontal air resistance / drag
      obj.userData.velocityX *= 0.98;
      obj.userData.velocityZ *= 0.98;

      obj.position.x += obj.userData.velocityX;
      obj.position.y += obj.userData.velocityY;
      obj.position.z += obj.userData.velocityZ;

      // Ground plane collision (calculate height offset based on geometry)
      let offset = 0.5;
      if (obj.geometry) {
        if (obj.geometry.parameters) {
          offset = obj.geometry.parameters.radius || (obj.geometry.parameters.height ? obj.geometry.parameters.height / 2 : 0.5);
        }
      } else if (obj.children && obj.children.length > 0) {
        const box = new THREE.Box3().setFromObject(obj);
        const size = new THREE.Vector3();
        box.getSize(size);
        offset = size.y / 2;
      }
      
      const ground = offset;
      if (obj.position.y <= ground) {
        obj.position.y = ground;
        const bounce = obj.userData.physicsBounciness !== undefined ? obj.userData.physicsBounciness : 0.5;
        obj.userData.velocityY = -obj.userData.velocityY * bounce;
        if (Math.abs(obj.userData.velocityY) < 0.02) {
          obj.userData.velocityY = 0;
        }
        // Ground friction
        obj.userData.velocityX *= 0.8;
        obj.userData.velocityZ *= 0.8;
      }

      // Check boundary limits to keep objects on grid (-25 to 25)
      if (Math.abs(obj.position.x) > 25) {
        obj.position.x = Math.sign(obj.position.x) * 25;
        obj.userData.velocityX = -obj.userData.velocityX * 0.5;
      }
      if (Math.abs(obj.position.z) > 25) {
        obj.position.z = Math.sign(obj.position.z) * 25;
        obj.userData.velocityZ = -obj.userData.velocityZ * 0.5;
      }
    }
  });

  if (builderSelected) {
    const prevX = builderSelected.position.x;
    const prevZ = builderSelected.position.z;

    // Apply horizontal sliding momentum to selected object
    if (builderSelected.userData.velocityX === undefined) builderSelected.userData.velocityX = 0;
    if (builderSelected.userData.velocityZ === undefined) builderSelected.userData.velocityZ = 0;
    builderSelected.userData.velocityX *= 0.98;
    builderSelected.userData.velocityZ *= 0.98;

    builderSelected.position.x += moveX + builderSelected.userData.velocityX;
    builderSelected.position.z += moveZ + builderSelected.userData.velocityZ;

    // Rigid body block collisions
    let isColliding = false;
    for (let i = 0; i < builderObjects.length; i++) {
      const other = builderObjects[i];
      if (other !== builderSelected && 
          !other.name.startsWith('PointLight') && 
          !other.name.startsWith('SpotLight') && 
          !other.name.startsWith('SunLight') && 
          !(other.userData && other.userData.isParticleEmitter)) {
        if (checkAABBCollision(builderSelected, other)) {
          if (other.userData && other.userData.triggerType === 'collision') {
            const now = Date.now();
            if (!other.userData.lastTriggeredTime || now - other.userData.lastTriggeredTime > 1500) {
              other.userData.lastTriggeredTime = now;
              executeObjectTriggerAction(other);
            }
          }
          isColliding = true;
          break;
        }
      }
    }

    if (isColliding) {
      builderSelected.position.x = prevX;
      builderSelected.position.z = prevZ;
    }

    // Jumping physics
    if (builderKeys[' '] && playerOnGround) {
      playerVelocityY = jumpVelocity;
      playerOnGround = false;
    }

    if (!playerOnGround) {
      builderSelected.position.y += playerVelocityY;
      playerVelocityY -= gravityConstant;

      let radiusOffset = 0.5;
      if (builderSelected.geometry) {
        if (builderSelected.geometry.parameters) {
          radiusOffset = builderSelected.geometry.parameters.radius || (builderSelected.geometry.parameters.height ? builderSelected.geometry.parameters.height / 2 : 0.5);
        }
      } else if (builderSelected.children && builderSelected.children.length > 0) {
        const box = new THREE.Box3().setFromObject(builderSelected);
        const size = new THREE.Vector3();
        box.getSize(size);
        radiusOffset = size.y / 2;
      }
      
      const groundLevel = radiusOffset;
      if (builderSelected.position.y <= groundLevel) {
        builderSelected.position.y = groundLevel;
        playerVelocityY = 0;
        playerOnGround = true;
      }
    }

    builderCamera.position.x += (builderSelected.position.x - prevX);
    builderCamera.position.z += (builderSelected.position.z - prevZ);
    if (builderControls) {
      builderControls.target.copy(builderSelected.position);
    }

    updateInspectorInputs();
  } else {
    builderCamera.position.x += moveX;
    builderCamera.position.z += moveZ;
    if (builderControls) {
      builderControls.target.x += moveX;
      builderControls.target.z += moveZ;
    }
  }
}

// Keyframe Easing helper mapping
function applyEasing(t, mode) {
  // Global animator-panel interp overrides per-object mode if present
  const m = (typeof animInterp === 'string' && animInterp !== 'linear') ? animInterp : mode;
  // Use TWEEN.Easing if available (smoother curves, 30+ presets)
  if (window.TWEEN && window.TWEEN.Easing) {
    const E = window.TWEEN.Easing;
    if (m === 'easeIn'   || m === 'ease-in')    return E.Quadratic.In(t);
    if (m === 'easeOut'  || m === 'ease-out')   return E.Quadratic.Out(t);
    if (m === 'easeInOut'|| m === 'ease-in-out')return E.Quadratic.InOut(t);
    if (m === 'bounce')                         return E.Bounce.Out(t);
    if (m === 'elastic')                        return E.Elastic.Out(t);
    if (m === 'back')                           return E.Back.Out(t);
    if (m === 'cubic')                          return E.Cubic.InOut(t);
  }
  // Fallback inline easings
  if (m === 'easeIn'    || m === 'ease-in')     return t * t;
  if (m === 'easeOut'   || m === 'ease-out')    return t * (2 - t);
  if (m === 'easeInOut' || m === 'ease-in-out') return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
  if (m === 'step')                             return t >= 0.5 ? 1 : 0;
  return t; // linear
}

// Skybox environment themes configurations
function changeEnvironmentTheme(preset) {
  if (!builderScene) return;
  
  let bgColor, fogColor, fogDensity, gridColor1, gridColor2, ambientColor, ambientPower, dirColor, dirPower;
  
  switch(preset) {
    case 'synthwave':
      bgColor = 0x12042b;
      fogColor = 0x12042b;
      fogDensity = 0.02;
      gridColor1 = 0xff007f;
      gridColor2 = 0x7f00ff;
      ambientColor = 0x7f00ff;
      ambientPower = 0.6;
      dirColor = 0xffaa44;
      dirPower = 1.2;
      break;
    case 'biohazard':
      bgColor = 0x020f08;
      fogColor = 0x020f08;
      fogDensity = 0.03;
      gridColor1 = 0x39ff14;
      gridColor2 = 0x0c3c12;
      ambientColor = 0x00ff88;
      ambientPower = 0.5;
      dirColor = 0xadff2f;
      dirPower = 1.0;
      break;
    case 'cosmic':
      bgColor = 0x000005;
      fogColor = 0x000005;
      fogDensity = 0.005;
      gridColor1 = 0x00ffff;
      gridColor2 = 0x051b2c;
      ambientColor = 0x5588ff;
      ambientPower = 0.4;
      dirColor = 0xffffff;
      dirPower = 1.0;
      spawnStarfield();
      break;
    case 'studio':
      bgColor = 0xf3f4f6;
      fogColor = 0xf3f4f6;
      fogDensity = 0.005;
      gridColor1 = 0x9ca3af;
      gridColor2 = 0xe5e7eb;
      ambientColor = 0xffffff;
      ambientPower = 0.8;
      dirColor = 0xffffff;
      dirPower = 1.2;
      break;
    default:
      bgColor = 0x05070f;
      fogColor = 0x05070f;
      fogDensity = 0.015;
      gridColor1 = 0x818cf8;
      gridColor2 = 0x1e293b;
      ambientColor = 0xffffff;
      ambientPower = 0.35;
      dirColor = 0xffffff;
      dirPower = 0.85;
      removeStarfield();
      break;
  }
  
  builderScene.background = new THREE.Color(bgColor);
  if (builderScene.fog) {
    builderScene.fog.color.setHex(fogColor);
    builderScene.fog.density = fogDensity;
  }
  
  const existingGrid = builderScene.children.find(c => c.isGridHelper);
  if (existingGrid) {
    builderScene.remove(existingGrid);
  }
  const newGrid = new THREE.GridHelper(30, 30, gridColor1, gridColor2);
  newGrid.position.y = 0.01;
  newGrid.isGridHelper = true;
  builderScene.add(newGrid);
  
  const ambient = builderScene.children.find(c => c.isAmbientLight);
  if (ambient) {
    ambient.color.setHex(ambientColor);
    ambient.intensity = ambientPower;
  }
  
  const dir = builderScene.children.find(c => c.isDirectionalLight);
  if (dir) {
    dir.color.setHex(dirColor);
    dir.intensity = dirPower;
  }
  
  const densitySlider = document.getElementById('env-fog-density');
  if (densitySlider) densitySlider.value = fogDensity;
  const fogColorInput = document.getElementById('env-fog-color');
  if (fogColorInput) fogColorInput.value = '#' + new THREE.Color(fogColor).getHexString();
  const ambientSlider = document.getElementById('env-ambient');
  if (ambientSlider) ambientSlider.value = ambientPower;
  
  builderScene.userData.currentTheme = preset;
}

let starfieldGroup = null;
function spawnStarfield() {
  removeStarfield();
  starfieldGroup = new THREE.Group();
  const starsGeo = new THREE.BufferGeometry();
  const starsCount = 400;
  const positions = new Float32Array(starsCount * 3);
  for (let i = 0; i < starsCount * 3; i += 3) {
    const radius = 40 + Math.random() * 30;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos((Math.random() * 2) - 1);
    positions[i] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i+1] = Math.abs(radius * Math.sin(phi) * Math.sin(theta));
    positions[i+2] = radius * Math.cos(phi);
  }
  starsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const starsMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.25,
    transparent: true,
    opacity: 0.8
  });
  const starfield = new THREE.Points(starsGeo, starsMat);
  starfieldGroup.add(starfield);
  builderScene.add(starfieldGroup);
}

function removeStarfield() {
  if (starfieldGroup) {
    builderScene.remove(starfieldGroup);
    starfieldGroup = null;
  }
}

// Particle Emitters generator
function createParticleEmitterGroup() {
  const group = new THREE.Group();
  
  const helperGeo = new THREE.OctahedronGeometry(0.2, 0);
  const helperMat = new THREE.MeshBasicMaterial({ color: 0xff00ff, wireframe: true });
  const helperMesh = new THREE.Mesh(helperGeo, helperMat);
  helperMesh.name = "EmitterHelper";
  group.add(helperMesh);
  
  group.userData.isParticleEmitter = true;
  group.userData.particleCount = 100;
  group.userData.particleSpeed = 0.05;
  group.userData.particleGravity = 0.001;
  group.userData.particleSize = 0.15;
  group.userData.particleColor = "#ff5500";
  group.userData.particleShape = "spark";
  
  group.userData.activeParticles = [];
  group.position.set(0, 2, 0);
  return group;
}

function updateParticleEmitter(emitter, isPublishedMode = false) {
  const helper = emitter.children.find(c => c.name === "EmitterHelper");
  if (helper) {
    const inPlay = isPublishedMode || builderPlayMode;
    helper.visible = !inPlay;
  }
  
  const particles = emitter.userData.activeParticles || [];
  const limit = emitter.userData.particleCount || 100;
  const speed = emitter.userData.particleSpeed || 0.05;
  const gravity = emitter.userData.particleGravity !== undefined ? emitter.userData.particleGravity : 0.001;
  const size = emitter.userData.particleSize || 0.15;
  const color = emitter.userData.particleColor || "#ff5500";
  const shape = emitter.userData.particleShape || "spark";
  
  const spawnRate = Math.min(5, limit - particles.length);
  const targetScene = isPublishedMode ? scene : builderScene;
  
  if (targetScene) {
    for (let i = 0; i < spawnRate; i++) {
      let pGeo;
      if (shape === 'snow') {
        pGeo = new THREE.DodecahedronGeometry(size * 0.5, 0);
      } else {
        pGeo = new THREE.TetrahedronGeometry(size * 0.5, 0);
      }
      
      const pMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color),
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending
      });
      const pMesh = new THREE.Mesh(pGeo, pMat);
      
      pMesh.position.copy(emitter.position);
      pMesh.position.x += (Math.random() - 0.5) * 0.25;
      pMesh.position.y += (Math.random() - 0.5) * 0.25;
      pMesh.position.z += (Math.random() - 0.5) * 0.25;
      
      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * speed,
        (Math.random() * 1.5 + 0.5) * speed,
        (Math.random() - 0.5) * speed
      );
      
      targetScene.add(pMesh);
      particles.push({
        mesh: pMesh,
        velocity: velocity,
        age: 0,
        maxAge: Math.floor(Math.random() * 50) + 30
      });
    }
  }
  
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age++;
    
    p.velocity.y -= gravity;
    p.mesh.position.add(p.velocity);
    
    const lifeRatio = p.age / p.maxAge;
    p.mesh.material.opacity = 0.8 * (1 - lifeRatio);
    p.mesh.scale.setScalar(Math.max(0.01, 1 - lifeRatio * 0.5));
    p.mesh.rotation.x += 0.05;
    p.mesh.rotation.y += 0.05;
    
    if (p.age >= p.maxAge) {
      if (targetScene) {
        targetScene.remove(p.mesh);
      }
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      particles.splice(i, 1);
    }
  }
  emitter.userData.activeParticles = particles;
}

// Procedural texture generator function
function generateProceduralTexture(type, colorHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  
  const baseColor = '#0c1023';
  const accentColor = colorHex || '#818cf8';
  
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);
  
  if (type === 'checker') {
    ctx.fillStyle = accentColor;
    const size = 32;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        if ((x + y) % 2 === 0) {
          ctx.fillRect(x * size, y * size, size, size);
        }
      }
    }
  } else if (type === 'stripes') {
    ctx.fillStyle = accentColor;
    const stripeWidth = 16;
    for (let x = 0; x < 256; x += stripeWidth * 2) {
      ctx.fillRect(x, 0, stripeWidth, 256);
    }
  } else if (type === 'waves') {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let y = 0; y < 256; y += 16) {
      ctx.moveTo(0, y);
      for (let x = 0; x < 256; x++) {
        const dy = Math.sin(x * 0.05) * 8;
        ctx.lineTo(x, y + dy);
      }
    }
    ctx.stroke();
  } else if (type === 'noise') {
    ctx.fillStyle = accentColor;
    for (let i = 0; i < 400; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const r = Math.random() * 3 + 1;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

function builderSpawn(type, triggerSelect = true) {
  let geo;
  let mat;
  let name = '';
  let obj = null;

  // Curated glow color palette
  const colors = [0x818cf8, 0x38bdf8, 0x34d399, 0xfbbf24, 0xf87171, 0xfb7185];
  const randomColor = colors[Math.floor(Math.random() * colors.length)];

  switch (type) {
    case 'cube':
      geo = new THREE.BoxGeometry(1, 1, 1);
      mat = new THREE.MeshStandardMaterial({ color: randomColor, roughness: 0.3, metalness: 0.1, side: THREE.DoubleSide });
      obj = new THREE.Mesh(geo, mat);
      name = `Cube_${builderObjects.length + 1}`;
      obj.position.set(0, 0.5, 0);
      break;

    case 'sphere':
      geo = new THREE.SphereGeometry(0.6, 32, 32);
      mat = new THREE.MeshStandardMaterial({ color: randomColor, roughness: 0.2, metalness: 0.2, side: THREE.DoubleSide });
      obj = new THREE.Mesh(geo, mat);
      name = `Sphere_${builderObjects.length + 1}`;
      obj.position.set(0, 0.6, 0);
      break;

    case 'cylinder':
      geo = new THREE.CylinderGeometry(0.5, 0.5, 1.5, 32);
      mat = new THREE.MeshStandardMaterial({ color: randomColor, roughness: 0.4, metalness: 0.1, side: THREE.DoubleSide });
      obj = new THREE.Mesh(geo, mat);
      name = `Cylinder_${builderObjects.length + 1}`;
      obj.position.set(0, 0.75, 0);
      break;

    case 'cone':
      geo = new THREE.ConeGeometry(0.6, 1.2, 32);
      mat = new THREE.MeshStandardMaterial({ color: randomColor, roughness: 0.3, metalness: 0.15, side: THREE.DoubleSide });
      obj = new THREE.Mesh(geo, mat);
      name = `Cone_${builderObjects.length + 1}`;
      obj.position.set(0, 0.6, 0);
      break;

    case 'hexagon':
      // Implements a geodesic hexagon-like structure
      geo = new THREE.IcosahedronGeometry(0.7, 1);
      mat = new THREE.MeshStandardMaterial({ 
        color: 0x38bdf8, 
        roughness: 0.1, 
        metalness: 0.8,
        wireframe: false,
        side: THREE.DoubleSide
      });
      obj = new THREE.Mesh(geo, mat);
      name = `HexBall_${builderObjects.length + 1}`;
      obj.position.set(0, 0.7, 0);

      // Add a cool glowing wireframe overlay inside it
      const wireGeo = new THREE.IcosahedronGeometry(0.705, 1);
      const wireMat = new THREE.MeshBasicMaterial({ color: 0x818cf8, wireframe: true, transparent: true, opacity: 0.5 });
      const wireframe = new THREE.Mesh(wireGeo, wireMat);
      obj.add(wireframe);
      break;

    case 'torus':
      geo = new THREE.TorusGeometry(0.5, 0.16, 16, 100);
      mat = new THREE.MeshStandardMaterial({ color: randomColor, roughness: 0.25, metalness: 0.3, side: THREE.DoubleSide });
      obj = new THREE.Mesh(geo, mat);
      name = `Torus_${builderObjects.length + 1}`;
      obj.position.set(0, 0.66, 0);
      break;

    case 'torusknot':
      geo = new THREE.TorusKnotGeometry(0.4, 0.12, 64, 8);
      mat = new THREE.MeshStandardMaterial({ color: randomColor, roughness: 0.2, metalness: 0.6, side: THREE.DoubleSide });
      obj = new THREE.Mesh(geo, mat);
      name = `TorusKnot_${builderObjects.length + 1}`;
      obj.position.set(0, 0.8, 0);
      break;

    case 'plane':
      geo = new THREE.PlaneGeometry(3, 3);
      mat = new THREE.MeshStandardMaterial({ color: randomColor, roughness: 0.4, metalness: 0.1, side: THREE.DoubleSide });
      obj = new THREE.Mesh(geo, mat);
      name = `Plane_${builderObjects.length + 1}`;
      obj.position.set(0, 0.01, 0);
      obj.rotation.x = -Math.PI / 2;
      break;

    case 'capsule':
      geo = new THREE.CapsuleGeometry(0.4, 1, 8, 16);
      mat = new THREE.MeshStandardMaterial({ color: randomColor, roughness: 0.3, metalness: 0.15, side: THREE.DoubleSide });
      obj = new THREE.Mesh(geo, mat);
      name = `Capsule_${builderObjects.length + 1}`;
      obj.position.set(0, 0.9, 0);
      break;

    case 'ring':
      geo = new THREE.RingGeometry(0.4, 1, 24);
      mat = new THREE.MeshStandardMaterial({ color: randomColor, roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide });
      obj = new THREE.Mesh(geo, mat);
      name = `Ring_${builderObjects.length + 1}`;
      obj.position.set(0, 1, 0);
      break;

    case 'stairs': {
      obj = new THREE.Group();
      name = `Stairs_${builderObjects.length + 1}`;
      const stairMat = new THREE.MeshStandardMaterial({ color: randomColor, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide });
      for (let i = 0; i < 6; i++) {
        const stepGeo = new THREE.BoxGeometry(2, 0.25, 0.5);
        const stepMesh = new THREE.Mesh(stepGeo, stairMat);
        stepMesh.position.set(0, i * 0.25 + 0.125, i * 0.5);
        stepMesh.castShadow = true;
        stepMesh.receiveShadow = true;
        obj.add(stepMesh);
      }
      obj.userData.groupMaterial = stairMat;
      obj.position.set(0, 0, 0);
      break;
    }

    case 'wall':
      geo = new THREE.BoxGeometry(4, 3, 0.3);
      mat = new THREE.MeshStandardMaterial({ color: randomColor, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide });
      obj = new THREE.Mesh(geo, mat);
      name = `Wall_${builderObjects.length + 1}`;
      obj.position.set(0, 1.5, 0);
      break;

    case 'ramp': {
      obj = new THREE.Group();
      name = `Ramp_${builderObjects.length + 1}`;
      const rampGeo = new THREE.BufferGeometry();
      const hw = 1, rh = 1.5, rd = 3;
      const rampVerts = new Float32Array([
        -hw, 0, 0,   hw, 0, 0,   hw, 0, rd,
        -hw, 0, 0,   hw, 0, rd,  -hw, 0, rd,
        -hw, 0, rd,  hw, 0, rd,  hw, rh, rd,
        -hw, 0, rd,  hw, rh, rd, -hw, rh, rd,
        -hw, 0, 0,  -hw, 0, rd, -hw, rh, rd,
        hw, 0, 0,   hw, rh, rd,  hw, 0, rd,
        -hw, 0, 0,  -hw, rh, rd,  hw, rh, rd,
        -hw, 0, 0,   hw, rh, rd,  hw, 0, 0
      ]);
      rampGeo.setAttribute('position', new THREE.BufferAttribute(rampVerts, 3));
      rampGeo.computeVertexNormals();
      const rampMat = new THREE.MeshStandardMaterial({ color: randomColor, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide });
      const rampMesh = new THREE.Mesh(rampGeo, rampMat);
      rampMesh.castShadow = true;
      rampMesh.receiveShadow = true;
      obj.add(rampMesh);
      obj.userData.groupMaterial = rampMat;
      obj.position.set(0, 0, 0);
      break;
    }

    case 'character': {
      obj = new THREE.Group();
      name = `Character_${builderObjects.length + 1}`;
      const charColor = 0x818cf8;
      const charMat = new THREE.MeshStandardMaterial({ color: charColor, roughness: 0.4, metalness: 0.1, side: THREE.DoubleSide });

      const headGeo = new THREE.SphereGeometry(0.25, 12, 12);
      const headMesh = new THREE.Mesh(headGeo, charMat);
      headMesh.position.set(0, 1.7, 0);
      headMesh.castShadow = true;
      headMesh.receiveShadow = true;
      obj.add(headMesh);

      const bodyGeo = new THREE.CylinderGeometry(0.3, 0.25, 0.8, 8);
      const bodyMesh = new THREE.Mesh(bodyGeo, charMat);
      bodyMesh.position.set(0, 1.1, 0);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      obj.add(bodyMesh);

      const lArmGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.7, 6);
      const lArmMesh = new THREE.Mesh(lArmGeo, charMat);
      lArmMesh.position.set(-0.4, 1.1, 0);
      lArmMesh.rotation.z = 15 * Math.PI / 180;
      lArmMesh.castShadow = true;
      lArmMesh.receiveShadow = true;
      obj.add(lArmMesh);

      const rArmGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.7, 6);
      const rArmMesh = new THREE.Mesh(rArmGeo, charMat);
      rArmMesh.position.set(0.4, 1.1, 0);
      rArmMesh.rotation.z = -15 * Math.PI / 180;
      rArmMesh.castShadow = true;
      rArmMesh.receiveShadow = true;
      obj.add(rArmMesh);

      const lLegGeo = new THREE.CylinderGeometry(0.1, 0.08, 0.8, 6);
      const lLegMesh = new THREE.Mesh(lLegGeo, charMat);
      lLegMesh.position.set(-0.15, 0.4, 0);
      lLegMesh.castShadow = true;
      lLegMesh.receiveShadow = true;
      obj.add(lLegMesh);

      const rLegGeo = new THREE.CylinderGeometry(0.1, 0.08, 0.8, 6);
      const rLegMesh = new THREE.Mesh(rLegGeo, charMat);
      rLegMesh.position.set(0.15, 0.4, 0);
      rLegMesh.castShadow = true;
      rLegMesh.receiveShadow = true;
      obj.add(rLegMesh);

      obj.userData.entityType = 'character';
      obj.userData.groupMaterial = charMat;
      obj.position.set(0, 0, 0);
      break;
    }

    case 'pointlight':
      // A shining bulb entity
      obj = new THREE.Group();
      name = `PointLight_${builderObjects.length + 1}`;
      
      const bulbGeo = new THREE.SphereGeometry(0.18, 16, 16);
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfffca8 });
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      obj.add(bulb);

      const light = new THREE.PointLight(0xfffca8, 1.5, 15);
      light.castShadow = true;
      light.shadow.bias = -0.002;
      obj.add(light);

      // Helper grid for design mode
      const lightHelper = new THREE.PointLightHelper(light, 0.3, 0x818cf8);
      obj.add(lightHelper);
      obj.userData.helper = lightHelper;

      obj.position.set(0, 2, 0);
      break;

    case 'spotlight':
      obj = new THREE.Group();
      name = `SpotLight_${builderObjects.length + 1}`;
      
      const spotBulbGeo = new THREE.ConeGeometry(0.2, 0.4, 16);
      spotBulbGeo.rotateX(Math.PI / 2);
      const spotBulbMat = new THREE.MeshBasicMaterial({ color: 0xa5f3fc });
      const spotBulb = new THREE.Mesh(spotBulbGeo, spotBulbMat);
      obj.add(spotBulb);

      const spotLight = new THREE.SpotLight(0xa5f3fc, 2.0, 20, Math.PI / 6, 0.5, 1);
      spotLight.castShadow = true;
      spotLight.shadow.bias = -0.001;
      spotLight.target.position.set(0, 0, 0);
      obj.add(spotLight);
      obj.add(spotLight.target);

      const spotHelper = new THREE.SpotLightHelper(spotLight);
      obj.add(spotHelper);
      obj.userData.helper = spotHelper;

      obj.position.set(0, 3, 0);
      break;

    case 'directionallight':
      obj = new THREE.Group();
      name = `SunLight_${builderObjects.length + 1}`;
      
      const sunGeo = new THREE.SphereGeometry(0.2, 16, 16);
      const sunMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const sunBulb = new THREE.Mesh(sunGeo, sunMat);
      obj.add(sunBulb);

      const dirLight = new THREE.DirectionalLight(0xfef08a, 1.2);
      dirLight.castShadow = true;
      dirLight.shadow.mapSize.width = 1024;
      dirLight.shadow.mapSize.height = 1024;
      dirLight.shadow.bias = -0.001;
      obj.add(dirLight);

      const dirHelper = new THREE.DirectionalLightHelper(dirLight, 0.5, 0xfef08a);
      obj.add(dirHelper);
      obj.userData.helper = dirHelper;

      obj.position.set(0, 4, 0);
      break;
    case 'particle':
      obj = createParticleEmitterGroup();
      name = `Emitter_${builderObjects.length + 1}`;
      obj.position.set(0, 2, 0);
      break;
  }

  if (obj) {
    obj.name = name;
    obj.castShadow = true;
    obj.receiveShadow = true;
    
    // Save rotation speed states
    obj.userData.autoSpinX = 0;
    obj.userData.autoSpinY = 0;
    obj.userData.autoSpinZ = 0;

    builderScene.add(obj);
    builderObjects.push(obj);
    
    rebuildOutliner();

    if (triggerSelect) {
      selectBuilderObject(obj);
    }
    saveSceneToVPS();
  }
  return obj;
}

function selectBuilderObject(obj) {
  builderSelected = obj;

  if (builderControls) {
    if (obj) {
      const box = new THREE.Box3().setFromObject(obj);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z);
      builderControls.minDistance = Math.max(maxDim * 0.5 + 0.05, 0.05);
    } else {
      builderControls.minDistance = 0.1;
    }
  }
  
  // Attach/detach transform controls gizmo
  if (builderTransformControls) {
    if (obj && !builderPlayMode) {
      builderTransformControls.attach(obj);
    } else {
      builderTransformControls.detach();
    }
  }
  
  // Update outliner listing highlights
  const items = document.querySelectorAll('#builder-outliner li');
  items.forEach(li => {
    li.classList.remove('active-entity');
    const spanEl = li.querySelector('span');
    if (spanEl && spanEl.textContent === (obj ? obj.name : '')) {
      li.classList.add('active-entity');
    }
  });

  const label = document.getElementById('selected-object-label');
  if (obj) {
    if (label) label.textContent = obj.name;
    buildInspectorFields(obj);
  } else {
    if (label) label.textContent = 'No Object Selected';
    const form = document.getElementById('builder-inspector-form');
    if (form) form.innerHTML = '<div class="no-selection-message">Select an entity in the Viewport or Outliner to edit properties</div>';
  }
}

function deleteBuilderObject(uuid) {
  const index = builderObjects.findIndex(o => o.uuid === uuid);
  if (index !== -1) {
    const obj = builderObjects[index];
    
    // Clean up active particles meshes from scene
    if (obj.userData && obj.userData.activeParticles) {
      obj.userData.activeParticles.forEach(p => {
        builderScene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
      });
    }
    
    // Clean up video media elements & sound sources to prevent memory leaks
    obj.traverse((child) => {
      if (child.userData) {
        if (child.userData.videoElement) {
          try { child.userData.videoElement.pause(); child.userData.videoElement.remove(); } catch(e){}
        }
        if (child.userData.soundSource) {
          try { child.userData.soundSource.stop(); child.userData.soundSource.disconnect(); } catch(e){}
        }
      }
      if (child.isPositionalAudio) {
        try { child.stop(); child.disconnect(); } catch(e){}
      }
    });
    
    builderScene.remove(obj);
    builderObjects.splice(index, 1);
    
    // Clean animations recorded
    delete timelineKeyframes[uuid];

    if (builderSelected === obj) {
      selectBuilderObject(null);
    }
    rebuildOutliner();
    updateTimelineTicks();
    saveSceneToVPS();
  }
}

function rebuildOutliner() {
  const list = document.getElementById('builder-outliner');
  if (!list) return;

  list.innerHTML = '';
  if (builderObjects.length === 0) {
    list.innerHTML = '<li class="loading-text">No items in scene</li>';
    return;
  }

  builderObjects.forEach(obj => {
    const li = document.createElement('li');
    if (builderSelected && builderSelected.uuid === obj.uuid) {
      li.className = 'active-entity';
    }
    
    let icon = 'box';
    if (obj.userData && obj.userData.uploadedFileContent) {
      icon = 'upload';
    } else if (obj.userData && obj.userData.isParticleEmitter) {
      icon = 'sparkles';
    } else {
      if (obj.name.startsWith('Sphere')) icon = 'circle';
      if (obj.name.startsWith('Cylinder')) icon = 'database';
      if (obj.name.startsWith('Cone')) icon = 'triangle';
      if (obj.name.startsWith('HexBall')) icon = 'hexagon';
      if (obj.name.startsWith('TorusKnot')) icon = 'git-merge';
      else if (obj.name.startsWith('Torus')) icon = 'disc';
      if (obj.name.startsWith('Plane')) icon = 'square';
      if (obj.name.startsWith('Capsule')) icon = 'pill';
      if (obj.name.startsWith('Ring')) icon = 'circle-dot';
      if (obj.name.startsWith('Stairs')) icon = 'gantt-chart';
      if (obj.name.startsWith('Wall')) icon = 'panel-left';
      if (obj.name.startsWith('Ramp')) icon = 'arrow-up-right';
      if (obj.name.startsWith('Character')) icon = 'person-standing';
      if (obj.name.startsWith('PointLight')) icon = 'sun';
      if (obj.name.startsWith('SpotLight')) icon = 'flashlight';
      if (obj.name.startsWith('SunLight')) icon = 'sun-medium';
    }

    li.innerHTML = `
      <div class="outliner-item-label" onclick="event.stopPropagation(); selectBuilderObjectByUuid('${obj.uuid}')">
        <i data-lucide="${icon}"></i>
        <span>${obj.name}</span>
      </div>
      <div class="outliner-item-actions">
        <button onclick="deleteBuilderObject('${obj.uuid}')" class="btn-icon" title="Delete Entity">
          <i data-lucide="trash-2" class="small-icon"></i>
        </button>
      </div>
    `;
    list.appendChild(li);
  });
  
  lucide.createIcons();
}

function selectBuilderObjectByUuid(uuid) {
  const obj = builderObjects.find(o => o.uuid === uuid);
  if (obj) selectBuilderObject(obj);
}

function updateInspectorInputs() {
  if (!builderSelected) return;

  const px = document.getElementById('inspect-pos-x');
  const py = document.getElementById('inspect-pos-y');
  const pz = document.getElementById('inspect-pos-z');

  if (px) px.value = builderSelected.position.x.toFixed(2);
  if (py) py.value = builderSelected.position.y.toFixed(2);
  if (pz) pz.value = builderSelected.position.z.toFixed(2);
}

function buildInspectorFields(obj) {
  const form = document.getElementById('builder-inspector-form');
  if (!form) return;

  const isLight = obj.name.startsWith('PointLight') || obj.name.startsWith('SpotLight') || obj.name.startsWith('SunLight');
  
  // Clone / Delete Action Bar Header
  let headerHtml = `
    <div class="inspector-section" style="display: flex; gap: 6px; margin-bottom: 12px; border-bottom: 1px dashed var(--border-color); padding-bottom: 12px;">
      <button onclick="focusCameraOnSelected()" class="btn btn-secondary btn-sm" style="flex: 1; font-size: 0.7rem; padding: 5px 0; display: flex; align-items: center; justify-content: center; gap: 4px;" title="Focus camera on this entity (F)"><i data-lucide="eye" style="width:12px; height:12px;"></i> Focus</button>
      <button onclick="cloneBuilderObject(builderSelected)" class="btn btn-secondary btn-sm" style="flex: 1; font-size: 0.7rem; padding: 5px 0; display: flex; align-items: center; justify-content: center; gap: 4px;" title="Clone this entity (Ctrl+D)"><i data-lucide="copy" style="width:12px; height:12px;"></i> Clone</button>
      <button onclick="deleteBuilderObject('${obj.uuid}')" class="btn btn-secondary btn-sm" style="flex: 1; font-size: 0.7rem; padding: 5px 0; border-color: rgba(239, 68, 68, 0.4); color: #f87171; display: flex; align-items: center; justify-content: center; gap: 4px;" title="Delete this entity"><i data-lucide="trash-2" style="width:12px; height:12px;"></i> Delete</button>
    </div>
  `;

  // Transform Fields
  let transformHtml = `
    <div class="inspector-section">
      <h5>Transforms</h5>
      <div class="inspector-field">
        <label>Entity Unique Name</label>
        <input type="text" id="inspect-name" value="${obj.name}" oninput="updateObjectProperties('name', this.value)">
      </div>
      <div class="inspector-field">
        <label>Position (X, Y, Z)</label>
        <div class="inspector-row-3">
          <input type="number" step="0.1" id="inspect-pos-x" value="${obj.position.x.toFixed(2)}" oninput="updateObjectProperties('pos-x', this.value)">
          <input type="number" step="0.1" id="inspect-pos-y" value="${obj.position.y.toFixed(2)}" oninput="updateObjectProperties('pos-y', this.value)">
          <input type="number" step="0.1" id="inspect-pos-z" value="${obj.position.z.toFixed(2)}" oninput="updateObjectProperties('pos-z', this.value)">
        </div>
      </div>
      <div class="inspector-field">
        <label>Rotation angles (deg X, Y, Z)</label>
        <div class="inspector-row-3">
          <input type="number" step="1" id="inspect-rot-x" value="${Math.round(obj.rotation.x * 180 / Math.PI)}" oninput="updateObjectProperties('rot-x', this.value)">
          <input type="number" step="1" id="inspect-rot-y" value="${Math.round(obj.rotation.y * 180 / Math.PI)}" oninput="updateObjectProperties('rot-y', this.value)">
          <input type="number" step="1" id="inspect-rot-z" value="${Math.round(obj.rotation.z * 180 / Math.PI)}" oninput="updateObjectProperties('rot-z', this.value)">
        </div>
      </div>
      <div class="inspector-field">
        <label>Scale dimensions (X, Y, Z)</label>
        <div class="inspector-row-3">
          <input type="number" step="0.1" min="0.1" id="inspect-scale-x" value="${obj.scale.x.toFixed(2)}" oninput="updateObjectProperties('scale-x', this.value)">
          <input type="number" step="0.1" min="0.1" id="inspect-scale-y" value="${obj.scale.y.toFixed(2)}" oninput="updateObjectProperties('scale-y', this.value)">
          <input type="number" step="0.1" min="0.1" id="inspect-scale-z" value="${obj.scale.z.toFixed(2)}" oninput="updateObjectProperties('scale-z', this.value)">
        </div>
      </div>
    </div>
  `;

  // Auto Rotation Script Settings
  let autoSpinHtml = `
    <div class="inspector-section">
      <h5>Behavior Scripts</h5>
      <div class="inspector-field">
        <label>Auto Spin Speed (X, Y, Z)</label>
        <div class="inspector-row-3">
          <input type="number" step="0.1" id="inspect-spin-x" value="${(obj.userData.autoSpinX || 0).toFixed(1)}" oninput="updateObjectProperties('spin-x', this.value)" placeholder="Spin X">
          <input type="number" step="0.1" id="inspect-spin-y" value="${(obj.userData.autoSpinY || 0).toFixed(1)}" oninput="updateObjectProperties('spin-y', this.value)" placeholder="Spin Y">
          <input type="number" step="0.1" id="inspect-spin-z" value="${(obj.userData.autoSpinZ || 0).toFixed(1)}" oninput="updateObjectProperties('spin-z', this.value)" placeholder="Spin Z">
        </div>
        <span class="form-helper" style="margin-top: 4px;">Sets self-rotation rates on update cycles.</span>
      </div>
    </div>
  `;

  // Specific Material or Light parameters
  let specificHtml = '';
  if (obj.userData && obj.userData.isParticleEmitter) {
    specificHtml = `
      <div class="inspector-section">
        <h5>FX Particle Emitter Settings</h5>
        <div class="inspector-field">
          <label>Particle Count Limit</label>
          <input type="number" min="10" max="400" step="10" value="${obj.userData.particleCount || 100}" oninput="updateObjectProperties('part-count', this.value)">
        </div>
        <div class="inspector-field" style="margin-top: 8px;">
          <label>Emission Flow Speed</label>
          <input type="range" min="0.01" max="0.2" step="0.01" value="${obj.userData.particleSpeed || 0.05}" oninput="updateObjectProperties('part-speed', this.value)">
        </div>
        <div class="inspector-field" style="margin-top: 8px;">
          <label>Particle Gravity weight</label>
          <input type="range" min="-0.005" max="0.01" step="0.0005" value="${obj.userData.particleGravity !== undefined ? obj.userData.particleGravity : 0.001}" oninput="updateObjectProperties('part-gravity', this.value)">
        </div>
        <div class="inspector-field" style="margin-top: 8px;">
          <label>Particle size scaling</label>
          <input type="range" min="0.05" max="0.5" step="0.05" value="${obj.userData.particleSize || 0.15}" oninput="updateObjectProperties('part-size', this.value)">
        </div>
        <div class="inspector-field" style="margin-top: 8px;">
          <label>Particle Hue Color</label>
          <div class="color-input-wrapper">
            <input type="color" value="${obj.userData.particleColor || '#ff5500'}" oninput="updateObjectProperties('part-color', this.value)">
            <span>${(obj.userData.particleColor || '#ff5500').toUpperCase()}</span>
          </div>
        </div>
        <div class="inspector-field" style="margin-top: 8px;">
          <label>Flow Particle Shape</label>
          <select onchange="updateObjectProperties('part-shape', this.value)" style="width: 100%; background: #0c1023; border: 1px solid var(--border-color); border-radius: 4px; padding: 6px; color: var(--text-primary); font-size: 0.72rem; outline: none;">
            <option value="spark" ${obj.userData.particleShape === 'spark' ? 'selected' : ''}>Glowing Sparks</option>
            <option value="snow" ${obj.userData.particleShape === 'snow' ? 'selected' : ''}>Floating Snowflakes</option>
            <option value="fire" ${obj.userData.particleShape === 'fire' ? 'selected' : ''}>Flaming Coals</option>
          </select>
        </div>
      </div>
    `;
  } else if (isLight) {
    const pl = obj.children.find(c => c.isPointLight);
    const sl = obj.children.find(c => c.isSpotLight);
    const dl = obj.children.find(c => c.isDirectionalLight);

    let lightColorHex = '#fffca8';
    let intensity = 1.5;
    let distance = 15;
    let extraLightFields = '';

    if (pl) {
      lightColorHex = '#' + pl.color.getHexString();
      intensity = pl.intensity;
      distance = pl.distance;
      extraLightFields = `
        <div class="inspector-field">
          <label>Light Distance Limit</label>
          <input type="number" min="1" max="100" value="${distance}" oninput="updateObjectProperties('light-distance', this.value)">
        </div>
      `;
    } else if (sl) {
      lightColorHex = '#' + sl.color.getHexString();
      intensity = sl.intensity;
      distance = sl.distance;
      const angleDeg = Math.round(sl.angle * 180 / Math.PI);
      extraLightFields = `
        <div class="inspector-field">
          <label>Spotlight Cone Angle (deg)</label>
          <input type="range" min="5" max="90" step="1" value="${angleDeg}" oninput="updateObjectProperties('light-spot-angle', this.value)">
        </div>
        <div class="inspector-field">
          <label>Spotlight Penumbra Blur</label>
          <input type="range" min="0" max="1" step="0.05" value="${sl.penumbra}" oninput="updateObjectProperties('light-spot-penumbra', this.value)">
        </div>
        <div class="inspector-field">
          <label>Light Distance Limit</label>
          <input type="number" min="1" max="100" value="${distance}" oninput="updateObjectProperties('light-distance', this.value)">
        </div>
      `;
    } else if (dl) {
      lightColorHex = '#' + dl.color.getHexString();
      intensity = dl.intensity;
    }

    specificHtml = `
      <div class="inspector-section">
        <h5>Light Source Settings</h5>
        <div class="inspector-field">
          <label>Light Illuminance Intensity</label>
          <input type="range" min="0" max="8" step="0.1" value="${intensity}" oninput="updateObjectProperties('light-intensity', this.value)">
        </div>
        ${extraLightFields}
        <div class="inspector-field">
          <label>Light Hex Color</label>
          <div class="color-input-wrapper">
            <input type="color" value="${lightColorHex}" oninput="updateObjectProperties('light-color', this.value)">
            <span>${lightColorHex.toUpperCase()}</span>
          </div>
        </div>
      </div>
    `;
  } else if (obj.material || (obj.userData && obj.userData.groupMaterial)) {
    const activeMat = obj.material || obj.userData.groupMaterial;
    const colorHex = '#' + activeMat.color.getHexString();
    const roughness = activeMat.roughness;
    const metalness = activeMat.metalness;
    const opacity = activeMat.opacity;
    const isWireframe = activeMat.wireframe;
    const emissiveHex = activeMat.emissive ? '#' + activeMat.emissive.getHexString() : '#000000';
    const emissiveIntensity = activeMat.emissiveIntensity || 0;
    
    specificHtml = `
      <div class="inspector-section">
        <h5>Material Properties</h5>
        <div class="inspector-field" style="margin-bottom: 8px;">
          <label>Material Presets</label>
          <select onchange="applyMaterialPreset(this.value)" style="width: 100%; background: #0c1023; border: 1px solid var(--border-color); border-radius: 4px; padding: 6px; color: var(--text-primary); font-size: 0.72rem; outline: none;">
            <option value="custom" selected>-- Select Preset --</option>
            <option value="gold">Shiny Gold Metal</option>
            <option value="chrome">Mirror Chrome</option>
            <option value="glass">Clear Glass</option>
            <option value="cyberneon">Neon Cyberpunk Glowing</option>
            <option value="hologram">Blue Wire Hologram</option>
            <option value="matte">Matte Plastic</option>
          </select>
        </div>
        <div class="inspector-field">
          <label>Material Albedo Color</label>
          <div class="color-input-wrapper">
            <input type="color" value="${colorHex}" oninput="updateObjectProperties('mat-color', this.value)">
            <span>${colorHex.toUpperCase()}</span>
          </div>
        </div>
        <div class="inspector-field">
          <label>Surface Roughness</label>
          <input type="range" min="0" max="1" step="0.05" value="${roughness}" oninput="updateObjectProperties('mat-rough', this.value)">
        </div>
        <div class="inspector-field">
          <label>Metallic Shininess</label>
          <input type="range" min="0" max="1" step="0.05" value="${metalness}" oninput="updateObjectProperties('mat-metal', this.value)">
        </div>
        <div class="inspector-field">
          <label>Opacity transparency</label>
          <input type="range" min="0.1" max="1" step="0.05" value="${opacity}" oninput="updateObjectProperties('mat-opacity', this.value)">
        </div>
        <div class="inspector-field" style="margin-top: 8px;">
          <label>Emissive Glow Color</label>
          <div class="color-input-wrapper">
            <input type="color" value="${emissiveHex}" oninput="updateObjectProperties('mat-emissive-color', this.value)">
            <span>${emissiveHex.toUpperCase()}</span>
          </div>
        </div>
        <div class="inspector-field">
          <label>Emissive Glow Power</label>
          <input type="range" min="0" max="5" step="0.1" value="${emissiveIntensity}" oninput="updateObjectProperties('mat-emissive-intensity', this.value)">
        </div>
        <div class="inspector-field" style="margin-top: 8px;">
          <label class="checkbox-wrapper">
            <input type="checkbox" ${isWireframe ? 'checked' : ''} onchange="updateObjectProperties('mat-wireframe', this.checked)">
            <span>Wireframe Polygon Mesh</span>
          </label>
        </div>
        <div class="inspector-field" style="margin-top: 8px;">
          <label>Procedural Shader Texture</label>
          <select onchange="updateObjectProperties('mat-texture-type', this.value)" style="width: 100%; background: #0c1023; border: 1px solid var(--border-color); border-radius: 4px; padding: 6px; color: var(--text-primary); font-size: 0.72rem; outline: none;">
            <option value="solid" ${(!obj.userData.textureType || obj.userData.textureType === 'solid') ? 'selected' : ''}>None (Solid Color)</option>
            <option value="checker" ${obj.userData.textureType === 'checker' ? 'selected' : ''}>Checkerboard Grid</option>
            <option value="stripes" ${obj.userData.textureType === 'stripes' ? 'selected' : ''}>Striped Pattern</option>
            <option value="waves" ${obj.userData.textureType === 'waves' ? 'selected' : ''}>Sine Wave Pattern</option>
            <option value="noise" ${obj.userData.textureType === 'noise' ? 'selected' : ''}>Shader Grain Noise</option>
          </select>
        </div>
        <div class="inspector-field" style="margin-top: 8px;">
          <label>Emissive Glow Pulse Animation</label>
          <select onchange="updateObjectProperties('mat-glow-pulse', this.value)" style="width: 100%; background: #0c1023; border: 1px solid var(--border-color); border-radius: 4px; padding: 6px; color: var(--text-primary); font-size: 0.72rem; outline: none;">
            <option value="none" ${(!obj.userData.glowPulse || obj.userData.glowPulse === 'none') ? 'selected' : ''}>Static Constant Glow</option>
            <option value="slow" ${obj.userData.glowPulse === 'slow' ? 'selected' : ''}>Slow Breathing (Sine)</option>
            <option value="fast" ${obj.userData.glowPulse === 'fast' ? 'selected' : ''}>Fast Pulse Alarm</option>
            <option value="strobe" ${obj.userData.glowPulse === 'strobe' ? 'selected' : ''}>Rapid Strobe flash</option>
          </select>
        </div>
      </div>
      
      <div class="inspector-section" style="border-top: 1px dashed var(--border-color); padding-top: 10px; margin-top: 12px;">
        <h5>Animation Track settings</h5>
        <div class="inspector-field">
          <label>Keyframe Easing interpolation</label>
          <select onchange="updateObjectProperties('anim-ease', this.value)" style="width: 100%; background: #0c1023; border: 1px solid var(--border-color); border-radius: 4px; padding: 6px; color: var(--text-primary); font-size: 0.72rem; outline: none; margin-top: 4px;">
            <option value="linear" ${obj.userData.interpolationMode === 'linear' ? 'selected' : ''}>Linear</option>
            <option value="ease-in" ${obj.userData.interpolationMode === 'ease-in' ? 'selected' : ''}>Ease In</option>
            <option value="ease-out" ${obj.userData.interpolationMode === 'ease-out' ? 'selected' : ''}>Ease Out</option>
            <option value="ease-in-out" ${obj.userData.interpolationMode === 'ease-in-out' ? 'selected' : ''}>Ease In-Out</option>
            <option value="step" ${obj.userData.interpolationMode === 'step' ? 'selected' : ''}>Step</option>
          </select>
        </div>
      </div>

      <div class="inspector-section" style="border-top: 1px dashed var(--border-color); padding-top: 10px; margin-top: 12px;">
        <h5>🎬 Motion Animation Presets</h5>
        <div class="inspector-field">
          <label>Motion Type</label>
          <select onchange="updateObjectProperties('motion-preset', this.value)" style="width: 100%; background: #0c1023; border: 1px solid var(--border-color); border-radius: 4px; padding: 6px; color: var(--text-primary); font-size: 0.72rem; outline: none; margin-top: 4px;">
            <option value="none" ${(!obj.userData.motionPreset || obj.userData.motionPreset === 'none') ? 'selected' : ''}>None (Static)</option>
            <optgroup label="Basic Motion">
              <option value="float" ${obj.userData.motionPreset === 'float' ? 'selected' : ''}>🫧 Float / Hover</option>
              <option value="bounce" ${obj.userData.motionPreset === 'bounce' ? 'selected' : ''}>⬆️ Bounce</option>
              <option value="sway" ${obj.userData.motionPreset === 'sway' ? 'selected' : ''}>🌊 Sway / Rock</option>
              <option value="pendulum" ${obj.userData.motionPreset === 'pendulum' ? 'selected' : ''}>🔔 Pendulum Swing</option>
              <option value="pulse-scale" ${obj.userData.motionPreset === 'pulse-scale' ? 'selected' : ''}>💗 Pulse Scale (Breathe)</option>
              <option value="shake" ${obj.userData.motionPreset === 'shake' ? 'selected' : ''}>📳 Shake / Vibrate</option>
            </optgroup>
            <optgroup label="Locomotion">
              <option value="walk" ${obj.userData.motionPreset === 'walk' ? 'selected' : ''}>🚶 Walk (Back & Forth)</option>
              <option value="run" ${obj.userData.motionPreset === 'run' ? 'selected' : ''}>🏃 Run (Fast Loop)</option>
              <option value="patrol" ${obj.userData.motionPreset === 'patrol' ? 'selected' : ''}>🔄 Patrol (Circle)</option>
              <option value="orbit" ${obj.userData.motionPreset === 'orbit' ? 'selected' : ''}>🪐 Orbit Around Origin</option>
            </optgroup>
          </select>
        </div>
        <div class="inspector-field" style="margin-top: 8px;">
          <label>Motion Speed</label>
          <input type="range" min="0.1" max="5" step="0.1" value="${obj.userData.motionSpeed || 1.0}" oninput="updateObjectProperties('motion-speed', this.value)">
        </div>
        <div class="inspector-field" style="margin-top: 8px;">
          <label>Motion Amplitude / Range</label>
          <input type="range" min="0.1" max="5" step="0.1" value="${obj.userData.motionAmplitude || 1.0}" oninput="updateObjectProperties('motion-amplitude', this.value)">
        </div>
        <span class="form-helper" style="margin-top: 4px;">Applies real-time procedural motion to the entity in both Design and Play modes.</span>
      </div>

      <div class="inspector-section" style="border-top: 1px dashed var(--border-color); padding-top: 10px; margin-top: 12px;">
        <h5>Physics & Colliders</h5>
        <div class="inspector-field">
          <label class="checkbox-wrapper">
            <input type="checkbox" ${obj.userData.physicsEnabled ? 'checked' : ''} onchange="updateObjectProperties('phys-enabled', this.checked)">
            <span>Enable Gravity & Collisions</span>
          </label>
        </div>
        <div class="inspector-field" style="margin-top: 8px;">
          <label>Physics Bounciness</label>
          <input type="range" min="0" max="0.95" step="0.05" value="${obj.userData.physicsBounciness !== undefined ? obj.userData.physicsBounciness : 0.5}" oninput="updateObjectProperties('phys-bounce', this.value)">
        </div>
      </div>
    `;
  }

  // Interaction Triggers Section
  const triggerType = obj.userData.triggerType || 'none';
  const triggerAction = obj.userData.triggerAction || 'sequence';
  const triggerParam = obj.userData.triggerParam || '';

  const triggersHtml = `
    <div class="inspector-section" style="border-top: 1px dashed var(--border-color); padding-top: 10px; margin-top: 12px;">
      <h5>⚡ Interaction Triggers</h5>
      <div class="inspector-field">
        <label>Trigger Event Type</label>
        <select onchange="updateObjectProperties('trigger-type', this.value)" style="width: 100%; background: #0c1023; border: 1px solid var(--border-color); border-radius: 4px; padding: 6px; color: var(--text-primary); font-size: 0.72rem; outline: none; margin-top: 4px;">
          <option value="none" ${triggerType === 'none' ? 'selected' : ''}>None (No Trigger)</option>
          <option value="click" ${triggerType === 'click' ? 'selected' : ''}>On Click (Left Click)</option>
          <option value="collision" ${triggerType === 'collision' ? 'selected' : ''}>On Collision (Player Intersection)</option>
        </select>
      </div>
      <div class="inspector-field" style="margin-top: 8px;">
        <label>Action to Execute</label>
        <select onchange="updateObjectProperties('trigger-action', this.value)" style="width: 100%; background: #0c1023; border: 1px solid var(--border-color); border-radius: 4px; padding: 6px; color: var(--text-primary); font-size: 0.72rem; outline: none; margin-top: 4px;">
          <option value="sequence" ${triggerAction === 'sequence' ? 'selected' : ''}>🎬 Play Sequence Timeline</option>
          <option value="blast" ${triggerAction === 'blast' ? 'selected' : ''}>💥 Radial Physics Blast Force</option>
          <option value="jump" ${triggerAction === 'jump' ? 'selected' : ''}>🦘 Vertical Jump Impulse</option>
          <option value="color" ${triggerAction === 'color' ? 'selected' : ''}>🎨 Randomize Mesh Color</option>
          <option value="light" ${triggerAction === 'light' ? 'selected' : ''}>💡 Toggle Scene Lights</option>
          <option value="sound" ${triggerAction === 'sound' ? 'selected' : ''}>🎵 Synthesizer Sound Beep</option>
          <option value="terminal" ${triggerAction === 'terminal' ? 'selected' : ''}>🐚 SSH Terminal CLI Command</option>
        </select>
      </div>
      <div class="inspector-field" style="margin-top: 8px;">
        <label>Action Parameter / Value</label>
        <input type="text" value="${triggerParam}" oninput="updateObjectProperties('trigger-param', this.value)" placeholder="e.g. 500, git status, PointLight 1" style="width: 100%; background: #0c1023; border: 1px solid var(--border-color); border-radius: 4px; padding: 6px; color: var(--text-primary); font-size: 0.72rem; outline: none;">
      </div>
      <span class="form-helper" style="margin-top: 4px;">Define events that run interactive sequences or CLI commands on click/collision.</span>
    </div>
  `;

  form.innerHTML = headerHtml + transformHtml + specificHtml + autoSpinHtml + triggersHtml;
  lucide.createIcons();
}

function updateObjectProperties(key, val) {
  if (!builderSelected) return;

  const floatVal = parseFloat(val);

  switch (key) {
    case 'name':
      // Avoid blank names
      if (val.trim()) {
        builderSelected.name = val.trim();
        const label = document.getElementById('selected-object-label');
        if (label) label.textContent = val.trim();
        rebuildOutliner();
      }
      break;
    case 'pos-x': if (!isNaN(floatVal)) builderSelected.position.x = floatVal; break;
    case 'pos-y': if (!isNaN(floatVal)) builderSelected.position.y = floatVal; break;
    case 'pos-z': if (!isNaN(floatVal)) builderSelected.position.z = floatVal; break;
    case 'rot-x': if (!isNaN(floatVal)) builderSelected.rotation.x = floatVal * Math.PI / 180; break;
    case 'rot-y': if (!isNaN(floatVal)) builderSelected.rotation.y = floatVal * Math.PI / 180; break;
    case 'rot-z': if (!isNaN(floatVal)) builderSelected.rotation.z = floatVal * Math.PI / 180; break;
    case 'scale-x': if (!isNaN(floatVal) && floatVal > 0) builderSelected.scale.x = floatVal; break;
    case 'scale-y': if (!isNaN(floatVal) && floatVal > 0) builderSelected.scale.y = floatVal; break;
    case 'scale-z': if (!isNaN(floatVal) && floatVal > 0) builderSelected.scale.z = floatVal; break;
    
    // Spin rates
    case 'spin-x': if (!isNaN(floatVal)) builderSelected.userData.autoSpinX = floatVal; break;
    case 'spin-y': if (!isNaN(floatVal)) builderSelected.userData.autoSpinY = floatVal; break;
    case 'spin-z': if (!isNaN(floatVal)) builderSelected.userData.autoSpinZ = floatVal; break;

    // Material
    case 'mat-color': {
      const m = builderSelected.material || (builderSelected.userData && builderSelected.userData.groupMaterial);
      if (m) m.color.set(val);
      break;
    }
    case 'mat-rough': {
      const m = builderSelected.material || (builderSelected.userData && builderSelected.userData.groupMaterial);
      if (m && !isNaN(floatVal)) m.roughness = floatVal;
      break;
    }
    case 'mat-metal': {
      const m = builderSelected.material || (builderSelected.userData && builderSelected.userData.groupMaterial);
      if (m && !isNaN(floatVal)) m.metalness = floatVal;
      break;
    }
    case 'mat-opacity': {
      const m = builderSelected.material || (builderSelected.userData && builderSelected.userData.groupMaterial);
      if (m && !isNaN(floatVal)) {
        m.opacity = floatVal;
        m.transparent = floatVal < 1.0;
      }
      break;
    }
    case 'mat-wireframe': {
      const m = builderSelected.material || (builderSelected.userData && builderSelected.userData.groupMaterial);
      if (m) m.wireframe = val;
      break;
    }
    case 'mat-emissive-color': {
      const m = builderSelected.material || (builderSelected.userData && builderSelected.userData.groupMaterial);
      if (m) m.emissive.set(val);
      break;
    }
    case 'mat-emissive-intensity': {
      const m = builderSelected.material || (builderSelected.userData && builderSelected.userData.groupMaterial);
      if (m && !isNaN(floatVal)) m.emissiveIntensity = floatVal;
      break;
    }

    // Light
    case 'light-intensity':
      const pl = builderSelected.children.find(c => c.isPointLight);
      const sl = builderSelected.children.find(c => c.isSpotLight);
      const dl = builderSelected.children.find(c => c.isDirectionalLight);
      if (pl && !isNaN(floatVal)) pl.intensity = floatVal;
      if (sl && !isNaN(floatVal)) sl.intensity = floatVal;
      if (dl && !isNaN(floatVal)) dl.intensity = floatVal;
      break;
    case 'light-distance':
      const pld = builderSelected.children.find(c => c.isPointLight || c.isSpotLight);
      if (pld && !isNaN(floatVal)) {
        pld.distance = floatVal;
        if (builderSelected.userData.helper) {
          builderSelected.userData.helper.update();
        }
      }
      break;
    case 'light-color':
      const plc = builderSelected.children.find(c => c.isPointLight || c.isSpotLight || c.isDirectionalLight);
      if (plc) {
        plc.color.set(val);
        const bulb = builderSelected.children.find(c => c.isMesh);
        if (bulb) bulb.material.color.set(val);
        if (builderSelected.userData.helper) {
          builderSelected.userData.helper.update();
        }
      }
      break;
    case 'light-spot-angle':
      const sl_angle = builderSelected.children.find(c => c.isSpotLight);
      if (sl_angle && !isNaN(floatVal)) {
        sl_angle.angle = floatVal * Math.PI / 180;
        if (builderSelected.userData.helper) {
          builderSelected.userData.helper.update();
        }
      }
      break;
    case 'light-spot-penumbra':
      const sl_pen = builderSelected.children.find(c => c.isSpotLight);
      if (sl_pen && !isNaN(floatVal)) {
        sl_pen.penumbra = floatVal;
        if (builderSelected.userData.helper) {
          builderSelected.userData.helper.update();
        }
      }
      break;

    // Animation Easing preset
    case 'anim-ease':
      builderSelected.userData.interpolationMode = val;
      break;

    // Procedural Shader Textures
    case 'mat-texture-type':
      if (builderSelected && builderSelected.material) {
        const colorHex = '#' + builderSelected.material.color.getHexString();
        if (val === 'solid') {
          builderSelected.material.map = null;
        } else {
          builderSelected.material.map = generateProceduralTexture(val, colorHex);
        }
        builderSelected.material.needsUpdate = true;
        builderSelected.userData.textureType = val;
      }
      break;

    // Emissive glowing pulsation animation
    case 'mat-glow-pulse':
      builderSelected.userData.glowPulse = val;
      if (builderSelected.material && builderSelected.material.emissive) {
        if (builderSelected.userData.baseEmissiveIntensity === undefined) {
          builderSelected.userData.baseEmissiveIntensity = builderSelected.material.emissiveIntensity || 1.0;
        }
      }
      break;

    // Basic sandbox physics configurations
    case 'phys-enabled':
      builderSelected.userData.physicsEnabled = val;
      break;
    case 'phys-bounce':
      if (!isNaN(floatVal)) {
        builderSelected.userData.physicsBounciness = floatVal;
      }
      break;

    case 'motion-preset':
      builderSelected.userData.motionPreset = val;
      // Store current position as base position for motion calculations
      builderSelected.userData.motionBaseY = builderSelected.position.y;
      builderSelected.userData.motionBaseX = builderSelected.position.x;
      builderSelected.userData.motionBaseZ = builderSelected.position.z;
      break;
    case 'motion-speed':
      builderSelected.userData.motionSpeed = floatVal;
      break;
    case 'motion-amplitude':
      builderSelected.userData.motionAmplitude = floatVal;
      break;

    // Sparks and Snowflake particle emitters properties
    case 'part-count':
      const intCount = parseInt(val);
      if (!isNaN(intCount)) {
        builderSelected.userData.particleCount = Math.max(10, Math.min(intCount, 500));
      }
      break;
    case 'part-speed':
      if (!isNaN(floatVal)) builderSelected.userData.particleSpeed = floatVal;
      break;
    case 'part-gravity':
      if (!isNaN(floatVal)) builderSelected.userData.particleGravity = floatVal;
      break;
    case 'part-size':
      if (!isNaN(floatVal)) builderSelected.userData.particleSize = floatVal;
      break;
    case 'part-color':
      builderSelected.userData.particleColor = val;
      break;
    case 'part-shape':
      builderSelected.userData.particleShape = val;
      break;
      
    // Triggers configuration properties
    case 'trigger-type':
      builderSelected.userData.triggerType = val;
      break;
    case 'trigger-action':
      builderSelected.userData.triggerAction = val;
      break;
    case 'trigger-param':
      builderSelected.userData.triggerParam = val;
      break;
  }

  // Auto-save property changes to VPS (skip rapid keypress fields to prevent spamming)
  if (builderSelected && key !== 'name' && !key.startsWith('pos-') && !key.startsWith('rot-') && !key.startsWith('scale-') && !key.startsWith('spin-') && !key.startsWith('part-')) {
    saveSceneToVPS();
  }
}

// Play Mode Toggles
function setBuilderPlayMode(play) {
  builderPlayMode = play;
  
  const btnEditor = document.getElementById('btn-editor-mode');
  const btnPlay = document.getElementById('btn-play-mode');
  const overlay = document.getElementById('play-mode-overlay');

  if (play) {
    btnEditor.classList.remove('active');
    btnPlay.classList.add('active');
    overlay.classList.remove('hidden');

    // Disable Orbit Camera controls
    if (builderControls) {
      builderControls.enabled = false;
    }

    // Detach transform controls gizmo in play mode
    if (builderTransformControls) {
      builderTransformControls.detach();
    }

    // Set initial tracking targeting
    if (builderSelected && builderControls) {
      builderControls.target.copy(builderSelected.position);
    }
    
    // Hide design lights helpers
    builderObjects.forEach(obj => {
      if (obj.userData && obj.userData.helper) {
        obj.userData.helper.visible = false;
      }
    });

    playerOnGround = true;
    playerVelocityY = 0;
  } else {
    btnEditor?.classList.add('active');
    btnPlay?.classList.remove('active');
    overlay?.classList.add('hidden');

    // Enable Orbit controls back
    if (builderControls) {
      builderControls.enabled = true;
    }

    // Reattach transform controls gizmo if object was selected
    if (builderTransformControls && builderSelected) {
      builderTransformControls.attach(builderSelected);
    }
    
    // Show helpers back
    builderObjects.forEach(obj => {
      if (obj.userData && obj.userData.helper) {
        obj.userData.helper.visible = true;
      }
    });
  }
}

// ==========================================================================
// 9.5. TRANSFORM GIZMOS, CAMERA VIEWS, AND MODEL UPLOAD HANDLERS
// ==========================================================================

// Transform Gizmo Mode Selector (Translate, Rotate, Scale)
function setGizmoMode(mode) {
  if (!builderTransformControls) return;
  builderTransformControls.setMode(mode);
  
  // Highlight active button in GUI overlay
  const btnTranslate = document.getElementById('btn-gizmo-translate');
  const btnRotate = document.getElementById('btn-gizmo-rotate');
  const btnScale = document.getElementById('btn-gizmo-scale');
  
  if (btnTranslate) btnTranslate.classList.toggle('active', mode === 'translate');
  if (btnRotate) btnRotate.classList.toggle('active', mode === 'rotate');
  if (btnScale) btnScale.classList.toggle('active', mode === 'scale');
}

function animateCharacterLimbs(obj, mp, time, speed, amplitude) {
  if (!obj || obj.userData.entityType !== 'character' || obj.children.length < 6) return;
  const lArm = obj.children[2];
  const rArm = obj.children[3];
  const lLeg = obj.children[4];
  const rLeg = obj.children[5];

  if (mp === 'walk' || mp === 'patrol') {
    const swingSpeed = speed * 6;
    const swingAngle = Math.sin(time * swingSpeed) * 0.45 * amplitude;
    lLeg.rotation.x = swingAngle;
    rLeg.rotation.x = -swingAngle;
    lArm.rotation.x = -swingAngle;
    rArm.rotation.x = swingAngle;
    lArm.rotation.z = 15 * Math.PI / 180;
    rArm.rotation.z = -15 * Math.PI / 180;
    lArm.rotation.y = 0;
    rArm.rotation.y = 0;
  } else if (mp === 'run') {
    const swingSpeed = speed * 10;
    const swingAngle = Math.sin(time * swingSpeed) * 0.75 * amplitude;
    lLeg.rotation.x = swingAngle;
    rLeg.rotation.x = -swingAngle;
    lArm.rotation.x = -swingAngle + 0.3;
    rArm.rotation.x = swingAngle + 0.3;
    lArm.rotation.z = 25 * Math.PI / 180;
    rArm.rotation.z = -25 * Math.PI / 180;
    lArm.rotation.y = -10 * Math.PI / 180;
    rArm.rotation.y = 10 * Math.PI / 180;
  } else if (mp === 'orbit') {
    const swingSpeed = speed * 8;
    const swingAngle = Math.sin(time * swingSpeed) * 0.55 * amplitude;
    lLeg.rotation.x = swingAngle;
    rLeg.rotation.x = -swingAngle;
    lArm.rotation.x = -swingAngle;
    rArm.rotation.x = swingAngle;
    lArm.rotation.z = 20 * Math.PI / 180;
    rArm.rotation.z = -20 * Math.PI / 180;
  } else if (mp === 'bounce') {
    lLeg.rotation.x = 0.2;
    rLeg.rotation.x = 0.2;
    lArm.rotation.z = (Math.sin(time * speed * 3) * 0.3 + 0.3);
    rArm.rotation.z = -(Math.sin(time * speed * 3) * 0.3 + 0.3);
  } else if (mp === 'float') {
    lLeg.rotation.x = Math.sin(time * 2) * 0.1;
    rLeg.rotation.x = Math.cos(time * 2) * 0.1;
    lArm.rotation.x = Math.sin(time * 2) * 0.15;
    rArm.rotation.x = Math.cos(time * 2) * 0.15;
    lArm.rotation.z = 30 * Math.PI / 180 + Math.sin(time) * 0.05;
    rArm.rotation.z = -30 * Math.PI / 180 - Math.sin(time) * 0.05;
  } else {
    lLeg.rotation.x = 0;
    rLeg.rotation.x = 0;
    lArm.rotation.x = 0;
    rArm.rotation.x = 0;
    lArm.rotation.z = 15 * Math.PI / 180;
    rArm.rotation.z = -15 * Math.PI / 180;
    lArm.rotation.y = 0;
    rArm.rotation.y = 0;
  }
}

function focusCameraOnSelected() {
  if (!builderSelected || !builderControls || !builderCamera) return;

  // Compute bounding box of selected object
  const box = new THREE.Box3().setFromObject(builderSelected);
  const center = new THREE.Vector3();
  box.getCenter(center);

  const size = new THREE.Vector3();
  box.getSize(size);

  const maxDim = Math.max(size.x, size.y, size.z);
  const fov = builderCamera.fov * (Math.PI / 180);
  let cameraDistance = Math.abs(maxDim / (2 * Math.tan(fov / 2)));

  // Add padding so the object is fully framed nicely
  cameraDistance = Math.max(cameraDistance * 1.5, 0.8);

  // Position camera relative to the center
  const direction = new THREE.Vector3().subVectors(builderCamera.position, center);
  if (direction.lengthSq() < 0.01) {
    // If camera is exactly at center, offset it
    direction.set(1, 1, 1);
  }
  direction.normalize();

  builderCamera.position.copy(center).addScaledVector(direction, cameraDistance);

  // Update OrbitControls target to center of the object
  builderControls.target.copy(center);

  // Set minDistance dynamically to prevent zooming inside the object
  builderControls.minDistance = Math.max(maxDim * 0.5 + 0.05, 0.05);

  builderControls.update();

  if (builderRenderer && builderScene) {
    builderRenderer.render(builderScene, builderCamera);
  }
}

// Camera Angles Snapper (Top, Front, Side, Orbit)
function setBuilderCameraView(view) {
  if (!builderCamera || !builderControls) return;
  
  const target = builderSelected ? builderSelected.position.clone() : new THREE.Vector3(0, 1, 0);
  const distance = 10;
  
  if (view === 'perspective') {
    builderCamera.position.set(target.x + 6, target.y + 6, target.z + 10);
    builderControls.maxPolarAngle = Math.PI / 2 - 0.01;
  } else if (view === 'top') {
    builderCamera.position.set(target.x, target.y + distance, target.z);
    builderControls.maxPolarAngle = Math.PI;
  } else if (view === 'front') {
    builderCamera.position.set(target.x, target.y, target.z + distance);
    builderControls.maxPolarAngle = Math.PI;
  } else if (view === 'side') {
    builderCamera.position.set(target.x + distance, target.y, target.z);
    builderControls.maxPolarAngle = Math.PI;
  }
  
  builderControls.target.copy(target);
  builderControls.update();
  
  // Update UI active buttons
  const viewButtons = ['perspective', 'top', 'front', 'side'];
  viewButtons.forEach(v => {
    const btn = document.getElementById(`btn-cam-${v}`);
    if (btn) {
      if (v === view) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    }
  });
}

// Binary ArrayBuffer helper to Base64 (for publishing custom meshes in standalone HTML)
function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

// Base64 string back to ArrayBuffer (for restoring saved GLTF/GLB models)
function base64ToArrayBuffer(base64) {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

// Handler for importing designer's custom model file
function handleBuilderFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  
  const fileName = file.name;
  const ext = fileName.split('.').pop().toLowerCase();
  
  const statusLabel = document.getElementById('selected-object-label');
  if (statusLabel) {
    statusLabel.textContent = `Importing ${fileName}...`;
  }
  
  const reader = new FileReader();
  
  if (ext === 'gltf' || ext === 'glb') {
    reader.onload = function(e) {
      const arrayBuffer = e.target.result;
      const loader = new THREE.GLTFLoader();
      const dracoLoader = new THREE.DRACOLoader();
      dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.4.3/');
      loader.setDRACOLoader(dracoLoader);
      
      loader.parse(arrayBuffer, '', function(gltf) {
        const model = gltf.scene;
        model.position.set(0, 0.5, 0);
        model.name = fileName.replace(/\.[^/.]+$/, "") + `_${builderObjects.length + 1}`;
        
        model.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            if (child.material) {
              child.material.side = THREE.DoubleSide;
            }
          }
        });
        
        const base64Content = arrayBufferToBase64(arrayBuffer);
        model.userData = {
          autoSpinX: 0,
          autoSpinY: 0,
          autoSpinZ: 0,
          uploadedFileContent: base64Content,
          uploadedFormat: ext
        };
        
        builderScene.add(model);
        builderObjects.push(model);
        
        rebuildOutliner();
        selectBuilderObject(model);
        
        if (statusLabel) {
          statusLabel.textContent = `Loaded ${model.name}`;
        }
      }, function(error) {
        console.error("Error parsing GLTF/GLB:", error);
        alert("Failed to load GLTF/GLB model. Please check file format.");
      });
    };
    reader.readAsArrayBuffer(file);
  } else if (ext === 'obj') {
    reader.onload = function(e) {
      const text = e.target.result;
      const loader = new THREE.OBJLoader();
      
      try {
        const model = loader.parse(text);
        model.position.set(0, 0.5, 0);
        model.name = fileName.replace(/\.[^/.]+$/, "") + `_${builderObjects.length + 1}`;
        
        model.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            if (!child.material || (Array.isArray(child.material) && child.material.length === 0)) {
              child.material = new THREE.MeshStandardMaterial({
                color: 0x818cf8,
                roughness: 0.4,
                metalness: 0.1
              });
            }
          }
        });
        
        const base64Content = window.btoa(unescape(encodeURIComponent(text)));
        model.userData = {
          autoSpinX: 0,
          autoSpinY: 0,
          autoSpinZ: 0,
          uploadedFileContent: base64Content,
          uploadedFormat: 'obj'
        };
        
        builderScene.add(model);
        builderObjects.push(model);
        
        rebuildOutliner();
        selectBuilderObject(model);
        
        if (statusLabel) {
          statusLabel.textContent = `Loaded ${model.name}`;
        }
      } catch (error) {
        console.error("Error parsing OBJ:", error);
        alert("Failed to load OBJ model. Please check file format.");
      }
    };
    reader.readAsText(file);
  } else {
    alert("Unsupported file format! Please select a .gltf, .glb, or .obj file.");
  }
}

// ==========================================================================
// 9.6. GRID SNAPPING, CLONING, PRESETS, AND PROJECTS LOCAL STORAGE
// ==========================================================================

let gizmoSnapping = false;
let snapTranslationValue = 0.5;
let snapRotationValue = Math.PI / 12; // 15 degrees
let snapScaleValue = 0.1;

// Snapping switcher
function toggleGizmoSnapping() {
  gizmoSnapping = !gizmoSnapping;
  const btn = document.getElementById('btn-gizmo-snap');
  if (btn) {
    btn.classList.toggle('active', gizmoSnapping);
  }
  updateGizmoSnapping();
}

function updateGizmoSnapping() {
  if (!builderTransformControls) return;
  if (gizmoSnapping) {
    builderTransformControls.setTranslationSnap(snapTranslationValue);
    builderTransformControls.setRotationSnap(snapRotationValue);
    builderTransformControls.setScaleSnap(snapScaleValue);
  } else {
    builderTransformControls.setTranslationSnap(null);
    builderTransformControls.setRotationSnap(null);
    builderTransformControls.setScaleSnap(null);
  }
}

// Material preset shader application
function applyMaterialPreset(preset) {
  if (!builderSelected || !builderSelected.material) return;
  
  const mat = builderSelected.material;
  mat.transparent = false;
  mat.opacity = 1.0;
  mat.wireframe = false;
  if (mat.emissive) {
    mat.emissive.setHex(0x000000);
    mat.emissiveIntensity = 0.0;
  }
  
  switch(preset) {
    case 'gold':
      mat.color.setHex(0xffd700);
      mat.roughness = 0.15;
      mat.metalness = 0.9;
      break;
    case 'chrome':
      mat.color.setHex(0xffffff);
      mat.roughness = 0.02;
      mat.metalness = 1.0;
      break;
    case 'glass':
      mat.color.setHex(0xffffff);
      mat.roughness = 0.05;
      mat.metalness = 0.1;
      mat.opacity = 0.3;
      mat.transparent = true;
      break;
    case 'cyberneon':
      mat.color.setHex(0xff007f);
      if (mat.emissive) {
        mat.emissive.setHex(0xff007f);
        mat.emissiveIntensity = 2.0;
      }
      mat.roughness = 0.2;
      mat.metalness = 0.1;
      break;
    case 'hologram':
      mat.color.setHex(0x38bdf8);
      if (mat.emissive) {
        mat.emissive.setHex(0x38bdf8);
        mat.emissiveIntensity = 1.0;
      }
      mat.wireframe = true;
      mat.transparent = true;
      mat.opacity = 0.6;
      break;
    case 'matte':
      mat.color.setHex(0x818cf8);
      mat.roughness = 0.9;
      mat.metalness = 0.0;
      break;
  }
  
  buildInspectorFields(builderSelected);
}

// Clone builder objects
function cloneBuilderObject(originalObj) {
  if (!originalObj) return;

  let clonedMesh;
  const isLight = originalObj.name.startsWith('PointLight') || originalObj.name.startsWith('SpotLight') || originalObj.name.startsWith('SunLight');

  if (isLight) {
    clonedMesh = new THREE.Group();
    originalObj.children.forEach(child => {
      if (child.isMesh) {
        clonedMesh.add(new THREE.Mesh(child.geometry.clone(), child.material.clone()));
      } else if (child.isPointLight) {
        const pl = new THREE.PointLight(child.color.getHex(), child.intensity, child.distance);
        pl.castShadow = child.castShadow;
        clonedMesh.add(pl);
        const helper = new THREE.PointLightHelper(pl, 0.3, 0x818cf8);
        clonedMesh.add(helper);
        clonedMesh.userData.helper = helper;
      } else if (child.isSpotLight) {
        const sl = new THREE.SpotLight(child.color.getHex(), child.intensity, child.distance, child.angle, child.penumbra, child.decay);
        sl.castShadow = child.castShadow;
        clonedMesh.add(sl);
        clonedMesh.add(sl.target);
        const helper = new THREE.SpotLightHelper(sl);
        clonedMesh.add(helper);
        clonedMesh.userData.helper = helper;
      } else if (child.isDirectionalLight) {
        const dl = new THREE.DirectionalLight(child.color.getHex(), child.intensity);
        dl.castShadow = child.castShadow;
        clonedMesh.add(dl);
        const helper = new THREE.DirectionalLightHelper(dl, 0.5, child.color.getHex());
        clonedMesh.add(helper);
        clonedMesh.userData.helper = helper;
      }
    });
  } else if (originalObj.userData && originalObj.userData.uploadedFileContent) {
    clonedMesh = originalObj.clone();
  } else {
    clonedMesh = new THREE.Mesh(originalObj.geometry.clone(), originalObj.material.clone());
  }

  clonedMesh.position.copy(originalObj.position).add(new THREE.Vector3(1.2, 0, 1.2)); // offset slightly
  clonedMesh.rotation.copy(originalObj.rotation);
  clonedMesh.scale.copy(originalObj.scale);
  clonedMesh.castShadow = originalObj.castShadow;
  clonedMesh.receiveShadow = originalObj.receiveShadow;

  let baseName = originalObj.name.replace(/_\d+$/, "");
  clonedMesh.name = `${baseName}_${builderObjects.length + 1}`;

  clonedMesh.userData = JSON.parse(JSON.stringify(originalObj.userData || {}));
  if (originalObj.userData && originalObj.userData.uploadedFileContent) {
    clonedMesh.userData.uploadedFileContent = originalObj.userData.uploadedFileContent;
    clonedMesh.userData.uploadedFormat = originalObj.userData.uploadedFormat;
  }

  builderScene.add(clonedMesh);
  builderObjects.push(clonedMesh);

  rebuildOutliner();
  selectBuilderObject(clonedMesh);
  saveSceneToVPS();
}

// Environment config modifiers
function toggleGridVisibility(visible) {
  if (!builderScene) return;
  const grid = builderScene.children.find(c => c.isGridHelper);
  if (grid) grid.visible = visible;
}

// Custom ambient/fog update
function updateEnvironment(type, val) {
  if (!builderScene) return;
  if (type === 'ambient') {
    const ambient = builderScene.children.find(c => c.isAmbientLight);
    if (ambient) ambient.intensity = parseFloat(val);
  } else if (type === 'fog-density') {
    if (builderScene.fog) builderScene.fog.density = parseFloat(val);
  } else if (type === 'fog-color') {
    if (builderScene.fog) builderScene.fog.color.set(val);
    builderScene.background.set(new THREE.Color(val));
    if (builderRenderer) builderRenderer.setClearColor(val);
  }
}

// Project Serialization & Local Storage Saving
function saveProjectLocal() {
  const serialized = builderObjects.map(obj => {
    const isLight = obj.name.startsWith('PointLight') || obj.name.startsWith('SpotLight') || obj.name.startsWith('SunLight');
    let type = 'cube';
    
    if (obj.userData && obj.userData.uploadedFileContent) {
      type = 'custom';
    } else if (obj.userData && obj.userData.isParticleEmitter) {
      type = 'particle';
    } else {
      if (obj.name.startsWith('Sphere')) type = 'sphere';
      if (obj.name.startsWith('Cylinder')) type = 'cylinder';
      if (obj.name.startsWith('Cone')) type = 'cone';
      if (obj.name.startsWith('HexBall')) type = 'hexagon';
      if (obj.name.startsWith('TorusKnot')) type = 'torusknot';
      else if (obj.name.startsWith('Torus')) type = 'torus';
      if (obj.name.startsWith('PointLight')) type = 'pointlight';
      if (obj.name.startsWith('SpotLight')) type = 'spotlight';
      if (obj.name.startsWith('SunLight')) type = 'directionallight';
    }

    let colorStr = '#818cf8';
    let roughness = 0.3;
    let metalness = 0.1;
    let opacity = 1.0;
    let wireframe = false;
    let emissiveHex = '#000000';
    let emissiveIntensity = 0.0;

    let lightType = 'point';
    let intensity = 1.5;
    let distance = 15;
    let spotAngle = Math.PI / 6;
    let spotPenumbra = 0.5;

    if (isLight) {
      const pl = obj.children.find(c => c.isPointLight);
      const sl = obj.children.find(c => c.isSpotLight);
      const dl = obj.children.find(c => c.isDirectionalLight);

      if (pl) {
        lightType = 'point';
        colorStr = '#' + pl.color.getHexString();
        intensity = pl.intensity;
        distance = pl.distance;
      } else if (sl) {
        lightType = 'spot';
        colorStr = '#' + sl.color.getHexString();
        intensity = sl.intensity;
        distance = sl.distance;
        spotAngle = sl.angle;
        spotPenumbra = sl.penumbra;
      } else if (dl) {
        lightType = 'directional';
        colorStr = '#' + dl.color.getHexString();
        intensity = dl.intensity;
      }
    } else if (obj.material) {
      colorStr = '#' + obj.material.color.getHexString();
      roughness = obj.material.roughness;
      metalness = obj.material.metalness;
      opacity = obj.material.opacity;
      wireframe = obj.material.wireframe;
      if (obj.material.emissive) {
        emissiveHex = '#' + obj.material.emissive.getHexString();
        emissiveIntensity = obj.userData.baseEmissiveIntensity !== undefined ? obj.userData.baseEmissiveIntensity : obj.material.emissiveIntensity;
      }
    }

    return {
      name: obj.name,
      type,
      uuid: obj.uuid,
      position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
      rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
      scale: { x: obj.scale.x, y: obj.scale.y, z: obj.scale.z },
      color: colorStr,
      roughness,
      metalness,
      opacity,
      wireframe,
      emissiveColor: emissiveHex,
      emissiveIntensity,
      autoSpinX: obj.userData.autoSpinX || 0,
      autoSpinY: obj.userData.autoSpinY || 0,
      autoSpinZ: obj.userData.autoSpinZ || 0,
      isLight,
      lightType,
      lightIntensity: intensity,
      lightDistance: distance,
      lightSpotAngle: spotAngle,
      lightSpotPenumbra: spotPenumbra,
      uploadedFileContent: (obj.userData && obj.userData.uploadedFileContent) ? obj.userData.uploadedFileContent : null,
      uploadedFormat: (obj.userData && obj.userData.uploadedFormat) ? obj.userData.uploadedFormat : null,

      // New properties
      physicsEnabled: obj.userData.physicsEnabled || false,
      physicsBounciness: obj.userData.physicsBounciness !== undefined ? obj.userData.physicsBounciness : 0.5,
      physicsMass: obj.userData.physicsMass !== undefined ? obj.userData.physicsMass : 1.0,
      textureType: obj.userData.textureType || 'solid',
      glowPulse: obj.userData.glowPulse || 'none',
      interpolationMode: obj.userData.interpolationMode || 'linear',
      
      // Particle properties
      isParticleEmitter: obj.userData.isParticleEmitter || false,
      particleCount: obj.userData.particleCount || 100,
      particleSpeed: obj.userData.particleSpeed || 0.05,
      particleGravity: obj.userData.particleGravity !== undefined ? obj.userData.particleGravity : 0.001,
      particleSize: obj.userData.particleSize || 0.15,
      particleColor: obj.userData.particleColor || '#ff5500',
      particleShape: obj.userData.particleShape || 'spark'
    };
  });

  const projectData = {
    entities: serialized,
    keyframes: timelineKeyframes,
    ambientIntensity: builderScene.children.find(c => c.isAmbientLight) ? builderScene.children.find(c => c.isAmbientLight).intensity : 0.35,
    fogColor: builderScene.fog ? '#' + builderScene.fog.color.getHexString() : '#05070f',
    fogDensity: builderScene.fog ? builderScene.fog.density : 0.015,
    currentTheme: builderScene.userData.currentTheme || 'default'
  };

  localStorage.setItem('worldtree_3d_project', JSON.stringify(projectData));
  alert('Project successfully saved to browser local storage!');
}

async function loadProjectLocal() {
  const raw = localStorage.getItem('worldtree_3d_project');
  if (!raw) {
    alert('No saved project found in local storage!');
    return;
  }

  const projectData = JSON.parse(raw);
  
  // Clean active particle systems to prevent leaks
  builderObjects.forEach(obj => {
    if (obj.userData && obj.userData.activeParticles) {
      obj.userData.activeParticles.forEach(p => {
        builderScene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
      });
    }
    builderScene.remove(obj);
  });
  builderObjects = [];
  
  if (builderTransformControls) builderTransformControls.detach();
  selectBuilderObject(null);

  const ambient = builderScene.children.find(c => c.isAmbientLight);
  if (ambient) ambient.intensity = projectData.ambientIntensity || 0.35;
  const envAmbInput = document.getElementById('env-ambient');
  if (envAmbInput) envAmbInput.value = projectData.ambientIntensity || 0.35;

  if (builderScene.fog) {
    builderScene.fog.color.set(projectData.fogColor || '#05070f');
    builderScene.fog.density = projectData.fogDensity || 0.015;
    const envDensityInput = document.getElementById('env-fog-density');
    const envColorInput = document.getElementById('env-fog-color');
    if (envDensityInput) envDensityInput.value = projectData.fogDensity || 0.015;
    if (envColorInput) envColorInput.value = projectData.fogColor || '#05070f';
  }

  // Restore skybox preset theme
  if (projectData.currentTheme) {
    changeEnvironmentTheme(projectData.currentTheme);
    const selectEl = document.getElementById('env-theme-preset');
    if (selectEl) selectEl.value = projectData.currentTheme;
  } else {
    changeEnvironmentTheme('default');
  }

  timelineKeyframes = projectData.keyframes || {};
  updateTimelineTicks();

  for (const ent of projectData.entities) {
    await restoreBuilderEntity(ent);
  }

  rebuildOutliner();
  alert('Project successfully loaded from local storage!');
}

async function restoreBuilderEntity(ent) {
  return new Promise((resolve) => {
    let meshObj;
    const colorVal = parseInt(ent.color.replace('#', '0x'));
    
    if (ent.isLight) {
      meshObj = new THREE.Group();
      if (ent.lightType === 'spot') {
        const lightGeo = new THREE.ConeGeometry(0.2, 0.4, 16);
        lightGeo.rotateX(Math.PI / 2);
        const lightMat = new THREE.MeshBasicMaterial({ color: colorVal });
        meshObj.add(new THREE.Mesh(lightGeo, lightMat));

        const sl = new THREE.SpotLight(colorVal, ent.lightIntensity, ent.lightDistance, ent.lightSpotAngle || Math.PI/6, ent.lightSpotPenumbra || 0.5, 1);
        sl.castShadow = true;
        sl.target.position.set(0, 0, 0);
        meshObj.add(sl);
        meshObj.add(sl.target);
        
        const helper = new THREE.SpotLightHelper(sl);
        meshObj.add(helper);
        meshObj.userData.helper = helper;
      } else if (ent.lightType === 'directional') {
        const lightGeo = new THREE.SphereGeometry(0.2, 16, 16);
        const lightMat = new THREE.MeshBasicMaterial({ color: colorVal });
        meshObj.add(new THREE.Mesh(lightGeo, lightMat));

        const dl = new THREE.DirectionalLight(colorVal, ent.lightIntensity);
        dl.castShadow = true;
        meshObj.add(dl);

        const helper = new THREE.DirectionalLightHelper(dl, 0.5, colorVal);
        meshObj.add(helper);
        meshObj.userData.helper = helper;
      } else {
        const lightGeo = new THREE.SphereGeometry(0.18, 16, 16);
        const lightMat = new THREE.MeshBasicMaterial({ color: colorVal });
        meshObj.add(new THREE.Mesh(lightGeo, lightMat));
        
        const pl = new THREE.PointLight(colorVal, ent.lightIntensity, ent.lightDistance);
        pl.castShadow = true;
        meshObj.add(pl);

        const helper = new THREE.PointLightHelper(pl, 0.3, 0x818cf8);
        meshObj.add(helper);
        meshObj.userData.helper = helper;
      }
      setupRestoredEntity(meshObj, ent);
      resolve();
    } else if (ent.type === 'custom') {
      if (ent.modelUrl) {
        const url = ent.modelUrl;
        const format = url.toLowerCase().endsWith('.obj') ? 'obj' : 'gltf';
        if (format === 'gltf') {
          const loader = new THREE.GLTFLoader();
          loader.load(url, (gltf) => {
            meshObj = gltf.scene;
            setupRestoredEntity(meshObj, ent);
            resolve();
          }, undefined, (err) => {
            console.error("Error loading restored GLTF from URL:", err);
            resolve();
          });
        } else {
          const loader = new THREE.OBJLoader();
          loader.load(url, (objMesh) => {
            meshObj = objMesh;
            meshObj.traverse((child) => {
              if (child.isMesh && (!child.material || (Array.isArray(child.material) && child.material.length === 0))) {
                child.material = new THREE.MeshStandardMaterial({ color: colorVal });
              }
            });
            setupRestoredEntity(meshObj, ent);
            resolve();
          }, undefined, (err) => {
            console.error("Error loading restored OBJ from URL:", err);
            resolve();
          });
        }
      } else {
        const format = ent.uploadedFormat;
        const content = ent.uploadedFileContent;
        if (format === 'gltf' || format === 'glb') {
          const arrayBuffer = base64ToArrayBuffer(content);
          const loader = new THREE.GLTFLoader();
          loader.parse(arrayBuffer, '', (gltf) => {
            meshObj = gltf.scene;
            setupRestoredEntity(meshObj, ent);
            resolve();
          }, (err) => {
            console.error(err);
            resolve();
          });
        } else if (format === 'obj') {
          try {
            const text = atob(content);
            const loader = new THREE.OBJLoader();
            meshObj = loader.parse(text);
            meshObj.traverse((child) => {
              if (child.isMesh && (!child.material || (Array.isArray(child.material) && child.material.length === 0))) {
                child.material = new THREE.MeshStandardMaterial({ color: colorVal });
              }
            });
            setupRestoredEntity(meshObj, ent);
          } catch(e) {
            console.error(e);
          }
          resolve();
        } else {
          resolve();
        }
      }
    } else if (ent.type === 'video') {
      meshObj = spawnVideoScreen(ent.videoUrl, true);
      setupRestoredEntity(meshObj, ent);
      resolve();
    } else if (ent.type === 'audio') {
      meshObj = spawnSpatialSpeaker(ent.audioUrl, true);
      setupRestoredEntity(meshObj, ent);
      resolve();
    } else if (ent.type === 'particle') {
      meshObj = createParticleEmitterGroup();
      setupRestoredEntity(meshObj, ent);
      resolve();
    } else {
      let geo;
      switch (ent.type) {
        case 'cube': geo = new THREE.BoxGeometry(1, 1, 1); break;
        case 'sphere': geo = new THREE.SphereGeometry(0.6, 32, 32); break;
        case 'cylinder': geo = new THREE.CylinderGeometry(0.5, 0.5, 1.5, 32); break;
        case 'cone': geo = new THREE.ConeGeometry(0.6, 1.2, 32); break;
        case 'hexagon': geo = new THREE.IcosahedronGeometry(0.7, 1); break;
        case 'torus': geo = new THREE.TorusGeometry(0.5, 0.16, 16, 100); break;
        case 'torusknot': geo = new THREE.TorusKnotGeometry(0.4, 0.12, 64, 8); break;
      }
      const mat = new THREE.MeshStandardMaterial({
        color: colorVal,
        roughness: ent.roughness,
        metalness: ent.metalness,
        opacity: ent.opacity,
        transparent: ent.opacity < 1.0,
        wireframe: ent.wireframe
      });
      if (ent.emissiveColor && ent.emissiveColor !== '#000000') {
        mat.emissive.set(ent.emissiveColor);
        mat.emissiveIntensity = ent.emissiveIntensity || 0.0;
      }
      meshObj = new THREE.Mesh(geo, mat);

      if (ent.type === 'hexagon') {
        const wireGeo = new THREE.IcosahedronGeometry(0.705, 1);
        const wireMat = new THREE.MeshBasicMaterial({ color: 0x818cf8, wireframe: true, transparent: true, opacity: 0.5 });
        meshObj.add(new THREE.Mesh(wireGeo, wireMat));
      }
      setupRestoredEntity(meshObj, ent);
      resolve();
    }
  });
}

function setupRestoredEntity(meshObj, ent) {
  meshObj.name = ent.name;
  meshObj.uuid = ent.uuid;
  meshObj.position.set(ent.position.x, ent.position.y, ent.position.z);
  meshObj.rotation.set(ent.rotation.x, ent.rotation.y, ent.rotation.z);
  meshObj.scale.set(ent.scale.x, ent.scale.y, ent.scale.z);
  meshObj.castShadow = true;
  meshObj.receiveShadow = true;
  
  meshObj.userData = {
    autoSpinX: ent.autoSpinX || 0,
    autoSpinY: ent.autoSpinY || 0,
    autoSpinZ: ent.autoSpinZ || 0,
    uploadedFileContent: ent.uploadedFileContent || null,
    uploadedFormat: ent.uploadedFormat || null,
    
    // New fields
    physicsEnabled: ent.physicsEnabled || false,
    physicsBounciness: ent.physicsBounciness !== undefined ? ent.physicsBounciness : 0.5,
    physicsMass: ent.physicsMass !== undefined ? ent.physicsMass : 1.0,
    textureType: ent.textureType || 'solid',
    glowPulse: ent.glowPulse || 'none',
    baseEmissiveIntensity: ent.emissiveIntensity || 0.0,
    interpolationMode: ent.interpolationMode || 'linear',
    
    // Media fields
    videoUrl: ent.videoUrl || null,
    videoElement: meshObj.userData ? meshObj.userData.videoElement : null,
    audioUrl: ent.audioUrl || null,
    soundSource: meshObj.userData ? meshObj.userData.soundSource : null,
    modelUrl: ent.modelUrl || null,
    type: ent.type || null,

    // Triggers fields
    triggerType: ent.triggerType || 'none',
    triggerAction: ent.triggerAction || 'sequence',
    triggerParam: ent.triggerParam || '',
    
    // Particle emitter data
    isParticleEmitter: ent.isParticleEmitter || false,
    particleCount: ent.particleCount || 100,
    particleSpeed: ent.particleSpeed || 0.05,
    particleGravity: ent.particleGravity !== undefined ? ent.particleGravity : 0.001,
    particleSize: ent.particleSize || 0.15,
    particleColor: ent.particleColor || '#ff5500',
    particleShape: ent.particleShape || 'spark',
    activeParticles: []
  };

  // Re-apply procedural shader texture if active
  if (ent.textureType && ent.textureType !== 'solid' && meshObj.material) {
    meshObj.material.map = generateProceduralTexture(ent.textureType, ent.color);
    meshObj.material.needsUpdate = true;
  }

  builderScene.add(meshObj);
  builderObjects.push(meshObj);
}

// Timeline Slider Adjustments
function onTimelineSliderChange(val) {
  timelineFrame = parseInt(val);
  document.getElementById('timeline-frame-counter').textContent = `Frame: ${timelineFrame} / 100`;

  // Apply interpolation keyframe transforms
  applyKeyframeInterpolation();
}

function addTimelineKeyframe() {
  if (!builderSelected) {
    alert("Select an object to add a keyframe!");
    return;
  }

  const uuid = builderSelected.uuid;
  if (!timelineKeyframes[uuid]) {
    timelineKeyframes[uuid] = {};
  }

  // Record values
  timelineKeyframes[uuid][timelineFrame] = {
    position: builderSelected.position.clone(),
    rotation: builderSelected.rotation.clone(),
    scale: builderSelected.scale.clone()
  };

  updateTimelineTicks();
}

function clearTimelineKeyframes() {
  if (builderSelected) {
    delete timelineKeyframes[builderSelected.uuid];
  } else {
    timelineKeyframes = {};
  }
  updateTimelineTicks();
}

function updateTimelineTicks() {
  const container = document.getElementById('timeline-ticks-container');
  if (!container) return;

  container.innerHTML = '';
  
  // Read all keyframes for current selected object
  if (builderSelected && timelineKeyframes[builderSelected.uuid]) {
    const frames = Object.keys(timelineKeyframes[builderSelected.uuid]);
    frames.forEach(frame => {
      const marker = document.createElement('div');
      marker.className = 'timeline-tick-marker keyframe';
      marker.style.left = `${(parseInt(frame) / 100) * 100}%`;
      container.appendChild(marker);
    });
  }
}

function toggleTimelinePlay() {
  const btn = document.getElementById('btn-timeline-play');
  timelinePlaying = !timelinePlaying;

  if (timelinePlaying) {
    btn.innerHTML = '<i data-lucide="pause"></i>';
    timelineInterval = setInterval(() => {
      timelineFrame = (timelineFrame + 1) % 101;
      const slider = document.getElementById('timeline-slider');
      slider.value = timelineFrame;
      onTimelineSliderChange(timelineFrame);
    }, 40);
  } else {
    btn.innerHTML = '<i data-lucide="play"></i>';
    clearInterval(timelineInterval);
  }
  lucide.createIcons();
}

function applyKeyframeInterpolation() {
  Object.keys(timelineKeyframes).forEach(uuid => {
    const obj = builderObjects.find(o => o.uuid === uuid);
    if (!obj) return;

    const framesData = timelineKeyframes[uuid];
    const frames = Object.keys(framesData).map(Number).sort((a, b) => a - b);
    if (frames.length === 0) return;

    if (frames.length === 1) {
      const kf = framesData[frames[0]];
      obj.position.copy(kf.position);
      obj.rotation.copy(kf.rotation);
      obj.scale.copy(kf.scale);
      return;
    }

    let frameA = null;
    let frameB = null;

    for (let i = 0; i < frames.length; i++) {
      if (frames[i] <= timelineFrame) {
        frameA = frames[i];
      }
      if (frames[i] >= timelineFrame && frameB === null) {
        frameB = frames[i];
      }
    }

    if (frameA === null) {
      const kf = framesData[frames[0]];
      obj.position.copy(kf.position);
      obj.rotation.copy(kf.rotation);
      obj.scale.copy(kf.scale);
    } else if (frameB === null) {
      const kf = framesData[frames[frames.length - 1]];
      obj.position.copy(kf.position);
      obj.rotation.copy(kf.rotation);
      obj.scale.copy(kf.scale);
    } else if (frameA === frameB) {
      const kf = framesData[frameA];
      obj.position.copy(kf.position);
      obj.rotation.copy(kf.rotation);
      obj.scale.copy(kf.scale);
    } else {
      const kfA = framesData[frameA];
      const kfB = framesData[frameB];
      
      const t = (timelineFrame - frameA) / (frameB - frameA);
      const easeT = applyEasing(t, obj.userData.interpolationMode || 'linear');

      // Position easing
      obj.position.lerpVectors(kfA.position, kfB.position, easeT);
      
      // Scale easing
      obj.scale.lerpVectors(kfA.scale, kfB.scale, easeT);
      
      // Rotation Euler angle easing
      obj.rotation.x = kfA.rotation.x + (kfB.rotation.x - kfA.rotation.x) * easeT;
      obj.rotation.y = kfA.rotation.y + (kfB.rotation.y - kfA.rotation.y) * easeT;
      obj.rotation.z = kfA.rotation.z + (kfB.rotation.z - kfA.rotation.z) * easeT;
    }
  });

  if (builderSelected) {
    updateInspectorInputs();
  }
}

// Publishing Scene
async function publishBuilderScene() {
  const statusEl = document.getElementById('publish-status');
  if (!statusEl) return;

  statusEl.className = 'publish-status';
  statusEl.textContent = 'Serializing WebGL engine elements...';

  // 1. Serialize custom spawned objects state
  const serializedObjects = builderObjects.map(obj => {
    const isLight = obj.name.startsWith('PointLight') || obj.name.startsWith('SpotLight') || obj.name.startsWith('SunLight');
    let type = 'cube';
    
    if (obj.userData && obj.userData.uploadedFileContent) {
      type = 'custom';
    } else if (obj.userData && obj.userData.isParticleEmitter) {
      type = 'particle';
    } else {
      if (obj.name.startsWith('Sphere')) type = 'sphere';
      if (obj.name.startsWith('Cylinder')) type = 'cylinder';
      if (obj.name.startsWith('Cone')) type = 'cone';
      if (obj.name.startsWith('HexBall')) type = 'hexagon';
      if (obj.name.startsWith('TorusKnot')) type = 'torusknot';
      else if (obj.name.startsWith('Torus')) type = 'torus';
      if (obj.name.startsWith('PointLight')) type = 'pointlight';
      if (obj.name.startsWith('SpotLight')) type = 'spotlight';
      if (obj.name.startsWith('SunLight')) type = 'directionallight';
    }

    let colorStr = '#818cf8';
    let roughness = 0.3;
    let metalness = 0.1;
    let opacity = 1.0;
    let wireframe = false;
    let emissiveHex = '#000000';
    let emissiveIntensity = 0.0;

    let lightType = 'point';
    let intensity = 1.5;
    let distance = 15;
    let spotAngle = Math.PI / 6;
    let spotPenumbra = 0.5;

    if (isLight) {
      const pl = obj.children.find(c => c.isPointLight);
      const sl = obj.children.find(c => c.isSpotLight);
      const dl = obj.children.find(c => c.isDirectionalLight);

      if (pl) {
        lightType = 'point';
        colorStr = '#' + pl.color.getHexString();
        intensity = pl.intensity;
        distance = pl.distance;
      } else if (sl) {
        lightType = 'spot';
        colorStr = '#' + sl.color.getHexString();
        intensity = sl.intensity;
        distance = sl.distance;
        spotAngle = sl.angle;
        spotPenumbra = sl.penumbra;
      } else if (dl) {
        lightType = 'directional';
        colorStr = '#' + dl.color.getHexString();
        intensity = dl.intensity;
      }
    } else if (obj.material) {
      colorStr = '#' + obj.material.color.getHexString();
      roughness = obj.material.roughness;
      metalness = obj.material.metalness;
      opacity = obj.material.opacity;
      wireframe = obj.material.wireframe;
      if (obj.material.emissive) {
        emissiveHex = '#' + obj.material.emissive.getHexString();
        emissiveIntensity = obj.userData.baseEmissiveIntensity !== undefined ? obj.userData.baseEmissiveIntensity : obj.material.emissiveIntensity;
      }
    }

    return {
      name: obj.name,
      type,
      uuid: obj.uuid,
      position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
      rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
      scale: { x: obj.scale.x, y: obj.scale.y, z: obj.scale.z },
      color: colorStr,
      roughness,
      metalness,
      opacity,
      wireframe,
      emissiveColor: emissiveHex,
      emissiveIntensity,
      autoSpinX: obj.userData.autoSpinX || 0,
      autoSpinY: obj.userData.autoSpinY || 0,
      autoSpinZ: obj.userData.autoSpinZ || 0,
      isLight,
      lightType,
      lightIntensity: intensity,
      lightDistance: distance,
      lightSpotAngle: spotAngle,
      lightSpotPenumbra: spotPenumbra,
      uploadedFileContent: (obj.userData && obj.userData.uploadedFileContent) ? obj.userData.uploadedFileContent : null,
      uploadedFormat: (obj.userData && obj.userData.uploadedFormat) ? obj.userData.uploadedFormat : null,

      // New properties
      physicsEnabled: obj.userData.physicsEnabled || false,
      physicsBounciness: obj.userData.physicsBounciness !== undefined ? obj.userData.physicsBounciness : 0.5,
      physicsMass: obj.userData.physicsMass !== undefined ? obj.userData.physicsMass : 1.0,
      textureType: obj.userData.textureType || 'solid',
      glowPulse: obj.userData.glowPulse || 'none',
      interpolationMode: obj.userData.interpolationMode || 'linear',
      
      // Particle properties
      isParticleEmitter: obj.userData.isParticleEmitter || false,
      particleCount: obj.userData.particleCount || 100,
      particleSpeed: obj.userData.particleSpeed || 0.05,
      particleGravity: obj.userData.particleGravity !== undefined ? obj.userData.particleGravity : 0.001,
      particleSize: obj.userData.particleSize || 0.15,
      particleColor: obj.userData.particleColor || '#ff5500',
      particleShape: obj.userData.particleShape || 'spark'
    };
  });

  const environmentTheme = builderScene.userData.currentTheme || 'default';

  // 2. Build full HTML file contents
  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>World-Tree OS | Generated Web 3D Simulation</title>
  <style>
    body {
      margin: 0; padding: 0; overflow: hidden;
      background-color: #05070f;
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      color: #eef2ff;
    }
    #canvas-holder { width: 100vw; height: 100vh; position: absolute; z-index: 1; }
    #ui-hud {
      position: absolute; top: 20px; left: 20px; z-index: 10;
      background: rgba(12, 16, 35, 0.65);
      border: 1px solid rgba(129, 140, 248, 0.2);
      border-radius: 16px; padding: 18px 24px;
      backdrop-filter: blur(12px);
      box-shadow: 0 20px 40px rgba(0,0,0,0.5);
      max-width: 320px;
    }
    h2 { font-size: 1rem; margin: 0 0 6px 0; color: #38bdf8; text-transform: uppercase; letter-spacing: 0.5px; }
    p { font-size: 0.76rem; color: #94a3b8; line-height: 1.4; margin: 0 0 10px 0; }
    .hud-controls { font-size: 0.72rem; color: #e2e8f0; font-family: monospace; }
  </style>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/DRACOLoader.js"></script>
  <script src="/farmforge/lib/vendor/meshopt_decoder.js"></script>
  <script src="/farmforge/lib/vendor/glloader-meshopt.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/OBJLoader.js"></script>
</head>
<body>
  <div id="canvas-holder"></div>
  <div id="ui-hud">
    <h2>World-Tree Engine</h2>
    <p>Scene successfully published inside sandbox VPS repository.</p>
    <div class="hud-controls">
      🕹️ WASD / Arrows to Move entities<br>
      🖱️ Mouse Drag to Orbit Camera
    </div>
  </div>

  <script>
    const entities = ${JSON.stringify(serializedObjects, null, 2)};
    const keyframes = ${JSON.stringify(timelineKeyframes, null, 2)};

    let scene, camera, renderer, controls;
    let spawnedObjects = [];
    let keys = {};
    let timelineFrame = 0;
    
    // Physics variables
    let playerObj = null;
    let playerVelocityY = 0;
    const gravity = 0.015;
    const jumpPower = 0.28;
    let onGround = true;

    function init() {
      const holder = document.getElementById('canvas-holder');
      const themePreset = "${environmentTheme}";
      
      let bgColor = 0x05070f;
      let fogColor = 0x05070f;
      let fogDensity = 0.015;
      let gridColor1 = 0x818cf8;
      let gridColor2 = 0x1e293b;
      let ambientColor = 0xffffff;
      let ambientPower = 0.4;
      let dirColor = 0xffffff;
      let dirPower = 0.95;

      if (themePreset === 'synthwave') {
        bgColor = 0x12042b;
        fogColor = 0x12042b;
        fogDensity = 0.02;
        gridColor1 = 0xff007f;
        gridColor2 = 0x7f00ff;
        ambientColor = 0x7f00ff;
        ambientPower = 0.6;
        dirColor = 0xffaa44;
        dirPower = 1.2;
      } else if (themePreset === 'biohazard') {
        bgColor = 0x020f08;
        fogColor = 0x020f08;
        fogDensity = 0.03;
        gridColor1 = 0x39ff14;
        gridColor2 = 0x0c3c12;
        ambientColor = 0x00ff88;
        ambientPower = 0.5;
        dirColor = 0xadff2f;
        dirPower = 1.0;
      } else if (themePreset === 'cosmic') {
        bgColor = 0x000005;
        fogColor = 0x000005;
        fogDensity = 0.005;
        gridColor1 = 0x00ffff;
        gridColor2 = 0x051b2c;
        ambientColor = 0x5588ff;
        ambientPower = 0.4;
        dirColor = 0xffffff;
        dirPower = 1.0;
      } else if (themePreset === 'studio') {
        bgColor = 0xf3f4f6;
        fogColor = 0xf3f4f6;
        fogDensity = 0.005;
        gridColor1 = 0x9ca3af;
        gridColor2 = 0xe5e7eb;
        ambientColor = 0xffffff;
        ambientPower = 0.8;
        dirColor = 0xffffff;
        dirPower = 1.2;
      }
      
      scene = new THREE.Scene();
      scene.background = new THREE.Color(bgColor);
      scene.fog = new THREE.FogExp2(fogColor, fogDensity);

      camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
      camera.position.set(6, 6, 10);

      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputEncoding = THREE.sRGBEncoding;
      if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
      holder.appendChild(renderer.domElement);

      controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.05;
      controls.maxPolarAngle = Math.PI / 2 - 0.01;
      controls.target.set(0, 1, 0);

      scene.add(new THREE.AmbientLight(ambientColor, ambientPower));
      
      const dirLight = new THREE.DirectionalLight(dirColor, dirPower);
      dirLight.position.set(10, 15, 10);
      dirLight.castShadow = true;
      dirLight.shadow.mapSize.width = 1024;
      dirLight.shadow.mapSize.height = 1024;
      dirLight.shadow.bias = -0.001;
      scene.add(dirLight);

      // Grid
      scene.add(new THREE.GridHelper(30, 30, gridColor1, gridColor2));

      // Ground plane
      const groundGeo = new THREE.PlaneGeometry(50, 50);
      const groundMat = new THREE.MeshStandardMaterial({ 
        color: themePreset === 'studio' ? 0xe5e7eb : 0x0a0c16, 
        roughness: 0.85, 
        metalness: 0.1 
      });
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);

      // Starfield background if cosmic
      if (themePreset === 'cosmic') {
        const starsGeo = new THREE.BufferGeometry();
        const starsCount = 400;
        const positions = new Float32Array(starsCount * 3);
        for (let i = 0; i < starsCount * 3; i += 3) {
          const radius = 40 + Math.random() * 30;
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos((Math.random() * 2) - 1);
          positions[i] = radius * Math.sin(phi) * Math.cos(theta);
          positions[i+1] = Math.abs(radius * Math.sin(phi) * Math.sin(theta));
          positions[i+2] = radius * Math.cos(phi);
        }
        starsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const starsMat = new THREE.PointsMaterial({
          color: 0xffffff,
          size: 0.25,
          transparent: true,
          opacity: 0.8
        });
        const starfield = new THREE.Points(starsGeo, starsMat);
        scene.add(starfield);
      }

      window.addEventListener('keydown', (e) => keys[e.key.toLowerCase()] = true);
      window.addEventListener('keyup', (e) => keys[e.key.toLowerCase()] = false);
      window.addEventListener('resize', onResize);
    }

    function base64ToArrayBuffer(base64) {
      const binary_string = window.atob(base64);
      const len = binary_string.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary_string.charCodeAt(i);
      }
      return bytes.buffer;
    }

    function applyEasing(t, mode) {
      if (mode === 'ease-in') return t * t;
      if (mode === 'ease-out') return t * (2 - t);
      if (mode === 'ease-in-out') return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      if (mode === 'step') return t >= 0.5 ? 1 : 0;
      return t;
    }

    function generateProceduralTexture(type, colorHex) {
      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 256;
      const ctx = canvas.getContext('2d');
      const baseColor = '#0c1023';
      const accentColor = colorHex || '#818cf8';
      
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, 256, 256);
      
      if (type === 'checker') {
        ctx.fillStyle = accentColor;
        const size = 32;
        for (let y = 0; y < 8; y++) {
          for (let x = 0; x < 8; x++) {
            if ((x + y) % 2 === 0) ctx.fillRect(x * size, y * size, size, size);
          }
        }
      } else if (type === 'stripes') {
        ctx.fillStyle = accentColor;
        const stripeWidth = 16;
        for (let x = 0; x < 256; x += stripeWidth * 2) {
          ctx.fillRect(x, 0, stripeWidth, 256);
        }
      } else if (type === 'waves') {
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let y = 0; y < 256; y += 16) {
          ctx.moveTo(0, y);
          for (let x = 0; x < 256; x++) {
            const dy = Math.sin(x * 0.05) * 8;
            ctx.lineTo(x, y + dy);
          }
        }
        ctx.stroke();
      } else if (type === 'noise') {
        ctx.fillStyle = accentColor;
        for (let i = 0; i < 400; i++) {
          const x = Math.random() * 256;
          const y = Math.random() * 256;
          const r = Math.random() * 3 + 1;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(2, 2);
      return texture;
    }

    function updateParticleEmitter(emitter) {
      const particles = emitter.userData.activeParticles || [];
      const limit = emitter.userData.particleCount || 100;
      const speed = emitter.userData.particleSpeed || 0.05;
      const gravity = emitter.userData.particleGravity !== undefined ? emitter.userData.particleGravity : 0.001;
      const size = emitter.userData.particleSize || 0.15;
      const color = emitter.userData.particleColor || "#ff5500";
      const shape = emitter.userData.particleShape || "spark";
      
      const spawnRate = Math.min(5, limit - particles.length);
      
      for (let i = 0; i < spawnRate; i++) {
        let pGeo = (shape === 'snow') ? new THREE.DodecahedronGeometry(size*0.5, 0) : new THREE.TetrahedronGeometry(size*0.5, 0);
        const pMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(color),
          transparent: true,
          opacity: 0.8,
          blending: THREE.AdditiveBlending
        });
        const pMesh = new THREE.Mesh(pGeo, pMat);
        pMesh.position.copy(emitter.position);
        pMesh.position.x += (Math.random() - 0.5) * 0.25;
        pMesh.position.y += (Math.random() - 0.5) * 0.25;
        pMesh.position.z += (Math.random() - 0.5) * 0.25;
        
        const velocity = new THREE.Vector3(
          (Math.random() - 0.5) * speed,
          (Math.random() * 1.5 + 0.5) * speed,
          (Math.random() - 0.5) * speed
        );
        scene.add(pMesh);
        particles.push({ mesh: pMesh, velocity, age: 0, maxAge: Math.floor(Math.random()*50)+30 });
      }
      
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age++;
        p.velocity.y -= gravity;
        p.mesh.position.add(p.velocity);
        const lifeRatio = p.age / p.maxAge;
        p.mesh.material.opacity = 0.8 * (1 - lifeRatio);
        p.mesh.scale.setScalar(Math.max(0.01, 1 - lifeRatio * 0.5));
        p.mesh.rotation.x += 0.05;
        p.mesh.rotation.y += 0.05;
        
        if (p.age >= p.maxAge) {
          scene.remove(p.mesh);
          p.mesh.geometry.dispose();
          p.mesh.material.dispose();
          particles.splice(i, 1);
        }
      }
      emitter.userData.activeParticles = particles;
    }

    function checkAABBCollision(objA, objB) {
      const boxA = new THREE.Box3().setFromObject(objA);
      const boxB = new THREE.Box3().setFromObject(objB);
      return boxA.intersectsBox(boxB);
    }

    async function createEntity(ent) {
      return new Promise((resolve) => {
        let meshObj;
        const colorVal = parseInt(ent.color.replace('#', '0x'));
        
        if (ent.isLight) {
          meshObj = new THREE.Group();
          if (ent.lightType === 'spot') {
            const lightGeo = new THREE.ConeGeometry(0.2, 0.4, 16);
            lightGeo.rotateX(Math.PI / 2);
            const lightMat = new THREE.MeshBasicMaterial({ color: colorVal });
            meshObj.add(new THREE.Mesh(lightGeo, lightMat));

            const sl = new THREE.SpotLight(colorVal, ent.lightIntensity, ent.lightDistance, ent.lightSpotAngle || Math.PI/6, ent.lightSpotPenumbra || 0.5, 1);
            sl.castShadow = true;
            sl.target.position.set(0, 0, 0);
            meshObj.add(sl);
            meshObj.add(sl.target);
          } else if (ent.lightType === 'directional') {
            const lightGeo = new THREE.SphereGeometry(0.2, 16, 16);
            const lightMat = new THREE.MeshBasicMaterial({ color: colorVal });
            meshObj.add(new THREE.Mesh(lightGeo, lightMat));

            const dl = new THREE.DirectionalLight(colorVal, ent.lightIntensity);
            dl.castShadow = true;
            meshObj.add(dl);
          } else {
            const lightGeo = new THREE.SphereGeometry(0.18, 16, 16);
            const lightMat = new THREE.MeshBasicMaterial({ color: colorVal });
            meshObj.add(new THREE.Mesh(lightGeo, lightMat));
            
            const pl = new THREE.PointLight(colorVal, ent.lightIntensity, ent.lightDistance);
            pl.castShadow = true;
            meshObj.add(pl);
          }
          setupMeshObj(meshObj, ent);
          resolve();
        } else if (ent.type === 'custom') {
          const format = ent.uploadedFormat;
          const content = ent.uploadedFileContent;
          if (format === 'gltf' || format === 'glb') {
            try {
              const arrayBuffer = base64ToArrayBuffer(content);
              const loader = new THREE.GLTFLoader();
              const dracoLoader = new THREE.DRACOLoader();
              dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.4.3/');
              loader.setDRACOLoader(dracoLoader);
              
              loader.parse(arrayBuffer, '', (gltf) => {
                meshObj = gltf.scene;
                setupMeshObj(meshObj, ent);
                resolve();
              }, (err) => {
                console.error("Gltf parse error:", err);
                resolve();
              });
            } catch(e) {
              console.error(e);
              resolve();
            }
          } else if (format === 'obj') {
            try {
              const text = atob(content);
              const loader = new THREE.OBJLoader();
              meshObj = loader.parse(text);
              meshObj.traverse((child) => {
                if (child.isMesh && (!child.material || (Array.isArray(child.material) && child.material.length === 0))) {
                  child.material = new THREE.MeshStandardMaterial({ color: 0x818cf8 });
                }
              });
              setupMeshObj(meshObj, ent);
            } catch(e) {
              console.error("Obj parse error:", e);
            }
            resolve();
          } else {
            resolve();
          }
        } else if (ent.type === 'particle') {
          meshObj = new THREE.Group();
          meshObj.name = ent.name;
          meshObj.userData = {
            isParticleEmitter: true,
            particleCount: ent.particleCount || 100,
            particleSpeed: ent.particleSpeed || 0.05,
            particleGravity: ent.particleGravity !== undefined ? ent.particleGravity : 0.001,
            particleSize: ent.particleSize || 0.15,
            particleColor: ent.particleColor || '#ff5500',
            particleShape: ent.particleShape || 'spark',
            activeParticles: []
          };
          setupMeshObj(meshObj, ent);
          resolve();
        } else {
          let geo;
          switch (ent.type) {
            case 'cube': geo = new THREE.BoxGeometry(1, 1, 1); break;
            case 'sphere': geo = new THREE.SphereGeometry(0.6, 32, 32); break;
            case 'cylinder': geo = new THREE.CylinderGeometry(0.5, 0.5, 1.5, 32); break;
            case 'cone': geo = new THREE.ConeGeometry(0.6, 1.2, 32); break;
            case 'hexagon': geo = new THREE.IcosahedronGeometry(0.7, 1); break;
            case 'torus': geo = new THREE.TorusGeometry(0.5, 0.16, 16, 100); break;
            case 'torusknot': geo = new THREE.TorusKnotGeometry(0.4, 0.12, 64, 8); break;
          }
          const mat = new THREE.MeshStandardMaterial({
            color: colorVal,
            roughness: ent.roughness,
            metalness: ent.metalness,
            opacity: ent.opacity,
            transparent: ent.opacity < 1.0,
            wireframe: ent.wireframe
          });
          if (ent.emissiveColor && ent.emissiveColor !== '#000000') {
            mat.emissive.set(ent.emissiveColor);
            mat.emissiveIntensity = ent.emissiveIntensity || 0.0;
          }
          
          if (ent.textureType && ent.textureType !== 'solid') {
            mat.map = generateProceduralTexture(ent.textureType, ent.color);
          }

          meshObj = new THREE.Mesh(geo, mat);

          if (ent.type === 'hexagon') {
            const wireGeo = new THREE.IcosahedronGeometry(0.705, 1);
            const wireMat = new THREE.MeshBasicMaterial({ color: 0x818cf8, wireframe: true, transparent: true, opacity: 0.5 });
            meshObj.add(new THREE.Mesh(wireGeo, wireMat));
          }
          setupMeshObj(meshObj, ent);
          resolve();
        }
      });
    }

    function setupMeshObj(meshObj, ent) {
      meshObj.name = ent.name;
      meshObj.uuid = ent.uuid;
      meshObj.position.set(ent.position.x, ent.position.y, ent.position.z);
      meshObj.rotation.set(ent.rotation.x, ent.rotation.y, ent.rotation.z);
      meshObj.scale.set(ent.scale.x, ent.scale.y, ent.scale.z);
      meshObj.castShadow = true;
      meshObj.receiveShadow = true;
      
      meshObj.userData = {
        autoSpinX: ent.autoSpinX,
        autoSpinY: ent.autoSpinY,
        autoSpinZ: ent.autoSpinZ,
        
        // Physics settings
        physicsEnabled: ent.physicsEnabled,
        physicsBounciness: ent.physicsBounciness,
        physicsMass: ent.physicsMass,
        glowPulse: ent.glowPulse,
        baseEmissiveIntensity: ent.emissiveIntensity,
        interpolationMode: ent.interpolationMode
      };
      
      if (ent.type === 'particle') {
        meshObj.userData.isParticleEmitter = true;
        meshObj.userData.particleCount = ent.particleCount || 100;
        meshObj.userData.particleSpeed = ent.particleSpeed || 0.05;
        meshObj.userData.particleGravity = ent.particleGravity !== undefined ? ent.particleGravity : 0.001;
        meshObj.userData.particleSize = ent.particleSize || 0.15;
        meshObj.userData.particleColor = ent.particleColor || '#ff5500';
        meshObj.userData.particleShape = ent.particleShape || 'spark';
        meshObj.userData.activeParticles = [];
      }

      scene.add(meshObj);
      spawnedObjects.push(meshObj);
    }

    async function initEntities() {
      for (const ent of entities) {
        await createEntity(ent);
      }
      if (spawnedObjects.length > 0) {
        playerObj = spawnedObjects[0];
        controls.target.copy(playerObj.position);
      }
      animate();
    }

    function onResize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    }

    function animate() {
      requestAnimationFrame(animate);

      controls.update();
      const time = Date.now() * 0.001;

      // Auto rotation & Glowing Pulse & Particles update
      spawnedObjects.forEach(obj => {
        if (obj.userData.autoSpinX) obj.rotation.x += obj.userData.autoSpinX * 0.02;
        if (obj.userData.autoSpinY) obj.rotation.y += obj.userData.autoSpinY * 0.02;
        if (obj.userData.autoSpinZ) obj.rotation.z += obj.userData.autoSpinZ * 0.02;

        if (obj.material && obj.userData.glowPulse && obj.userData.glowPulse !== 'none') {
          let pulseVal = 1.0;
          if (obj.userData.glowPulse === 'slow') pulseVal = (Math.sin(time * 2.0) + 1.2) * 0.5;
          else if (obj.userData.glowPulse === 'fast') pulseVal = (Math.sin(time * 6.0) + 1.2) * 0.5;
          else if (obj.userData.glowPulse === 'strobe') pulseVal = (Math.sin(time * 25.0) > 0) ? 1.5 : 0.0;
          const baseIntensity = obj.userData.baseEmissiveIntensity !== undefined ? obj.userData.baseEmissiveIntensity : 1.0;
          obj.material.emissiveIntensity = baseIntensity * pulseVal;
        }

        if (obj.userData.isParticleEmitter) {
          updateParticleEmitter(obj);
        }
      });

      // Rigid body gravity checks
      spawnedObjects.forEach(obj => {
        if (obj.userData && obj.userData.physicsEnabled && obj !== playerObj) {
          if (obj.userData.velocityY === undefined) obj.userData.velocityY = 0;
          obj.userData.velocityY -= gravity;
          obj.position.y += obj.userData.velocityY;

          const offset = obj.geometry ? (obj.geometry.parameters.radius || 0.5) : 0.5;
          if (obj.position.y <= offset) {
            obj.position.y = offset;
            const bounce = obj.userData.physicsBounciness !== undefined ? obj.userData.physicsBounciness : 0.5;
            obj.userData.velocityY = -obj.userData.velocityY * bounce;
            if (Math.abs(obj.userData.velocityY) < 0.02) obj.userData.velocityY = 0;
          }
        }
      });

      // Player controls and collisions
      if (playerObj) {
        const speed = 0.08;
        let dx = 0, dz = 0;

        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        camDir.y = 0; camDir.normalize();

        const camRight = new THREE.Vector3();
        camRight.crossVectors(camDir, new THREE.Vector3(0, 1, 0)).normalize();

        if (keys['w'] || keys['arrowup']) { dx += camDir.x * speed; dz += camDir.z * speed; }
        if (keys['s'] || keys['arrowdown']) { dx -= camDir.x * speed; dz -= camDir.z * speed; }
        if (keys['a'] || keys['arrowleft']) { dx -= camRight.x * speed; dz -= camRight.z * speed; }
        if (keys['d'] || keys['arrowright']) { dx += camRight.x * speed; dz += camRight.z * speed; }

        const prevX = playerObj.position.x;
        const prevZ = playerObj.position.z;

        playerObj.position.x += dx;
        playerObj.position.z += dz;

        // Player blocks AABB collisions checks
        let isColliding = false;
        for (let i = 0; i < spawnedObjects.length; i++) {
          const other = spawnedObjects[i];
          if (other !== playerObj && 
              !other.name.startsWith('PointLight') && 
              !other.name.startsWith('SpotLight') && 
              !other.name.startsWith('SunLight') && 
              !other.userData.isParticleEmitter) {
            if (checkAABBCollision(playerObj, other)) {
              isColliding = true;
              break;
            }
          }
        }

        if (isColliding) {
          playerObj.position.x = prevX;
          playerObj.position.z = prevZ;
        }

        // Jump physics
        if (keys[' '] && onGround) {
          playerVelocityY = jumpPower;
          onGround = false;
        }

        if (!onGround) {
          playerObj.position.y += playerVelocityY;
          playerVelocityY -= gravity;

          const radius = playerObj.geometry ? (playerObj.geometry.parameters.radius || 0.5) : 0.5;
          if (playerObj.position.y <= radius) {
            playerObj.position.y = radius;
            playerVelocityY = 0;
            onGround = true;
          }
        }

        // Camera follow
        camera.position.x += (playerObj.position.x - prevX);
        camera.position.z += (playerObj.position.z - prevZ);
        controls.target.copy(playerObj.position);
      }

      // Interpolate keyframe animations
      animateTimeline();

      renderer.render(scene, camera);
    }

    function animateTimeline() {
      // Loop frame index
      timelineFrame = (timelineFrame + 1) % 101;

      Object.keys(keyframes).forEach(uuid => {
        const obj = spawnedObjects.find(o => o.uuid === uuid);
        if (!obj || obj === playerObj) return;

        const data = keyframes[uuid];
        const frames = Object.keys(data).map(Number).sort((a,b)=>a-b);
        if (frames.length === 0) return;

        if (frames.length === 1) {
          const kf = data[frames[0]];
          obj.position.set(kf.position.x, kf.position.y, kf.position.z);
          if (kf.rotation) obj.rotation.set(kf.rotation._x || 0, kf.rotation._y || 0, kf.rotation._z || 0);
          if (kf.scale) obj.scale.set(kf.scale.x, kf.scale.y, kf.scale.z);
          return;
        }

        let frameA = null, frameB = null;
        for (let i = 0; i < frames.length; i++) {
          if (frames[i] <= timelineFrame) frameA = frames[i];
          if (frames[i] >= timelineFrame && frameB === null) frameB = frames[i];
        }

        if (frameA !== null && frameB !== null && frameA !== frameB) {
          const kfA = data[frameA];
          const kfB = data[frameB];
          const t = (timelineFrame - frameA) / (frameB - frameA);
          const easeT = applyEasing(t, obj.userData.interpolationMode || 'linear');

          obj.position.x = kfA.position.x + (kfB.position.x - kfA.position.x) * easeT;
          obj.position.y = kfA.position.y + (kfB.position.y - kfA.position.y) * easeT;
          obj.position.z = kfA.position.z + (kfB.position.z - kfA.position.z) * easeT;

          if (kfA.rotation && kfB.rotation) {
            obj.rotation.x = kfA.rotation._x + (kfB.rotation._x - kfA.rotation._x) * easeT;
            obj.rotation.y = kfA.rotation._y + (kfB.rotation._y - kfA.rotation._y) * easeT;
            obj.rotation.z = kfA.rotation._z + (kfB.rotation._z - kfA.rotation._z) * easeT;
          }
          if (kfA.scale && kfB.scale) {
            obj.scale.x = kfA.scale.x + (kfB.scale.x - kfA.scale.x) * easeT;
            obj.scale.y = kfA.scale.y + (kfB.scale.y - kfA.scale.y) * easeT;
            obj.scale.z = kfA.scale.z + (kfB.scale.z - kfA.scale.z) * easeT;
          }
        }
      });
    }

    window.onload = async function() {
      init();
      await initEntities();
    };
  </script>
</body>
</html>`;

  // 3. POST write to sandbox workspace files endpoint
  try {
    const response = await fetch('/api/files/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: 'published_game.html',
        content: htmlContent
      })
    });
    
    const result = await response.json();
    if (result.success) {
      statusEl.className = 'publish-status success';
      statusEl.textContent = '🎉 PUBLISHED SUCCESS! Saved to workspace/published_game.html';
      
      // Reload File explorer tree if currently loaded
      loadFileList();
    } else {
      statusEl.className = 'publish-status error';
      statusEl.textContent = 'Failed to publish: ' + (result.error || 'Server error.');
    }
  } catch (error) {
    console.error('Publish scene error:', error);
    statusEl.className = 'publish-status error';
    statusEl.textContent = 'Communication failure with VPS host.';
  }
}

// ==========================================================================
// 10. WEBSHOP MANAGER TELEMETRY & SETTINGS LOGIC
// ==========================================================================

// salesLogsState + storeSettingsState declared at top with other globals

async function fetchShopSettings() {
  try {
    const res = await fetch('/api/shop/settings');
    const settings = await res.json();
    storeSettingsState = settings;
    renderStoreSettings();
    renderCatalogPricing();
  } catch (err) {
    console.error('Error fetching shop settings:', err);
  }
}

function renderStoreSettings() {
  const statusIndicator = document.getElementById('store-status-indicator');
  const statusText = document.getElementById('store-status-text');
  const webhookInput = document.getElementById('store-webhook-url');
  
  if (statusIndicator && statusText) {
    if (storeSettingsState.online) {
      statusIndicator.style.backgroundColor = '#10b981';
      statusIndicator.style.boxShadow = '0 0 8px #10b981';
      statusText.textContent = 'STORE ONLINE';
      statusText.style.color = '#10b981';
    } else {
      statusIndicator.style.backgroundColor = '#ef4444';
      statusIndicator.style.boxShadow = '0 0 8px #ef4444';
      statusText.textContent = 'STORE MAINTENANCE';
      statusText.style.color = '#ef4444';
    }
  }
  
  if (webhookInput) {
    webhookInput.value = storeSettingsState.webhookUrl || '';
  }
}

function renderCatalogPricing() {
  const priceVip = document.getElementById('config-price-vip');
  const priceCoins = document.getElementById('config-price-coins');
  const pricePhysics = document.getElementById('config-price-physics');
  const priceSql = document.getElementById('config-price-sql');
  
  const pkgs = storeSettingsState.packages;
  if (!pkgs) return;
  
  if (priceVip && pkgs['item-vip']) priceVip.value = pkgs['item-vip'].price;
  if (priceCoins && pkgs['item-coins']) priceCoins.value = pkgs['item-coins'].price;
  if (pricePhysics && pkgs['item-physics']) pricePhysics.value = pkgs['item-physics'].price;
  if (priceSql && pkgs['item-sql']) priceSql.value = pkgs['item-sql'].price;
}

async function toggleStoreOnline() {
  storeSettingsState.online = !storeSettingsState.online;
  await pushStoreSettings();
}

async function saveStoreSettings() {
  const webhookUrl = document.getElementById('store-webhook-url').value.trim();
  storeSettingsState.webhookUrl = webhookUrl;
  await pushStoreSettings();
  alert("Webhook settings saved successfully.");
}

async function saveCatalogPrices() {
  const pkgs = storeSettingsState.packages;
  if (!pkgs) return;
  
  pkgs['item-vip'].price = parseFloat(document.getElementById('config-price-vip').value) || 0;
  pkgs['item-coins'].price = parseFloat(document.getElementById('config-price-coins').value) || 0;
  pkgs['item-physics'].price = parseFloat(document.getElementById('config-price-physics').value) || 0;
  pkgs['item-sql'].price = parseFloat(document.getElementById('config-price-sql').value) || 0;
  
  await pushStoreSettings();
  alert("Catalog pricing structures updated successfully!");
}

async function pushStoreSettings() {
  try {
    const res = await fetch('/api/shop/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(storeSettingsState)
    });
    const result = await res.json();
    if (result.success) {
      renderStoreSettings();
      renderCatalogPricing();
    }
  } catch (err) {
    console.error('Failed to save storefront configuration state:', err);
  }
}

function renderSalesLogs() {
  const container = document.getElementById('sales-logs-container');
  const statRevenue = document.getElementById('sales-stat-revenue');
  const statCount = document.getElementById('sales-stat-count');
  const statTop = document.getElementById('sales-stat-top');
  
  if (!container) return;
  container.innerHTML = '';
  
  if (salesLogsState.length === 0) {
    container.innerHTML = '<div style="text-align: center; color: var(--text-muted); padding: 40px; font-size: 0.8rem;">Waiting for purchases...</div>';
    if (statRevenue) statRevenue.textContent = '$0.00';
    if (statCount) statCount.textContent = '0 orders';
    if (statTop) statTop.textContent = 'N/A';
    return;
  }
  
  let totalRevenue = 0;
  let itemCounts = {};
  
  salesLogsState.forEach(log => {
    totalRevenue += log.total;
    
    // Track item counts to calculate top module
    log.items.forEach(item => {
      itemCounts[item.name] = (itemCounts[item.name] || 0) + 1;
    });
    
    const div = document.createElement('div');
    div.style.cssText = "background: rgba(255,255,255,0.03); border: 1px solid var(--border-color); border-radius: 6px; padding: 10px; display: flex; align-items: center; justify-content: space-between; font-size: 0.76rem;";
    
    const itemsListText = log.items.map(i => i.name).join(', ');
    const dateStr = new Date(log.timestamp).toLocaleString();
    
    div.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 3px;">
        <span style="font-weight: 600; color: var(--text-primary);">Player: ${log.playerName}</span>
        <span style="color: var(--text-muted); font-size: 0.68rem;">Packages: ${itemsListText}</span>
      </div>
      <div style="text-align: right; display: flex; flex-direction: column; gap: 3px;">
        <strong style="color: var(--accent-color); font-size: 0.8rem;">$${log.total.toFixed(2)}</strong>
        <span style="font-size: 0.62rem; color: var(--text-muted); font-family: 'Fira Code';">${dateStr}</span>
      </div>
    `;
    container.appendChild(div);
  });
  
  if (statRevenue) statRevenue.textContent = `$${totalRevenue.toFixed(2)}`;
  if (statCount) statCount.textContent = `${salesLogsState.length} orders`;
  
  // Calculate top module
  let topItem = 'N/A';
  let maxCount = 0;
  for (let key in itemCounts) {
    if (itemCounts[key] > maxCount) {
      maxCount = itemCounts[key];
      topItem = key;
    }
  }
  if (statTop) statTop.textContent = topItem;
}

// ==========================================================================
// 11. CLOUD STORAGE BINDING & VPS DRIVE SYNC LOGIC
// ==========================================================================

// s3ConfigState declared at top with other globals

const localS3FileMeta = [
  { name: 'cinematic_trailer.mp4', size: '24.5 MB', desc: 'Video Clip Asset' },
  { name: 'background_music.ogg', size: '3.2 MB', desc: 'Audio Sound Track' },
  { name: 'highres_textures.zip', size: '18.0 MB', desc: 'Compressed Texture Map' },
  { name: 'backup_db_dump.sql', size: '8.5 MB', desc: 'PostgreSQL DB Backup SQL' }
];

async function fetchS3Config() {
  try {
    const res = await fetch('/api/cloud/s3-config');
    const config = await res.json();
    s3ConfigState = config;
    renderS3Config();
  } catch (err) {
    console.error('Failed to get cloud configurations:', err);
  }
}

function renderS3Config() {
  const endpointInput = document.getElementById('s3-endpoint');
  const bucketInput = document.getElementById('s3-bucket');
  const accessKeyInput = document.getElementById('s3-access-key');
  const secretKeyInput = document.getElementById('s3-secret-key');
  const syncSelect = document.getElementById('s3-sync-interval');
  
  if (endpointInput) endpointInput.value = s3ConfigState.endpoint || '';
  if (bucketInput) bucketInput.value = s3ConfigState.bucketName || '';
  if (accessKeyInput) accessKeyInput.value = s3ConfigState.accessKey || '';
  if (secretKeyInput) secretKeyInput.value = s3ConfigState.secretKey || '';
  if (syncSelect) syncSelect.value = s3ConfigState.syncInterval || 'manual';
}

async function saveS3Config(event) {
  event.preventDefault();
  
  s3ConfigState.endpoint = document.getElementById('s3-endpoint').value.trim();
  s3ConfigState.bucketName = document.getElementById('s3-bucket').value.trim();
  s3ConfigState.accessKey = document.getElementById('s3-access-key').value.trim();
  s3ConfigState.secretKey = document.getElementById('s3-secret-key').value.trim();
  s3ConfigState.syncInterval = document.getElementById('s3-sync-interval').value;
  
  const statusEl = document.getElementById('scale-status');
  statusEl.style.color = 'var(--text-muted)';
  statusEl.textContent = 'Saving AWS integration bindings...';
  
  try {
    const response = await fetch('/api/cloud/s3-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(s3ConfigState)
    });
    const result = await response.json();
    if (result.success) {
      statusEl.style.color = 'var(--color-success)';
      statusEl.textContent = '🎉 Connected and authenticated with AWS S3 Endpoint!';
      setTimeout(() => { statusEl.textContent = ''; }, 3000);
    }
  } catch (err) {
    console.error('Error saving S3 configurations:', err);
    statusEl.style.color = 'var(--color-danger)';
    statusEl.textContent = 'Integration protocol handshaking failed.';
  }
}

async function renderS3Files() {
  const container = document.getElementById('bucket-files-container');
  if (!container) return;
  container.innerHTML = '';

  // Get current workspace files to check if S3 files are synced locally
  let workspaceFiles = [];
  try {
    const res = await fetch('/api/files');
    const result = await res.json();
    if (result.success) {
      workspaceFiles = result.files.map(f => f.name);
    }
  } catch (e) {
    console.error('Error reading workspace files:', e);
  }

  localS3FileMeta.forEach(file => {
    const isSynced = workspaceFiles.includes(file.name);
    const div = document.createElement('div');
    div.className = 'bucket-file-item';
    div.style.cssText = "display: flex; align-items: center; justify-content: space-between; background: rgba(255,255,255,0.02); border: 1px solid var(--border-color); border-radius: 6px; padding: 12px; font-size: 0.8rem;";

    const fileIcon = file.name.endsWith('.mp4') ? 'file-video' :
                     file.name.endsWith('.ogg') ? 'music' :
                     file.name.endsWith('.zip') ? 'folder-archive' : 'database';
    const iconColorClass = file.name.endsWith('.mp4') ? 'text-purple' :
                           file.name.endsWith('.ogg') ? 'text-green' :
                           file.name.endsWith('.zip') ? 'text-cyan' : 'text-yellow';

    div.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px;">
        <i data-lucide="${fileIcon}" class="${iconColorClass}" style="width: 20px; height: 20px;"></i>
        <div style="display: flex; flex-direction: column; gap: 3px;">
          <strong>${file.name}</strong>
          <span style="font-size: 0.68rem; color: var(--text-muted);">${file.size} • ${file.desc}</span>
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 8px;">
        <span class="status-badge ${isSynced ? 'read-write' : 'full'}" style="font-size: 0.65rem; padding: 2px 8px;">
          ${isSynced ? 'SYNCED LOCALLY' : 'REMOTE ONLY'}
        </span>
        ${isSynced ? `
          <button onclick="syncFileAction('${file.name}', 'delete')" class="btn btn-cyber btn-sm" title="Delete from VPS to free up disk space" style="padding: 4px 8px; font-size: 0.7rem; display: flex; align-items: center; gap: 3px; border-color: #ef4444; color: #ef4444;">
            <i data-lucide="trash-2" style="width: 12px; height: 12px;"></i>
            <span>FREE SPACE</span>
          </button>
        ` : `
          <button onclick="syncFileAction('${file.name}', 'download')" class="btn btn-cyber glow-btn btn-sm" title="Download from S3 to VPS local storage" style="padding: 4px 8px; font-size: 0.7rem; display: flex; align-items: center; gap: 3px;">
            <i data-lucide="download" style="width: 12px; height: 12px;"></i>
            <span>SYNC LOCAL</span>
          </button>
        `}
      </div>
    `;
    container.appendChild(div);
  });
  
  lucide.createIcons();
}

async function syncFileAction(filename, action) {
  const statusEl = document.getElementById('bucket-status');
  if (statusEl) {
    statusEl.style.color = 'var(--text-muted)';
    statusEl.textContent = action === 'download' ? `Downloading ${filename} from AWS S3...` : `Clearing local file ${filename} to free disk storage...`;
  }
  
  try {
    const res = await fetch('/api/cloud/sync-file', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename, action })
    });
    const result = await res.json();
    if (result.success) {
      if (statusEl) {
        statusEl.style.color = 'var(--color-success)';
        statusEl.textContent = action === 'download' ? `✓ Synced ${filename} to local VPS.` : `✓ Cleaned file ${filename} from VPS disk.`;
      }
      // Reload stats & browser lists
      await fetchSystemStats();
      await renderS3Files();
      loadFileList();
      
      setTimeout(() => { if (statusEl) statusEl.textContent = ''; }, 3000);
    }
  } catch (err) {
    console.error('File sync operation failed:', err);
    if (statusEl) {
      statusEl.style.color = 'var(--color-danger)';
      statusEl.textContent = 'Sync pipe network failure.';
    }
  }
}

function syncBucketStorage() {
  const statusEl = document.getElementById('bucket-status');
  if (statusEl) {
    statusEl.style.color = 'var(--text-muted)';
    statusEl.textContent = 'Synchronizing S3 endpoint catalog inventory list...';
    
    setTimeout(() => {
      statusEl.style.color = 'var(--color-success)';
      statusEl.textContent = '✓ Synchronization completed. 4 items indexed in remote inventory.';
      renderS3Files();
      setTimeout(() => { statusEl.textContent = ''; }, 3000);
    }, 1000);
  }
}

async function createCloudBackup() {
  const statusEl = document.getElementById('backup-status');
  if (!statusEl) return;
  
  statusEl.className = 'publish-status';
  statusEl.style.color = 'var(--text-muted)';
  statusEl.textContent = 'Writing VPS snapshot backup...';
  
  try {
    const response = await fetch('/api/cloud/backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    
    const result = await response.json();
    if (result.success) {
      statusEl.style.color = 'var(--color-success)';
      statusEl.textContent = '🎉 Backup instance saved successfully!';
      
      // Add item to table
      const list = document.getElementById('cloud-backups-list');
      if (list) {
        const tr = document.createElement('tr');
        const filename = result.filename.split('/').pop();
        const timeStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
        
        tr.innerHTML = `
          <td style="padding: 8px; font-size: 0.75rem;"><i data-lucide="hard-drive" class="text-cyan text-inline" style="width: 12px; height: 12px; margin-right: 4px;"></i> ${filename}</td>
          <td style="padding: 8px; font-size: 0.75rem;">12.8 KB</td>
          <td style="padding: 8px; font-size: 0.75rem;">${timeStr}</td>
          <td style="padding: 8px; font-size: 0.75rem;"><span class="status-badge read-write" style="cursor: pointer; font-size: 0.65rem; padding: 2px 6px;" onclick="alert('Snapshot restore simulation completed!')">RESTORE NOW</span></td>
        `;
        list.appendChild(tr);
        lucide.createIcons();
      }
      
      // Reload file lists to show backup in backups/ folder
      loadFileList();
      
      setTimeout(() => { statusEl.textContent = ''; }, 4000);
    } else {
      statusEl.style.color = 'var(--color-danger)';
      statusEl.textContent = 'Failed: ' + result.error;
    }
  } catch (err) {
    console.error('Backup write failure:', err);
    statusEl.style.color = 'var(--color-danger)';
    statusEl.textContent = 'Hypervisor backup pipe error.';
  }
}

// Toast alerts engine inject
function showStorefrontNotification(sale) {
  let container = document.getElementById('wt-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'wt-toast-container';
    container.style.cssText = "position: fixed; top: 20px; right: 20px; z-index: 9999; display: flex; flex-direction: column; gap: 10px;";
    document.body.appendChild(container);
  }
  
  const toast = document.createElement('div');
  toast.className = 'glass-panel border-glow';
  toast.style.cssText = "padding: 12px 20px; min-width: 280px; background: rgba(5,7,15,0.9); border: 1px solid rgba(0, 242, 254, 0.4); border-radius: 8px; color: #fff; box-shadow: 0 0 15px rgba(0, 242, 254, 0.25); display: flex; flex-direction: column; gap: 4px; animation: slideIn 0.3s ease; font-family: 'Inter', sans-serif;";
  
  toast.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 6px; margin-bottom: 4px;">
      <strong style="color: #00f2fe; font-family: 'Orbitron'; font-size: 0.75rem; letter-spacing: 0.5px;">✓ NEW STORE SALE</strong>
      <span style="font-size: 0.65rem; color: var(--text-muted); font-family: 'Fira Code';">Webshop</span>
    </div>
    <span style="font-size: 0.78rem; font-weight: 500;">Player "${sale.playerName}" bought:</span>
    <span style="font-size: 0.7rem; color: var(--text-muted);">${sale.items.map(i => i.name).join(', ')}</span>
    <strong style="color: var(--accent-color); font-size: 0.8rem; margin-top: 2px;">Total: $${sale.total.toFixed(2)}</strong>
  `;
  
  container.appendChild(toast);
  
  setTimeout(() => {
    toast.style.animation = 'fadeOut 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 5000);
}

const toastStyle = document.createElement('style');
toastStyle.textContent = `
@keyframes slideIn {
  from { transform: translateX(120%); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
}
@keyframes fadeOut {
  from { transform: translateX(0); opacity: 1; }
  to { transform: translateX(120%); opacity: 0; }
}
`;
document.head.appendChild(toastStyle);

function showNotification(title, message, isError = false) {
  let container = document.getElementById('wt-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'wt-toast-container';
    container.style.cssText = "position: fixed; top: 20px; right: 20px; z-index: 9999; display: flex; flex-direction: column; gap: 10px;";
    document.body.appendChild(container);
  }
  
  const toast = document.createElement('div');
  toast.className = 'glass-panel border-glow';
  const borderCol = isError ? 'rgba(239, 68, 68, 0.6)' : 'rgba(129, 140, 248, 0.6)';
  const shadowCol = isError ? 'rgba(239, 68, 68, 0.25)' : 'rgba(129, 140, 248, 0.25)';
  const titleCol = isError ? '#f87171' : '#818cf8';
  
  toast.style.cssText = `padding: 12px 20px; min-width: 280px; background: rgba(5,7,15,0.9); border: 1px solid ${borderCol}; border-radius: 8px; color: #fff; box-shadow: 0 0 15px ${shadowCol}; display: flex; flex-direction: column; gap: 4px; animation: slideIn 0.3s ease; font-family: 'Inter', sans-serif;`;
  
  toast.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 6px; margin-bottom: 4px;">
      <strong style="color: ${titleCol}; font-family: 'Orbitron'; font-size: 0.72rem; letter-spacing: 0.5px;">${title.toUpperCase()}</strong>
      <span style="font-size: 0.65rem; color: var(--text-muted); font-family: 'Fira Code';">System</span>
    </div>
    <span style="font-size: 0.75rem; font-weight: 500;">${message}</span>
  `;
  
  container.appendChild(toast);
  
  setTimeout(() => {
    toast.style.animation = 'fadeOut 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

function setBlendspaceLocomotion(mode) {
  if (!builderSelected) {
    showNotification("Locomotion Blendspace", "Please select an entity first!", true);
    return;
  }
  
  builderSelected.userData.motionPreset = mode;
  if (!builderSelected.userData.motionSpeed) builderSelected.userData.motionSpeed = 1.0;
  if (!builderSelected.userData.motionAmplitude) builderSelected.userData.motionAmplitude = 1.0;

  if (builderSelected.userData.motionBaseX === undefined) {
    builderSelected.userData.motionBaseX = builderSelected.position.x;
    builderSelected.userData.motionBaseY = builderSelected.position.y;
    builderSelected.userData.motionBaseZ = builderSelected.position.z;
  }

  // Update inspector UI fields
  buildInspectorFields(builderSelected);
  
  showNotification("Locomotion Blendspace", `Blendspace changed to: ${mode.toUpperCase()} for ${builderSelected.name}`);
}

function triggerPhysicsImpulse(type) {
  if (!builderSelected) {
    showNotification("Physics Control Rig", "Please select an entity first!", true);
    return;
  }

  const obj = builderSelected;
  
  // Auto-enable gravity if not enabled
  if (!obj.userData.physicsEnabled) {
    obj.userData.physicsEnabled = true;
    const physCheck = document.querySelector('input[onchange*="phys-enabled"]');
    if (physCheck) physCheck.checked = true;
    showNotification("Physics control", `Enabled gravity/collisions for ${obj.name}`);
  }

  if (obj.userData.velocityY === undefined) obj.userData.velocityY = 0;
  if (obj.userData.velocityX === undefined) obj.userData.velocityX = 0;
  if (obj.userData.velocityZ === undefined) obj.userData.velocityZ = 0;

  if (type === 'jump') {
    if (obj === builderSelected && builderPlayMode) {
      playerVelocityY = jumpVelocity;
      playerOnGround = false;
    } else {
      obj.userData.velocityY = jumpVelocity * 1.2;
    }
    showNotification("Physics Control Rig", `Applied upward jump force vector (+${(jumpVelocity * 1.2).toFixed(2)}) to ${obj.name}`);
  } else if (type === 'push') {
    const camDir = new THREE.Vector3();
    builderCamera.getWorldDirection(camDir);
    camDir.y = 0.1; // slight upward vector
    camDir.normalize();

    const pushForce = 0.22;
    if (obj === builderSelected && builderPlayMode) {
      playerVelocityY = 0.08;
      playerOnGround = false;
      obj.userData.velocityX = camDir.x * pushForce;
      obj.userData.velocityZ = camDir.z * pushForce;
    } else {
      obj.userData.velocityX = camDir.x * pushForce;
      obj.userData.velocityY = camDir.y * pushForce;
      obj.userData.velocityZ = camDir.z * pushForce;
    }
    showNotification("Physics Control Rig", `Applied forward directional push impulse to ${obj.name}`);
  } else if (type === 'explosion') {
    const blastOrigin = obj.position.clone();
    
    // Spawn radial blast shockwave visual mesh
    const blastGeo = new THREE.SphereGeometry(0.1, 16, 16);
    const blastMat = new THREE.MeshBasicMaterial({ color: 0x818cf8, wireframe: true, transparent: true, opacity: 0.8 });
    const blastMesh = new THREE.Mesh(blastGeo, blastMat);
    blastMesh.position.copy(blastOrigin);
    builderScene.add(blastMesh);

    let currentScale = 0.1;
    const interval = setInterval(() => {
      currentScale += 0.45;
      blastMesh.scale.set(currentScale, currentScale, currentScale);
      blastMesh.material.opacity -= 0.08;
      if (blastMesh.material.opacity <= 0) {
        clearInterval(interval);
        builderScene.remove(blastMesh);
        blastGeo.dispose();
        blastMat.dispose();
      }
    }, 30);

    // Apply impulse to all nearby entities
    builderObjects.forEach(other => {
      if (other.userData && other.userData.physicsEnabled) {
        const dist = other.position.distanceTo(blastOrigin);
        if (dist < 10) {
          const dir = new THREE.Vector3().subVectors(other.position, blastOrigin);
          const force = Math.max(0, (10 - dist) / 10) * 0.45;
          dir.normalize();
          
          if (other.userData.velocityX === undefined) other.userData.velocityX = 0;
          if (other.userData.velocityY === undefined) other.userData.velocityY = 0;
          if (other.userData.velocityZ === undefined) other.userData.velocityZ = 0;

          other.userData.velocityX += dir.x * force;
          other.userData.velocityY += (dir.y + 0.4) * force;
          other.userData.velocityZ += dir.z * force;
          
          if (other === builderSelected && builderPlayMode) {
            playerVelocityY = (dir.y + 0.4) * force;
            playerOnGround = false;
          }
        }
      }
    });
    showNotification("Physics Control Rig", `Triggered radial blast impulse at origin ${obj.name}`);
  } else if (type === 'ragdoll') {
    obj.userData.velocityY = -0.12;
    obj.userData.velocityX = (Math.random() - 0.5) * 0.12;
    obj.userData.velocityZ = (Math.random() - 0.5) * 0.12;
    
    if (obj.userData.entityType === 'character' && obj.children.length >= 6) {
      obj.children[2].rotation.z = (Math.random() - 0.5) * 2;
      obj.children[3].rotation.z = (Math.random() - 0.5) * 2;
      obj.children[4].rotation.x = (Math.random() - 0.5) * 2;
      obj.children[5].rotation.x = (Math.random() - 0.5) * 2;
    }
    showNotification("Physics Control Rig", `Ragdoll simulated Drop force active for ${obj.name}`);
  }
}

// ==========================================================================
// 8. WORLD-TREE OS INTERACTIVE BLUEPRINT TRIGGER & PERSISTENT SCENE STORAGE
// ==========================================================================

async function saveSceneToVPS() {
  console.log("Saving scene configuration to VPS...");
  const serialized = builderObjects.map(obj => {
    const isLight = obj.name.startsWith('PointLight') || obj.name.startsWith('SpotLight') || obj.name.startsWith('SunLight');
    let type = 'cube';
    
    if (obj.userData && obj.userData.videoUrl) {
      type = 'video';
    } else if (obj.userData && obj.userData.audioUrl) {
      type = 'audio';
    } else if (obj.userData && obj.userData.uploadedFileContent) {
      type = 'custom';
    } else if (obj.userData && obj.userData.modelUrl) {
      type = 'custom';
    } else if (obj.userData && obj.userData.isParticleEmitter) {
      type = 'particle';
    } else {
      if (obj.name.startsWith('Sphere')) type = 'sphere';
      if (obj.name.startsWith('Cylinder')) type = 'cylinder';
      if (obj.name.startsWith('Cone')) type = 'cone';
      if (obj.name.startsWith('HexBall')) type = 'hexagon';
      if (obj.name.startsWith('TorusKnot')) type = 'torusknot';
      else if (obj.name.startsWith('Torus')) type = 'torus';
      if (obj.name.startsWith('PointLight')) type = 'pointlight';
      if (obj.name.startsWith('SpotLight')) type = 'spotlight';
      if (obj.name.startsWith('SunLight')) type = 'directionallight';
    }

    let colorStr = '#818cf8';
    let roughness = 0.3;
    let metalness = 0.1;
    let opacity = 1.0;
    let wireframe = false;
    let emissiveHex = '#000000';
    let emissiveIntensity = 0.0;

    let lightType = 'point';
    let intensity = 1.5;
    let distance = 15;
    let spotAngle = Math.PI / 6;
    let spotPenumbra = 0.5;

    if (isLight) {
      const pl = obj.children.find(c => c.isPointLight);
      const sl = obj.children.find(c => c.isSpotLight);
      const dl = obj.children.find(c => c.isDirectionalLight);

      if (pl) {
        lightType = 'point';
        colorStr = '#' + pl.color.getHexString();
        intensity = pl.intensity;
        distance = pl.distance;
      } else if (sl) {
        lightType = 'spot';
        colorStr = '#' + sl.color.getHexString();
        intensity = sl.intensity;
        distance = sl.distance;
        spotAngle = sl.angle;
        spotPenumbra = sl.penumbra;
      } else if (dl) {
        lightType = 'directional';
        colorStr = '#' + dl.color.getHexString();
        intensity = dl.intensity;
      }
    } else if (obj.material) {
      colorStr = '#' + obj.material.color.getHexString();
      roughness = obj.material.roughness;
      metalness = obj.material.metalness;
      opacity = obj.material.opacity;
      wireframe = obj.material.wireframe;
      if (obj.material.emissive) {
        emissiveHex = '#' + obj.material.emissive.getHexString();
        emissiveIntensity = obj.userData.baseEmissiveIntensity !== undefined ? obj.userData.baseEmissiveIntensity : obj.material.emissiveIntensity;
      }
    }

    return {
      name: obj.name,
      type,
      uuid: obj.uuid,
      position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
      rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
      scale: { x: obj.scale.x, y: obj.scale.y, z: obj.scale.z },
      color: colorStr,
      roughness,
      metalness,
      opacity,
      wireframe,
      emissiveColor: emissiveHex,
      emissiveIntensity,
      autoSpinX: obj.userData.autoSpinX || 0,
      autoSpinY: obj.userData.autoSpinY || 0,
      autoSpinZ: obj.userData.autoSpinZ || 0,
      isLight,
      lightType,
      lightIntensity: intensity,
      lightDistance: distance,
      lightSpotAngle: spotAngle,
      lightSpotPenumbra: spotPenumbra,
      uploadedFileContent: (obj.userData && obj.userData.uploadedFileContent) ? obj.userData.uploadedFileContent : null,
      uploadedFormat: (obj.userData && obj.userData.uploadedFormat) ? obj.userData.uploadedFormat : null,

      // New properties
      physicsEnabled: obj.userData.physicsEnabled || false,
      physicsBounciness: obj.userData.physicsBounciness !== undefined ? obj.userData.physicsBounciness : 0.5,
      physicsMass: obj.userData.physicsMass !== undefined ? obj.userData.physicsMass : 1.0,
      textureType: obj.userData.textureType || 'solid',
      glowPulse: obj.userData.glowPulse || 'none',
      interpolationMode: obj.userData.interpolationMode || 'linear',
      
      // Particle properties
      isParticleEmitter: obj.userData.isParticleEmitter || false,
      particleCount: obj.userData.particleCount || 100,
      particleSpeed: obj.userData.particleSpeed || 0.05,
      particleGravity: obj.userData.particleGravity !== undefined ? obj.userData.particleGravity : 0.001,
      particleSize: obj.userData.particleSize || 0.15,
      particleColor: obj.userData.particleColor || '#ff5500',
      particleShape: obj.userData.particleShape || 'spark',

      // Media properties
      videoUrl: (obj.userData && obj.userData.videoUrl) ? obj.userData.videoUrl : null,
      audioUrl: (obj.userData && obj.userData.audioUrl) ? obj.userData.audioUrl : null,
      modelUrl: (obj.userData && obj.userData.modelUrl) ? obj.userData.modelUrl : null,

      // Triggers
      triggerType: (obj.userData && obj.userData.triggerType) ? obj.userData.triggerType : 'none',
      triggerAction: (obj.userData && obj.userData.triggerAction) ? obj.userData.triggerAction : 'sequence',
      triggerParam: (obj.userData && obj.userData.triggerParam) ? obj.userData.triggerParam : ''
    };
  });

  const projectData = {
    entities: serialized,
    keyframes: timelineKeyframes,
    ambientIntensity: builderScene.children.find(c => c.isAmbientLight) ? builderScene.children.find(c => c.isAmbientLight).intensity : 0.35,
    fogColor: builderScene.fog ? '#' + builderScene.fog.color.getHexString() : '#05070f',
    fogDensity: builderScene.fog ? builderScene.fog.density : 0.015,
    currentTheme: builderScene.userData.currentTheme || 'default'
  };

  try {
    const res = await fetch('/api/builder/scene', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(projectData)
    });
    if (res.ok) {
      console.log("Successfully auto-saved scene to VPS database.");
      localStorage.setItem('worldtree_3d_project', JSON.stringify(projectData));
    } else {
      console.warn("Failed to auto-save to VPS. Code:", res.status);
    }
  } catch (err) {
    console.error("Network error during scene auto-save:", err);
  }
}

async function loadSceneFromVPS() {
  console.log("Loading scene configuration from VPS...");
  try {
    const res = await fetch('/api/builder/scene');
    if (!res.ok) {
      console.warn("No scene found on VPS or API error. Falling back to local starter entities.");
      return false;
    }
    const projectData = await res.json();
    if (!projectData || !projectData.entities) {
      return false;
    }

    // Clean active scene objects
    builderObjects.forEach(obj => {
      obj.traverse((child) => {
        if (child.userData) {
          if (child.userData.videoElement) {
            try { child.userData.videoElement.pause(); child.userData.videoElement.remove(); } catch(e){}
          }
          if (child.userData.soundSource) {
            try { child.userData.soundSource.stop(); child.userData.soundSource.disconnect(); } catch(e){}
          }
        }
        if (child.isPositionalAudio) {
          try { child.stop(); child.disconnect(); } catch(e){}
        }
      });
      builderScene.remove(obj);
    });
    builderObjects = [];

    if (builderTransformControls) builderTransformControls.detach();
    selectBuilderObject(null);

    const ambient = builderScene.children.find(c => c.isAmbientLight);
    if (ambient) ambient.intensity = projectData.ambientIntensity || 0.35;
    const envAmbInput = document.getElementById('env-ambient');
    if (envAmbInput) envAmbInput.value = projectData.ambientIntensity || 0.35;

    if (builderScene.fog) {
      builderScene.fog.color.set(projectData.fogColor || '#05070f');
      builderScene.fog.density = projectData.fogDensity || 0.015;
      const envDensityInput = document.getElementById('env-fog-density');
      const envColorInput = document.getElementById('env-fog-color');
      if (envDensityInput) envDensityInput.value = projectData.fogDensity || 0.015;
      if (envColorInput) envColorInput.value = projectData.fogColor || '#05070f';
    }

    if (projectData.currentTheme) {
      changeEnvironmentTheme(projectData.currentTheme);
      const selectEl = document.getElementById('env-theme-preset');
      if (selectEl) selectEl.value = projectData.currentTheme;
    } else {
      changeEnvironmentTheme('default');
    }

    timelineKeyframes = projectData.keyframes || {};
    updateTimelineTicks();

    for (const ent of projectData.entities) {
      await restoreBuilderEntity(ent);
    }

    rebuildOutliner();
    console.log("Successfully restored scene layout from VPS.");
    return true;
  } catch (err) {
    console.error("Failed to fetch scene from VPS:", err);
    return false;
  }
}

function spawnVideoScreen(url, silent = false) {
  const video = document.createElement('video');
  video.src = url;
  video.crossOrigin = 'anonymous';
  video.loop = true;
  video.muted = true;
  video.playsInline = true;
  video.style.display = 'none';
  document.body.appendChild(video);
  video.play().catch(e => console.log("Auto-play prevented", e));

  const texture = new THREE.VideoTexture(video);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;

  const geo = new THREE.PlaneGeometry(3.2, 1.8);
  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: 0.8,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = `Video Screen (${url.split('/').pop()})`;
  mesh.position.set(0, 2, 0);
  
  mesh.userData = {
    videoUrl: url,
    videoElement: video,
    type: 'video'
  };

  if (silent) {
    return mesh;
  }

  builderScene.add(mesh);
  builderObjects.push(mesh);
  rebuildOutliner();
  selectBuilderObject(mesh);
  saveSceneToVPS();
  return mesh;
}

function spawnSpatialSpeaker(url, silent = false) {
  if (!builderAudioListener && builderCamera) {
    builderAudioListener = new THREE.AudioListener();
    builderCamera.add(builderAudioListener);
  }

  const speakerGroup = new THREE.Group();
  speakerGroup.name = `Spatial Speaker (${url.split('/').pop()})`;

  const cabinetGeo = new THREE.BoxGeometry(0.8, 1.2, 0.6);
  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
  const cabinet = new THREE.Mesh(cabinetGeo, cabinetMat);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  speakerGroup.add(cabinet);

  const coneGeo = new THREE.CylinderGeometry(0.3, 0.2, 0.1, 16);
  coneGeo.rotateX(Math.PI / 2);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.5 });
  const driverCone = new THREE.Mesh(coneGeo, coneMat);
  driverCone.position.z = 0.31;
  driverCone.position.y = 0.2;
  speakerGroup.add(driverCone);

  const tweeterGeo = new THREE.SphereGeometry(0.12, 16, 16);
  const tweeterMat = new THREE.MeshStandardMaterial({ color: 0x555555, metalness: 0.8, roughness: 0.2 });
  const tweeter = new THREE.Mesh(tweeterGeo, tweeterMat);
  tweeter.position.z = 0.31;
  tweeter.position.y = -0.2;
  speakerGroup.add(tweeter);

  const sound = new THREE.PositionalAudio(builderAudioListener);
  const audioLoader = new THREE.AudioLoader();
  audioLoader.load(url, (buffer) => {
    sound.setBuffer(buffer);
    sound.setRefDistance(2);
    sound.setMaxDistance(15);
    sound.setRolloffFactor(1);
    sound.setLoop(true);
    sound.setVolume(1.0);
    sound.play();
  }, undefined, (err) => console.error("Error loading spatial audio file:", err));

  speakerGroup.add(sound);
  speakerGroup.position.set(0, 1, 0);

  speakerGroup.userData = {
    audioUrl: url,
    soundSource: sound,
    type: 'audio'
  };

  if (silent) {
    return speakerGroup;
  }

  builderScene.add(speakerGroup);
  builderObjects.push(speakerGroup);
  rebuildOutliner();
  selectBuilderObject(speakerGroup);
  saveSceneToVPS();
  return speakerGroup;
}

function spawnModelFromUrl(url, name) {
  const format = url.toLowerCase().endsWith('.obj') ? 'obj' : 'gltf';
  console.log(`Spawning custom model from URL: ${url} (format: ${format})`);

  let loader;
  if (format === 'gltf') {
    loader = new THREE.GLTFLoader();
    loader.load(url, (gltf) => {
      const mesh = gltf.scene;
      mesh.name = name;
      mesh.position.set(0, 1, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = {
        modelUrl: url,
        type: 'custom'
      };
      
      builderScene.add(mesh);
      builderObjects.push(mesh);
      rebuildOutliner();
      selectBuilderObject(mesh);
      saveSceneToVPS();
    }, undefined, (err) => console.error("Error spawning GLTF from URL:", err));
  } else {
    loader = new THREE.OBJLoader();
    loader.load(url, (objMesh) => {
      objMesh.name = name;
      objMesh.position.set(0, 1, 0);
      objMesh.castShadow = true;
      objMesh.receiveShadow = true;
      objMesh.userData = {
        modelUrl: url,
        type: 'custom'
      };
      objMesh.traverse((child) => {
        if (child.isMesh && (!child.material || (Array.isArray(child.material) && child.material.length === 0))) {
          child.material = new THREE.MeshStandardMaterial({ color: 0x818cf8 });
        }
      });

      builderScene.add(objMesh);
      builderObjects.push(objMesh);
      rebuildOutliner();
      selectBuilderObject(objMesh);
      saveSceneToVPS();
    }, undefined, (err) => console.error("Error spawning OBJ from URL:", err));
  }
}

async function refreshContentBrowser() {
  const container = document.getElementById('builder-content-browser');
  if (!container) return;
  
  container.innerHTML = `<div style="color: var(--text-muted); text-align: center; padding: 8px;">Scanning workspace & cloud inventory...</div>`;
  
  try {
    let localModels = [];
    try {
      const res = await fetch('/api/builder/models');
      const data = await res.json();
      if (data.success) {
        localModels = data.models;
      }
    } catch (e) {
      console.error("Failed to fetch local models:", e);
    }

    let mediaFiles = [];
    try {
      const res = await fetch('/api/files');
      const data = await res.json();
      if (data.success) {
        mediaFiles = data.files.filter(f => !f.isDir && (f.name.endsWith('.mp4') || f.name.endsWith('.ogg') || f.name.endsWith('.mp3')));
      }
    } catch (e) {
      console.error("Failed to fetch workspace media:", e);
    }

    let html = '';

    html += `<div style="font-weight: bold; margin-top: 4px; color: var(--color-primary); border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 2px; margin-bottom: 4px;">📁 LOCAL & CLOUD MODELS</div>`;
    if (localModels.length === 0) {
      html += `<div style="color: var(--text-muted); padding: 4px 8px; font-style: italic;">No models in game-workspace/models/</div>`;
    } else {
      localModels.forEach(m => {
        html += `
          <div class="content-browser-item" onclick="spawnModelFromUrl('${m.url}', '${m.name}')" style="display: flex; align-items: center; justify-content: space-between; padding: 6px; background: rgba(255,255,255,0.02); border: 1px solid var(--border-color); border-radius: 4px; margin-bottom: 4px; cursor: pointer; transition: background 0.2s;">
            <div style="display: flex; align-items: center; gap: 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              <i data-lucide="box" style="width: 12px; height: 12px; color: #818cf8;"></i>
              <span title="${m.name}">${m.name}</span>
            </div>
            <span style="font-size: 0.6rem; color: var(--text-muted);">${(m.size / 1024 / 1024).toFixed(2)} MB</span>
          </div>
        `;
      });
    }

    html += `<div style="font-weight: bold; margin-top: 10px; color: #a855f7; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 2px; margin-bottom: 4px;">🎬 SYNCD WORKSPACE MEDIA</div>`;
    if (mediaFiles.length === 0) {
      html += `<div style="color: var(--text-muted); padding: 4px 8px; font-style: italic;">No .mp4/.ogg/.mp3 files in workspace. Go to Cloud and sync some!</div>`;
    } else {
      mediaFiles.forEach(f => {
        const isVideo = f.name.endsWith('.mp4');
        const icon = isVideo ? 'video' : 'music';
        const iconColor = isVideo ? '#a855f7' : '#10b981';
        const actionClick = isVideo ? `spawnVideoScreen('/workspace/${f.name}')` : `spawnSpatialSpeaker('/workspace/${f.name}')`;
        html += `
          <div class="content-browser-item" onclick="${actionClick}" style="display: flex; align-items: center; justify-content: space-between; padding: 6px; background: rgba(255,255,255,0.02); border: 1px solid var(--border-color); border-radius: 4px; margin-bottom: 4px; cursor: pointer; transition: background 0.2s;">
            <div style="display: flex; align-items: center; gap: 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              <i data-lucide="${icon}" style="width: 12px; height: 12px; color: ${iconColor};"></i>
              <span title="${f.name}">${f.name}</span>
            </div>
            <span style="font-size: 0.6rem; color: var(--text-muted);">${(f.size / 1024 / 1024).toFixed(2)} MB</span>
          </div>
        `;
      });
    }

    html += `<div style="font-weight: bold; margin-top: 10px; color: #f59e0b; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 2px; margin-bottom: 4px;">🌟 WEB MULTIMEDIA PRESETS</div>`;
    
    html += `
      <div class="content-browser-item" onclick="spawnVideoScreen('https://threejs.org/examples/textures/sintel.mp4')" style="display: flex; align-items: center; gap: 6px; padding: 6px; background: rgba(255,255,255,0.02); border: 1px solid var(--border-color); border-radius: 4px; margin-bottom: 4px; cursor: pointer;">
        <i data-lucide="video" style="width: 12px; height: 12px; color: #f59e0b;"></i>
        <span>Sintel Video Screen (Loop)</span>
      </div>
      <div class="content-browser-item" onclick="spawnVideoScreen('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4')" style="display: flex; align-items: center; gap: 6px; padding: 6px; background: rgba(255,255,255,0.02); border: 1px solid var(--border-color); border-radius: 4px; margin-bottom: 4px; cursor: pointer;">
        <i data-lucide="video" style="width: 12px; height: 12px; color: #f59e0b;"></i>
        <span>Big Buck Bunny Screen</span>
      </div>
    `;

    html += `
      <div class="content-browser-item" onclick="spawnSpatialSpeaker('https://threejs.org/examples/sounds/376737_Skullbeast__dark-ambient-groove.mp3')" style="display: flex; align-items: center; gap: 6px; padding: 6px; background: rgba(255,255,255,0.02); border: 1px solid var(--border-color); border-radius: 4px; margin-bottom: 4px; cursor: pointer;">
        <i data-lucide="music" style="width: 12px; height: 12px; color: #10b981;"></i>
        <span>Ambient Skullbeast Speaker</span>
      </div>
      <div class="content-browser-item" onclick="spawnSpatialSpeaker('https://threejs.org/examples/sounds/Project_Melody_-_Soft_Warm_Velvet_Lofi.mp3')" style="display: flex; align-items: center; gap: 6px; padding: 6px; background: rgba(255,255,255,0.02); border: 1px solid var(--border-color); border-radius: 4px; margin-bottom: 4px; cursor: pointer;">
        <i data-lucide="music" style="width: 12px; height: 12px; color: #10b981;"></i>
        <span>Soft Velvet Lofi Speaker</span>
      </div>
    `;

    container.innerHTML = html;
    lucide.createIcons();

    if (!document.getElementById('content-browser-item-style')) {
      const style = document.createElement('style');
      style.id = 'content-browser-item-style';
      style.innerHTML = `
        .content-browser-item:hover {
          background: rgba(255, 255, 255, 0.08) !important;
          border-color: var(--color-primary) !important;
        }
      `;
      document.head.appendChild(style);
    }
  } catch (err) {
    console.error("Error refreshing content browser list:", err);
    container.innerHTML = `<div style="color: #ef4444; padding: 8px; text-align: center;">Error loading library items.</div>`;
  }
}

function executeObjectTriggerAction(obj) {
  if (!obj || !obj.userData || !obj.userData.triggerAction) return;
  const action = obj.userData.triggerAction;
  const param = obj.userData.triggerParam || '';

  console.log(`Trigger action initiated on object [${obj.name || obj.uuid}]: ${action} (${param})`);

  switch (action) {
    case 'sequence':
      if (!timelinePlaying) {
        timelineFrame = 0;
        toggleTimelinePlay();
      }
      break;

    case 'blast':
      const blastPower = parseFloat(param) || 0.5;
      const radius = 10;
      builderObjects.forEach(other => {
        if (other !== obj && other.userData && other.userData.physicsEnabled) {
          const dist = obj.position.distanceTo(other.position);
          if (dist < radius && dist > 0.01) {
            const dir = new THREE.Vector3().subVectors(other.position, obj.position).normalize();
            const force = blastPower * (1 - (dist / radius));
            if (other.userData.velocityX === undefined) other.userData.velocityX = 0;
            if (other.userData.velocityY === undefined) other.userData.velocityY = 0;
            if (other.userData.velocityZ === undefined) other.userData.velocityZ = 0;
            other.userData.velocityX += dir.x * force;
            other.userData.velocityY += dir.y * force * 1.5;
            other.userData.velocityZ += dir.z * force;
          }
        }
      });
      break;

    case 'jump':
      const jumpPower = parseFloat(param) || 0.3;
      if (obj.userData && obj.userData.physicsEnabled) {
        obj.userData.velocityY = jumpPower;
      }
      if (builderSelected && builderSelected.userData && builderSelected.userData.physicsEnabled) {
        playerVelocityY = jumpPower;
        playerOnGround = false;
      }
      break;

    case 'color':
      if (obj.material) {
        const randomColor = Math.floor(Math.random() * 16777215);
        if (Array.isArray(obj.material)) {
          obj.material.forEach(mat => {
            if (mat.color) mat.color.setHex(randomColor);
          });
        } else {
          if (obj.material.color) obj.material.color.setHex(randomColor);
        }
      }
      break;

    case 'light':
      const lightName = param.trim();
      if (lightName) {
        builderObjects.forEach(other => {
          if (other.name === lightName || other.uuid === lightName) {
            other.visible = !other.visible;
          }
        });
      } else {
        if (obj.name.toLowerCase().includes('light') || obj.isLight) {
          obj.visible = !obj.visible;
        } else {
          const firstLight = builderObjects.find(o => (o.name.toLowerCase().includes('light') || o.isLight) && !o.name.startsWith('SunLight'));
          if (firstLight) firstLight.visible = !firstLight.visible;
        }
      }
      break;

    case 'sound':
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          const audioCtx = (window.Audiobus && window.Audiobus.ctx()) || new AudioContextClass();
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          
          const freq = parseFloat(param) || 440;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
          
          gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
          
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          
          osc.start();
          osc.stop(audioCtx.currentTime + 0.3);
        }
      } catch (err) {
        console.error("Failed to play synthesized sound beep:", err);
      }
      break;

    case 'terminal':
      const consoleTab = document.querySelector(`.nav-item[data-tab="console"]`);
      if (consoleTab) consoleTab.click();
      sendTerminalShortcut(param || 'echo "Object trigger terminal command initiated."');
      break;

    default:
      console.warn(`Unknown trigger action type: ${action}`);
      break;
  }
}

// ==========================================================================
// 15. MULTIPLAYER ROOM SYSTEM — Room Browser, Joining, Avatars, Chat
// ==========================================================================

// --- Room Browser ---

async function loadRoomBrowser() {
  try {
    const res = await fetch('/api/rooms');
    const data = await res.json();
    if (data.success) {
      renderRoomBrowser(data.rooms);
    }
  } catch (err) {
    console.error('Failed to load rooms:', err);
  }
}

function renderRoomBrowser(roomsList) {
  const grid = document.getElementById('rooms-grid');
  if (!grid) return;

  const onlineCount = document.getElementById('rooms-online-count');
  const totalOnline = roomsList.reduce((sum, r) => sum + (r.playerCount || 0), 0);
  if (onlineCount) onlineCount.textContent = `${totalOnline} online`;

  if (!roomsList || roomsList.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: var(--text-muted);">
        <i data-lucide="globe" style="width: 48px; height: 48px; opacity: 0.3; margin-bottom: 12px;"></i>
        <p style="font-size: 0.85rem;">No rooms created yet</p>
        <p style="font-size: 0.72rem; margin-top: 4px;">Click <strong>Create Room</strong> to get started</p>
      </div>`;
    if (typeof lucide !== 'undefined') lucide.createIcons();
    return;
  }

  const envIcons = {
    default: '🌃', synthwave: '🌅', biohazard: '☢️', cosmic: '🌌', studio: '💡'
  };

  // Determine current user's identity for owner check.
  // ownerId is set on room creation from currentUser.username (or 'admin' fallback).
  const myOwnerId = currentUser ? currentUser.username : 'admin';

  grid.innerHTML = roomsList.map(room => {
    const playerPercent = Math.round(((room.playerCount || 0) / room.maxPlayers) * 100);
    const isLocked = room.password === true;
    const envIcon = envIcons[room.environment] || '🌃';
    // Owner-only delete (and admin if not logged in). Empty rooms can be deleted by anyone for cleanup convenience.
    const canDelete = room.ownerId === myOwnerId || myOwnerId === 'admin' || (room.playerCount || 0) === 0;
    // Edit (rename/describe/env/capacity/password) is owner- or admin-only — NOT
    // unlocked for empty rooms the way delete is (editing someone else's room ≠ cleanup).
    const canEdit = room.ownerId === myOwnerId || myOwnerId === 'admin';
    const safeName = (room.name || '').replace(/'/g, "\\'");

    return `
      <div class="glass-panel" style="padding: 0; overflow: hidden; cursor: pointer; transition: all 0.2s ease; border: 1px solid var(--border-color); position: relative;"
           onmouseover="this.style.borderColor='var(--color-primary)'; this.style.transform='translateY(-2px)'; this.querySelectorAll('.room-hover-btn').forEach(b=>b.style.opacity='1');"
           onmouseout="this.style.borderColor='var(--border-color)'; this.style.transform='none'; this.querySelectorAll('.room-hover-btn').forEach(b=>b.style.opacity='0');"
           onclick="promptJoinRoom('${room.slug}', ${isLocked})">
        <!-- Room Preview Banner -->
        <div style="height: 100px; background: linear-gradient(135deg, rgba(99,102,241,0.15), rgba(139,92,246,0.1)); display: flex; align-items: center; justify-content: center; font-size: 2.5rem; position: relative;">
          ${envIcon}
          ${isLocked ? '<span style="position: absolute; top: 8px; right: 8px; font-size: 0.65rem; padding: 2px 6px; background: rgba(239,68,68,0.2); color: #f87171; border-radius: 4px;">🔒 Private</span>' : ''}
          <span style="position: absolute; bottom: 8px; right: 8px; font-size: 0.65rem; padding: 2px 8px; background: rgba(16,185,129,0.2); color: #10b981; border-radius: 4px;">${room.playerCount || 0}/${room.maxPlayers} players</span>
          ${canEdit ? `
          <button class="room-hover-btn room-edit-btn" title="Edit room '${safeName}'"
                  onclick="event.stopPropagation(); openEditRoomModal('${room.slug}');"
                  style="position: absolute; top: 8px; left: 8px; width: 26px; height: 26px; padding: 0; background: rgba(99,102,241,0.85); color: #fff; border: 1px solid rgba(99,102,241,0.5); border-radius: 6px; cursor: pointer; opacity: 0; transition: opacity 0.15s ease; display: flex; align-items: center; justify-content: center;">
            <i data-lucide="settings" style="width: 13px; height: 13px;"></i>
          </button>` : ''}
          ${canDelete ? `
          <button class="room-hover-btn room-delete-btn" title="Delete room '${safeName}'"
                  onclick="event.stopPropagation(); deleteRoomBySlug('${room.slug}', '${safeName}');"
                  style="position: absolute; top: 8px; left: ${canEdit ? '40px' : '8px'}; width: 26px; height: 26px; padding: 0; background: rgba(239,68,68,0.85); color: #fff; border: 1px solid rgba(239,68,68,0.5); border-radius: 6px; cursor: pointer; opacity: 0; transition: opacity 0.15s ease; display: flex; align-items: center; justify-content: center;">
            <i data-lucide="trash-2" style="width: 13px; height: 13px;"></i>
          </button>` : ''}
        </div>
        <!-- Room Info -->
        <div style="padding: 14px;">
          <h4 style="margin: 0 0 4px 0; font-size: 0.88rem; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${room.name}</h4>
          <p style="margin: 0 0 8px 0; font-size: 0.7rem; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${room.description || 'No description'}</p>
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 0.65rem; color: var(--text-muted); font-family: var(--font-mono);">/room/${room.slug}</span>
            <div style="width: 60px; height: 4px; background: rgba(255,255,255,0.05); border-radius: 2px; overflow: hidden;">
              <div style="width: ${playerPercent}%; height: 100%; background: ${playerPercent > 80 ? '#f97316' : '#10b981'}; border-radius: 2px;"></div>
            </div>
          </div>
        </div>
      </div>`;
  }).join('');

  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function filterRoomBrowser(query) {
  const grid = document.getElementById('rooms-grid');
  if (!grid) return;
  const cards = grid.querySelectorAll('.glass-panel');
  const q = query.toLowerCase();
  cards.forEach(card => {
    const text = card.textContent.toLowerCase();
    card.style.display = text.includes(q) ? '' : 'none';
  });
}

async function deleteRoomBySlug(slug, name) {
  if (!confirm(`Delete room "${name}"?\n\nThis removes the room metadata, scene, and chat history permanently. Players currently inside will be disconnected.`)) {
    return;
  }
  try {
    const res = await fetch(`/api/rooms/${encodeURIComponent(slug)}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showNotification('Room Deleted', `"${name}" has been removed.`);
      // If we were inside this room, force-leave
      if (currentRoomSlug === slug) leaveRoom();
      loadRoomBrowser();
    } else {
      showNotification('Delete Failed', data.error || 'Unknown error', true);
    }
  } catch (err) {
    showNotification('Delete Failed', err.message, true);
  }
}

// --- Room Editing (meta: name/description/environment/maxPlayers/password) ---
// Fills the gap where rooms could be created + deleted but never edited, despite
// PUT /api/rooms/:slug existing server-side. Mirrors deleteRoomBySlug's pattern:
// inline onclick on the card -> global fn -> fetch -> loadRoomBrowser() refresh.

async function openEditRoomModal(slug) {
  // Pull fresh meta (description/env/maxPlayers may be stale in the card list).
  let room;
  try {
    const res = await fetch(`/api/rooms/${encodeURIComponent(slug)}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'not found');
    room = data.room;
  } catch (e) {
    return showNotification('Edit Failed', 'Could not load room: ' + e.message, true);
  }

  // Same env set the browser cards already understand (envIcons keys).
  const envs = ['default', 'synthwave', 'biohazard', 'cosmic', 'studio'];
  const hasPwd = room.password === true;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  document.getElementById('edit-room-modal')?.remove();
  const modal = document.createElement('div');
  modal.id = 'edit-room-modal';
  modal.style.cssText = 'position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,0.7); backdrop-filter: blur(8px); display: flex; justify-content: center; align-items: center;';
  modal.innerHTML = `
    <div class="glass-panel" style="width: 440px; max-width: 92vw; padding: 24px; border-radius: 12px;">
      <h3 style="margin: 0 0 16px; font-size: 1rem; display: flex; align-items: center; gap: 8px;">
        <i data-lucide="settings" style="width: 16px; height: 16px;"></i> Edit Room
      </h3>
      <form id="edit-room-form" onsubmit="return submitEditRoom(event, '${esc(room.slug)}')">
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <label style="font-size: 0.7rem; color: var(--text-muted);">Name
            <input id="er-name" type="text" value="${esc(room.name)}" required maxlength="60"
                   style="width:100%; margin-top:4px; padding:8px 10px; background:rgba(255,255,255,0.04); border:1px solid var(--border-color); border-radius:8px; color:var(--text); font-size:0.82rem;">
          </label>
          <label style="font-size: 0.7rem; color: var(--text-muted);">Description
            <textarea id="er-desc" rows="2" maxlength="240"
                      style="width:100%; margin-top:4px; padding:8px 10px; background:rgba(255,255,255,0.04); border:1px solid var(--border-color); border-radius:8px; color:var(--text); font-size:0.82rem; resize:vertical;">${esc(room.description)}</textarea>
          </label>
          <div style="display:flex; gap:12px;">
            <label style="flex:1; font-size: 0.7rem; color: var(--text-muted);">Environment
              <select id="er-env" style="width:100%; margin-top:4px; padding:8px 10px; background:rgba(255,255,255,0.04); border:1px solid var(--border-color); border-radius:8px; color:var(--text); font-size:0.82rem;">
                ${envs.map(e => `<option value="${e}"${room.environment === e ? ' selected' : ''}>${e}</option>`).join('')}
              </select>
            </label>
            <label style="width:110px; font-size: 0.7rem; color: var(--text-muted);">Max players
              <input id="er-max" type="number" min="2" max="50" value="${parseInt(room.maxPlayers) || 20}"
                     style="width:100%; margin-top:4px; padding:8px 10px; background:rgba(255,255,255,0.04); border:1px solid var(--border-color); border-radius:8px; color:var(--text); font-size:0.82rem;">
            </label>
          </div>
          <label style="font-size: 0.7rem; color: var(--text-muted);">Password ${hasPwd ? '<span style="color:#f87171;">(currently private)</span>' : '(currently public)'}
            <input id="er-pwd" type="password" placeholder="${hasPwd ? 'Leave blank to keep current password' : 'Set a password to make private'}"
                   style="width:100%; margin-top:4px; padding:8px 10px; background:rgba(255,255,255,0.04); border:1px solid var(--border-color); border-radius:8px; color:var(--text); font-size:0.82rem;">
          </label>
          ${hasPwd ? `<label style="font-size: 0.7rem; color: var(--text-muted); display:flex; align-items:center; gap:6px;">
            <input id="er-make-public" type="checkbox"> Remove password (make public)
          </label>` : ''}
        </div>
        <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px;">
          <button type="button" onclick="document.getElementById('edit-room-modal').remove()" class="btn btn-secondary btn-sm">Cancel</button>
          <button type="submit" class="btn btn-primary btn-sm">Save Changes</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function submitEditRoom(event, slug) {
  event.preventDefault();
  const name = document.getElementById('er-name').value.trim();
  if (!name) { showNotification('Edit Failed', 'Name is required', true); return false; }
  const payload = {
    name,
    description: document.getElementById('er-desc').value.trim(),
    environment: document.getElementById('er-env').value,
    maxPlayers: parseInt(document.getElementById('er-max').value) || 20,
  };
  // Password is only touched when explicitly asked — empty field = keep current.
  const pwd = document.getElementById('er-pwd').value;
  const makePublic = document.getElementById('er-make-public');
  if (makePublic && makePublic.checked) payload.password = '';        // server maps '' -> null (public)
  else if (pwd) payload.password = pwd;                               // set new password

  try {
    const res = await fetch(`/api/rooms/${encodeURIComponent(slug)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data.success) {
      showNotification('Room Updated', `"${name}" saved.`);
      document.getElementById('edit-room-modal')?.remove();
      loadRoomBrowser();
    } else {
      showNotification('Edit Failed', data.error || 'Unknown error', true);
    }
  } catch (e) {
    showNotification('Edit Failed', e.message, true);
  }
  return false;
}

// --- Room Creation ---

function openCreateRoomModal() {
  const modal = document.getElementById('create-room-modal');
  if (modal) {
    modal.style.display = 'flex';
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }
}

function closeCreateRoomModal() {
  const modal = document.getElementById('create-room-modal');
  if (modal) modal.style.display = 'none';
}

async function handleCreateRoom(event) {
  event.preventDefault();

  const name = document.getElementById('room-name-input').value.trim();
  const slug = document.getElementById('room-slug-input').value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const description = document.getElementById('room-desc-input').value.trim();
  const environment = document.getElementById('room-env-input').value;
  const maxPlayers = parseInt(document.getElementById('room-maxplayers-input').value) || 20;
  const password = document.getElementById('room-password-input').value || null;

  if (!name || !slug) {
    showNotification('Error', 'Room name and slug are required.', true);
    return;
  }

  try {
    const res = await fetch('/api/rooms/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name, slug, description, environment, maxPlayers, password,
        ownerId: currentUser ? currentUser.username : 'admin'
      })
    });
    const data = await res.json();

    if (data.success) {
      closeCreateRoomModal();
      showNotification('Room Created', `"${name}" is now live at /room/${data.room.slug}`);
      loadRoomBrowser();

      // Clear form
      document.getElementById('room-name-input').value = '';
      document.getElementById('room-slug-input').value = '';
      document.getElementById('room-desc-input').value = '';
      document.getElementById('room-password-input').value = '';
    } else {
      showNotification('Error', data.error || 'Failed to create room', true);
    }
  } catch (err) {
    showNotification('Error', 'Network error creating room', true);
  }
}

// --- Room Joining ---

function promptJoinRoom(slug, isLocked) {
  if (isLocked) {
    const password = prompt('This room is password-protected. Enter password:');
    if (password === null) return; // cancelled
    joinRoom(slug, password);
  } else {
    joinRoom(slug, null);
  }
}

function joinRoom(slug, password) {
  // If the multiplayer socket isn't open+authed yet, don't dead-end with an
  // error — (re)connect and retry the join once it's ready. The WS connects on
  // boot, but a fast click (or a just-refreshed session) can race ahead of it.
  if (!socket || socket.readyState !== WebSocket.OPEN || !_wsConnectionAuthed) {
    if (!localStorage.getItem('vps_token')) {
      showNotification('Error', 'Not signed in — please log in again.', true);
      return;
    }
    // Kick a connection if one isn't already in flight.
    if (!socket || (socket.readyState !== WebSocket.OPEN && socket.readyState !== WebSocket.CONNECTING)) {
      initWebSocket();
    }
    showNotification('Connecting…', 'Linking to room server, hold on…');
    const started = Date.now();
    const retry = setInterval(() => {
      if (socket && socket.readyState === WebSocket.OPEN && _wsConnectionAuthed) {
        clearInterval(retry);
        joinRoom(slug, password);
      } else if (Date.now() - started > 8000) {
        clearInterval(retry);
        showNotification('Error', 'Could not reach the room server. Hard-reload (Ctrl+Shift+R) and try again.', true);
      }
    }, 250);
    return;
  }

  // Initialize builder engine first (we need the 3D viewport)
  initBuilderEngine();

  // PP-peer (dashboard_v3-cijd): attach a signed presence so peers can open our real Passport
  // card, server-verified (identikey.verifySig) rather than trusted as claimed. Fire-and-forget —
  // sign() resolves near-instantly when a key already exists, and joinRoom stays sync for its many
  // callers. Re-check the socket after the await: it can close/reconnect during the (rare) mint-free
  // sign, and this is the actual room-entry request, not one we can silently drop.
  const _joinSlug = slug, _joinPw = password;
  _myIdentity().then((identity) => {
    if (!socket || socket.readyState !== WebSocket.OPEN || !_wsConnectionAuthed) { joinRoom(_joinSlug, _joinPw); return; }
    try {
      socket.send(JSON.stringify({
        type: 'join-room',
        slug: _joinSlug,
        playerName: getPlayerDisplayName(),
        avatarConfig: avatarConfig,
        identity,
        password: _joinPw
      }));
    } catch (e) { /* socket raced closed between the check and send — a reconnect will retry the join */ }
  });
}

async function _myIdentity() {
  // PP-peer (dashboard_v3-cijd): only ever SIGN, never mint — hasKey() actually attempts the import
  // (not just a localStorage presence peek), so a visitor who never went through the IdentiKey
  // ceremony elsewhere — or whose stored key is corrupted — stays anonymous here instead of getting
  // one silently minted as a side effect of joining a room. Server verifies the signature itself
  // (identikey.verifySig) rather than trusting a claimed name.
  if (!window.Identikey || !window.Identikey.hasKey || !window.Identikey.sign) return null;
  try {
    if (!(await window.Identikey.hasKey())) return null;
    return await window.Identikey.sign('room-presence');
  } catch (e) { return null; }
}

function onRoomJoined(data) {
  currentRoomSlug = data.room.slug;
  currentRoomData = data.room;
  myPlayerId = data.yourId;

  // Mark room state on <body> so room-only toolbars (axiohm/seed/time/export/
  // terminal/quest/etc) become visible. They are CSS-gated to body.room-open so
  // they don't leak onto landing or the dashboard home. Cleared in leaveRoom().
  document.body.classList.add('room-open');

  // Show the fullscreen room viewport — Three.js canvas mounts inside #canvas-container
  const viewport = document.getElementById('room-viewport-host');
  if (viewport) viewport.style.display = 'block';

  // Initialize/resume builder engine so the scene renders into room-viewport-host
  initBuilderEngine();
  // Ensure canvas is in the room's container (might have been reparented to
  // workbench host if user came from the Workbench subtab)
  const roomCanvasHost = document.getElementById('canvas-container');
  if (builderRenderer && builderRenderer.domElement && roomCanvasHost && builderRenderer.domElement.parentElement !== roomCanvasHost) {
    roomCanvasHost.appendChild(builderRenderer.domElement);
  }
  if (typeof onBuilderWindowResize === 'function') setTimeout(onBuilderWindowResize, 50);

  // NOTE: do NOT call setBuilderPlayMode(true) here — the legacy play mode
  // hijacks WASD to move `builderSelected` and conflicts with our room player
  // movement. Our enableRoomPlayerMovement() below handles all input cleanly.

  // Show Room HUD overlay (on top of the canvas, with pointer-events disabled except on widgets)
  const hud = document.getElementById('room-hud-overlay');
  if (hud) hud.style.display = 'block';

  // Probe WebXR capability + offer "Enter VR" button if a headset is connected
  detectAndMountVRButton();

  // Mount in-place "Edit Mode" toggle. Live collab editing without leaving the
  // room is more immersive (especially in VR). The legacy fullscreen Pro Editor
  // overlay was removed — for full editor, use the 3D tab + "Save → Room".
  mountRoomEditModeButton();
  mountRoomHdriButton();
  mountRoomAiButton();
  // Tools panel mounts ONLY when Edit Mode is toggled ON (see toggle below).
  // Mounting it on room entry covered the player UI / player tab.

  // Detect input mode (desktop / mobile / VR-capable) and configure controls
  setTimeout(() => detectDeviceMode().then(applyDeviceModeControls), 200);

  // Enable WASD player movement + FPS/TPP camera (auto-spawns local avatar)
  setTimeout(enableRoomPlayerMovement, 300);

  // Load the room's saved scene from VPS (anything pushed via "Save → Room" from Pro Editor)
  // builderScene exists right after initBuilderEngine() above — no reason to idle 700ms
  setTimeout(() => loadAndApplyRoomScene(data.room.slug), 50);

  // Restore room HDRI from meta (after scene applied)
  setTimeout(() => _restoreRoomHdri(data.room.slug), 900);

  // Update HUD info
  const hudName = document.getElementById('room-hud-name');
  if (hudName) hudName.textContent = data.room.name;
  updateRoomPlayerCount();

  // Spawn existing players
  if (data.players && data.players.length > 0) {
    data.players.forEach(p => onRemotePlayerJoin(p));
  }

  // Reset chat
  roomChatMessages = [];
  roomChatUnread = 0;
  const chatMsgs = document.getElementById('room-chat-messages');
  if (chatMsgs) chatMsgs.innerHTML = '';

  // Start broadcasting position
  startPositionBroadcast();

  showNotification('Room Joined', `You joined "${data.room.name}"`);
  if (window.SceneTransitions) window.SceneTransitions.enter();

  // Change environment to room's preset
  if (data.room.environment) {
    changeEnvironmentTheme(data.room.environment);
  }
}

function leaveRoom() {
  if (currentRoomSlug && window.SceneTransitions) window.SceneTransitions.exit();
  if (!currentRoomSlug) return;

  // Send leave message
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: 'leave-room' }));
  }

  // Clean up remote avatars
  Object.keys(remoteAvatars).forEach(pid => removeRemoteAvatarMesh(pid));
  remoteAvatars = {};

  // Clean up environment + room scene objects from builderScene
  if (builderScene) {
    const trash = [];
    builderScene.traverse(o => { if (o.userData?.isEnvironmentDefault || o.userData?.isRoomSceneObject) trash.push(o); });
    trash.forEach(o => o.parent?.remove(o));
    builderScene.userData._islandOcean = null;
  }

  // Stop broadcasting
  stopPositionBroadcast();

  // Exit edit mode + WASD movement + XR session if active
  if (roomEditMode) { roomEditMode = false; _disableRoomEditPicking(); }
  unmountRoomEditorToolsPanel();
  disableRoomPlayerMovement();
  // Mobile thrust/gyro buttons are position:fixed on document.body — without
  // this they stay pinned over the dashboard after leaving the room.
  teardownMobileControls();
  document.getElementById('btn-room-edit-mode')?.remove();
  document.getElementById('in-room-edit-btn')?.remove();
  // Room-only overlays appended to document.body (not inside #room-hud-overlay)
  // linger over the dashboard after leaving unless explicitly removed here.
  ['room-controls-hint', 'hdri-menu-overlay', 'voice-tune-modal', 'wb-toolbar', 'in-room-editor-overlay']
    .forEach(id => document.getElementById(id)?.remove());
  // Drop room-only state so the feature-module toolbars (CSS-gated to
  // body.room-open) hide again outside the room.
  document.body.classList.remove('room-open');
  try {
    if (builderRenderer && builderRenderer.xr && builderRenderer.xr.isPresenting) {
      builderRenderer.xr.getSession()?.end();
    }
  } catch {}

  // Hide HUD + viewport host
  const hud = document.getElementById('room-hud-overlay');
  if (hud) hud.style.display = 'none';
  const viewport = document.getElementById('room-viewport-host');
  if (viewport) viewport.style.display = 'none';

  // Exit play mode
  setBuilderPlayMode(false);

  // Reset state
  currentRoomSlug = null;
  currentRoomData = null;
  myPlayerId = null;

  // Go back to rooms tab
  const roomsTab = document.querySelector('.nav-item[data-tab="rooms"]');
  if (roomsTab) roomsTab.click();

  showNotification('Left Room', 'You have left the room.');
}

// --- Position Broadcasting ---

function startPositionBroadcast() {
  stopPositionBroadcast();
  // Use requestAnimationFrame-based approach for smooth broadcasting
}

function stopPositionBroadcast() {
  if (playerMoveBroadcastInterval) {
    clearInterval(playerMoveBroadcastInterval);
    playerMoveBroadcastInterval = null;
  }
}

function broadcastPlayerPosition() {
  if (!currentRoomSlug || !socket || socket.readyState !== WebSocket.OPEN) return;
  const now = Date.now();
  if (now - lastBroadcastTime < BROADCAST_INTERVAL_MS) return;
  lastBroadcastTime = now;

  // Get the selected/controlled object's position (the player's avatar in play mode)
  let pos = { x: 0, y: 1, z: 5 };
  let rot = { x: 0, y: 0, z: 0 };
  let animState = 'idle';

  if (builderSelected) {
    pos = { x: builderSelected.position.x, y: builderSelected.position.y, z: builderSelected.position.z };
    rot = { x: builderSelected.rotation.x, y: builderSelected.rotation.y, z: builderSelected.rotation.z };

    // Determine animation state from velocity
    if (builderSelected.userData) {
      const vx = builderSelected.userData.velocityX || 0;
      const vz = builderSelected.userData.velocityZ || 0;
      const speed = Math.sqrt(vx * vx + vz * vz);
      if (speed > 0.05) animState = 'run';
      else if (speed > 0.01) animState = 'walk';
    }
  } else if (builderCamera) {
    pos = { x: builderCamera.position.x, y: builderCamera.position.y, z: builderCamera.position.z };
    rot = { x: builderCamera.rotation.x, y: builderCamera.rotation.y, z: builderCamera.rotation.z };
  }

  socket.send(JSON.stringify({
    type: 'player-move',
    position: pos,
    rotation: rot,
    animState
  }));
}

// --- Networked VR pose (head + hands) ---
// WebXR gives us 3 tracked poses: headset + 2 controllers. We broadcast them so
// peers render a real head + floating hands (the Unity-template look), additive
// to the existing light-orb body. World-space — room coords are shared.
function _collectXRPose() {
  if (!builderRenderer || !builderRenderer.xr || !builderRenderer.xr.isPresenting) return null;
  try {
    const cam = builderRenderer.xr.getCamera(builderCamera);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    cam.matrixWorld.decompose(p, q, sc);
    const out = { head: { p: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w] } };
    const keys = ['l', 'r'];
    for (let i = 0; i < _xrControllers.length && i < 2; i++) {
      const cp = new THREE.Vector3(), cq = new THREE.Quaternion(), cs = new THREE.Vector3();
      _xrControllers[i].matrixWorld.decompose(cp, cq, cs);
      out[keys[i]] = { p: [cp.x, cp.y, cp.z], q: [cq.x, cq.y, cq.z, cq.w] };
    }
    return out;
  } catch (e) { return null; }
}

let _xrPoseBroadcastT = 0;
function _xrPoseBroadcastTick() {
  if (!builderRenderer || !builderRenderer.xr || !builderRenderer.xr.isPresenting) return;
  if (!currentRoomSlug || !socket || socket.readyState !== WebSocket.OPEN) return;
  const now = performance.now();
  if (now - _xrPoseBroadcastT < 66) return; // ~15 Hz
  _xrPoseBroadcastT = now;
  const pose = _collectXRPose();
  if (!pose || !pose.head) return;
  socket.send(JSON.stringify({
    type: 'player-move',
    position: { x: pose.head.p[0], y: 0, z: pose.head.p[2] }, // orb sits under the head
    rotation: { x: 0, y: 0, z: 0 },
    animState: 'idle',
    xr: pose,
  }));
}

// --- Remote Avatar Rendering ---

function onRemotePlayerJoin(player) {
  if (remoteAvatars[player.id]) return; // already exists
  if (!builderScene) return;

  const config = player.avatar || {};
  // Deterministic palette color per player (consistent across sessions). If
  // the player explicitly set their own bodyColor, honor it; otherwise pick
  // from the themed palette based on their id hash.
  const bodyColor = (config.bodyColor && config.bodyColor !== '#6366f1')
    ? config.bodyColor
    : _orbColorForPlayer(player.id);

  // Light-orb remote avatar with trail
  const avatarGroup = _buildLightOrbAvatar(bodyColor, { intensity: 1.2, withTrail: true });
  avatarGroup.name = `RemoteAvatar_${player.name}`;
  avatarGroup.userData.isRemoteAvatar = true;
  avatarGroup.userData.playerId = player.id;
  avatarGroup.userData.avatarCfg = player.avatar || {};   // AV7: peer info card (peer-card.js) reads profile from here
  avatarGroup.userData.wt1 = player.wt1 || null;   // PP-peer: their real IdentiKey name, if they have one

  // Floating Name Label (billboard sprite)
  const nameCanvas = document.createElement('canvas');
  nameCanvas.width = 256;
  nameCanvas.height = 64;
  const ctx = nameCanvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 48, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(player.name || 'Guest', 128, 32);

  const nameTexture = new THREE.CanvasTexture(nameCanvas);
  const nameMat = new THREE.SpriteMaterial({ map: nameTexture, transparent: true, depthTest: false });
  const nameSprite = new THREE.Sprite(nameMat);
  nameSprite.position.set(0, 0.8, 0);  // just above the light orb
  nameSprite.scale.set(1.5, 0.38, 1);
  avatarGroup.add(nameSprite);

  // Set initial position
  const initPos = player.position || { x: 0, y: 0, z: 5 };
  avatarGroup.position.set(initPos.x, initPos.y, initPos.z);

  builderScene.add(avatarGroup);

  // AV0 (avatar x10): render this peer's real GLB/VRM model if they set one.
  // Live changes arrive as 'remote-avatar-changed' → respawn → this runs again.
  _applyAvatarLook(avatarGroup, config);   // AV0 model + AV5 head

  // VR rig: head + two hands, world-space, shown only when this peer is in VR.
  const _rigColor = new THREE.Color(bodyColor);
  const _rigMat = () => new THREE.MeshStandardMaterial({ color: _rigColor, emissive: _rigColor, emissiveIntensity: 0.45, roughness: 0.5, metalness: 0.1 });
  const _headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), _rigMat());
  const _visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.02), new THREE.MeshStandardMaterial({ color: 0x05060c, emissive: 0x1a1f3a, emissiveIntensity: 0.6, roughness: 0.3 }));
  _visor.position.set(0, 0.015, -0.12); _headMesh.add(_visor);
  const _handGeo = new THREE.SphereGeometry(0.06, 14, 10);
  const _handL = new THREE.Mesh(_handGeo, _rigMat());
  const _handR = new THREE.Mesh(_handGeo.clone(), _rigMat());
  [_headMesh, _handL, _handR].forEach(m => { m.visible = false; m.userData.isVRRigPart = true; m.userData.isRemoteAvatar = true; builderScene.add(m); });
  avatarGroup.userData.vrRig = { head: _headMesh, l: _handL, r: _handR };

  remoteAvatars[player.id] = {
    mesh: avatarGroup,
    nameLabel: nameSprite,
    targetPos: new THREE.Vector3(initPos.x, initPos.y, initPos.z),
    targetRot: new THREE.Euler(0, 0, 0),
    animState: 'idle',
    color: bodyColor,
  };

  updateRoomPlayerCount();
  updateRoomUserList();
}

function onRemotePlayerLeave(playerId) {
  removeRemoteAvatarMesh(playerId);
  delete remoteAvatars[playerId];
  updateRoomPlayerCount();
  updateRoomUserList();
}

function removeRemoteAvatarMesh(playerId) {
  const avatar = remoteAvatars[playerId];
  if (avatar && avatar.mesh && builderScene) {
    // Also clean up the trail line (lives in scene root, not under the mesh group)
    const trail = avatar.mesh.userData?._trailLine;
    if (trail) {
      builderScene.remove(trail);
      trail.geometry.dispose();
      trail.material.dispose();
    }
    const rig = avatar.mesh.userData && avatar.mesh.userData.vrRig;
    if (rig) {
      ['head', 'l', 'r'].forEach(k => {
        const part = rig[k];
        if (!part) return;
        builderScene.remove(part);
        part.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { Array.isArray(o.material) ? o.material.forEach(m => m.dispose()) : o.material.dispose(); } });
      });
    }
    builderScene.remove(avatar.mesh);
    avatar.mesh.traverse(child => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
        else child.material.dispose();
      }
    });
  }
}

function onRemotePlayerMove(data) {
  const avatar = remoteAvatars[data.playerId];
  if (!avatar) return;

  avatar.targetPos.set(data.position.x, data.position.y, data.position.z);
  avatar.targetRot.set(data.rotation.x, data.rotation.y, data.rotation.z);
  avatar.animState = data.animState || 'idle';

  // Networked VR head + hands
  const rig = (avatar.mesh && avatar.mesh.userData) ? avatar.mesh.userData.vrRig : null;
  if (rig) {
    const xr = data.xr;
    if (xr && xr.head) {
      [['head', xr.head], ['l', xr.l], ['r', xr.r]].forEach(([k, pose]) => {
        const part = rig[k];
        if (!part) return;
        if (pose && pose.p) {
          part.visible = true;
          part.position.set(pose.p[0], pose.p[1], pose.p[2]);
          if (pose.q) part.quaternion.set(pose.q[0], pose.q[1], pose.q[2], pose.q[3]);
        } else { part.visible = false; }
      });
    } else {
      if (rig.head) rig.head.visible = false;
      if (rig.l) rig.l.visible = false;
      if (rig.r) rig.r.visible = false;
    }
  }

  // Update HRTF spatial panner for this peer's voice so it sounds 3D-positioned
  if (voicePeers[data.playerId]) {
    setVoicePeerSpatialPosition(data.playerId, data.position.x, data.position.y, data.position.z);
  }
}

// Smooth interpolation for remote avatars (called from animateBuilder)
function updateRemoteAvatars() {
  const lerpFactor = 0.15;
  const time = Date.now() * 0.001;

  Object.values(remoteAvatars).forEach(avatar => {
    if (!avatar.mesh) return;

    // Smooth position interpolation
    avatar.mesh.position.lerp(avatar.targetPos, lerpFactor);

    // Smooth rotation interpolation
    avatar.mesh.rotation.x += (avatar.targetRot.x - avatar.mesh.rotation.x) * lerpFactor;
    avatar.mesh.rotation.y += (avatar.targetRot.y - avatar.mesh.rotation.y) * lerpFactor;
    avatar.mesh.rotation.z += (avatar.targetRot.z - avatar.mesh.rotation.z) * lerpFactor;

    // Animate limbs based on movement state
    const children = avatar.mesh.children;
    if (children.length >= 6) {
      const lArm = children[2]; // left arm
      const rArm = children[3]; // right arm
      const lLeg = children[4]; // left leg
      const rLeg = children[5]; // right leg

      if (avatar.animState === 'walk' || avatar.animState === 'run') {
        const speed = avatar.animState === 'run' ? 8 : 5;
        const amp = avatar.animState === 'run' ? 0.6 : 0.35;
        lArm.rotation.x = Math.sin(time * speed) * amp;
        rArm.rotation.x = -Math.sin(time * speed) * amp;
        lLeg.rotation.x = -Math.sin(time * speed) * amp;
        rLeg.rotation.x = Math.sin(time * speed) * amp;
      } else {
        // Idle — gentle sway
        lArm.rotation.x *= 0.9;
        rArm.rotation.x *= 0.9;
        lLeg.rotation.x *= 0.9;
        rLeg.rotation.x *= 0.9;
      }
    }

    // Billboard name label
    if (avatar.nameLabel && builderCamera) {
      avatar.nameLabel.lookAt(builderCamera.position);
    }
  });
}

// --- Room Text Chat ---

function toggleRoomChat() {
  roomChatOpen = !roomChatOpen;
  const drawer = document.getElementById('room-chat-drawer');
  if (drawer) drawer.style.display = roomChatOpen ? 'flex' : 'none';

  if (roomChatOpen) {
    roomChatUnread = 0;
    const badge = document.getElementById('room-chat-badge');
    if (badge) badge.style.display = 'none';
    const input = document.getElementById('room-chat-input');
    if (input) setTimeout(() => input.focus(), 100);
  }
}

function sendRoomChat() {
  const input = document.getElementById('room-chat-input');
  if (!input || !input.value.trim()) return;
  if (!socket || socket.readyState !== WebSocket.OPEN || !currentRoomSlug) return;

  socket.send(JSON.stringify({
    type: 'room-chat',
    text: input.value.trim()
  }));

  input.value = '';
  input.focus();
}

function onRoomChatMessage(data) {
  const msg = {
    playerId: data.playerId,
    playerName: data.playerName,
    text: data.text,
    timestamp: data.timestamp
  };
  roomChatMessages.push(msg);
  if (roomChatMessages.length > 100) roomChatMessages.shift();

  // Render in chat drawer
  const container = document.getElementById('room-chat-messages');
  if (container) {
    const isMe = data.playerId === myPlayerId;
    const msgEl = document.createElement('div');
    msgEl.style.cssText = `padding: 6px 10px; background: ${isMe ? 'rgba(99,102,241,0.15)' : 'rgba(255,255,255,0.04)'}; border-radius: 8px; border-left: 2px solid ${isMe ? 'var(--color-primary)' : 'rgba(255,255,255,0.1)'};`;
    msgEl.innerHTML = `
      <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
        <span style="font-weight: 600; font-size: 0.72rem; color: ${isMe ? 'var(--color-primary)' : '#10b981'};">${data.playerName}</span>
        <span style="font-size: 0.6rem; color: var(--text-muted);">${new Date(data.timestamp).toLocaleTimeString()}</span>
      </div>
      <div style="font-size: 0.75rem; color: var(--text-primary); word-break: break-word;">${escapeHtml(data.text)}</div>`;
    container.appendChild(msgEl);
    container.scrollTop = container.scrollHeight;
  }

  // Show chat bubble above remote avatar
  showChatBubble(data.playerId, data.text);

  // Unread badge
  if (!roomChatOpen) {
    roomChatUnread++;
    const badge = document.getElementById('room-chat-badge');
    if (badge) {
      badge.textContent = roomChatUnread;
      badge.style.display = 'inline';
    }
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function showChatBubble(playerId, text) {
  const avatar = remoteAvatars[playerId];
  if (!avatar || !avatar.mesh || !builderScene) return;

  // Create floating chat bubble sprite
  const bubbleCanvas = document.createElement('canvas');
  bubbleCanvas.width = 512;
  bubbleCanvas.height = 128;
  const ctx = bubbleCanvas.getContext('2d');

  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 112, 16);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Truncate text
  const displayText = text.length > 40 ? text.substring(0, 37) + '...' : text;
  ctx.fillText(displayText, 256, 64);

  const bubbleTexture = new THREE.CanvasTexture(bubbleCanvas);
  const bubbleMat = new THREE.SpriteMaterial({ map: bubbleTexture, transparent: true, depthTest: false });
  const bubbleSprite = new THREE.Sprite(bubbleMat);
  bubbleSprite.position.set(0, 2.7, 0);
  bubbleSprite.scale.set(2.5, 0.6, 1);
  avatar.mesh.add(bubbleSprite);

  // Auto-remove after 3 seconds
  setTimeout(() => {
    if (avatar.mesh) {
      avatar.mesh.remove(bubbleSprite);
      bubbleMat.dispose();
      bubbleTexture.dispose();
    }
  }, 3000);
}

// --- Room User List ---

function toggleRoomUserList() {
  roomUserListOpen = !roomUserListOpen;
  const drawer = document.getElementById('room-user-list-drawer');
  if (drawer) drawer.style.display = roomUserListOpen ? 'flex' : 'none';
  if (roomUserListOpen) updateRoomUserList();
}

function updateRoomUserList() {
  const container = document.getElementById('room-user-list');
  if (!container) return;

  let html = '';

  // Add self
  html += `
    <div style="display: flex; align-items: center; gap: 8px; padding: 8px; border-radius: 6px; background: rgba(99,102,241,0.1); margin-bottom: 4px;">
      <div style="width: 8px; height: 8px; border-radius: 50%; background: #10b981;"></div>
      <span style="font-size: 0.75rem; font-weight: 600; color: var(--color-primary);">${avatarConfig.displayName || 'You'} (You)</span>
    </div>`;

  // Add remote players
  Object.entries(remoteAvatars).forEach(([pid, avatar]) => {
    const name = avatar.mesh ? avatar.mesh.name.replace('RemoteAvatar_', '') : 'Player';
    html += `
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 8px; border-radius: 6px; background: rgba(255,255,255,0.03); margin-bottom: 4px; cursor: pointer;"
           onclick="teleportToPlayer('${pid}')"
           title="Click to teleport to this player">
        <div style="display: flex; align-items: center; gap: 8px;">
          <div style="width: 8px; height: 8px; border-radius: 50%; background: #10b981;"></div>
          <span style="font-size: 0.75rem;">${name}</span>
        </div>
        <span style="font-size: 0.6rem; color: var(--text-muted);">Go to →</span>
      </div>`;
  });

  container.innerHTML = html;
}

function updateRoomPlayerCount() {
  const count = Object.keys(remoteAvatars).length + 1; // +1 for self
  const hudPlayers = document.getElementById('room-hud-players');
  if (hudPlayers) hudPlayers.textContent = `${count} player${count !== 1 ? 's' : ''}`;
}

function teleportToPlayer(playerId) {
  const avatar = remoteAvatars[playerId];
  if (!avatar || !builderCamera || !builderControls) return;

  const target = avatar.mesh.position.clone();
  target.y += 2;

  builderCamera.position.set(target.x + 3, target.y + 2, target.z + 3);
  builderControls.target.copy(target);
  builderControls.update();
}

// --- Emote System ---

function onRemotePlayerEmote(data) {
  const avatar = remoteAvatars[data.playerId];
  if (!avatar || !avatar.mesh) return;

  const emotes = {
    wave: '👋', clap: '👏', dance: '💃', celebrate: '🎉',
    thumbsup: '👍', think: '🤔', heart: '❤️', laugh: '😂'
  };

  const emoji = emotes[data.emoteId] || '✨';

  // Show emote particle above avatar
  const emoteCanvas = document.createElement('canvas');
  emoteCanvas.width = 128;
  emoteCanvas.height = 128;
  const ctx = emoteCanvas.getContext('2d');
  ctx.font = '64px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 64, 64);

  const emoteTexture = new THREE.CanvasTexture(emoteCanvas);
  const emoteMat = new THREE.SpriteMaterial({ map: emoteTexture, transparent: true, depthTest: false });
  const emoteSprite = new THREE.Sprite(emoteMat);
  emoteSprite.position.set(0, 2.8, 0);
  emoteSprite.scale.set(0.6, 0.6, 1);
  avatar.mesh.add(emoteSprite);

  // Animate upward and fade
  let elapsed = 0;
  const animateEmote = () => {
    elapsed += 16;
    emoteSprite.position.y += 0.01;
    emoteMat.opacity = 1 - (elapsed / 2000);
    if (elapsed < 2000) {
      requestAnimationFrame(animateEmote);
    } else {
      avatar.mesh.remove(emoteSprite);
      emoteMat.dispose();
      emoteTexture.dispose();
    }
  };
  requestAnimationFrame(animateEmote);
}

function sendEmote(emoteId) {
  if (!socket || socket.readyState !== WebSocket.OPEN || !currentRoomSlug) return;
  socket.send(JSON.stringify({ type: 'player-emote', emoteId }));
}

// --- Object Sync ---

function onRoomObjectSync(data) {
  if (!builderScene || !data.objectData) return;
  const od = data.objectData;

  if (data.action === 'move') {
    const obj = builderScene.getObjectByProperty('uuid', od.uuid);
    if (!obj) return;
    // Lamport ordering — drop stale moves so our local pending edit isn't
    // overwritten by an older broadcast that arrives late.
    const seq = data.seq || 0;
    if ((obj.userData._lastSyncSeq || 0) >= seq) return;
    obj.userData._lastSyncSeq = seq;
    obj.userData._remoteTransformInProgress = true;
    if (od.position) obj.position.set(od.position.x, od.position.y, od.position.z);
    if (od.rotation) obj.rotation.set(od.rotation.x, od.rotation.y, od.rotation.z);
    if (od.scale)    obj.scale.set(od.scale.x, od.scale.y, od.scale.z);
    obj.userData._lastRemoteEditAt = performance.now();
    obj.userData._lastRemoteEditBy = data.playerId;
    requestAnimationFrame(() => { obj.userData._remoteTransformInProgress = false; });
  }

  if (data.action === 'delete') {
    const obj = builderScene.getObjectByProperty('uuid', od.uuid);
    if (obj?.parent) obj.parent.remove(obj);
  }

  if (data.action === 'spawn' && od.assetUrl) {
    // Spawn an uploaded model from a stored GLB URL (UploadTool). Heavy textured
    // assets are stored as files, NOT inlined JSON, so we GLTFLoader them here.
    _loadUploadedAssetIntoScene(od.assetUrl, od.uuid, od);
  } else if (data.action === 'spawn' && od.json) {
    // Spawn from a serialized THREE.Object3D JSON (sent by another editor)
    try {
      const loader = new THREE.ObjectLoader();
      const obj = loader.parse(od.json);
      obj.userData.isRoomSceneObject = true;
      builderScene.add(obj);
    } catch (e) { console.warn('[Room sync] spawn parse failed:', e); }
  }
}

// Load an uploaded GLB asset (by URL) into builderScene, stamping uuid/transform.
// Shared by remote spawn sync and live-object reload. dedup on uuid.
function _loadUploadedAssetIntoScene(assetUrl, uuid, rec) {
  if (!builderScene || !assetUrl) return;
  if (uuid && builderScene.getObjectByProperty('uuid', uuid)) return;
  const loader = new THREE.GLTFLoader();
  if (THREE.DRACOLoader) {
    const d = new THREE.DRACOLoader();
    d.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/draco/');
    loader.setDRACOLoader(d);
  }
  loader.load(assetUrl, (g) => {
    const obj = g.scene || g.scenes[0];
    if (uuid) obj.uuid = uuid;
    obj.userData.isRoomSceneObject = true;
    obj.userData._assetUrl = assetUrl;
    if (rec && rec.name) obj.name = rec.name;
    if (rec && rec.position) obj.position.set(rec.position.x, rec.position.y, rec.position.z);
    if (rec && rec.rotation) obj.rotation.set(rec.rotation.x, rec.rotation.y, rec.rotation.z);
    if (rec && rec.scale)    obj.scale.set(rec.scale.x, rec.scale.y, rec.scale.z);
    obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    builderScene.add(obj);
    if (window.JellyOutliner && window.JellyOutliner.refresh) setTimeout(() => window.JellyOutliner.refresh(), 200);
    if (typeof _refreshOutliner === 'function') _refreshOutliner();
  }, undefined, (e) => console.warn('[upload] asset load failed:', assetUrl, e));
}

// Called by UploadTool after a model is normalised + uploaded. Adds it locally
// and broadcasts a spawn so it persists to live-objects.json and reaches peers.
function spawnUploadedAsset(assetUrl, type, opts) {
  opts = opts || {};
  if (!builderScene) { console.warn('[upload] no builderScene — open a room first'); return; }
  const loader = new THREE.GLTFLoader();
  if (THREE.DRACOLoader) {
    const d = new THREE.DRACOLoader();
    d.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/draco/');
    loader.setDRACOLoader(d);
  }
  loader.load(assetUrl, (g) => {
    const obj = g.scene || g.scenes[0];
    obj.userData.isRoomSceneObject = true;
    obj.userData._assetUrl = assetUrl;
    if (opts.name) obj.name = opts.name;
    obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    builderScene.add(obj);
    if (window.JellyOutliner && window.JellyOutliner.refresh) setTimeout(() => window.JellyOutliner.refresh(), 200);
    if (typeof _refreshOutliner === 'function') _refreshOutliner();
    // Broadcast + persist (assetUrl record — not toJSON).
    if (socket && socket.readyState === WebSocket.OPEN && currentRoomSlug) {
      socket.send(JSON.stringify({
        type: 'room-object-sync', action: 'spawn', seq: Date.now(),
        objectData: {
          uuid: obj.uuid, assetUrl: assetUrl, assetType: type || 'glb', name: obj.name || '',
          position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
          rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
          scale:    { x: obj.scale.x,    y: obj.scale.y,    z: obj.scale.z }
        }
      }));
    }
  }, undefined, (e) => console.warn('[upload] spawn load failed:', assetUrl, e));
}

// ==========================================================================
// COLLABORATIVE EDIT MODE — toggle in-room editor with shared transform sync
// ==========================================================================
let roomEditMode = false;
let _editGizmo = null;        // THREE.TransformControls
let _editSelected = null;     // currently-selected mesh in edit mode
let _editPickRaycaster = null;
let _editPointerDownHandler = null;
let _editTransformBroadcastThrottle = 0;
let _editDrag = null;             // active direct-drag session
let _editDragMoveHandler = null;
let _editDragUpHandler = null;

function toggleRoomEditMode() {
  if (!builderScene || !builderCamera || !builderRenderer || !currentRoomSlug) {
    return alert('Join a room first');
  }
  roomEditMode = !roomEditMode;
  const btn = document.getElementById('btn-room-edit-mode');
  if (btn) {
    btn.style.background = roomEditMode ? 'rgba(251,191,36,0.25)' : 'rgba(5,7,15,0.85)';
    btn.style.color = roomEditMode ? '#fbbf24' : 'var(--text-muted)';
    btn.querySelector('span').textContent = roomEditMode ? 'Edit Mode: ON' : 'Edit Mode: OFF';
  }

  if (roomEditMode) {
    // Release pointer lock + pause our WASD movement so the orbit camera can take over
    if (document.pointerLockElement) document.exitPointerLock();
    _roomMovementActive = false;
    if (builderControls) {
      builderControls.enabled = true;
      // Aim orbit at the player so transitioning feels natural
      if (_localPlayer) builderControls.target.copy(_localPlayer.position);
    }
    _enableRoomEditPicking();
    mountRoomEditorToolsPanel();
    showNotification('Edit Mode', 'Click an object to select · drag gizmo to transform · changes sync to all players');
  } else {
    _disableRoomEditPicking();
    unmountRoomEditorToolsPanel();
    // Resume WASD movement — disable orbit again
    if (builderControls) builderControls.enabled = false;
    _roomMovementActive = !!_localPlayer;  // resume if we still have a player
    showNotification('Edit Mode', 'Off — WASD movement enabled again. Click canvas for mouselook.');
  }
}

function _enableRoomEditPicking() {
  if (!_editGizmo) {
    _editGizmo = new THREE.TransformControls(builderCamera, builderRenderer.domElement);
    _editGizmo.setSize(0.8);
    builderScene.add(_editGizmo);
    // Pause orbit camera while dragging the gizmo
    _editGizmo.addEventListener('dragging-changed', (ev) => {
      if (builderControls) builderControls.enabled = !ev.value;
      // On drag end, broadcast to peers
      if (!ev.value && _editSelected) broadcastEditedTransform(_editSelected);
    });
    // Throttled continuous broadcast while dragging (so peers see live motion)
    _editGizmo.addEventListener('change', () => {
      if (!_editSelected) return;
      const now = performance.now();
      if (now - _editTransformBroadcastThrottle < 80) return; // ~12 updates/sec
      _editTransformBroadcastThrottle = now;
      broadcastEditedTransform(_editSelected);
    });
  }
  _editPickRaycaster = new THREE.Raycaster();
  _editPointerDownHandler = (e) => {
    // Only handle clicks on the canvas, ignore HUD
    if (e.target !== builderRenderer.domElement) return;
    if (e.button !== 0) return;
    // Pointer is over a gizmo handle — let TransformControls take the drag.
    // Without this, the raycast below misses (gizmo is not a candidate),
    // falls into _wtClearSelection() and detaches the gizmo mid-grab.
    if (_editGizmo && (_editGizmo.axis || _editGizmo.dragging)) return;
    const rect = builderRenderer.domElement.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    _editPickRaycaster.setFromCamera(mouse, builderCamera);
    // Candidate meshes: only room-scene objects (not env, not avatars, not gizmo)
    const candidates = [];
    builderScene.traverse(o => {
      // Any mesh that IS a room-scene object OR is a descendant of one. Uploaded
      // GLBs are Groups: only the root carries isRoomSceneObject, the child meshes
      // don't — so checking the mesh alone made imported models unclickable.
      if (!o.isMesh || o.userData.isRemoteAvatar) return;
      for (let n = o; n; n = n.parent) {
        if (n.userData?.isRoomSceneObject) { candidates.push(o); break; }
      }
    });
    const hits = _editPickRaycaster.intersectObjects(candidates, true);
    if (hits.length) {
      // Walk up to find the top-level room-scene object (in case we hit a child mesh)
      // Climb from the hit child mesh up to the object that carries the flag
      // (the GLB root group, or the primitive mesh itself).
      let target = hits[0].object;
      while (target && !target.userData?.isRoomSceneObject && target.parent) target = target.parent;
      if (e.shiftKey) {
        // Shift+click toggles target in/out of the multi-selection
        if (_wtSelectedSet.has(target.uuid)) {
          _wtSelectedSet.delete(target.uuid);
          _hideRemoteClaim(target.uuid);
          if (_wtSelectedSet.size === 0) {
            if (_editGizmo) _editGizmo.detach();
            _editSelected = null;
          } else if (_wtSelectedSet.size === 1) {
            const onlyUuid = _wtSelectedSet.values().next().value;
            const only = builderScene.getObjectByProperty('uuid', onlyUuid);
            _editSelected = only; if (only && _editGizmo) _editGizmo.attach(only);
          } else {
            _wtRebuildMultiSelectProxy();
          }
        } else {
          _wtAddToSelection(target);
        }
      } else {
        // Plain click — clear set, select only this object
        _wtClearSelection();
        _wtSelectedSet.add(target.uuid);
        _editSelected = target;
        _editGizmo.attach(target);
        _claimObject(target.uuid);
        // Direct drag — grab the object itself and slide it on its floor plane
        // (no need to aim at the gizmo arrows). Y stays fixed; use the gizmo
        // for vertical moves, rotation and scale.
        const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -target.position.y);
        const pt0 = new THREE.Vector3();
        if (_editPickRaycaster.ray.intersectPlane(dragPlane, pt0)) {
          _editDrag = {
            obj: target,
            plane: dragPlane,
            offset: target.position.clone().sub(pt0),
            startPos: target.position.clone(),
            startRot: target.rotation.clone(),
            startScl: target.scale.clone(),
            prevControlsEnabled: builderControls ? builderControls.enabled : false,
            moved: false
          };
          if (builderControls) builderControls.enabled = false;
        }
      }
    } else if (!e.shiftKey) {
      _wtClearSelection();
    }
    _refreshOutliner();
    _refreshInspector();
  };
  builderRenderer.domElement.addEventListener('pointerdown', _editPointerDownHandler);

  _editDragMoveHandler = (e) => {
    if (!_editDrag || !builderRenderer) return;
    const rect = builderRenderer.domElement.getBoundingClientRect();
    const m = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    _editPickRaycaster.setFromCamera(m, builderCamera);
    const pt = new THREE.Vector3();
    if (!_editPickRaycaster.ray.intersectPlane(_editDrag.plane, pt)) return;
    _editDrag.obj.position.set(pt.x + _editDrag.offset.x, _editDrag.startPos.y, pt.z + _editDrag.offset.z);
    _editDrag.moved = true;
    const now = performance.now();
    if (now - _editTransformBroadcastThrottle >= 80) {
      _editTransformBroadcastThrottle = now;
      broadcastEditedTransform(_editDrag.obj);
    }
  };
  _editDragUpHandler = () => {
    if (!_editDrag) return;
    const d = _editDrag;
    _editDrag = null;
    if (builderControls) builderControls.enabled = d.prevControlsEnabled;
    if (d.moved) {
      broadcastEditedTransform(d.obj);
      const cmd = _cmdTransformSnapshot(d.obj, d.startPos, d.startRot, d.startScl);
      _wtHistory.undo.push(cmd);
      if (_wtHistory.undo.length > _wtHistory.MAX) _wtHistory.undo.shift();
      _wtHistory.redo.length = 0;
      _wtRenderHistoryBadge();
      _refreshInspector();
    }
  };
  builderRenderer.domElement.addEventListener('pointermove', _editDragMoveHandler);
  window.addEventListener('pointerup', _editDragUpHandler);

  // When user drags the gizmo, propagate to multi-select set + record undoable transform
  if (_editGizmo) {
    let _gizmoPreSnapshot = null;
    _editGizmo.addEventListener('mouseDown', () => {
      if (_editSelected && !_editSelected.userData?._isMultiProxy) {
        _gizmoPreSnapshot = {
          pos: _editSelected.position.clone(),
          rot: _editSelected.rotation.clone(),
          scl: _editSelected.scale.clone(),
          obj: _editSelected
        };
      }
    });
    _editGizmo.addEventListener('mouseUp', () => {
      if (_gizmoPreSnapshot && _gizmoPreSnapshot.obj === _editSelected) {
        const cmd = _cmdTransformSnapshot(_editSelected, _gizmoPreSnapshot.pos, _gizmoPreSnapshot.rot, _gizmoPreSnapshot.scl);
        // Already applied via gizmo drag; we just record without re-doing
        _wtHistory.undo.push(cmd);
        if (_wtHistory.undo.length > _wtHistory.MAX) _wtHistory.undo.shift();
        _wtHistory.redo.length = 0;
        _wtRenderHistoryBadge();
      }
      _gizmoPreSnapshot = null;
    });
    _editGizmo.addEventListener('change', _wtSyncMultiSelectProxy);
  }
}

function _claimObject(uuid) {
  if (!socket || socket.readyState !== WebSocket.OPEN || !currentRoomSlug || !uuid) return;
  const color = (currentUser && currentUser.color) || '#fbbf24';
  const name  = (currentUser && currentUser.name)  || (currentUser && currentUser.username) || 'Editor';
  socket.send(JSON.stringify({ type: 'room-object-claim', uuid, color, name }));
}
function _releaseObjectClaim(uuid) {
  if (!socket || socket.readyState !== WebSocket.OPEN || !currentRoomSlug || !uuid) return;
  socket.send(JSON.stringify({ type: 'room-object-release', uuid }));
}

function _disableRoomEditPicking() {
  if (_editSelected) _releaseObjectClaim(_editSelected.uuid);
  if (_editGizmo) {
    _editGizmo.detach();
  }
  if (_editPointerDownHandler && builderRenderer) {
    builderRenderer.domElement.removeEventListener('pointerdown', _editPointerDownHandler);
    _editPointerDownHandler = null;
  }
  if (_editDragMoveHandler && builderRenderer) {
    builderRenderer.domElement.removeEventListener('pointermove', _editDragMoveHandler);
    _editDragMoveHandler = null;
  }
  if (_editDragUpHandler) {
    window.removeEventListener('pointerup', _editDragUpHandler);
    _editDragUpHandler = null;
  }
  _editDrag = null;
  _editSelected = null;
}

// Remote claim visualization — outline mesh + floating name label per claimed object.
const _claimedRemoteObjects = new Map(); // uuid → { outline, labelSprite, by, color }
function _showRemoteClaim(uuid, playerId, color, name) {
  if (!builderScene) return;
  _hideRemoteClaim(uuid);
  const obj = builderScene.getObjectByProperty('uuid', uuid);
  if (!obj || !obj.geometry) return;
  let outlineMesh = null;
  try {
    const outlineMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color || '#fbbf24'),
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });
    outlineMesh = new THREE.Mesh(obj.geometry, outlineMat);
    outlineMesh.scale.set(1.06, 1.06, 1.06);
    outlineMesh.userData._claimOutline = true;
    obj.add(outlineMesh);
  } catch (e) { console.warn('outline failed', e); }

  // Floating label sprite above the object
  let labelSprite = null;
  try {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(10,10,11,0.85)';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = color || '#fbbf24';
    ctx.font = 'bold 26px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✎ ' + (name || 'Editor'), c.width / 2, c.height / 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    labelSprite = new THREE.Sprite(mat);
    labelSprite.scale.set(1.6, 0.4, 1);
    labelSprite.position.set(0, 1.4, 0);
    labelSprite.userData._claimLabel = true;
    obj.add(labelSprite);
  } catch (e) { console.warn('label failed', e); }

  _claimedRemoteObjects.set(uuid, { outline: outlineMesh, labelSprite, by: playerId, color });
}

function _hideRemoteClaim(uuid) {
  const ent = _claimedRemoteObjects.get(uuid);
  if (!ent) return;
  if (ent.outline && ent.outline.parent) {
    ent.outline.parent.remove(ent.outline);
    ent.outline.material?.dispose();
  }
  if (ent.labelSprite && ent.labelSprite.parent) {
    ent.labelSprite.parent.remove(ent.labelSprite);
    if (ent.labelSprite.material?.map) ent.labelSprite.material.map.dispose();
    ent.labelSprite.material?.dispose();
  }
  _claimedRemoteObjects.delete(uuid);
}

function broadcastEditedTransform(obj) {
  if (!obj || obj.userData?._remoteTransformInProgress) return;
  if (!socket || socket.readyState !== WebSocket.OPEN || !currentRoomSlug) return;
  socket.send(JSON.stringify({
    type: 'room-object-sync',
    action: 'move',
    seq: Date.now(),
    objectData: {
      uuid: obj.uuid,
      position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
      rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
      scale:    { x: obj.scale.x,    y: obj.scale.y,    z: obj.scale.z    },
    },
  }));
}

// Mount Edit Mode toggle button in room HUD (next to the existing Edit Scene button)
// ==========================================================================
// ROOM PLAYER MOVEMENT — local avatar + WASD + FPS/TPP camera modes
// Replaces the legacy "WASD-moves-selected-object" play mode for room context.
// ==========================================================================
let _localPlayer = null;
let _roomCameraMode = 'tpp';          // 'tpp' (third-person) or 'fps' (first-person)
let _tppOrbitMode = 'locked';         // 'locked' (camera follows player rotation, standard game) | 'free' (perspective orbit, mouse moves camera independently)
let _roomMovementActive = false;
let _playerKeys = { w:false, a:false, s:false, d:false, shift:false, space:false, c:false };
let _playerYaw = 0;                   // horizontal facing (radians); in 'locked' = camera+player both, in 'free' = camera only
let _playerPitch = 0;                 // vertical
let _playerYawTarget = 0;             // raw mouse target — actual yaw eases toward this in TPP
let _playerPitchTarget = 0;
const _tppCamDesired = new THREE.Vector3();
let _tppCamSnap = true;               // snap (no lerp) on first frame after entering a room
let _playerVelY = 0;
let _pointerLocked = false;
const _camForward = new THREE.Vector3();
const _camRight   = new THREE.Vector3();
const _worldUp    = new THREE.Vector3(0, 1, 0);
const PLAYER_WALK_SPEED = 0.10;
const PLAYER_RUN_SPEED  = 0.20;
// CS-style source-engine movement (FPS mode only) — speeds in units/second
const FPS_RUN_SPEED  = 6.5;   // default move speed (CS: you run by default)
const FPS_WALK_SPEED = 3.0;   // Shift = quiet walk (CS convention — shift slows you)
const FPS_CROUCH_SPEED = 2.2;
const FPS_FRICTION   = 8.0;   // ground friction /s — instant-feeling counter-strafe stops
const FPS_ACCEL      = 14.0;  // ground accel — max speed in ~0.1s
const FPS_AIR_ACCEL  = 2.5;   // limited air control, momentum preserved
const FPS_AIR_CAP    = 1.0;   // air-strafe speed gain cap
let _playerVelX = 0, _playerVelZ = 0;
let _fpsEyeCur = null;        // eased eye height (crouch transitions)
const PLAYER_JUMP_VEL   = 0.32;
const PLAYER_GRAVITY    = 0.018;
let TPP_DISTANCE = 4.0;            // mutable so scroll wheel can zoom
const TPP_DISTANCE_MIN = 1.0;
const TPP_DISTANCE_MAX = 25.0;
const TPP_HEIGHT       = 1.6;
const FPS_EYE_HEIGHT   = 1.0;       // ~1.6m eye line (orb rests at 0.6) — orb-center height put the ground in your face
let _playerFov = 75;                 // mutable for FPS zoom via wheel; 75 = comfortable FPS default
let _lastPlayerBroadcast = 0;

// Deterministic palette — hashing playerId gives consistent color per peer
// across sessions/devices, so the same person always shows up the same color.
const ORB_PALETTE = [
  '#a78bfa', // violet
  '#60a5fa', // blue
  '#34d399', // emerald
  '#fbbf24', // amber
  '#f87171', // red
  '#ec4899', // pink
  '#22d3ee', // cyan
  '#a3e635', // lime
  '#fb923c', // orange
  '#c084fc', // purple
  '#5eead4', // teal
  '#fcd34d', // gold
];
function _orbColorForPlayer(uid) {
  if (!uid) return ORB_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < uid.length; i++) hash = ((hash << 5) - hash + uid.charCodeAt(i)) | 0;
  return ORB_PALETTE[Math.abs(hash) % ORB_PALETTE.length];
}

// Build a glowing light-orb avatar — clean, vibey, no plagiarized humanoid.
// Includes core+halo+aura, a real PointLight, plus an attached trail buffer
// rendered as a fading line segment behind the orb when moving.
function _buildLightOrbAvatar(color, opts = {}) {
  const c = new THREE.Color(color || '#a78bfa');
  const group = new THREE.Group();
  group.userData.isLightOrb = true;

  // Core glowing sphere (small, bright)
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 24, 16),
    new THREE.MeshBasicMaterial({ color: c, fog: false })
  );
  group.add(core);

  // Outer halo (slightly transparent, larger, additive blending for bloom-ish look)
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 24, 16),
    new THREE.MeshBasicMaterial({
      color: c, transparent: true, opacity: 0.32,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    })
  );
  group.add(halo);

  // Outer faint glow
  const aura = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 16, 12),
    new THREE.MeshBasicMaterial({
      color: c, transparent: true, opacity: 0.12,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    })
  );
  group.add(aura);

  // Real point light — illuminates surroundings
  const light = new THREE.PointLight(c, opts.intensity ?? 1.6, 12, 1.6);
  group.add(light);
  group.userData.coreMesh = core;
  group.userData.haloMesh = halo;
  group.userData.auraMesh = aura;
  group.userData.lightSource = light;
  group.userData._color = c.clone();

  // Bobbing animation state
  group.userData._bobBase = 0;
  group.userData._bobPhase = Math.random() * Math.PI * 2;

  // Light trail — fading line segments behind the orb when moving.
  // The trail lives in world space (added to the scene root, not the group)
  // so it doesn't rotate/move with the orb.
  group.userData._trailCapacity = opts.trailLength ?? 40;
  group.userData._trailPoints = [];          // recent positions (world coords)
  // Geometry created lazily on first attach to scene
  group.userData._buildTrail = (scene) => {
    if (group.userData._trailLine) return;
    const N = group.userData._trailCapacity;
    const positions = new Float32Array(N * 3);
    const colors = new Float32Array(N * 3);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const line = new THREE.Line(geom, mat);
    line.frustumCulled = false;
    geom.setDrawRange(0, 0);  // start with no segments — populated as movement collects
    scene.add(line);
    group.userData._trailLine = line;
  };

  return group;
}

// ── AVATAR ×10 · AV0 — render a real GLB/VRM model in place of the light-orb ──
// rnd/AVATAR-X10-PLAN.md. avatarConfig.modelUrl was stored + broadcast but never
// rendered (peers always drew as orbs). This closes that hole for self AND peers.
// Auto-detects .vrm vs .glb: VRM files are glTF underneath so GLTFLoader renders
// their MESH now; the full VRM humanoid rig (bones/blendshapes via three-vrm) is a
// tracked follow-on — the `isVRM && window.THREE_VRM` hook below activates it when
// the lib is present, without touching this code. Null-guarded per CLAUDE.md.
let _avatarDraco = null;
function _avatarLoader() {
  if (!THREE || !THREE.GLTFLoader) return null;
  const loader = new THREE.GLTFLoader();
  try {
    if (THREE.DRACOLoader) {
      if (!_avatarDraco) { _avatarDraco = new THREE.DRACOLoader(); _avatarDraco.setDecoderPath('https://www.gstatic.com/draco/v1/decoders/'); }
      loader.setDRACOLoader(_avatarDraco);
    }
  } catch (e) { /* draco optional — most avatars aren't compressed */ }
  return loader;
}
// Swap the loaded model into an avatar group: strip orb visuals (keep light + name +
// VR rig), normalize to ~1.7m * scale, center on the group origin (the player point).
// AV2: transform opts pulled from an avatar config (self or peer) — scale / ground
// offset / facing. Backward-compatible: a bare number is treated as scale.
function _avatarOpts(c) {
  c = c || {};
  return { scale: c.modelScale || 1, offsetY: c.modelOffsetY || 0, rotY: (c.modelRotY || 0) * Math.PI / 180, hidden: Array.isArray(c.modelHidden) ? c.modelHidden : [], blend: (c.modelBlend && typeof c.modelBlend === 'object') ? c.modelBlend : {}, headUrl: c.headUrl || null, headScale: c.headScale || 1 };
}
// AV5: dreamball-as-head. No skeleton needed — a HEAD SOCKET (plain Group) rides the
// avatar group at head height; the dreamball/GLB loads into it normalized to head size.
// Works on the light-orb AND on a custom model; peers get it via the same opts path.
function _applyAvatarHead(group, opts) {
  if (!group) return;
  opts = opts || {};
  const old = group.userData.headSocket;
  if (old) { group.remove(old); group.userData.headSocket = null; }
  if (!opts.headUrl) return;
  const loader = _avatarLoader();
  if (!loader) return;
  const socket = new THREE.Group();
  socket.name = 'HeadSocket';
  // Head height: custom model is normalized to 1.7m*scale centered on the group origin
  // (top ≈ +0.85*scale + ground offset) → head sits just below the top. Orb: above the core.
  socket.position.y = group.userData.avatarModel ? (0.78 * (opts.scale || 1) + (opts.offsetY || 0)) : 0.45;
  group.add(socket);
  group.userData.headSocket = socket;
  loader.load(opts.headUrl, (gltf) => {
    try {
      if (group.userData.headSocket !== socket) return;   // superseded by a newer head while loading
      const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
      if (!root) return;
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const ctr = box.getCenter(new THREE.Vector3());
      const d = Math.max(size.x, size.y, size.z) || 1;
      const s = (0.38 * (opts.headScale || 1)) / d;   // ~head-sized, whatever the source scale
      root.scale.setScalar(s);
      root.position.set(-ctr.x * s, -ctr.y * s, -ctr.z * s);
      socket.add(root);
    } catch (e) { console.warn('[avatar] head apply failed:', e && e.message); }
  }, undefined, (err) => { console.warn('[avatar] head load failed:', opts.headUrl, err && err.message); });
}
// AV3: hide/show model parts by NODE NAME (stable across peers — GLB names, not uuids).
function _applyAvatarHidden(root, hidden) {
  if (!root) return;
  const set = new Set(hidden || []);
  root.traverse(o => { if (o.name) o.visible = !set.has(o.name); });
}
// AV4: per-part layer blend mode + opacity, keyed by NODE NAME (same cross-peer law as
// AV3). blend = { name: { b:'normal'|'add'|'multiply'|'subtract', o:0..1 } }.
// GLB materials are often SHARED between meshes — clone before modifying so one part's
// blend never bleeds into another (the classic shared-material trap).
// THREE r128: NoBlending=0, NormalBlending=1, AdditiveBlending=2, SubtractiveBlending=3, MultiplyBlending=4
const _AV_BLENDS = { normal: THREE.NormalBlending, add: THREE.AdditiveBlending, subtract: THREE.SubtractiveBlending, multiply: THREE.MultiplyBlending };
function _applyAvatarBlend(root, blend) {
  if (!root || !blend) return;
  root.traverse(o => {
    if (!o.isMesh || !o.name || !blend[o.name]) return;
    const cfg = blend[o.name];
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const cloned = mats.map(m => {
      if (!m) return m;
      if (!o.userData._avOwnMat) m = m.clone();   // clone once per mesh, then reuse
      const mode = _AV_BLENDS[cfg.b] != null ? _AV_BLENDS[cfg.b] : THREE.NormalBlending;
      m.blending = mode;
      const op = (typeof cfg.o === 'number') ? Math.max(0, Math.min(1, cfg.o)) : 1;
      m.opacity = op;
      m.transparent = (op < 1) || mode !== THREE.NormalBlending;   // additive/multiply need the transparent pass
      m.depthWrite = !(m.transparent);           // avoid halo sorting artifacts on fx layers
      m.needsUpdate = true;
      return m;
    });
    o.material = Array.isArray(o.material) ? cloned : cloned[0];
    o.userData._avOwnMat = true;
  });
}
function _applyAvatarModel(group, root, opts) {
  if (!group || !root) return;
  opts = (typeof opts === 'number') ? { scale: opts } : (opts || {});
  ['coreMesh', 'haloMesh', 'auraMesh'].forEach(k => {
    const m = group.userData[k];
    if (m) { group.remove(m); try { m.geometry && m.geometry.dispose(); m.material && m.material.dispose(); } catch (e) {} group.userData[k] = null; }
  });
  if (group.userData.avatarModel) { group.remove(group.userData.avatarModel); group.userData.avatarModel = null; }
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const ctr = box.getCenter(new THREE.Vector3());
  const h = size.y || 1;
  const s = (1.7 * (opts.scale || 1)) / h;
  root.scale.setScalar(s);
  // center horizontally on the player point; AV2 ground-offset seats the model vertically
  root.position.set(-ctr.x * s, -ctr.y * s + (opts.offsetY || 0), -ctr.z * s);
  root.rotation.y = (opts.rotY || 0);   // AV2 facing
  root.userData.isAvatarModel = true;
  group.add(root);
  group.userData.avatarModel = root;
  _applyAvatarHidden(root, opts.hidden);   // AV3: re-apply hidden parts (self + peers)
  _applyAvatarBlend(root, opts.blend);      // AV4: re-apply per-part blend/opacity (self + peers)
}
function loadAvatarModel(group, url, opts, onDone) {
  const loader = _avatarLoader();
  if (!group || !url || !loader) { if (onDone) onDone(false); return; }
  const isVRM = /\.vrm(\?|$)/i.test(String(url));
  loader.load(url, (gltf) => {
    try {
      if (isVRM && window.THREE_VRM && window.THREE_VRM.VRM && window.THREE_VRM.VRM.from) {
        window.THREE_VRM.VRM.from(gltf).then(vrm => { group.userData.vrm = vrm; _applyAvatarModel(group, vrm.scene, opts); if (onDone) onDone(true, vrm.scene); })
          .catch(() => { _applyAvatarModel(group, gltf.scene, opts); if (onDone) onDone(true, gltf.scene); });
      } else {
        const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        _applyAvatarModel(group, root, opts);
        if (onDone) onDone(true, root);
      }
    } catch (e) { console.warn('[avatar] apply failed:', e && e.message); if (onDone) onDone(false); }
  }, undefined, (err) => { console.warn('[avatar] model load failed:', url, err && err.message); if (onDone) onDone(false); });
}

// AV5: apply a full avatar look (model then head — head socket height depends on the
// mounted model, so it applies in the model's onDone; orb-only heads apply directly).
function _applyAvatarLook(group, config) {
  const opts = _avatarOpts(config);
  if (config && config.modelUrl) loadAvatarModel(group, config.modelUrl, opts, () => _applyAvatarHead(group, opts));
  else _applyAvatarHead(group, opts);
}

function _buildLocalPlayerMesh() {
  const group = _buildLightOrbAvatar(avatarConfig.bodyColor || '#a78bfa', { intensity: 1.8, withTrail: true });
  group.name = 'LocalPlayer';
  group.userData.isLocalPlayer = true;
  // AV0: render my own custom model if set (else the orb stays)
  _applyAvatarLook(group, avatarConfig);   // AV0 model + AV5 head
  return group;
}

// AV0: live-swap the local player's model without a room rejoin (called by the
// avatar model setters). Rebuilds the orb visuals then applies/clears the model.
function rebuildLocalPlayerModel() {
  if (!_localPlayer) return;
  const g = _localPlayer;
  // if a model is already mounted, drop it; ensure orb visuals exist to fall back to
  if (g.userData.avatarModel) { g.remove(g.userData.avatarModel); g.userData.avatarModel = null; }
  if (avatarConfig.modelUrl) {
    loadAvatarModel(g, avatarConfig.modelUrl, _avatarOpts(avatarConfig), () => _applyAvatarHead(g, _avatarOpts(avatarConfig)));
    return;
  }
  _applyAvatarHead(g, _avatarOpts(avatarConfig));   // AV5: head on the orb (or clear it)
  if (!g.userData.coreMesh) {
    // rebuild the orb (model was cleared) — cheapest path is a fresh orb group's meshes
    const fresh = _buildLightOrbAvatar(avatarConfig.bodyColor || '#a78bfa', { intensity: 1.8 });
    ['coreMesh', 'haloMesh', 'auraMesh'].forEach(k => { const m = fresh.userData[k]; if (m) { g.add(m); g.userData[k] = m; } });
  }
}

function enableRoomPlayerMovement() {
  if (!builderScene || !builderCamera) return;
  if (_localPlayer) return; // already enabled

  _localPlayer = _buildLocalPlayerMesh();
  // Spawn the orb south of origin, looking NORTH (toward origin) so player can
  // immediately see objects saved from Pro Editor (which default to position 0,0,0).
  _localPlayer.position.set(0, 1.0, 6);
  builderScene.add(_localPlayer);

  _playerYaw = 0;          // yaw=0 ⇒ camera looks -Z (toward origin from z=6)
  _playerPitch = 0;
  _playerVelY = 0;

  // Disable orbit controls — we're driving the camera manually
  if (builderControls) builderControls.enabled = false;

  // Input listeners
  window.addEventListener('keydown', _onPlayerKeyDown);
  window.addEventListener('keyup',   _onPlayerKeyUp);
  builderRenderer.domElement.addEventListener('pointerdown', _onPlayerPointerDown);
  builderRenderer.domElement.addEventListener('wheel', _onPlayerWheel, { passive: false });
  document.addEventListener('pointerlockchange', _onPointerLockChange);
  document.addEventListener('mousemove', _onPlayerMouseMove);

  _roomMovementActive = true;
  _playerYawTarget = _playerYaw;
  _playerPitchTarget = _playerPitch;
  _tppCamSnap = true;
  mountRoomCameraModeButton();
}

function disableRoomPlayerMovement() {
  _roomMovementActive = false;
  // Reset FOV + TPP distance so a fresh session starts clean
  _playerFov = 75;
  TPP_DISTANCE = 4.0;
  if (builderCamera) {
    builderCamera.fov = _playerFov;
    builderCamera.updateProjectionMatrix();
  }
  if (_localPlayer && builderScene) {
    // Tear down the trail line (sits in scene root, not under the orb group)
    const trail = _localPlayer.userData?._trailLine;
    if (trail) {
      builderScene.remove(trail);
      trail.geometry.dispose();
      trail.material.dispose();
    }
    builderScene.remove(_localPlayer);
    _localPlayer = null;
  }
  window.removeEventListener('keydown', _onPlayerKeyDown);
  window.removeEventListener('keyup',   _onPlayerKeyUp);
  if (builderRenderer) {
    builderRenderer.domElement.removeEventListener('pointerdown', _onPlayerPointerDown);
    builderRenderer.domElement.removeEventListener('wheel', _onPlayerWheel);
  }
  document.removeEventListener('pointerlockchange', _onPointerLockChange);
  document.removeEventListener('mousemove', _onPlayerMouseMove);
  if (document.pointerLockElement) document.exitPointerLock();
  document.getElementById('btn-room-camera-mode')?.remove();
  if (builderControls) builderControls.enabled = true;
}

function _onPlayerKeyDown(e) {
  // Ignore when typing in inputs
  const tag = (e.target?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;
  // Also skip if currently in edit mode (gizmo grabs input)
  if (roomEditMode) return;
  const k = e.key.toLowerCase();
  if (k === 'w' || k === 'arrowup')    _playerKeys.w = true;
  if (k === 'a' || k === 'arrowleft')  _playerKeys.a = true;
  if (k === 's' || k === 'arrowdown')  _playerKeys.s = true;
  if (k === 'd' || k === 'arrowright') _playerKeys.d = true;
  if (k === 'c') _playerKeys.c = true;
  if (k === 'shift') _playerKeys.shift = true;
  if (e.code === 'Space' && !_playerKeys.space) {
    _playerKeys.space = true;
    if (_localPlayer && _isPlayerOnGround()) _playerVelY = PLAYER_JUMP_VEL;
  }
  // 'V' to toggle FPS/TPP
  if (k === 'v') toggleRoomCameraMode();
  // 'E' (single press) to toggle Edit Mode
  if (k === 'e' && !e.repeat) toggleRoomEditMode();
}
function _onPlayerKeyUp(e) {
  const k = e.key.toLowerCase();
  if (k === 'w' || k === 'arrowup')    _playerKeys.w = false;
  if (k === 'a' || k === 'arrowleft')  _playerKeys.a = false;
  if (k === 's' || k === 'arrowdown')  _playerKeys.s = false;
  if (k === 'd' || k === 'arrowright') _playerKeys.d = false;
  if (k === 'c') _playerKeys.c = false;
  if (k === 'shift') _playerKeys.shift = false;
  if (e.code === 'Space') _playerKeys.space = false;
}

function _onPlayerPointerDown(e) {
  if (roomEditMode) return;
  if (e.button !== 0) return;
  // Skip pointer lock entirely when an XR session is active — combining the two
  // crashes some browser/driver combos (Quest Browser, older Chromium).
  if (_xrSession || (builderRenderer?.xr?.isPresenting)) return;
  if (!_pointerLocked && builderRenderer?.domElement) {
    builderRenderer.domElement.requestPointerLock?.();
  }
}

function _onPlayerWheel(e) {
  if (!_roomMovementActive || roomEditMode) return;
  e.preventDefault();
  // Browser convention: deltaY > 0 = user scrolled DOWN (page content moves up).
  // User asked: scroll UP → zoom IN, scroll DOWN → zoom OUT.
  // So deltaY < 0 ⇒ zoom IN ⇒ distance DECREASES (TPP) or FOV NARROWS (FPS).
  const step = e.deltaY * 0.01;
  if (_roomCameraMode === 'tpp') {
    // Positive step (scroll down) → increase distance (zoom out). ✓
    TPP_DISTANCE = Math.max(TPP_DISTANCE_MIN, Math.min(TPP_DISTANCE_MAX, TPP_DISTANCE + step));
  } else {
    // FPS: zoom-in = narrower FOV (telephoto). Scroll up (deltaY<0) should narrow.
    // So FOV += step makes scroll-up reduce FOV. ✓
    _playerFov = Math.max(45, Math.min(100, _playerFov + step * 2));
    if (builderCamera) {
      builderCamera.fov = _playerFov;
      builderCamera.updateProjectionMatrix();
    }
  }
}

function _onPointerLockChange() {
  _pointerLocked = document.pointerLockElement === builderRenderer?.domElement;
  // Show / hide the "ESC to release · E for Edit Mode" hint
  let hint = document.getElementById('room-controls-hint');
  if (_pointerLocked) {
    if (!hint) {
      hint = document.createElement('div');
      hint.id = 'room-controls-hint';
      hint.style.cssText = 'pointer-events: none; position: fixed; top: 60px; left: 50%; transform: translateX(-50%); padding: 6px 14px; background: rgba(5,7,15,0.8); border: 1px solid var(--border-color); border-radius: 20px; color: var(--text-secondary); font-size: 0.7rem; z-index: 7; backdrop-filter: blur(6px); font-family: var(--font-mono);';
      hint.innerHTML = 'ESC release · WASD move · Shift walk · C crouch · Space jump · V camera · E edit';
      document.body.appendChild(hint);
    }
  } else {
    if (hint) hint.remove();
  }
}

function _onPlayerMouseMove(e) {
  if (!_pointerLocked || !_roomMovementActive) return;
  const sensitivity = 0.0025;
  _playerYawTarget -= e.movementX * sensitivity;
  if (_roomCameraMode === 'fps') {
    _playerPitchTarget -= e.movementY * sensitivity;
    _playerPitchTarget = Math.max(-Math.PI/2 + 0.1, Math.min(Math.PI/2 - 0.1, _playerPitchTarget));
    // FPS: direct 1:1 look — easing the view in first person causes motion sickness
    _playerYaw = _playerYawTarget;
    _playerPitch = _playerPitchTarget;
  } else {
    // TPP: store target only — updateRoomPlayer eases the camera toward it
    _playerPitchTarget -= e.movementY * sensitivity;
    _playerPitchTarget = Math.max(-0.6, Math.min(0.8, _playerPitchTarget));
  }
}

function _isPlayerOnGround() {
  // Approximate: treat the island surface or y=0 as ground. The terrain is
  // tallest at center; for simplicity we just check if player Y is close to
  // the rough surface height at their XZ.
  if (!_localPlayer) return true;
  const surfaceY = _approximateGroundHeight(_localPlayer.position.x, _localPlayer.position.z);
  return _localPlayer.position.y <= surfaceY + 0.05;
}

function _approximateGroundHeight(/* x, z */) {
  // Flat plane at y=0. Light orb floats 1 unit above, so the "ground level"
  // for collision purposes is 0.6 (so orb radius rests on plane). Tweak this
  // when terrain returns later.
  return 0.6;
}

let _roomPlayerLastT = 0;
function updateRoomPlayer() {
  if (!_roomMovementActive || !_localPlayer || !builderCamera) return;

  // Frame delta — drives camera easing + frame-rate-independent movement
  const nowT = performance.now();
  const dt = _roomPlayerLastT ? Math.min(0.05, (nowT - _roomPlayerLastT) / 1000) : 0.016;
  _roomPlayerLastT = nowT;

  // Mobile gaze-thrust (gyro look + on-screen ▲/▼ thrust button)
  if (ROOM_DEVICE && ROOM_DEVICE.mode === 'mobile' && Math.abs(_mobileThrust) > 0.02) {
    _mobileLocomotionTick(dt);
  }

  // ── 1) Camera positioning FIRST so we can derive movement vectors from it
  builderCamera.rotation.order = 'YXZ';
  const core = _localPlayer.userData.coreMesh;
  const halo = _localPlayer.userData.haloMesh;
  const aura = _localPlayer.userData.auraMesh;
  const selfModel = _localPlayer.userData.avatarModel;   // AV0: custom GLB/VRM, if loaded

  if (_roomCameraMode === 'fps') {
    // FPS: camera at orb, rotated by yaw/pitch
    _playerYaw = _playerYawTarget;
    _playerPitch = _playerPitchTarget;
    const eyeTarget = _playerKeys.c ? FPS_EYE_HEIGHT - 0.55 : FPS_EYE_HEIGHT;
    if (_fpsEyeCur === null) _fpsEyeCur = eyeTarget;
    _fpsEyeCur += (eyeTarget - _fpsEyeCur) * (1 - Math.exp(-12 * dt));
    builderCamera.position.set(_localPlayer.position.x, _localPlayer.position.y + _fpsEyeCur, _localPlayer.position.z);
    builderCamera.rotation.set(_playerPitch, _playerYaw, 0, 'YXZ');
    if (core) core.visible = false;
    if (halo) halo.visible = false;
    if (aura) aura.visible = false;
    if (selfModel) selfModel.visible = false;   // AV0: don't render your own model into your own camera (FPS)
    _localPlayer.visible = true;
  } else {
    // TPP: camera positioned behind+above the player.
    // In 'locked' mode camera always sits behind player (yaw drives both).
    // In 'free' mode camera orbits independently — yaw still drives view, player only rotates
    // when moving (auto-face movement direction).
    if (core) core.visible = true;
    if (halo) halo.visible = true;
    if (aura) aura.visible = true;
    if (selfModel) selfModel.visible = true;   // AV0: show your model in third-person
    _localPlayer.visible = true;

    // Ease look angles toward the mouse target — kills the instant world-swing
    // that made TPP nauseating. Higher k = snappier, lower = floatier.
    const lookK = 1 - Math.exp(-14 * dt);
    _playerYaw   += (_playerYawTarget   - _playerYaw)   * lookK;
    _playerPitch += (_playerPitchTarget - _playerPitch) * lookK;

    // Camera direction is (-sin(yaw)cos(pitch), -sin(pitch), -cos(yaw)cos(pitch))
    // We sit BEHIND the camera direction relative to player → camera goes the OPPOSITE way.
    const cosPitch = Math.cos(_playerPitch);
    const offX = -Math.sin(_playerYaw) * cosPitch;
    const offZ = -Math.cos(_playerYaw) * cosPitch;
    const offY = -Math.sin(_playerPitch);
    // Behind = -view direction; camera glides toward the desired spot instead of teleporting
    _tppCamDesired.set(
      _localPlayer.position.x - offX * TPP_DISTANCE,
      _localPlayer.position.y + TPP_HEIGHT - offY * TPP_DISTANCE,
      _localPlayer.position.z - offZ * TPP_DISTANCE
    );
    if (_tppCamSnap || builderCamera.position.distanceToSquared(_tppCamDesired) > 900) {
      builderCamera.position.copy(_tppCamDesired);   // first frame / teleport: no lerp
      _tppCamSnap = false;
    } else {
      builderCamera.position.lerp(_tppCamDesired, 1 - Math.exp(-10 * dt));
    }
    builderCamera.lookAt(_localPlayer.position.x, _localPlayer.position.y + 0.2, _localPlayer.position.z);
  }

  // ── 2) Derive camera-aligned movement basis (after camera is positioned)
  builderCamera.updateMatrixWorld(true);
  builderCamera.getWorldDirection(_camForward);
  _camForward.y = 0;
  _camForward.normalize();
  _camRight.crossVectors(_camForward, _worldUp).normalize();

  // ── 3) Movement input — strictly camera-relative so W is always "into screen".
  // Wish direction normalized so diagonals are not faster (classic bug).
  let wishX = 0, wishZ = 0;
  if (_playerKeys.w) { wishX += _camForward.x; wishZ += _camForward.z; }
  if (_playerKeys.s) { wishX -= _camForward.x; wishZ -= _camForward.z; }
  if (_playerKeys.d) { wishX += _camRight.x;   wishZ += _camRight.z;   }
  if (_playerKeys.a) { wishX -= _camRight.x;   wishZ -= _camRight.z;   }
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 0.0001) { wishX /= wishLen; wishZ /= wishLen; }

  let dx = 0, dz = 0;
  if (_roomCameraMode === 'fps') {
    // Source-engine style: velocity + ground friction + capped air control.
    // Default = full run speed (CS convention); Shift = quiet walk; C = crouch.
    const onGround = _isPlayerOnGround();
    const maxSpeed = _playerKeys.c ? FPS_CROUCH_SPEED : (_playerKeys.shift ? FPS_WALK_SPEED : FPS_RUN_SPEED);
    if (onGround) {
      const sp = Math.hypot(_playerVelX, _playerVelZ);
      if (sp > 0.0001) {
        const keep = Math.max(0, sp - sp * FPS_FRICTION * dt) / sp;
        _playerVelX *= keep; _playerVelZ *= keep;
      } else { _playerVelX = 0; _playerVelZ = 0; }
    }
    if (wishLen > 0.0001) {
      const cur = _playerVelX * wishX + _playerVelZ * wishZ;
      const cap = onGround ? maxSpeed : Math.min(maxSpeed, FPS_AIR_CAP);
      const accel = (onGround ? FPS_ACCEL : FPS_AIR_ACCEL) * maxSpeed * dt;
      const add = Math.min(Math.max(0, cap - cur), accel);
      _playerVelX += wishX * add;
      _playerVelZ += wishZ * add;
    }
    dx = _playerVelX * dt;
    dz = _playerVelZ * dt;
  } else {
    // TPP keeps simple instant movement; zero FPS velocity so a mode switch
    // doesn't carry glide across.
    _playerVelX = 0; _playerVelZ = 0;
    const speed = (_playerKeys.shift ? PLAYER_RUN_SPEED : PLAYER_WALK_SPEED) * (dt * 60);
    dx = wishX * speed;
    dz = wishZ * speed;
  }

  _localPlayer.position.x += dx;
  _localPlayer.position.z += dz;

  // ── 4) Gravity + ground collision (dt-scaled — same arc at any refresh rate)
  _playerVelY -= PLAYER_GRAVITY * (dt * 60);
  _localPlayer.position.y += _playerVelY * (dt * 60);
  const groundY = _approximateGroundHeight(_localPlayer.position.x, _localPlayer.position.z);
  if (_localPlayer.position.y <= groundY) {
    _localPlayer.position.y = groundY;
    _playerVelY = 0;
  }

  // ── 5) Avatar facing rotation (no visual effect on a sphere, but keeps state consistent)
  if (_tppOrbitMode === 'locked' || _roomCameraMode === 'fps') {
    // Avatar faces same direction as camera
    _localPlayer.rotation.y = _playerYaw;
  } else {
    // 'free' orbit: avatar faces movement direction (not camera)
    if (Math.abs(dx) + Math.abs(dz) > 0.001) {
      _localPlayer.rotation.y = Math.atan2(-dx, -dz);
    }
  }

  // 5) Broadcast to peers (throttled)
  const now = performance.now();
  if (now - _lastPlayerBroadcast > 50 && socket && socket.readyState === WebSocket.OPEN && currentRoomSlug) {
    _lastPlayerBroadcast = now;
    const speed2 = Math.sqrt(dx * dx + dz * dz);
    socket.send(JSON.stringify({
      type: 'player-move',
      position: { x: _localPlayer.position.x, y: _localPlayer.position.y, z: _localPlayer.position.z },
      rotation: { x: 0, y: _localPlayer.rotation.y, z: 0 },
      animState: speed2 > 0.15 ? 'run' : (speed2 > 0.01 ? 'walk' : 'idle'),
    }));
  }
}

// Cycle through 3 camera modes: TPP-Locked → TPP-Free → FPS → TPP-Locked
function toggleRoomCameraMode() {
  if (_roomCameraMode === 'tpp' && _tppOrbitMode === 'locked') {
    _tppOrbitMode = 'free';
    setRoomCameraMode('tpp');
  } else if (_roomCameraMode === 'tpp' && _tppOrbitMode === 'free') {
    setRoomCameraMode('fps');
  } else {
    _tppOrbitMode = 'locked';
    setRoomCameraMode('tpp');
  }
}

function setRoomCameraMode(mode) {
  _roomCameraMode = mode;
  // Apply per-mode FOV: wide in first person (tunnel vision = headache), normal in TPP
  if (builderCamera) {
    builderCamera.fov = (mode === 'fps') ? _playerFov : 60;
    builderCamera.updateProjectionMatrix();
  }
  const btn = document.getElementById('btn-room-camera-mode');
  if (!btn) return;
  let label, color, bg;
  if (mode === 'fps') {
    label = 'FPS · First Person';
    color = '#a78bfa'; bg = 'rgba(167,139,250,0.25)';
  } else if (_tppOrbitMode === 'free') {
    label = 'TPP · Free Orbit';
    color = '#60a5fa'; bg = 'rgba(96,165,250,0.25)';
  } else {
    label = 'TPP · Locked Behind';
    color = '#10b981'; bg = 'rgba(16,185,129,0.2)';
  }
  btn.querySelector('span').textContent = label;
  btn.style.background = bg;
  btn.style.color = color;
  if (_localPlayer) _localPlayer.visible = (mode !== 'fps');
}

function mountRoomCameraModeButton() {
  const hud = document.getElementById('room-hud-overlay');
  if (!hud || document.getElementById('btn-room-camera-mode')) return;
  const btn = document.createElement('button');
  btn.id = 'btn-room-camera-mode';
  btn.title = 'Cycle camera: Third-Person Locked → Third-Person Free Orbit → First-Person (V key)';
  btn.style.cssText = 'pointer-events: auto; position: absolute; bottom: 136px; right: 24px; padding: 10px 14px; background: rgba(16,185,129,0.2); color: #10b981; border: 1px solid rgba(16,185,129,0.4); border-radius: 999px; cursor: pointer; font-size: 0.75rem; font-weight: 600; display: flex; align-items: center; gap: 6px; z-index: 6; backdrop-filter: blur(8px);';
  btn.innerHTML = '<i data-lucide="video" style="width:14px;height:14px;"></i> <span>TPP · Locked Behind</span>';
  btn.onclick = toggleRoomCameraMode;
  hud.appendChild(btn);
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

// Hook into existing animateBuilder loop
(function _hookRoomPlayerUpdate() {
  const orig = window.animateBuilder;
  if (!orig || orig._roomPlayerHooked) return;
  window.animateBuilder = function patchedAnimWithRoomPlayer() {
    orig.apply(this, arguments);
    if (_roomMovementActive) updateRoomPlayer();
    _animateLightOrbs();
  };
  window.animateBuilder._roomPlayerHooked = true;
})();

// Bob & pulse + light trail update for all light-orb avatars (local + remote)
const _tmpWorldPos = new THREE.Vector3();
function _animateLightOrbs() {
  if (!builderScene) return;
  const t = performance.now() * 0.002;
  builderScene.traverse(o => {
    if (!o.userData?.isLightOrb) return;

    // Vertical bob
    const phase = o.userData._bobPhase || 0;
    if (o.userData._bobBase === undefined) o.userData._bobBase = o.position.y;
    if (o.userData.coreMesh) o.userData.coreMesh.position.y = Math.sin(t + phase) * 0.05;
    if (o.userData.haloMesh) {
      o.userData.haloMesh.position.y = Math.sin(t + phase) * 0.05;
      const pulse = 0.9 + Math.sin(t * 1.7 + phase) * 0.1;
      o.userData.haloMesh.scale.setScalar(pulse);
    }
    if (o.userData.auraMesh) o.userData.auraMesh.position.y = Math.sin(t + phase) * 0.05;

    // ── Light trail ──
    if (o.userData._trailCapacity) {
      // Lazy build (need scene reference)
      if (!o.userData._trailLine && o.userData._buildTrail) o.userData._buildTrail(builderScene);

      o.getWorldPosition(_tmpWorldPos);
      const pts = o.userData._trailPoints;
      // Only append if moved more than a small threshold (avoid spam)
      const last = pts[0];
      if (!last || _tmpWorldPos.distanceToSquared(last) > 0.001) {
        pts.unshift(_tmpWorldPos.clone());
        if (pts.length > o.userData._trailCapacity) pts.pop();
      } else if (pts.length && _tmpWorldPos.distanceToSquared(pts[0]) < 0.0001) {
        // Player is idle — decay the trail by gradually clipping the tail
        pts.pop();
      }

      const line = o.userData._trailLine;
      if (line) {
        const posAttr = line.geometry.attributes.position;
        const colAttr = line.geometry.attributes.color;
        const N = o.userData._trailCapacity;
        const color = o.userData._color || new THREE.Color(0xffffff);
        for (let i = 0; i < N; i++) {
          const p = pts[i];
          if (p) {
            posAttr.setXYZ(i, p.x, p.y, p.z);
            const fade = 1 - (i / N);
            colAttr.setXYZ(i, color.r * fade, color.g * fade, color.b * fade);
          } else {
            // Collapse unused vertices to the current head so the line doesn't draw to origin
            const head = pts[0] || _tmpWorldPos;
            posAttr.setXYZ(i, head.x, head.y, head.z);
            colAttr.setXYZ(i, 0, 0, 0);
          }
        }
        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
        line.geometry.setDrawRange(0, Math.max(1, pts.length));
      }
    }
  });
}

function mountRoomEditModeButton() {
  const hud = document.getElementById('room-hud-overlay');
  if (!hud || document.getElementById('btn-room-edit-mode')) return;
  const btn = document.createElement('button');
  btn.id = 'btn-room-edit-mode';
  btn.title = 'Toggle collaborative edit mode — click an object to select, drag gizmo to move/rotate/scale; transforms sync live to all players';
  btn.style.cssText = 'pointer-events: auto; position: absolute; bottom: 80px; right: 24px; padding: 10px 14px; background: rgba(5,7,15,0.85); color: var(--text-muted); border: 1px solid var(--border-color); border-radius: 999px; cursor: pointer; font-size: 0.75rem; font-weight: 600; display: flex; align-items: center; gap: 6px; z-index: 6; backdrop-filter: blur(8px);';
  btn.innerHTML = '<i data-lucide="move-3d" style="width:14px;height:14px;"></i> <span>Edit Mode: OFF</span>';
  btn.onclick = toggleRoomEditMode;
  hud.appendChild(btn);
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ==========================================================================
// AI SCENE GENERATOR — describe objects, Claude builds them into the room.
// Server stores results in a per-room ai-scene.json (separate from the big
// editor scene.json) and broadcasts room-scene-refresh so everyone reloads.
// ==========================================================================
function mountRoomAiButton() {
  const hud = document.getElementById('room-hud-overlay');
  if (!hud || document.getElementById('btn-room-ai')) return;
  const btn = document.createElement('button');
  btn.id = 'btn-room-ai';
  btn.title = 'AI Build — describe a scene and Claude constructs it from primitives, synced to everyone in the room';
  btn.style.cssText = 'pointer-events: auto; position: absolute; bottom: 80px; right: 268px; padding: 10px 14px; background: rgba(5,7,15,0.85); color: var(--text-muted); border: 1px solid var(--border-color); border-radius: 999px; cursor: pointer; font-size: 0.75rem; font-weight: 600; display: flex; align-items: center; gap: 6px; z-index: 6; backdrop-filter: blur(8px);';
  btn.innerHTML = '<i data-lucide="sparkles" style="width:14px;height:14px;"></i> <span>AI Build</span>';
  btn.onclick = toggleRoomAiPanel;
  hud.appendChild(btn);
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function toggleRoomAiPanel() {
  const existing = document.getElementById('room-ai-panel');
  if (existing) { existing.remove(); return; }
  const hud = document.getElementById('room-hud-overlay');
  if (!hud) return;
  if (document.pointerLockElement) document.exitPointerLock();
  const panel = document.createElement('div');
  panel.id = 'room-ai-panel';
  panel.style.cssText = 'pointer-events:auto; position:absolute; bottom:128px; right:24px; width:320px; background:rgba(5,7,15,0.92); border:1px solid var(--border-color); border-radius:12px; padding:14px; z-index:7; backdrop-filter:blur(8px); display:flex; flex-direction:column; gap:8px;';
  panel.innerHTML = '<div style="font-size:0.8rem; font-weight:600; color:#e5e5e7;">AI Build</div>'
    + '<textarea id="room-ai-prompt" rows="3" maxlength="500" placeholder="Describe what to build… e.g. a small dojo courtyard with stone lanterns" style="resize:none; background:#121214; color:#e5e5e7; border:1px solid var(--border-color); border-radius:8px; padding:8px; font-size:0.75rem; font-family:inherit;"></textarea>'
    + '<div style="display:flex; gap:8px;">'
    + '<button id="room-ai-generate" style="flex:1; padding:8px; background:#1a1a1d; color:#e5e5e7; border:1px solid var(--border-color); border-radius:8px; cursor:pointer; font-size:0.75rem; font-weight:600;">Generate</button>'
    + '<button id="room-ai-clear" title="Remove all AI-built objects from this room" style="padding:8px 12px; background:transparent; color:var(--text-muted); border:1px solid var(--border-color); border-radius:8px; cursor:pointer; font-size:0.75rem;">Clear</button>'
    + '</div>'
    + '<div id="room-ai-status" style="font-size:0.7rem; color:var(--text-muted); min-height:1em;"></div>';
  hud.appendChild(panel);
  document.getElementById('room-ai-generate').onclick = submitRoomAiPrompt;
  document.getElementById('room-ai-clear').onclick = clearRoomAiScene;
  const ta = document.getElementById('room-ai-prompt');
  // Keep typing out of the WASD / hotkey handlers (E toggles edit mode etc.)
  ta.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitRoomAiPrompt(); }
  });
  ta.addEventListener('keyup', e => e.stopPropagation());
  ta.focus();
}

async function submitRoomAiPrompt() {
  const ta = document.getElementById('room-ai-prompt');
  const status = document.getElementById('room-ai-status');
  const btn = document.getElementById('room-ai-generate');
  const prompt = (ta && ta.value || '').trim();
  if (!prompt || prompt.length < 4 || !currentRoomSlug || (btn && btn.disabled)) return;
  if (btn) { btn.disabled = true; btn.textContent = 'Generating…'; }
  if (status) status.textContent = 'Claude is designing the scene — this can take a minute…';
  try {
    const res = await fetch('/api/ai/scene', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: currentRoomSlug, prompt })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
    if (status) status.textContent = 'Built ' + data.objectCount + ' object(s).';
    if (ta) ta.value = '';
    showNotification('AI Build', 'Added ' + data.objectCount + ' objects — synced to everyone in the room.');
  } catch (e) {
    if (status) status.textContent = 'Failed: ' + e.message;
    showNotification('AI Build Failed', e.message, true);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Generate'; }
  }
}

async function clearRoomAiScene() {
  if (!currentRoomSlug) return;
  try {
    const res = await fetch('/api/ai/scene/' + encodeURIComponent(currentRoomSlug), { method: 'DELETE' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    showNotification('AI Build', 'AI objects cleared from this room.');
  } catch (e) {
    showNotification('AI Build', 'Clear failed: ' + e.message, true);
  }
}

// Fetch + apply the room's AI-built objects. Applied additively AFTER the main
// scene (applyRoomSceneData clears every isRoomSceneObject, AI ones included,
// so this also handles re-applies on room-scene-refresh).
async function loadAndApplyAiScene(slug) {
  if (!builderScene) return;
  // Clear previous AI objects first — covers the case where the main scene
  // fetch was skipped (404/network) and applyRoomSceneData never ran.
  const old = [];
  builderScene.traverse(o => { if (o.userData && o.userData.isAiObject) old.push(o); });
  old.forEach(o => { if (o.parent) o.parent.remove(o); });
  try {
    const res = await fetch('/api/ai/scene/' + encodeURIComponent(slug));
    if (!res.ok) return;
    const data = await res.json();
    if (!data || !data.scene || !data.scene.object || !(data.scene.object.children || []).length) return;
    const loader = new THREE.ObjectLoader();
    const loaded = loader.parse(data.scene);
    let added = 0;
    while (loaded.children.length > 0) {
      const child = loaded.children[0];
      child.traverse(d => {
        d.userData = d.userData || {};
        d.userData.isRoomSceneObject = true;
        d.userData.isAiObject = true;
      });
      builderScene.add(child);
      added++;
    }
    if (added) console.log('[WorldTree] Applied ' + added + ' AI-built group(s)');
  } catch (e) {
    console.error('[WorldTree] AI scene load failed:', e);
  }
}

// ==========================================================================
// IN-ROOM EDITOR TOOLS — Add Primitive panel + Outliner + Object Inspector
// Mounts 3 collapsible panels inside room HUD so teams can edit the scene
// collaboratively without leaving the room. All mutations broadcast via
// existing room-object-sync protocol (action 'spawn' | 'move' | 'delete').
// ==========================================================================
function _spawnPrimitiveInRoom(type) {
  if (!builderScene || !builderCamera || (!currentRoomSlug && !_workbenchActive)) return;
  const fwd = new THREE.Vector3();
  let origin;
  // In a headset, spawn in front of the user's GAZE (xr camera), not the
  // desktop builderCamera — otherwise objects appear behind/beside the player.
  if (builderRenderer && builderRenderer.xr && builderRenderer.xr.isPresenting) {
    const xrCam = builderRenderer.xr.getCamera(builderCamera);
    xrCam.getWorldDirection(fwd); fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();
    origin = new THREE.Vector3(); xrCam.getWorldPosition(origin);
  } else {
    builderCamera.getWorldDirection(fwd);
    fwd.y = 0; fwd.normalize();
    origin = (_localPlayer ? _localPlayer.position.clone() : new THREE.Vector3(0, 1, 0));
  }
  const spawnPos = origin.clone().addScaledVector(fwd, 2.5).setY(Math.max(origin.y, 1));

  let mesh;
  const mat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.5, metalness: 0.2 });
  switch (type) {
    case 'cube':     mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat); break;
    case 'sphere':   mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 24), mat); break;
    case 'plane':    mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); break;
    case 'cylinder': mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 24), mat); break;
    case 'cone':     mesh = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1, 24), mat); break;
    case 'torus':    mesh = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.18, 16, 48), mat); break;
    case 'torusknot':mesh = new THREE.Mesh(new THREE.TorusKnotGeometry(0.4, 0.13, 96, 16), mat); break;
    case 'icosphere':mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), mat); break;
    case 'dodeca':   mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5), mat); break;
    case 'ring':     mesh = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.5, 32), mat); break;
    case 'light-point': {
      const grp = new THREE.Group();
      grp.add(new THREE.PointLight(0xffffff, 1.5, 12));
      grp.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff5b8 })));
      mesh = grp;
      break;
    }
    case 'light-spot': {
      const grp = new THREE.Group();
      const spot = new THREE.SpotLight(0xffffff, 2.5, 15, Math.PI / 6, 0.4, 1);
      grp.add(spot);
      grp.add(spot.target);
      grp.add(new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 12), new THREE.MeshBasicMaterial({ color: 0xfff5b8 })));
      mesh = grp;
      break;
    }
    default: return;
  }
  mesh.position.copy(spawnPos);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.isRoomSceneObject = true;
  mesh.name = type.charAt(0).toUpperCase() + type.slice(1) + ' ' + Math.floor(Math.random() * 9999);
  // Add via command so Ctrl+Z removes the spawn cleanly
  _wtPushCommand(_cmdAddObject(mesh));

  // Auto-select the newly spawned object so user can immediately move/style it
  if (roomEditMode) {
    if (_editSelected) _releaseObjectClaim(_editSelected.uuid);
    _editSelected = mesh;
    if (_editGizmo) _editGizmo.attach(mesh);
    _claimObject(mesh.uuid);
  }
  _refreshOutliner();
}

function _wtExportSceneGLB() {
  if (typeof THREE.GLTFExporter !== 'function') { alert('GLTFExporter not loaded yet — hard-reload (Ctrl+Shift+R) and retry.'); return; }
  if (!builderScene) return;
  const objs = [];
  builderScene.traverse(o => { if (o.userData && o.userData.isRoomSceneObject) objs.push(o); });
  if (!objs.length) { showNotification?.('Export', 'Nothing to export — add objects first', true); return; }
  // Selected object alone if one is picked, else the whole user scene.
  const sel = _editSelected;
  const target = (sel && !sel.userData?._isMultiProxy && sel.userData?.isRoomSceneObject) ? sel : objs;
  // Bake keyframes (userData._kf) → glTF AnimationClips so animations survive the
  // export (team handoff / use in any glTF viewer). Guarded: a bake failure still
  // exports the geometry. Tracks bind by object name.
  let clips = [];
  try {
    const animObjs = Array.isArray(target) ? target : [target];
    const eu = new THREE.Euler(), q = new THREE.Quaternion();
    animObjs.forEach(o => {
      const kf = o.userData && o.userData._kf;
      if (!kf || kf.length < 2) return;
      if (!o.name) o.name = 'obj_' + o.uuid.slice(0, 8);
      const times = kf.map(k => k.t), pos = [], scl = [], quat = [];
      kf.forEach(k => {
        pos.push(k.p[0], k.p[1], k.p[2]);
        scl.push(k.s[0], k.s[1], k.s[2]);
        eu.set(k.r[0], k.r[1], k.r[2]); q.setFromEuler(eu);
        quat.push(q.x, q.y, q.z, q.w);
      });
      clips.push(new THREE.AnimationClip(o.name + '_anim', times[times.length - 1], [
        new THREE.VectorKeyframeTrack(o.name + '.position', times, pos),
        new THREE.QuaternionKeyframeTrack(o.name + '.quaternion', times, quat),
        new THREE.VectorKeyframeTrack(o.name + '.scale', times, scl),
      ]));
    });
  } catch (err) { console.warn('[export] animation bake skipped:', err); clips = []; }
  try {
    new THREE.GLTFExporter().parse(target, (result) => {
      const blob = new Blob([result], { type: 'model/gltf-binary' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'worldtree-export.glb';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showNotification?.('Export', 'Downloaded worldtree-export.glb' + (clips.length ? ' · ' + clips.length + ' anim baked' : ''));
    }, { binary: true, animations: clips });
  } catch (e) { alert('Export failed: ' + e.message); }
}

function _deleteSelectedRoomObject() {
  if (!_editSelected || (!currentRoomSlug && !_workbenchActive)) return;
  if (_editSelected.userData?._isMultiProxy) return; // can't delete proxy
  const obj = _editSelected;
  if (_editGizmo) _editGizmo.detach();
  _releaseObjectClaim(obj.uuid);
  _editSelected = null;
  _wtPushCommand(_cmdRemoveObject(obj));
  _refreshOutliner();
  _refreshInspector();
}

function _duplicateSelectedRoomObject() {
  if (!_editSelected || (!currentRoomSlug && !_workbenchActive) || !builderScene) return;
  if (_editSelected.userData?._isMultiProxy) return;
  const json = _editSelected.toJSON();
  const loader = new THREE.ObjectLoader();
  const dup = loader.parse(json);
  dup.uuid = THREE.MathUtils.generateUUID();
  dup.traverse(c => { if (c !== dup) c.uuid = THREE.MathUtils.generateUUID(); });
  dup.position.x += 1;
  dup.userData.isRoomSceneObject = true;
  // Spawn via command — Ctrl+Z removes the duplicate cleanly
  _wtPushCommand(_cmdAddObject(dup));
  if (_editSelected && !_editSelected.userData?._isMultiProxy) _releaseObjectClaim(_editSelected.uuid);
  _editSelected = dup;
  if (_editGizmo) _editGizmo.attach(dup);
  _claimObject(dup.uuid);
  _refreshOutliner();
  _refreshInspector();
}

// ─── Outliner ───────────────────────────────────────────────────────────────
function _refreshOutliner() {
  const list = document.getElementById('room-outliner-list');
  if (!list || !builderScene) return;
  const filter = (document.getElementById('room-outliner-search')?.value || '').trim().toLowerCase();
  const rows = [];
  builderScene.traverse(o => {
    if (!o.userData?.isRoomSceneObject) return;
    if (o.parent && o.parent.userData?.isRoomSceneObject) return; // only top-level
    if (filter && !(o.name || '').toLowerCase().includes(filter)) return;
    rows.push(o);
  });
  list.innerHTML = rows.length
    ? rows.map(o => {
        const isSel = (_editSelected && _editSelected.uuid === o.uuid);
        const icon = o.isLight ? '💡' : (o.isGroup ? '📦' : '◾');
        return '<div data-uuid="' + o.uuid + '" class="outline-row" style="display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:4px;cursor:pointer;background:' + (isSel ? 'rgba(251,191,36,0.18)' : 'transparent') + ';color:' + (isSel ? '#fbbf24' : '#e5e5e7') + ';font-size:0.78rem;">' +
               '<span>' + icon + '</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (o.name || 'Object') + '</span></div>';
      }).join('')
    : '<div style="color:#707074;font-size:0.75rem;padding:10px;text-align:center;">No objects yet — use Add panel</div>';
  list.querySelectorAll('.outline-row').forEach(row => {
    row.onclick = () => {
      const uuid = row.dataset.uuid;
      const target = builderScene.getObjectByProperty('uuid', uuid);
      if (!target || !_editGizmo) return;
      if (!roomEditMode) toggleRoomEditMode();
      if (_editSelected && _editSelected.uuid !== uuid) _releaseObjectClaim(_editSelected.uuid);
      _editSelected = target;
      _editGizmo.attach(target);
      _claimObject(uuid);
      _refreshOutliner();
      _refreshInspector();
    };
  });
}

// ─── Inspector ──────────────────────────────────────────────────────────────
let _inspectorLastUuid = null;
function _refreshInspector() {
  const panel = document.getElementById('room-inspector-body');
  if (!panel) return;
  if (!_editSelected) {
    panel.innerHTML = '<div style="color:#707074;font-size:0.75rem;padding:10px;text-align:center;">No object selected.<br>Click one in the scene or Outliner.</div>';
    _inspectorLastUuid = null;
    return;
  }
  const o = _editSelected;
  const p = o.position, r = o.rotation, s = o.scale;
  const mat = (o.material && !Array.isArray(o.material)) ? o.material : null;
  const matColor = mat && mat.color ? '#' + mat.color.getHexString() : '#9ca3af';
  const matRough = (mat && 'roughness' in mat) ? mat.roughness : 0.5;
  const matMetal = (mat && 'metalness' in mat) ? mat.metalness : 0.0;
  const matEmiInt = (mat && 'emissiveIntensity' in mat) ? mat.emissiveIntensity : 0;

  panel.innerHTML =
    '<div style="font-size:0.7rem;color:#707074;margin-bottom:4px;">' + (o.name || 'Object') + '</div>' +
    _ins_row('Position', 'pos', p.x, p.y, p.z, 0.01) +
    _ins_row('Rotation', 'rot', r.x * 180 / Math.PI, r.y * 180 / Math.PI, r.z * 180 / Math.PI, 1) +
    _ins_row('Scale',    'scl', s.x, s.y, s.z, 0.01) +
    (mat ? (
      '<div style="margin:10px 0 4px;font-size:0.7rem;color:#b0b0b3;">Material</div>' +
      '<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">' +
        '<input type="color" id="ins-color" value="' + matColor + '" style="width:32px;height:24px;border:1px solid #38383d;background:#1a1a1d;padding:0;cursor:pointer;">' +
        '<span style="font-size:0.7rem;color:#b0b0b3;">Color</span>' +
      '</div>' +
      ('roughness' in mat ? _ins_slider('Roughness', 'rough', matRough, 0, 1, 0.01) : '') +
      ('metalness' in mat ? _ins_slider('Metalness', 'metal', matMetal, 0, 1, 0.01) : '') +
      ('emissiveIntensity' in mat ? _ins_slider('Emissive', 'emi', matEmiInt, 0, 4, 0.05) : '') +
      _ins_slider('Opacity', 'opacity', ('opacity' in mat ? mat.opacity : 1), 0, 1, 0.01) +
      (mat.emissive ? '<div style="display:flex;align-items:center;gap:6px;margin:2px 0 4px;"><input type="color" id="ins-emicolor" value="#' + mat.emissive.getHexString() + '" style="width:32px;height:22px;border:1px solid #38383d;background:#1a1a1d;padding:0;cursor:pointer;"><span style="font-size:0.68rem;color:#b0b0b3;">Emissive color</span></div>' : '') +
      '<label style="display:flex;align-items:center;gap:6px;font-size:0.7rem;color:#b0b0b3;margin-top:4px;"><input type="checkbox" id="ins-wire"' + (mat.wireframe ? ' checked' : '') + '> Wireframe</label>'
    ) : '') +
    '<div style="margin:10px 0 4px;font-size:0.7rem;color:#b0b0b3;">Behavior (live)</div>' +
    '<div style="display:flex;gap:4px;margin-bottom:4px;">' +
      '<select id="ins-bhv-spin" style="flex:1;padding:4px;background:#1a1a1d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;font-size:0.68rem;"><option value="0">Spin: off</option><option value="0.01">Spin: slow</option><option value="0.04">Spin: fast</option></select>' +
      '<select id="ins-bhv-pulse" style="flex:1;padding:4px;background:#1a1a1d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;font-size:0.68rem;"><option value="0">Pulse: off</option><option value="2">Pulse: slow</option><option value="6">Pulse: fast</option></select>' +
    '</div>' +
    '<label style="display:flex;align-items:center;gap:6px;font-size:0.7rem;color:#b0b0b3;margin-bottom:6px;"><input type="checkbox" id="ins-bhv-float"> Float (bob)</label>' +
    '<div style="display:flex;gap:6px;margin-top:10px;">' +
      '<button id="ins-dup" style="flex:1;padding:6px;background:#2a2a2d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;cursor:pointer;font-size:0.72rem;">Duplicate</button>' +
      '<button id="ins-del" style="flex:1;padding:6px;background:#b06868;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:0.72rem;">Delete</button>' +
    '</div>';

  // Wire transform inputs — direct edit + broadcast
  const wireXYZ = (prefix, applyFn, isRotation) => {
    ['x', 'y', 'z'].forEach(ax => {
      const el = document.getElementById('ins-' + prefix + '-' + ax);
      if (!el) return;
      el.oninput = (e) => {
        const v = parseFloat(e.target.value);
        if (!Number.isFinite(v)) return;
        applyFn(ax, isRotation ? (v * Math.PI / 180) : v);
        broadcastEditedTransform(_editSelected);
      };
    });
  };
  wireXYZ('pos', (ax, v) => { o.position[ax] = v; }, false);
  wireXYZ('rot', (ax, v) => { o.rotation[ax] = v; }, true);
  wireXYZ('scl', (ax, v) => { o.scale[ax] = v; }, false);

  if (mat) {
    document.getElementById('ins-color').oninput = (e) => {
      mat.color.set(e.target.value);
      // Re-broadcast as a spawn-style update (cheap: send full json)
      _broadcastSpawnUpdate(o);
    };
    const rough = document.getElementById('ins-rough');
    if (rough) rough.oninput = (e) => { mat.roughness = parseFloat(e.target.value); _broadcastSpawnUpdate(o); };
    const metal = document.getElementById('ins-metal');
    if (metal) metal.oninput = (e) => { mat.metalness = parseFloat(e.target.value); _broadcastSpawnUpdate(o); };
    const emi = document.getElementById('ins-emi');
    if (emi) emi.oninput = (e) => {
      mat.emissiveIntensity = parseFloat(e.target.value);
      if (mat.emissive && mat.emissiveIntensity > 0 && mat.emissive.getHex() === 0) {
        mat.emissive.set(mat.color.getHex());
      }
      _broadcastSpawnUpdate(o);
    };
    const opac = document.getElementById('ins-opacity');
    if (opac) opac.oninput = (e) => { mat.opacity = parseFloat(e.target.value); mat.transparent = mat.opacity < 1; mat.needsUpdate = true; _broadcastSpawnUpdate(o); };
    const emicol = document.getElementById('ins-emicolor');
    if (emicol) emicol.oninput = (e) => { if (mat.emissive) { mat.emissive.set(e.target.value); if (mat.emissiveIntensity === 0) mat.emissiveIntensity = 1; } _broadcastSpawnUpdate(o); };
    const wire = document.getElementById('ins-wire');
    if (wire) wire.onchange = (e) => { mat.wireframe = !!e.target.checked; _broadcastSpawnUpdate(o); };
  }
  // Behavior controls (any object — make the scene interactive / "live")
  const _bhvSpin = document.getElementById('ins-bhv-spin');
  if (_bhvSpin) { _bhvSpin.value = String(o.userData._spin || 0); _bhvSpin.onchange = (e) => { o.userData._spin = parseFloat(e.target.value) || 0; _wtStartBehaviorLoop(); }; }
  const _bhvPulse = document.getElementById('ins-bhv-pulse');
  if (_bhvPulse) { _bhvPulse.value = String(o.userData._pulse || 0); _bhvPulse.onchange = (e) => { o.userData._pulse = parseFloat(e.target.value) || 0; _wtStartBehaviorLoop(); }; }
  const _bhvFloat = document.getElementById('ins-bhv-float');
  if (_bhvFloat) { _bhvFloat.checked = !!o.userData._float; _bhvFloat.onchange = (e) => { o.userData._float = e.target.checked; if (e.target.checked) o.userData._floatBaseY = o.position.y; _wtStartBehaviorLoop(); }; }
  document.getElementById('ins-dup').onclick = _duplicateSelectedRoomObject;
  document.getElementById('ins-del').onclick = () => {
    if (confirm('Delete "' + (o.name || 'object') + '"?')) _deleteSelectedRoomObject();
  };

  // Light-specific inspector section
  try { _wtRenderLightInspector(panel); } catch (e) { console.warn('light inspector failed', e); }

  _inspectorLastUuid = o.uuid;
}

function _ins_row(label, prefix, x, y, z, step) {
  const inp = (ax, val) => '<input id="ins-' + prefix + '-' + ax + '" type="number" step="' + step + '" value="' + val.toFixed(3) + '" style="width:100%;padding:3px 4px;background:#1a1a1d;border:1px solid #38383d;color:#e5e5e7;font-size:0.7rem;border-radius:3px;font-family:JetBrains Mono,monospace;">';
  return '<div style="margin-bottom:6px;">' +
           '<div style="font-size:0.68rem;color:#b0b0b3;margin-bottom:3px;">' + label + '</div>' +
           '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;">' + inp('x', x) + inp('y', y) + inp('z', z) + '</div>' +
         '</div>';
}
function _ins_slider(label, id, val, min, max, step) {
  return '<div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">' +
           '<span style="font-size:0.68rem;color:#b0b0b3;width:60px;">' + label + '</span>' +
           '<input id="ins-' + id + '" type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" style="flex:1;">' +
           '<span style="font-size:0.65rem;color:#707074;width:30px;text-align:right;">' + val.toFixed(2) + '</span>' +
         '</div>';
}

function _broadcastSpawnUpdate(obj) {
  if (!obj || !socket || socket.readyState !== WebSocket.OPEN || !currentRoomSlug) return;
  // Re-spawn semantics: replace object on peers with current state (delete + spawn)
  socket.send(JSON.stringify({ type: 'room-object-sync', action: 'delete', seq: Date.now(), objectData: { uuid: obj.uuid } }));
  socket.send(JSON.stringify({ type: 'room-object-sync', action: 'spawn',  seq: Date.now() + 1, objectData: { json: obj.toJSON(), uuid: obj.uuid } }));
}

// ─── Mount HUD panels ───────────────────────────────────────────────────────
function mountRoomEditorToolsPanel(hudElOverride) {
  const hud = hudElOverride || document.getElementById('room-hud-overlay');
  if (!hud || document.getElementById('room-tools-panel')) return;
  const wrap = document.createElement('div');
  wrap.id = 'room-tools-panel';
  wrap.style.cssText = 'pointer-events:auto;position:absolute;left:16px;top:72px;bottom:16px;display:flex;flex-direction:column;gap:8px;z-index:6;width:240px;font-family:Inter,sans-serif;overflow-y:auto;overflow-x:hidden;';
  wrap.innerHTML =
    '<div style="background:rgba(10,10,11,0.92);border:1px solid #38383d;border-radius:10px;padding:10px;backdrop-filter:blur(8px);">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
        '<div style="font-size:0.72rem;letter-spacing:0.08em;text-transform:uppercase;color:#b0b0b3;">Add</div>' +
        '<button id="tools-collapse-add" style="background:transparent;border:none;color:#707074;font-size:0.9rem;cursor:pointer;">▾</button>' +
      '</div>' +
      '<div id="tools-add-body" style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">' +
        _primBtn('cube',       '◼ Cube') +
        _primBtn('sphere',     '⬤ Sphere') +
        _primBtn('plane',      '▭ Plane') +
        _primBtn('cylinder',   '▮ Cylinder') +
        _primBtn('cone',       '▲ Cone') +
        _primBtn('torus',      '◯ Torus') +
        _primBtn('torusknot',  '🪢 Knot') +
        _primBtn('icosphere',  '⬡ Ico') +
        _primBtn('dodeca',     '⬢ Dodeca') +
        _primBtn('ring',       '◌ Ring') +
        _primBtn('light-point','💡 PointLight') +
        _primBtn('light-spot', '🔦 SpotLight') +
      '</div>' +
      '<div style="display:flex;gap:4px;margin-top:6px;">' +
        '<button id="tools-upload-direct" style="flex:1;padding:7px;background:#6b9a7e;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:0.72rem;">⬆ Upload GLB</button>' +
        '<button id="tools-add-from-library" style="flex:1;padding:7px;background:#404045;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:0.72rem;">📚 Library</button>' +
      '</div>' +
      '<button id="tools-export-glb" title="Download selected object (or whole scene) as a .glb" style="width:100%;margin-top:4px;padding:7px;background:#2a2a2d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;cursor:pointer;font-size:0.72rem;">⬇ Export → GLB</button>' +
      '<input type="file" id="tools-upload-file" accept=".glb,.gltf" style="display:none;">' +
    '</div>' +

    '<div style="background:rgba(10,10,11,0.92);border:1px solid #38383d;border-radius:10px;padding:10px;backdrop-filter:blur(8px);">' +
      '<div style="font-size:0.72rem;letter-spacing:0.08em;text-transform:uppercase;color:#b0b0b3;margin-bottom:8px;">Transform</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;">' +
        '<button id="tool-move"   title="Move (G)"             style="padding:7px 4px;background:#1a1a1d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;cursor:pointer;font-size:0.7rem;">✥ Move</button>' +
        '<button id="tool-rotate" title="Rotate (R)"           style="padding:7px 4px;background:#1a1a1d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;cursor:pointer;font-size:0.7rem;">⟳ Rot</button>' +
        '<button id="tool-scale"  title="Scale (S)"            style="padding:7px 4px;background:#1a1a1d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;cursor:pointer;font-size:0.7rem;">⤢ Scale</button>' +
        '<button id="tool-dup"    title="Duplicate (Ctrl+D)"   style="padding:7px 4px;background:#1a1a1d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;cursor:pointer;font-size:0.7rem;">⧉ Dup</button>' +
        '<button id="tool-focus"  title="Focus selected (F)"   style="padding:7px 4px;background:#1a1a1d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;cursor:pointer;font-size:0.7rem;">⊙ Focus</button>' +
        '<button id="tool-delete" title="Delete (Del)"         style="padding:7px 4px;background:#2a1416;color:#e0a0a0;border:1px solid #5a2a2d;border-radius:4px;cursor:pointer;font-size:0.7rem;">🗑 Del</button>' +
      '</div>' +
      '<div style="font-size:0.6rem;color:#707074;margin-top:6px;font-family:var(--font-mono),monospace;">G/R/S · Ctrl+D · Del · Ctrl+Z/Y</div>' +
    '</div>' +

    '<div style="background:rgba(10,10,11,0.92);border:1px solid #38383d;border-radius:10px;padding:10px;backdrop-filter:blur(8px);">' +
      '<div style="font-size:0.72rem;letter-spacing:0.08em;text-transform:uppercase;color:#b0b0b3;margin-bottom:8px;">Animate</div>' +
      '<div style="display:flex;gap:4px;margin-bottom:6px;">' +
        '<button id="wt-anim-key"  title="Set keyframe at current time for the selected object" style="flex:1;padding:7px 4px;background:#6b9a7e;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:0.7rem;">🔑 Key</button>' +
        '<button id="wt-anim-play" title="Play / loop" style="flex:1;padding:7px 4px;background:#1a1a1d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;cursor:pointer;font-size:0.7rem;">▶ Play</button>' +
        '<button id="wt-anim-stop" title="Stop" style="flex:1;padding:7px 4px;background:#1a1a1d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;cursor:pointer;font-size:0.7rem;">⏹ Stop</button>' +
      '</div>' +
      '<input type="range" id="wt-anim-time" min="0" max="5" step="0.02" value="0" style="width:100%;">' +
      '<div style="display:flex;justify-content:space-between;font-size:0.6rem;color:#707074;font-family:var(--font-mono),monospace;margin-top:2px;"><span id="wt-anim-tlabel">0.00s</span><span id="wt-anim-kcount">0 keys</span></div>' +
    '</div>' +

    '<div style="background:rgba(10,10,11,0.92);border:1px solid #38383d;border-radius:10px;padding:10px;backdrop-filter:blur(8px);display:flex;flex-direction:column;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
        '<div style="font-size:0.72rem;letter-spacing:0.08em;text-transform:uppercase;color:#b0b0b3;">Outliner</div>' +
        '<button id="tools-outliner-refresh" title="Refresh" style="background:transparent;border:none;color:#707074;font-size:0.85rem;cursor:pointer;">↻</button>' +
      '</div>' +
      '<input id="room-outliner-search" type="text" placeholder="Filter..." style="width:100%;padding:5px 8px;background:#1a1a1d;border:1px solid #38383d;color:#e5e5e7;border-radius:4px;font-size:0.72rem;margin-bottom:6px;box-sizing:border-box;">' +
      '<div id="room-outliner-list" style="max-height:200px;overflow-y:auto;font-size:0.78rem;"></div>' +
    '</div>';
  hud.appendChild(wrap);

  // Inspector panel — right side
  const insp = document.createElement('div');
  insp.id = 'room-inspector-panel';
  insp.style.cssText = 'pointer-events:auto;position:absolute;right:16px;top:80px;width:240px;max-height:60vh;background:rgba(10,10,11,0.92);border:1px solid #38383d;border-radius:10px;padding:10px;backdrop-filter:blur(8px);z-index:6;font-family:Inter,sans-serif;display:flex;flex-direction:column;';
  insp.innerHTML =
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
      '<div style="font-size:0.72rem;letter-spacing:0.08em;text-transform:uppercase;color:#b0b0b3;">Inspector</div>' +
      '<button id="tools-collapse-insp" style="background:transparent;border:none;color:#707074;font-size:0.9rem;cursor:pointer;">▾</button>' +
    '</div>' +
    '<div id="room-inspector-body" style="overflow-y:auto;flex:1;"></div>';
  hud.appendChild(insp);

  // Wire add buttons
  wrap.querySelectorAll('[data-prim]').forEach(b => {
    b.onclick = () => _spawnPrimitiveInRoom(b.dataset.prim);
  });
  document.getElementById('tools-add-from-library').onclick = () => {
    if (typeof openAssetLibrary === 'function') {
      window._assetSpawnMode = true;
      openAssetLibrary();
    }
  };
  document.getElementById('tools-upload-direct').onclick = () => {
    document.getElementById('tools-upload-file').click();
  };
  document.getElementById('tools-upload-file').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    showNotification?.('Upload', 'Uploading ' + f.name + '...');
    try {
      const buf = await f.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      }
      const b64 = btoa(bin);
      const resp = await fetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: f.name, mime: f.type || 'model/gltf-binary', dataBase64: b64, category: 'asset' })
      });
      if (!resp.ok) throw new Error('http ' + resp.status);
      const data = await resp.json();
      const url = data.url || ('/workspace/assets/' + f.name);
      if (typeof spawnAssetIntoRoom === 'function') await spawnAssetIntoRoom(url, f.name);
      e.target.value = '';
    } catch (err) {
      alert('Upload failed: ' + err.message);
    }
  };
  document.getElementById('room-outliner-search').oninput = _refreshOutliner;
  document.getElementById('tools-outliner-refresh').onclick = _refreshOutliner;
  // Transform toolbar → the (now workbench-unlocked) operators
  const _toolBind = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  _toolBind('tool-move',   () => _wtSetGizmoMode('translate'));
  _toolBind('tool-rotate', () => _wtSetGizmoMode('rotate'));
  _toolBind('tool-scale',  () => _wtSetGizmoMode('scale'));
  _toolBind('tool-dup',    () => _duplicateSelectedRoomObject());
  _toolBind('tool-focus',  () => _wtFocusCameraOnSelected());
  _toolBind('tool-delete', () => _deleteSelectedRoomObject());
  _toolBind('tools-export-glb', _wtExportSceneGLB);
  // Animation toolbar
  _toolBind('wt-anim-key',  _wtAddKeyframe);
  _toolBind('wt-anim-play', _wtAnimPlay);
  _toolBind('wt-anim-stop', _wtAnimStop);
  const _animScrub = document.getElementById('wt-anim-time');
  if (_animScrub) _animScrub.oninput = (e) => {
    _wtAnim.playing = false;
    _wtAnim.time = parseFloat(e.target.value) || 0;
    if (builderScene) builderScene.traverse(o => { if (o.userData && o.userData._kf) _wtSampleAnim(o, _wtAnim.time); });
    _wtUpdateAnimUI();
  };
  document.getElementById('tools-collapse-add').onclick = (e) => {
    const body = document.getElementById('tools-add-body');
    const btn  = e.target;
    if (body.style.display === 'none') { body.style.display = 'grid'; btn.textContent = '▾'; }
    else { body.style.display = 'none'; btn.textContent = '▸'; }
  };
  document.getElementById('tools-collapse-insp').onclick = (e) => {
    const body = document.getElementById('room-inspector-body');
    const btn  = e.target;
    if (body.style.display === 'none') { body.style.display = 'block'; btn.textContent = '▾'; }
    else { body.style.display = 'none'; btn.textContent = '▸'; }
  };

  _refreshOutliner();
  _refreshInspector();
  _wtMountStatusBar();

  // Polling: refresh inspector when selection or transform changes
  if (!window._roomToolsTicker) {
    window._roomToolsTicker = setInterval(() => {
      if (!document.getElementById('room-inspector-panel')) return;
      const sel = _editSelected;
      if (sel && sel.uuid !== _inspectorLastUuid) {
        _refreshInspector();
        _refreshOutliner();
      } else if (!sel && _inspectorLastUuid) {
        _refreshInspector();
        _refreshOutliner();
      }
    }, 250);
  }
}

function unmountRoomEditorToolsPanel() {
  document.getElementById('room-tools-panel')?.remove();
  document.getElementById('room-inspector-panel')?.remove();
  if (window._roomToolsTicker) { clearInterval(window._roomToolsTicker); window._roomToolsTicker = null; }
}

function _primBtn(type, label) {
  return '<button data-prim="' + type + '" style="padding:7px 4px;background:#1a1a1d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;cursor:pointer;font-size:0.7rem;text-align:center;">' + label + '</button>';
}

// ==========================================================================
// WORKBENCH NATIVE TAB — independent in-Builder editor (no iframe).
// Reuses the shared builderRenderer + builderScene + builderCamera so spawned
// objects are persistent across Room joins. Reparents the canvas to the
// workbench host when the subtab is active; reparents back when leaving.
// ==========================================================================
let _workbenchRafId = null;
let _workbenchResizeHandler = null;
let _workbenchPrevCanvasParent = null;
// True while the standalone Workbench tab is active (no room). Lets the shared
// in-room editor ops (delete/dup/keymap/spawn) run outside a multiplayer room.
let _workbenchActive = false;

function mountWorkbenchNativeTab() {
  const host = document.getElementById('workbench-canvas-host');
  const overlay = document.getElementById('workbench-overlay');
  if (!host) return;

  // Init engine on first activation if no Room visited yet
  if (!builderRenderer) {
    try { initBuilderEngine(); } catch (e) { console.warn('initBuilderEngine error:', e); }
  }
  if (!builderRenderer || !builderRenderer.domElement) {
    host.innerHTML = '<div style="color:#b0b0b3;padding:40px;text-align:center;font-family:Inter,sans-serif;">3D engine not ready. Refresh page; if it persists, briefly enter a Room and come back.</div>';
    return;
  }

  // Reparent canvas to workbench host
  if (builderRenderer.domElement.parentElement !== host) {
    _workbenchPrevCanvasParent = builderRenderer.domElement.parentElement;
    host.appendChild(builderRenderer.domElement);
  }
  // The shared canvas keeps stale inline px size from whatever host it lived in
  // last (room / legacy builder, sometimes 0×0). With setSize(updateStyle=false)
  // below, that left the Workbench rendering into a 0/mismatched element → the
  // host's dark bg showed through = all-black. Force the canvas to fill the host
  // via CSS; setSize then only drives the drawing-buffer resolution.
  const cv = builderRenderer.domElement;
  cv.style.display = 'block';
  cv.style.width = '100%';
  cv.style.height = '100%';

  const resize = () => {
    const w = host.clientWidth || 800;
    const h = host.clientHeight || 600;
    builderRenderer.setSize(w, h, false);
    if (builderCamera && builderCamera.isPerspectiveCamera) {
      builderCamera.aspect = w / h;
      builderCamera.updateProjectionMatrix();
    }
  };
  resize();
  // Re-run after layout flush: the host can report 0×0 on the same tick its
  // container flips display:none → flex.
  requestAnimationFrame(resize);
  if (_workbenchResizeHandler) window.removeEventListener('resize', _workbenchResizeHandler);
  _workbenchResizeHandler = resize;
  window.addEventListener('resize', resize);

  if (builderControls) builderControls.enabled = true;

  // Ensure the render loop is live. initBuilderEngine kicks animateBuilder, but
  // if it was cancelled (XR exit / room teardown) the canvas freezes black.
  if (builderAnimationId == null && !(builderRenderer.xr && builderRenderer.xr.isPresenting)) {
    animateBuilder();
  }

  // Guarantee a ground grid — a prior room-join strips the editor grid, leaving
  // the Workbench a featureless dark void even when sized correctly.
  if (!builderScene.children.some(o => o.isGridHelper || o.type === 'GridHelper')) {
    const g = new THREE.GridHelper(30, 30, 0x818cf8, 0x2a3550);
    g.isGridHelper = true;
    builderScene.add(g);
  }

  // Enable picking + gizmo via the shared room-edit handler. It creates the
  // TransformControls instance on first call and attaches all listeners
  // (dragging, throttled broadcast, undo snapshot) in one place — no dup.
  roomEditMode = true; // signal keyboard shortcuts and inspector to act
  if (typeof _enableRoomEditPicking === 'function' && !_editPointerDownHandler) {
    _enableRoomEditPicking();
  }

  // initBuilderEngine already runs animateBuilder() via its own RAF loop.
  // Don't double-schedule a workbench-local loop — that just burns GPU.

  // Mount tools panels into the workbench overlay. Force-remount: #room-tools-panel
  // is a singleton shared with the room HUD, so a stale one left over from a prior
  // room visit would make mountRoomEditorToolsPanel() bail → "no tools" in Workbench.
  _workbenchActive = true;
  if (overlay) {
    document.getElementById('room-tools-panel')?.remove();
    document.getElementById('room-inspector-panel')?.remove();
    mountRoomEditorToolsPanel(overlay);
    _wtMountStatusBar();
  }
}

function unmountWorkbenchNativeTab() {
  if (_workbenchResizeHandler) { window.removeEventListener('resize', _workbenchResizeHandler); _workbenchResizeHandler = null; }
  if (typeof unmountRoomEditorToolsPanel === 'function') unmountRoomEditorToolsPanel();
  if (typeof _disableRoomEditPicking === 'function') _disableRoomEditPicking();
  roomEditMode = false;
  _workbenchActive = false;
}

// ==========================================================================
// IN-ROOM WORKBENCH — Undo/Redo, Keyboard Shortcuts, Multi-Select, Light Insp
// Native foundation toward a self-contained World-Tree editor platform.
// ==========================================================================

// ─── Undo/Redo (command pattern) ────────────────────────────────────────────
const _wtHistory = { undo: [], redo: [], MAX: 100 };

function _wtPushCommand(cmd) {
  try { cmd.do(); } catch (e) { console.error('[workbench] do failed:', e); return; }
  _wtHistory.undo.push(cmd);
  if (_wtHistory.undo.length > _wtHistory.MAX) _wtHistory.undo.shift();
  _wtHistory.redo.length = 0;
  _wtRenderHistoryBadge();
}

function _wtUndo() {
  const cmd = _wtHistory.undo.pop();
  if (!cmd) return;
  try { cmd.undo(); _wtHistory.redo.push(cmd); } catch (e) { console.error('[workbench] undo failed:', e); }
  _wtRenderHistoryBadge();
  _refreshOutliner();
  _refreshInspector();
}

function _wtRedo() {
  const cmd = _wtHistory.redo.pop();
  if (!cmd) return;
  try { cmd.do(); _wtHistory.undo.push(cmd); } catch (e) { console.error('[workbench] redo failed:', e); }
  _wtRenderHistoryBadge();
  _refreshOutliner();
  _refreshInspector();
}

function _wtRenderHistoryBadge() {
  const badge = document.getElementById('wt-history-badge');
  if (!badge) return;
  badge.textContent = 'Undo: ' + _wtHistory.undo.length + ' · Redo: ' + _wtHistory.redo.length;
}

// Command factories — capture state before mutation so undo restores exactly
function _cmdAddObject(obj) {
  return {
    label: 'Add ' + (obj.name || 'object'),
    do: () => {
      builderScene.add(obj);
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'room-object-sync', action: 'spawn', seq: Date.now(), objectData: { json: obj.toJSON(), uuid: obj.uuid } }));
      }
    },
    undo: () => {
      if (obj.parent) obj.parent.remove(obj);
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'room-object-sync', action: 'delete', seq: Date.now(), objectData: { uuid: obj.uuid } }));
      }
    }
  };
}

function _cmdRemoveObject(obj) {
  const parent = obj.parent || builderScene;
  return {
    label: 'Remove ' + (obj.name || 'object'),
    do: () => {
      parent.remove(obj);
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'room-object-sync', action: 'delete', seq: Date.now(), objectData: { uuid: obj.uuid } }));
      }
    },
    undo: () => {
      parent.add(obj);
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'room-object-sync', action: 'spawn', seq: Date.now(), objectData: { json: obj.toJSON(), uuid: obj.uuid } }));
      }
    }
  };
}

function _cmdTransformSnapshot(obj, beforePos, beforeRot, beforeScl) {
  const after = {
    pos: obj.position.clone(),
    rot: obj.rotation.clone(),
    scl: obj.scale.clone()
  };
  const before = { pos: beforePos.clone(), rot: beforeRot.clone(), scl: beforeScl.clone() };
  const apply = (s) => {
    obj.position.copy(s.pos);
    obj.rotation.copy(s.rot);
    obj.scale.copy(s.scl);
    broadcastEditedTransform(obj);
  };
  return {
    label: 'Transform ' + (obj.name || 'object'),
    do:   () => apply(after),
    undo: () => apply(before)
  };
}

// ─── Multi-Select ───────────────────────────────────────────────────────────
const _wtSelectedSet = new Set(); // mesh uuids

function _wtClearSelection() {
  _wtSelectedSet.forEach(uuid => _hideRemoteClaim(uuid));
  _wtSelectedSet.clear();
  if (_editGizmo) _editGizmo.detach();
  if (_editSelected) _releaseObjectClaim(_editSelected.uuid);
  _editSelected = null;
}

function _wtAddToSelection(obj) {
  if (!obj || !obj.uuid) return;
  _wtSelectedSet.add(obj.uuid);
  // For multi-select, gizmo attaches to a temporary Group containing all
  // selected objects. r128 TransformControls only works on one Object3D.
  if (_wtSelectedSet.size === 1) {
    _editSelected = obj;
    if (_editGizmo) _editGizmo.attach(obj);
    _claimObject(obj.uuid);
  } else {
    // 2+ selected: pivot at centroid, gizmo attached to invisible proxy.
    _wtRebuildMultiSelectProxy();
  }
}

function _wtRebuildMultiSelectProxy() {
  // Calculate centroid of selected uuids, place proxy there, attach gizmo
  if (!builderScene || _wtSelectedSet.size < 2) return;
  let proxy = builderScene.getObjectByName('__wt_multiselect_proxy__');
  if (!proxy) {
    proxy = new THREE.Object3D();
    proxy.name = '__wt_multiselect_proxy__';
    builderScene.add(proxy);
  }
  const centroid = new THREE.Vector3();
  let count = 0;
  _wtSelectedSet.forEach(uuid => {
    const o = builderScene.getObjectByProperty('uuid', uuid);
    if (o) { centroid.add(o.position); count++; }
  });
  if (count) centroid.divideScalar(count);
  proxy.position.copy(centroid);
  // Cache relative offsets so gizmo drag moves all together
  proxy.userData._multiOffsets = new Map();
  _wtSelectedSet.forEach(uuid => {
    const o = builderScene.getObjectByProperty('uuid', uuid);
    if (o) proxy.userData._multiOffsets.set(uuid, o.position.clone().sub(centroid));
  });
  if (_editGizmo) _editGizmo.attach(proxy);
  _editSelected = proxy;
  proxy.userData._isMultiProxy = true;
}

// Hook: on gizmo proxy move, propagate to set members
function _wtSyncMultiSelectProxy() {
  if (!_editSelected || !_editSelected.userData?._isMultiProxy) return;
  const offsets = _editSelected.userData._multiOffsets;
  if (!offsets) return;
  const center = _editSelected.position;
  _wtSelectedSet.forEach(uuid => {
    const o = builderScene.getObjectByProperty('uuid', uuid);
    const off = offsets.get(uuid);
    if (o && off) {
      o.position.copy(center).add(off);
      broadcastEditedTransform(o);
    }
  });
}

// ─── Keyboard Shortcuts ─────────────────────────────────────────────────────
function _wtSetGizmoMode(mode) {
  if (!_editGizmo) return;
  if (['translate', 'rotate', 'scale'].includes(mode)) {
    _editGizmo.setMode(mode);
    showNotification?.('Gizmo', mode.charAt(0).toUpperCase() + mode.slice(1) + ' mode');
  }
}

function _wtFocusCameraOnSelected() {
  if (!_editSelected || !builderControls || !builderCamera) return;
  const target = _editSelected.position.clone();
  builderControls.target.copy(target);
  // Pull camera 5m back along current view direction
  const dir = new THREE.Vector3().subVectors(builderCamera.position, target).normalize();
  builderCamera.position.copy(target).addScaledVector(dir, 5);
  builderControls.update?.();
}

const _wtKeydownHandler = (e) => {
  if (!roomEditMode || (!currentRoomSlug && !_workbenchActive)) return;
  // Skip when typing in inputs
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
  const ctrl = e.ctrlKey || e.metaKey;

  if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); _wtUndo(); return; }
  if ((ctrl && e.key.toLowerCase() === 'y') || (ctrl && e.shiftKey && e.key.toLowerCase() === 'z')) {
    e.preventDefault(); _wtRedo(); return;
  }
  if (ctrl && e.key.toLowerCase() === 'd') { e.preventDefault(); _duplicateSelectedRoomObject(); return; }

  if (!_editSelected) return;
  switch (e.key.toLowerCase()) {
    case 'g': _wtSetGizmoMode('translate'); break;
    case 'r': _wtSetGizmoMode('rotate'); break;
    case 's': if (!ctrl) _wtSetGizmoMode('scale'); break;
    case 'f': _wtFocusCameraOnSelected(); break;
    case 'delete':
    case 'backspace':
      e.preventDefault();
      _deleteSelectedRoomObject();
      break;
  }
};
window.addEventListener('keydown', _wtKeydownHandler);

// ==========================================================================
// WORKBENCH ANIMATION (MVP) — per-object transform keyframes + timeline.
// Keys live on obj.userData._kf = [{t, p:[xyz], r:[xyz], s:[xyz]}] (sorted by t)
// so they serialize with the scene (toJSON). Playback runs on its own RAF and
// just mutates transforms; animateBuilder renders them every frame.
// ==========================================================================
const _wtAnim = { playing: false, time: 0, duration: 5, _wall: 0 };

function _wtApplyKf(o, k) {
  o.position.set(k.p[0], k.p[1], k.p[2]);
  o.rotation.set(k.r[0], k.r[1], k.r[2]);
  o.scale.set(k.s[0], k.s[1], k.s[2]);
}

function _wtSampleAnim(o, t) {
  const kf = o.userData && o.userData._kf;
  if (!kf || !kf.length) return;
  if (kf.length === 1 || t <= kf[0].t) return _wtApplyKf(o, kf[0]);
  if (t >= kf[kf.length - 1].t) return _wtApplyKf(o, kf[kf.length - 1]);
  let a = kf[0], b = kf[1];
  for (let i = 0; i < kf.length - 1; i++) {
    if (t >= kf[i].t && t <= kf[i + 1].t) { a = kf[i]; b = kf[i + 1]; break; }
  }
  const f = (t - a.t) / Math.max(1e-6, b.t - a.t);
  o.position.set(a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f, a.p[2] + (b.p[2] - a.p[2]) * f);
  o.rotation.set(a.r[0] + (b.r[0] - a.r[0]) * f, a.r[1] + (b.r[1] - a.r[1]) * f, a.r[2] + (b.r[2] - a.r[2]) * f);
  o.scale.set(a.s[0] + (b.s[0] - a.s[0]) * f, a.s[1] + (b.s[1] - a.s[1]) * f, a.s[2] + (b.s[2] - a.s[2]) * f);
}

function _wtAddKeyframe() {
  const o = _editSelected;
  if (!o || o.userData?._isMultiProxy) { showNotification?.('Animate', 'Select one object first', true); return; }
  if (!o.userData._kf) o.userData._kf = [];
  const t = _wtAnim.time;
  const kf = { t, p: [o.position.x, o.position.y, o.position.z], r: [o.rotation.x, o.rotation.y, o.rotation.z], s: [o.scale.x, o.scale.y, o.scale.z] };
  const i = o.userData._kf.findIndex(k => Math.abs(k.t - t) < 0.01);
  if (i >= 0) o.userData._kf[i] = kf; else o.userData._kf.push(kf);
  o.userData._kf.sort((a, b) => a.t - b.t);
  _wtUpdateAnimUI();
  showNotification?.('Keyframe', 'set @ ' + t.toFixed(2) + 's · ' + o.userData._kf.length + ' keys');
}

function _wtAnimPlay() {
  if (_wtAnim.playing) return;
  _wtAnim.playing = true;
  _wtAnim._wall = performance.now() - _wtAnim.time * 1000;
  const loop = () => {
    if (!_wtAnim.playing) return;
    let t = (performance.now() - _wtAnim._wall) / 1000;
    if (t > _wtAnim.duration) { t -= _wtAnim.duration; _wtAnim._wall = performance.now() - t * 1000; } // loop
    _wtAnim.time = t;
    if (builderScene) builderScene.traverse(o => { if (o.userData && o.userData._kf) _wtSampleAnim(o, t); });
    _wtUpdateAnimUI();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function _wtAnimStop() { _wtAnim.playing = false; }

// ─── Live object behaviors (spin / float / pulse) — the "interactive scene" layer.
// Fields live on userData (_spin/_float/_pulse) so they serialize + reload. One
// shared RAF traverses builderScene; cheap no-op until objects have behaviors.
let _wtBehaviorLoopRunning = false;
function _wtStartBehaviorLoop() {
  if (_wtBehaviorLoopRunning) return;
  _wtBehaviorLoopRunning = true;
  const tick = () => {
    const t = performance.now() * 0.001;
    if (builderScene) builderScene.traverse(o => {
      const u = o.userData; if (!u) return;
      // Never animate the object being edited — the loop must not fight the gizmo
      // (that made selected objects impossible to click-drag / move).
      if (o === _editSelected || (_wtSelectedSet && _wtSelectedSet.has(o.uuid))) return;
      if (u._xrHeld) return;
      for (let n = o.parent; n; n = n.parent) { if (n.userData && n.userData._xrHeld) return; }
      if (u._spin) o.rotation.y += u._spin;
      if (u._float) { if (u._floatBaseY === undefined) u._floatBaseY = o.position.y; o.position.y = u._floatBaseY + Math.sin(t * 1.5) * 0.3; }
      if (u._pulse && o.material && !Array.isArray(o.material) && 'emissiveIntensity' in o.material) {
        if (o.material.emissive && o.material.emissive.getHex() === 0) o.material.emissive.copy(o.material.color);
        o.material.emissiveIntensity = (Math.sin(t * u._pulse) + 1) * 0.5 * 1.5;
      }
    });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
_wtStartBehaviorLoop();

// ==========================================================================
// LOCAL GPU / COMPUTE DETECTOR — use the CLIENT's hardware, not the VPS.
// Detects the user's real GPU (WebGPU adapter, WebGL fallback) and probes for a
// local "World-Tree Bridge" companion that can drive real Blender/UE on that GPU.
// ==========================================================================
async function _wtDetectLocalGPU() {
  const out = { webgpu: false, gpu: 'unknown', vendor: '', bridge: false };
  try {
    if (navigator.gpu) {
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter) {
        out.webgpu = true;
        let info = adapter.info || null;
        if (!info && adapter.requestAdapterInfo) { try { info = await adapter.requestAdapterInfo(); } catch (e) {} }
        if (info) { out.gpu = [info.vendor, info.architecture, info.description].filter(Boolean).join(' ') || 'WebGPU adapter'; out.vendor = info.vendor || ''; }
      }
    }
  } catch (e) {}
  if (out.gpu === 'unknown') {
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) out.gpu = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
    } catch (e) {}
  }
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 700);
    const r = await fetch('http://localhost:8777/worldtree-bridge', { signal: ctrl.signal });
    clearTimeout(to);
    out.bridge = r.ok;
  } catch (e) { out.bridge = false; }
  return out;
}

// Populates the "Bridge" subtab panel (Local GPU + Blender bridge status + pull).
async function mountBridgeTab() {
  const gpuEl = document.getElementById('bridge-gpu-val');
  if (!gpuEl) return;
  const wgEl = document.getElementById('bridge-webgpu-val');
  const connEl = document.getElementById('bridge-conn-val');
  const pullBtn = document.getElementById('bridge-pull-btn');
  const recheck = document.getElementById('bridge-recheck');
  if (pullBtn && !pullBtn._wired) { pullBtn._wired = true; pullBtn.onclick = _wtPullFromBridge; }
  if (recheck && !recheck._wired) { recheck._wired = true; recheck.onclick = mountBridgeTab; }
  document.querySelectorAll('#builder-bridge-native .bridge-op').forEach(b => {
    if (b._wired) return; b._wired = true;
    b.onclick = () => {
      const args = {};
      if (b.dataset.argKind) args.kind = b.dataset.argKind;
      if (b.dataset.argMod) args.mod = b.dataset.argMod;
      if (b.dataset.argSmooth) args.smooth = true;
      _wtBridgeOp(b.dataset.op, args);
    };
  });
  const toolsCard = document.getElementById('bridge-tools-card');
  const setTools = (on) => { if (toolsCard) { toolsCard.style.opacity = on ? '1' : '0.4'; toolsCard.style.pointerEvents = on ? 'auto' : 'none'; } };
  gpuEl.textContent = 'Detecting…';
  if (connEl) connEl.textContent = 'Checking…';
  const g = await _wtDetectLocalGPU();
  gpuEl.textContent = g.gpu || 'unknown';
  if (wgEl) wgEl.textContent = g.webgpu ? 'WebGPU available — heavy 3D renders on this GPU' : 'WebGL only';
  if (g.bridge) {
    if (connEl) connEl.innerHTML = '<span style="color:#6b9a7e;font-weight:600;">● Connected</span> — real Blender on your GPU';
    if (pullBtn) { pullBtn.disabled = false; pullBtn.style.opacity = '1'; pullBtn.style.cursor = 'pointer'; }
    setTools(true);
  } else {
    if (connEl) connEl.innerHTML = '<span style="color:#b06868;font-weight:600;">● Offline</span> — start the bridge inside Blender';
    if (pullBtn) { pullBtn.disabled = true; pullBtn.style.opacity = '0.45'; pullBtn.style.cursor = 'not-allowed'; }
    setTools(false);
  }
}

// Run a whitelisted Blender operator over the bridge, then re-pull the result.
async function _wtBridgeOp(op, args) {
  try {
    showNotification?.('Blender', op.replace(/_/g, ' ') + '…');
    const r = await fetch('http://localhost:8777/op', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ op, args: args || {} }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error || ('HTTP ' + r.status));
    await _wtPullFromBridge();
  } catch (e) {
    alert('Blender op failed: ' + e.message + '\n\n(Is the bridge running + connected?)');
  }
}

async function _wtPullFromBridge() {
  try {
    // The import lands in the Workbench (and that mount sets up builderScene). Switch there first.
    if (typeof switchBuilderSubtab === 'function') switchBuilderSubtab('workbench');
    showNotification?.('Bridge', 'Pulling scene from Blender…');
    const r = await fetch('http://localhost:8777/export.glb', { cache: 'no-store' });
    if (!r.ok) throw new Error('bridge HTTP ' + r.status);
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    if (typeof spawnAssetIntoRoom !== 'function') throw new Error('scene loader unavailable');
    // Replace (not stack) the previous Blender import so repeated pulls/ops refresh in place
    if (builderScene) {
      const stale = [];
      builderScene.traverse(o => { if (o.name === 'blender-import' || o.userData?._fromBlender) stale.push(o); });
      stale.forEach(o => { if (o.parent) o.parent.remove(o); });
    }
    await spawnAssetIntoRoom(url, 'blender-import.glb');   // GLTFLoader → builderScene
    builderScene?.children.forEach(o => { if (o.name === 'blender-import') o.userData._fromBlender = true; });
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  } catch (e) {
    alert('Pull from Blender failed: ' + e.message +
      '\n\nChecklist:\n• Blender open with the World-Tree Bridge add-on enabled\n• its panel shows "Server: ON :8777"');
  }
}

function _wtUpdateAnimUI() {
  const r = document.getElementById('wt-anim-time'); if (r) r.value = _wtAnim.time;
  const l = document.getElementById('wt-anim-tlabel'); if (l) l.textContent = _wtAnim.time.toFixed(2) + 's';
  const c = document.getElementById('wt-anim-kcount');
  if (c) { const o = _editSelected; c.textContent = (o && o.userData && o.userData._kf ? o.userData._kf.length : 0) + ' keys'; }
}

// ─── Inspector extension for Lights ─────────────────────────────────────────
function _wtFindLight(o) {
  if (!o) return null;
  if (o.isLight) return o;
  let found = null;
  o.traverse(c => { if (!found && c.isLight) found = c; });
  return found;
}

function _wtRenderLightInspector(panel) {
  const light = _wtFindLight(_editSelected);
  if (!light) return;
  const isSpot = light.isSpotLight;
  const isPoint = light.isPointLight;
  const color = '#' + light.color.getHexString();
  const html =
    '<div style="margin:10px 0 4px;font-size:0.7rem;color:#b0b0b3;">Light</div>' +
    '<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">' +
      '<input type="color" id="wtl-color" value="' + color + '" style="width:32px;height:24px;border:1px solid #38383d;background:#1a1a1d;padding:0;cursor:pointer;">' +
      '<span style="font-size:0.68rem;color:#b0b0b3;">Color</span>' +
    '</div>' +
    _ins_slider('Intensity', 'wtl-int', light.intensity, 0, 10, 0.05) +
    (isPoint || isSpot ? _ins_slider('Distance', 'wtl-dist', light.distance, 0, 100, 0.5) : '') +
    (isPoint || isSpot ? _ins_slider('Decay',    'wtl-decay', light.decay, 0, 4, 0.1) : '') +
    (isSpot ? _ins_slider('Angle°', 'wtl-ang', light.angle * 180 / Math.PI, 1, 90, 1) : '') +
    '<label style="display:flex;align-items:center;gap:6px;font-size:0.7rem;color:#b0b0b3;margin-top:6px;">' +
      '<input type="checkbox" id="wtl-shadow" ' + (light.castShadow ? 'checked' : '') + '> Cast shadow' +
    '</label>';
  panel.insertAdjacentHTML('beforeend', html);

  panel.querySelector('#wtl-color').oninput = (e) => { light.color.set(e.target.value); _broadcastSpawnUpdate(_editSelected); };
  panel.querySelector('#wtl-int').oninput   = (e) => { light.intensity = parseFloat(e.target.value); _broadcastSpawnUpdate(_editSelected); };
  const d = panel.querySelector('#wtl-dist');
  if (d) d.oninput = (e) => { light.distance = parseFloat(e.target.value); _broadcastSpawnUpdate(_editSelected); };
  const dy = panel.querySelector('#wtl-decay');
  if (dy) dy.oninput = (e) => { light.decay = parseFloat(e.target.value); _broadcastSpawnUpdate(_editSelected); };
  const a = panel.querySelector('#wtl-ang');
  if (a) a.oninput = (e) => { light.angle = parseFloat(e.target.value) * Math.PI / 180; _broadcastSpawnUpdate(_editSelected); };
  panel.querySelector('#wtl-shadow').onchange = (e) => { light.castShadow = e.target.checked; _broadcastSpawnUpdate(_editSelected); };
}

// ─── Mount status badge + shortcut hints in tools panel ─────────────────────
function _wtMountStatusBar() {
  const wrap = document.getElementById('room-tools-panel');
  if (!wrap || document.getElementById('wt-status-bar')) return;
  const bar = document.createElement('div');
  bar.id = 'wt-status-bar';
  bar.style.cssText = 'background:rgba(10,10,11,0.92);border:1px solid #38383d;border-radius:8px;padding:6px 8px;font-size:0.65rem;color:#707074;font-family:JetBrains Mono,monospace;';
  bar.innerHTML =
    '<div id="wt-history-badge">Undo: 0 · Redo: 0</div>' +
    '<div style="margin-top:4px;line-height:1.4;">G/R/S move/rot/scl · F focus · Del · Ctrl+D dup · Ctrl+Z/Y undo/redo</div>';
  wrap.appendChild(bar);
}

// ==========================================================================
// HDRI — environment map skybox + IBL via RGBELoader + PMREMGenerator
// ==========================================================================
const HDRI_PRESETS = [
  { name: 'Studio',     url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/studio_small_09_4k.hdr' },
  { name: 'Sunset',     url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/venice_sunset_4k.hdr' },
  { name: 'Pure Sky',   url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/kloofendal_43d_clear_puresky_4k.hdr' },
  { name: 'Forest',     url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/forest_slope_4k.hdr' },
  { name: 'Night',      url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/moonlit_golf_4k.hdr' },
  { name: 'Warehouse',  url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/empty_warehouse_01_4k.hdr' }
];

let _currentHdri = { url: null, intensity: 1.0 };
let _hdriPmrem = null;
let _hdriBgTex = null;   // raw equirect used as the SHARP visible sky
let _hdriEnvMap = null;  // PMREM-prefiltered map used for IBL lighting only

function _ensurePmrem() {
  if (!_hdriPmrem && builderRenderer) {
    _hdriPmrem = new THREE.PMREMGenerator(builderRenderer);
    try { _hdriPmrem.compileEquirectangularShader(); } catch {}
  }
  return _hdriPmrem;
}

async function applyHdriToScene(url, intensity, opts) {
  if (!builderScene) return;
  intensity = (intensity === undefined || intensity === null) ? 1.0 : intensity;
  if (!url) {
    builderScene.environment = null;
    builderScene.background = new THREE.Color(0x141417);
    if (_hdriEnvMap) { _hdriEnvMap.dispose(); _hdriEnvMap = null; }
    if (_hdriBgTex)  { _hdriBgTex.dispose();  _hdriBgTex = null; }
    _currentHdri = { url: null, intensity };
    if (builderRenderer) builderRenderer.toneMappingExposure = intensity;
    if (!opts || !opts.remote) _broadcastHdri();
    return;
  }
  if (typeof THREE.RGBELoader !== 'function') {
    console.warn('RGBELoader not loaded — cannot apply HDRI');
    showNotification?.('HDRI', 'Loader missing — hard reload the page');
    return;
  }
  const pmrem = _ensurePmrem();
  if (!pmrem) return;
  try {
    const tex = await new Promise((res, rej) => {
      new THREE.RGBELoader().setDataType(THREE.HalfFloatType).load(url, (t)=>{ t.minFilter=THREE.LinearFilter; t.magFilter=THREE.LinearFilter; t.generateMipmaps=false; res(t); }, undefined, rej);
    });
    tex.mapping = THREE.EquirectangularReflectionMapping;
    // PMREM map drives image-based lighting (prefiltered/blurred — correct for IBL).
    const envMap = pmrem.fromEquirectangular(tex).texture;
    // Dispose the PREVIOUS frame's textures (not the new ones) to avoid GPU leak.
    if (_hdriEnvMap && _hdriEnvMap !== envMap) { _hdriEnvMap.dispose(); }
    if (_hdriBgTex && _hdriBgTex !== tex) { _hdriBgTex.dispose(); }
    _hdriEnvMap = envMap;
    _hdriBgTex = tex;
    builderScene.environment = envMap;   // lighting
    builderScene.background = tex;        // SHARP full-res sky (was the blurry PMREM map)
    if ('backgroundBlurriness' in builderScene) builderScene.backgroundBlurriness = 0;
    if (builderRenderer) {
      builderRenderer.toneMappingExposure = Math.max(0.05, Math.min(4, intensity));
    }
    _currentHdri = { url, intensity };
    if (!opts || !opts.remote) _broadcastHdri();
    showNotification?.('HDRI', 'Applied: ' + (url.split('/').pop() || url));
  } catch (e) {
    console.error('HDRI load failed:', e);
    showNotification?.('HDRI', 'Failed to load: ' + url);
  }
}

function _broadcastHdri() {
  if (!currentRoomSlug) return;
  _sendWS({ type: 'room-hdri-set', url: _currentHdri.url, intensity: _currentHdri.intensity });
  fetch('/api/rooms/' + encodeURIComponent(currentRoomSlug) + '/hdri', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: _currentHdri.url, intensity: _currentHdri.intensity })
  }).catch(() => {});
}

function _onRemoteHdriSet(data) {
  applyHdriToScene(data.url, data.intensity, { remote: true });
}

function openHdriMenu() {
  if (document.getElementById('hdri-menu-overlay')) return;
  if (!currentRoomSlug) { alert('Join a room first'); return; }
  const overlay = document.createElement('div');
  overlay.id = 'hdri-menu-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:10000;display:flex;align-items:center;justify-content:center;font-family:Inter,sans-serif;';
  overlay.innerHTML =
    '<div style="background:#121214;border:1px solid #38383d;border-radius:12px;padding:24px;width:560px;max-width:92vw;max-height:84vh;overflow:auto;color:#e5e5e7;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">' +
        '<h3 style="margin:0;font-size:1.05rem;letter-spacing:0.02em;">Room HDRI / Environment</h3>' +
        '<button id="hdri-close" style="background:transparent;border:none;color:#b0b0b3;font-size:1.5rem;cursor:pointer;line-height:1;">&times;</button>' +
      '</div>' +
      '<div style="font-size:0.78rem;color:#b0b0b3;margin-bottom:10px;">Preset (Poly Haven CC0)</div>' +
      '<div id="hdri-presets" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:18px;"></div>' +
      '<div style="margin-bottom:12px;">' +
        '<label style="font-size:0.78rem;color:#b0b0b3;display:block;margin-bottom:6px;">Custom .hdr URL</label>' +
        '<input id="hdri-custom-url" type="text" placeholder="https://example.com/sky.hdr" style="width:100%;padding:8px;background:#1a1a1d;border:1px solid #38383d;color:#e5e5e7;border-radius:4px;box-sizing:border-box;font-family:JetBrains Mono, monospace;font-size:0.8rem;">' +
      '</div>' +
      '<div style="margin-bottom:12px;">' +
        '<label style="font-size:0.78rem;color:#b0b0b3;display:block;margin-bottom:6px;">Or upload a .hdr file</label>' +
        '<input id="hdri-upload" type="file" accept=".hdr" style="font-size:0.8rem;">' +
      '</div>' +
      '<div style="margin-bottom:16px;">' +
        '<label style="font-size:0.78rem;color:#b0b0b3;display:block;margin-bottom:6px;">Exposure: <span id="hdri-intensity-val">' + _currentHdri.intensity.toFixed(2) + '</span></label>' +
        '<input id="hdri-intensity" type="range" min="0.05" max="3" step="0.05" value="' + _currentHdri.intensity + '" style="width:100%;">' +
      '</div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
        '<button id="hdri-clear" style="background:#b06868;color:#fff;border:none;border-radius:4px;padding:8px 14px;cursor:pointer;font-size:0.8rem;">Clear HDRI</button>' +
        '<button id="hdri-apply-custom" style="background:#6b9a7e;color:#fff;border:none;border-radius:4px;padding:8px 14px;cursor:pointer;font-size:0.8rem;">Apply Custom URL</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);

  const presetsDiv = overlay.querySelector('#hdri-presets');
  HDRI_PRESETS.forEach(p => {
    const card = document.createElement('button');
    const active = _currentHdri.url === p.url;
    card.style.cssText = 'padding:14px 8px;background:' + (active ? 'rgba(251,191,36,0.18)' : '#1a1a1d') + ';border:1px solid ' + (active ? '#fbbf24' : '#38383d') + ';border-radius:6px;color:#e5e5e7;cursor:pointer;font-size:0.82rem;font-weight:500;';
    card.textContent = p.name;
    card.onclick = () => {
      const intensity = parseFloat(overlay.querySelector('#hdri-intensity').value);
      applyHdriToScene(p.url, intensity);
      closeHdriMenu();
    };
    presetsDiv.appendChild(card);
  });

  const intensitySlider = overlay.querySelector('#hdri-intensity');
  intensitySlider.oninput = (e) => {
    const v = parseFloat(e.target.value);
    overlay.querySelector('#hdri-intensity-val').textContent = v.toFixed(2);
    if (builderRenderer) builderRenderer.toneMappingExposure = v;
    _currentHdri.intensity = v;
  };
  intensitySlider.onchange = () => { if (currentRoomSlug) _broadcastHdri(); };

  overlay.querySelector('#hdri-clear').onclick = () => {
    applyHdriToScene(null, parseFloat(intensitySlider.value));
    closeHdriMenu();
  };

  overlay.querySelector('#hdri-apply-custom').onclick = () => {
    const url = overlay.querySelector('#hdri-custom-url').value.trim();
    if (!url) { alert('Enter a .hdr URL or upload a file first.'); return; }
    applyHdriToScene(url, parseFloat(intensitySlider.value));
    closeHdriMenu();
  };

  overlay.querySelector('#hdri-upload').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result + '').split(',')[1];
      try {
        const r = await fetch('/api/assets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: f.name, mime: 'image/vnd.radiance', dataBase64: base64, category: 'asset' })
        });
        if (!r.ok) throw new Error('upload http ' + r.status);
        const data = await r.json();
        const url = data.url || ('/workspace/assets/' + f.name);
        applyHdriToScene(url, parseFloat(intensitySlider.value));
        closeHdriMenu();
      } catch (err) {
        alert('Upload failed: ' + err.message);
      }
    };
    reader.readAsDataURL(f);
  };

  overlay.querySelector('#hdri-close').onclick = closeHdriMenu;
  overlay.onclick = (e) => { if (e.target === overlay) closeHdriMenu(); };
}

function closeHdriMenu() {
  document.getElementById('hdri-menu-overlay')?.remove();
}

function mountRoomHdriButton() {
  const hud = document.getElementById('room-hud-overlay');
  if (!hud || document.getElementById('btn-room-hdri')) return;
  const btn = document.createElement('button');
  btn.id = 'btn-room-hdri';
  btn.title = 'Set room HDRI / environment skybox';
  btn.style.cssText = 'pointer-events: auto; position: absolute; bottom: 80px; right: 168px; padding: 10px 14px; background: rgba(5,7,15,0.85); color: var(--text-muted); border: 1px solid var(--border-color); border-radius: 999px; cursor: pointer; font-size: 0.75rem; font-weight: 600; display: flex; align-items: center; gap: 6px; z-index: 6; backdrop-filter: blur(8px);';
  btn.innerHTML = '<i data-lucide="image" style="width:14px;height:14px;"></i> <span>HDRI</span>';
  btn.onclick = openHdriMenu;
  hud.appendChild(btn);
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function _restoreRoomHdri(slug) {
  try {
    const r = await fetch('/api/rooms/' + encodeURIComponent(slug));
    if (!r.ok) return;
    const data = await r.json();
    const hdri = data?.room?.hdri;
    if (hdri && hdri.url) applyHdriToScene(hdri.url, hdri.intensity, { remote: true });
    else if (hdri && hdri.url === null) applyHdriToScene(null, hdri.intensity, { remote: true });
  } catch {}
}

// --- Avatar Customization ---

function saveAvatarConfig() {
  const nameInput = document.getElementById('avatar-display-name');
  const colorInput = document.getElementById('avatar-body-color');
  const outfitInput = document.getElementById('avatar-outfit-select');
  const accessoryInput = document.getElementById('avatar-accessory-select');

  if (nameInput) avatarConfig.displayName = nameInput.value.trim() || getAccountPlayerName();
  if (colorInput) avatarConfig.bodyColor = colorInput.value;
  if (outfitInput) avatarConfig.outfit = outfitInput.value;
  if (accessoryInput) avatarConfig.accessory = accessoryInput.value;

  localStorage.setItem('worldtree_avatar', JSON.stringify(avatarConfig));
}

function loadAvatarConfigToUI() {
  const nameInput = document.getElementById('avatar-display-name');
  const colorInput = document.getElementById('avatar-body-color');
  const outfitInput = document.getElementById('avatar-outfit-select');
  const accessoryInput = document.getElementById('avatar-accessory-select');

  if (nameInput) nameInput.value = getPlayerDisplayName();
  if (colorInput) colorInput.value = avatarConfig.bodyColor || '#6366f1';
  if (outfitInput) outfitInput.value = avatarConfig.outfit || 'default';
  if (accessoryInput) accessoryInput.value = avatarConfig.accessory || 'none';
}

// Load avatar config on page load
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(loadAvatarConfigToUI, 500);
});

// ==========================================================================
// ROOM — WEBRTC VOICE CHAT (peer-to-peer via existing websocket signaling)
// ==========================================================================
let voicePeers = {};        // uid -> RTCPeerConnection
let voiceLocalStream = null;
let voiceEnabled = false;
let voiceMuted = false;
let voiceDeafened = false;

const VOICE_RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

async function _refreshTurnIceServers() {
  try {
    const r = await fetch('/api/turn-credentials', { cache: 'no-store' });
    if (!r.ok) throw new Error('turn endpoint http ' + r.status);
    const data = await r.json();
    if (!data || !data.urls || !data.username || !data.credential) return false;
    VOICE_RTC_CONFIG.iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: data.urls, username: data.username, credential: data.credential }
    ];
    console.log('[Voice] TURN credentials loaded, expires in', data.ttl, 's');
    return true;
  } catch (e) {
    console.warn('[Voice] TURN fetch failed, falling back to STUN-only:', e.message);
    return false;
  }
}

async function toggleVoiceChat() {
  if (voiceEnabled) {
    leaveVoiceChat();
  } else {
    await joinVoiceChat();
  }
}

function _sendWS(payload) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
    return true;
  }
  return false;
}

async function joinVoiceChat() {
  if (!currentRoomSlug) {
    alert('Join a room first before activating voice chat.');
    return;
  }
  try {
    await _refreshTurnIceServers();
    voiceLocalStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
    voiceEnabled = true;
    document.getElementById('btn-voice-mic')?.classList.add('active');
    // Tell the server we're now an active voice peer; it returns existing peers.
    _sendWS({ type: 'voice-join' });
    showNotification('Voice', 'Mic on — waiting for peers');
  } catch (err) {
    console.error('Voice chat failed:', err);
    alert('Microphone access denied or unavailable.\n\n' + err.message);
  }
}

function leaveVoiceChat() {
  voiceEnabled = false;
  if (voiceLocalStream) {
    voiceLocalStream.getTracks().forEach(t => t.stop());
    voiceLocalStream = null;
  }
  Object.entries(voicePeers).forEach(([uid, pc]) => {
    try { pc.close(); } catch {}
    detachVoicePeer(uid);
  });
  voicePeers = {};
  document.getElementById('btn-voice-mic')?.classList.remove('active');
  _sendWS({ type: 'voice-leave' });
}

// ──────────────────────────────────────────────────────────────────────────
// WebRTC peer connection lifecycle. Mesh topology: each pair of voice peers
// has a direct RTCPeerConnection. The peer with the LOWER uid (alphanumeric)
// is the "polite" side that creates the offer to avoid double-offer races.
// ──────────────────────────────────────────────────────────────────────────
function _createPeerConnection(remoteUid) {
  if (voicePeers[remoteUid]) return voicePeers[remoteUid];
  const pc = new RTCPeerConnection(VOICE_RTC_CONFIG);
  voicePeers[remoteUid] = pc;

  // Send my mic track(s) to the remote
  if (voiceLocalStream) {
    voiceLocalStream.getTracks().forEach(t => pc.addTrack(t, voiceLocalStream));
  }

  pc.ontrack = (ev) => {
    if (ev.track.kind === 'video') {
      // Incoming screen-share track from peer — spawn 3D video plane
      const stream = ev.streams[0] || new MediaStream([ev.track]);
      _spawnRemoteScreenShare(remoteUid, stream);
      ev.track.onended = () => _removeRemoteScreenShare(remoteUid);
      return;
    }
    // Remote audio stream — attach with spatial panner
    attachVoicePeerStream(remoteUid, ev.streams[0] || new MediaStream([ev.track]));
  };

  pc.onicecandidate = (ev) => {
    if (ev.candidate) {
      _sendWS({ type: 'voice-ice', to: remoteUid, candidate: ev.candidate });
    }
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
      detachVoicePeer(remoteUid);
    }
  };

  return pc;
}

async function _initiateOfferTo(remoteUid) {
  const pc = _createPeerConnection(remoteUid);
  try {
    const offer = await pc.createOffer({ offerToReceiveAudio: true });
    await pc.setLocalDescription(offer);
    _sendWS({ type: 'voice-offer', to: remoteUid, sdp: pc.localDescription });
  } catch (err) {
    console.error('Failed to create offer:', err);
  }
}

async function _handleVoiceOffer(msg) {
  const pc = _createPeerConnection(msg.from);
  try {
    await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    _sendWS({ type: 'voice-answer', to: msg.from, sdp: pc.localDescription });
  } catch (err) {
    console.error('Failed to handle voice-offer:', err);
  }
}

async function _handleVoiceAnswer(msg) {
  const pc = voicePeers[msg.from];
  if (!pc) return;
  try {
    await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
  } catch (err) {
    console.error('Failed to handle voice-answer:', err);
  }
}

async function _handleVoiceIce(msg) {
  const pc = voicePeers[msg.from];
  if (!pc || !msg.candidate) return;
  try {
    await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
  } catch (err) {
    console.warn('Failed to add ICE candidate:', err);
  }
}

function toggleVoiceMute() {
  voiceMuted = !voiceMuted;
  if (voiceLocalStream) voiceLocalStream.getAudioTracks().forEach(t => t.enabled = !voiceMuted);
  document.getElementById('btn-voice-mute')?.classList.toggle('active', voiceMuted);
}

function toggleVoiceDeafen() {
  voiceDeafened = !voiceDeafened;
  // Mute all incoming peer audios
  document.querySelectorAll('.voice-peer-audio').forEach(a => a.muted = voiceDeafened);
  document.getElementById('btn-voice-deafen')?.classList.toggle('active', voiceDeafened);
}

// ── Push-to-talk ─────────────────────────────────────────────────────────
// When PTT is on, mic tracks are disabled by default and only enabled while
// the user holds the configured key (default: SPACE). Spacebar handler is
// attached globally but only fires when voiceEnabled + pttMode are true.
let pttMode = false;
let pttKey = 'Space';
let pttHeld = false;

function togglePushToTalk() {
  pttMode = !pttMode;
  const btn = document.getElementById('btn-voice-ptt');
  btn?.classList.toggle('active', pttMode);
  if (voiceLocalStream) {
    // When PTT is enabled, mic starts disabled until key is held
    voiceLocalStream.getAudioTracks().forEach(t => { t.enabled = !pttMode; });
  }
  if (pttMode) showNotification('Push-to-Talk ON', 'Hold SPACE to transmit');
  else showNotification('Push-to-Talk OFF', 'Mic is always on');
}

window.addEventListener('keydown', (e) => {
  if (!voiceEnabled || !pttMode) return;
  if (e.code !== pttKey || pttHeld) return;
  // Avoid hijacking when typing in input/textarea
  const tag = (e.target?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;
  pttHeld = true;
  if (voiceLocalStream && !voiceMuted) {
    voiceLocalStream.getAudioTracks().forEach(t => { t.enabled = true; });
  }
  // Visual feedback — pulse the mic button
  document.getElementById('btn-voice-mic')?.classList.add('ptt-transmitting');
});

window.addEventListener('keyup', (e) => {
  if (e.code !== pttKey || !pttHeld) return;
  pttHeld = false;
  if (voiceLocalStream && pttMode) {
    voiceLocalStream.getAudioTracks().forEach(t => { t.enabled = false; });
  }
  document.getElementById('btn-voice-mic')?.classList.remove('ptt-transmitting');
});

// ── Voice spatial audio tuning (HRTF panner params) ─────────────────────
let voiceSpatialParams = {
  refDistance: 2.0,     // distance at which volume = 1.0 (was 1)
  rolloffFactor: 0.8,   // how quickly volume drops (was 1.5 — softer falloff)
  maxDistance: 50,      // beyond this, no further attenuation (was 30)
  hrtf: true,           // HRTF (binaural) vs equalpower (stereo only)
};

function updateAllVoicePanners() {
  document.querySelectorAll('.voice-peer-audio').forEach(a => {
    if (!a._pannerNode) return;
    a._pannerNode.refDistance = voiceSpatialParams.refDistance;
    a._pannerNode.rolloffFactor = voiceSpatialParams.rolloffFactor;
    a._pannerNode.maxDistance = voiceSpatialParams.maxDistance;
    a._pannerNode.panningModel = voiceSpatialParams.hrtf ? 'HRTF' : 'equalpower';
  });
}

function openVoiceTuningPanel() {
  let modal = document.getElementById('voice-tune-modal');
  if (modal) modal.remove();
  modal = document.createElement('div');
  modal.id = 'voice-tune-modal';
  modal.style.cssText = 'position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,0.7); backdrop-filter: blur(8px); display: flex; justify-content: center; align-items: center;';
  modal.innerHTML = `
    <div class="glass-panel" style="width: 420px; padding: 22px; border-radius: 12px;">
      <h3 style="margin: 0 0 4px; font-size: 1rem;">🔊 Spatial Voice Tuning</h3>
      <p style="margin: 0 0 16px; font-size: 0.7rem; color: var(--text-muted);">Adjust how peer voice volume falls off with distance in 3D space.</p>
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <div>
          <label style="display: flex; justify-content: space-between; font-size: 0.7rem; color: var(--text-muted);">Reference Distance <span id="vt-ref-val" style="color: #a78bfa; font-family: var(--font-mono);">${voiceSpatialParams.refDistance.toFixed(1)}m</span></label>
          <input id="vt-ref" type="range" min="0.5" max="10" step="0.1" value="${voiceSpatialParams.refDistance}" style="width: 100%;" oninput="document.getElementById('vt-ref-val').textContent = parseFloat(this.value).toFixed(1)+'m'">
          <p style="font-size: 0.62rem; color: var(--text-muted); margin: 2px 0 0;">Volume is 100% within this radius around the peer.</p>
        </div>
        <div>
          <label style="display: flex; justify-content: space-between; font-size: 0.7rem; color: var(--text-muted);">Rolloff Factor <span id="vt-rolloff-val" style="color: #a78bfa; font-family: var(--font-mono);">${voiceSpatialParams.rolloffFactor.toFixed(2)}</span></label>
          <input id="vt-rolloff" type="range" min="0.1" max="3" step="0.05" value="${voiceSpatialParams.rolloffFactor}" style="width: 100%;" oninput="document.getElementById('vt-rolloff-val').textContent = parseFloat(this.value).toFixed(2)">
          <p style="font-size: 0.62rem; color: var(--text-muted); margin: 2px 0 0;">Higher = voice drops off faster beyond ref distance.</p>
        </div>
        <div>
          <label style="display: flex; justify-content: space-between; font-size: 0.7rem; color: var(--text-muted);">Max Distance <span id="vt-max-val" style="color: #a78bfa; font-family: var(--font-mono);">${voiceSpatialParams.maxDistance}m</span></label>
          <input id="vt-max" type="range" min="5" max="200" step="5" value="${voiceSpatialParams.maxDistance}" style="width: 100%;" oninput="document.getElementById('vt-max-val').textContent = this.value+'m'">
          <p style="font-size: 0.62rem; color: var(--text-muted); margin: 2px 0 0;">Past this distance, voice is silent.</p>
        </div>
        <div>
          <label style="display: flex; align-items: center; gap: 8px; font-size: 0.75rem;">
            <input id="vt-hrtf" type="checkbox" ${voiceSpatialParams.hrtf ? 'checked' : ''}>
            <span>HRTF binaural panning (recommended with headphones)</span>
          </label>
        </div>
      </div>
      <div style="display: flex; gap: 8px; justify-content: flex-end; margin-top: 18px;">
        <button onclick="document.getElementById('voice-tune-modal').remove()" class="btn btn-secondary btn-sm">Cancel</button>
        <button onclick="applyVoiceTuning()" class="btn btn-primary btn-sm glow-btn"><i data-lucide="check"></i> Apply</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function applyVoiceTuning() {
  voiceSpatialParams.refDistance = parseFloat(document.getElementById('vt-ref').value);
  voiceSpatialParams.rolloffFactor = parseFloat(document.getElementById('vt-rolloff').value);
  voiceSpatialParams.maxDistance = parseFloat(document.getElementById('vt-max').value);
  voiceSpatialParams.hrtf = document.getElementById('vt-hrtf').checked;
  updateAllVoicePanners();
  try { localStorage.setItem('worldtree_voice_spatial', JSON.stringify(voiceSpatialParams)); } catch {}
  document.getElementById('voice-tune-modal').remove();
  showNotification('Voice Tuning Applied', `ref=${voiceSpatialParams.refDistance}m · rolloff=${voiceSpatialParams.rolloffFactor} · max=${voiceSpatialParams.maxDistance}m`);
}

// Load saved voice tuning on page load
try {
  const saved = JSON.parse(localStorage.getItem('worldtree_voice_spatial') || 'null');
  if (saved) Object.assign(voiceSpatialParams, saved);
} catch {}

// Spatial audio: position remote peer audio based on their avatar position in 3D
function setVoicePeerSpatialPosition(uid, x, y, z) {
  const audio = document.getElementById('voice-audio-' + uid);
  if (!audio || !audio._pannerNode) return;
  const panner = audio._pannerNode;
  if (panner.positionX) {
    panner.positionX.value = x;
    panner.positionY.value = y;
    panner.positionZ.value = z;
  } else {
    panner.setPosition(x, y, z); // legacy fallback
  }
}

// Mount remote peer audio element + spatial panner
function attachVoicePeerStream(uid, stream) {
  let audio = document.getElementById('voice-audio-' + uid);
  if (!audio) {
    audio = document.createElement('audio');
    audio.id = 'voice-audio-' + uid;
    audio.autoplay = true;
    audio.className = 'voice-peer-audio';
    audio.style.display = 'none';
    document.body.appendChild(audio);
  }
  audio.srcObject = stream;
  // Hook into Web Audio for spatial panner
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!window._voiceAudioCtx) window._voiceAudioCtx = new AudioCtx();
    const ctx = window._voiceAudioCtx;
    const src = ctx.createMediaStreamSource(stream);
    const panner = ctx.createPanner();
    panner.panningModel = voiceSpatialParams.hrtf ? 'HRTF' : 'equalpower';
    panner.distanceModel = 'inverse';
    panner.refDistance = voiceSpatialParams.refDistance;
    panner.maxDistance = voiceSpatialParams.maxDistance;
    panner.rolloffFactor = voiceSpatialParams.rolloffFactor;
    src.connect(panner).connect(ctx.destination);
    audio._pannerNode = panner;
  } catch (e) { console.warn('Spatial panner failed:', e); }
}

function detachVoicePeer(uid) {
  const audio = document.getElementById('voice-audio-' + uid);
  if (audio) audio.remove();
  if (voicePeers[uid]) { voicePeers[uid].close(); delete voicePeers[uid]; }
  if (typeof _removeRemoteScreenShare === 'function') _removeRemoteScreenShare(uid);
  if (_screenSenders && _screenSenders[uid]) delete _screenSenders[uid];
}

// Mount voice toolbar on top of room HUD
(function mountVoiceToolbar() {
  const tryMount = () => {
    const hud = document.getElementById('room-hud-overlay');
    if (!hud) return setTimeout(tryMount, 300);
    if (document.getElementById('room-voice-toolbar')) return;
    const bar = document.createElement('div');
    bar.id = 'room-voice-toolbar';
    bar.className = 'room-voice-toolbar';
    bar.innerHTML = `
      <button id="btn-voice-mic"    class="room-voice-btn" title="Join voice chat"               onclick="toggleVoiceChat()"><i data-lucide="mic"></i></button>
      <button id="btn-voice-mute"   class="room-voice-btn" title="Mute microphone"               onclick="toggleVoiceMute()"><i data-lucide="mic-off"></i></button>
      <button id="btn-voice-ptt"    class="room-voice-btn" title="Push-to-talk (hold SPACE to transmit)" onclick="togglePushToTalk()"><i data-lucide="radio"></i></button>
      <button id="btn-voice-deafen" class="room-voice-btn danger" title="Deafen (mute all)"      onclick="toggleVoiceDeafen()"><i data-lucide="headphone-off"></i></button>
      <button id="btn-voice-tune"   class="room-voice-btn" title="Spatial audio tuning"          onclick="openVoiceTuningPanel()"><i data-lucide="sliders"></i></button>
      <button id="btn-voice-draw"   class="room-voice-btn" title="Whiteboard / draw"             onclick="toggleRoomWhiteboard()"><i data-lucide="pencil"></i></button>
      <button id="btn-voice-screen" class="room-voice-btn" title="Share screen"                  onclick="shareRoomScreen()"><i data-lucide="monitor"></i></button>
    `;
    hud.appendChild(bar);
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
  };
  document.addEventListener('DOMContentLoaded', () => setTimeout(tryMount, 500));
})();

// ==========================================================================
// WHITEBOARD — in-world drawing plane, raycast pointer-paint, WS stroke sync
// ==========================================================================
let roomWhiteboardActive = false;
let _wbMesh = null;
let _wbCanvas = null;
let _wbCtx = null;
let _wbTexture = null;
let _wbDrawing = false;
let _wbLastUV = null;
let _wbColor = '#ffffff';
let _wbStrokeWidth = 4;
let _wbPointerDown = null;
let _wbPointerMove = null;
let _wbPointerUp = null;
const WB_CANVAS_W = 1024;
const WB_CANVAS_H = 576;
const WB_PLANE_W = 4;
const WB_PLANE_H = 2.25;
const WB_UUID = 'whiteboard-plane-singleton';

function _createWhiteboardCanvas() {
  const c = document.createElement('canvas');
  c.width = WB_CANVAS_W;
  c.height = WB_CANVAS_H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1a1a1d';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return { canvas: c, ctx };
}

function _paintWhiteboardStroke(x0, y0, x1, y1, color, width) {
  if (!_wbCtx) return;
  _wbCtx.strokeStyle = color;
  _wbCtx.lineWidth = width;
  _wbCtx.beginPath();
  _wbCtx.moveTo(x0, y0);
  _wbCtx.lineTo(x1, y1);
  _wbCtx.stroke();
  if (_wbTexture) _wbTexture.needsUpdate = true;
}

function _clearWhiteboardCanvas() {
  if (!_wbCtx) return;
  _wbCtx.fillStyle = '#1a1a1d';
  _wbCtx.fillRect(0, 0, WB_CANVAS_W, WB_CANVAS_H);
  if (_wbTexture) _wbTexture.needsUpdate = true;
}

function _attachWhiteboardPointerHandlers() {
  if (!builderRenderer || _wbPointerDown) return;
  const dom = builderRenderer.domElement;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  const hitUV = (clientX, clientY) => {
    if (!_wbMesh) return null;
    const rect = dom.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, builderCamera);
    const hits = raycaster.intersectObject(_wbMesh, false);
    if (!hits.length || !hits[0].uv) return null;
    return { x: hits[0].uv.x * WB_CANVAS_W, y: (1 - hits[0].uv.y) * WB_CANVAS_H };
  };

  _wbPointerDown = (ev) => {
    if (!roomWhiteboardActive) return;
    const uv = hitUV(ev.clientX, ev.clientY);
    if (!uv) return;
    _wbDrawing = true;
    _wbLastUV = uv;
    if (document.pointerLockElement) document.exitPointerLock();
    ev.preventDefault();
    ev.stopPropagation();
  };

  _wbPointerMove = (ev) => {
    if (!_wbDrawing || !roomWhiteboardActive) return;
    const uv = hitUV(ev.clientX, ev.clientY);
    if (!uv || !_wbLastUV) return;
    _paintWhiteboardStroke(_wbLastUV.x, _wbLastUV.y, uv.x, uv.y, _wbColor, _wbStrokeWidth);
    _sendWS({
      type: 'whiteboard-stroke',
      x0: _wbLastUV.x, y0: _wbLastUV.y,
      x1: uv.x, y1: uv.y,
      color: _wbColor, width: _wbStrokeWidth
    });
    _wbLastUV = uv;
  };

  _wbPointerUp = () => {
    _wbDrawing = false;
    _wbLastUV = null;
  };

  dom.addEventListener('pointerdown', _wbPointerDown, true);
  window.addEventListener('pointermove', _wbPointerMove);
  window.addEventListener('pointerup', _wbPointerUp);
}

function _detachWhiteboardPointerHandlers() {
  if (!builderRenderer || !_wbPointerDown) return;
  const dom = builderRenderer.domElement;
  dom.removeEventListener('pointerdown', _wbPointerDown, true);
  window.removeEventListener('pointermove', _wbPointerMove);
  window.removeEventListener('pointerup', _wbPointerUp);
  _wbPointerDown = _wbPointerMove = _wbPointerUp = null;
  _wbDrawing = false;
  _wbLastUV = null;
}

function _mountWhiteboardToolbar() {
  if (document.getElementById('wb-toolbar')) return;
  const bar = document.createElement('div');
  bar.id = 'wb-toolbar';
  bar.style.cssText = 'position:fixed;top:80px;left:50%;transform:translateX(-50%);z-index:9999;display:flex;gap:8px;background:rgba(10,10,11,0.92);border:1px solid #38383d;border-radius:8px;padding:8px 12px;font-family:Inter,sans-serif;';
  const colors = ['#ffffff', '#e74c3c', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6'];
  bar.innerHTML = colors.map(c =>
    `<button data-wb-color="${c}" title="${c}" style="width:24px;height:24px;border-radius:50%;background:${c};border:2px solid ${c === _wbColor ? '#fbbf24' : '#38383d'};cursor:pointer;"></button>`
  ).join('') +
  `<input id="wb-width" type="range" min="1" max="20" value="${_wbStrokeWidth}" style="width:80px;" title="Brush size">
   <button id="wb-clear" style="background:#b06868;color:#fff;border:none;border-radius:4px;padding:4px 10px;cursor:pointer;font-size:12px;">Clear</button>
   <button id="wb-close" style="background:#2a2a2d;color:#e5e5e7;border:1px solid #38383d;border-radius:4px;padding:4px 10px;cursor:pointer;font-size:12px;">Close</button>`;
  document.body.appendChild(bar);
  bar.querySelectorAll('[data-wb-color]').forEach(btn => {
    btn.onclick = () => {
      _wbColor = btn.dataset.wbColor;
      bar.querySelectorAll('[data-wb-color]').forEach(b => {
        b.style.border = '2px solid ' + (b.dataset.wbColor === _wbColor ? '#fbbf24' : '#38383d');
      });
    };
  });
  bar.querySelector('#wb-width').oninput = (e) => { _wbStrokeWidth = parseInt(e.target.value, 10); };
  bar.querySelector('#wb-clear').onclick = () => {
    _clearWhiteboardCanvas();
    _sendWS({ type: 'whiteboard-clear' });
  };
  bar.querySelector('#wb-close').onclick = () => toggleRoomWhiteboard();
}

function _unmountWhiteboardToolbar() {
  document.getElementById('wb-toolbar')?.remove();
}

window.spawnRoomWhiteboard = function(active, opts) {
  if (!builderScene || !builderCamera) return;
  if (active) {
    if (!_wbMesh) {
      const { canvas, ctx } = _createWhiteboardCanvas();
      _wbCanvas = canvas;
      _wbCtx = ctx;
      _wbTexture = new THREE.CanvasTexture(canvas);
      _wbTexture.colorSpace = THREE.SRGBColorSpace;
      _wbTexture.minFilter = THREE.LinearFilter;
      _wbTexture.magFilter = THREE.LinearFilter;
      const geo = new THREE.PlaneGeometry(WB_PLANE_W, WB_PLANE_H);
      const mat = new THREE.MeshBasicMaterial({ map: _wbTexture, side: THREE.DoubleSide });
      _wbMesh = new THREE.Mesh(geo, mat);
      _wbMesh.name = 'Whiteboard';
      _wbMesh.userData.isRoomSceneObject = true;
      _wbMesh.userData.isWhiteboard = true;
      _wbMesh.userData.uuidTag = WB_UUID;
      // Position in front of local player ~3m, eye-level
      if (opts && opts.position) {
        _wbMesh.position.set(opts.position.x, opts.position.y, opts.position.z);
        if (opts.quaternion) _wbMesh.quaternion.set(opts.quaternion.x, opts.quaternion.y, opts.quaternion.z, opts.quaternion.w);
      } else {
        const player = _localPlayer;
        if (player && builderCamera) {
          const fwd = new THREE.Vector3();
          builderCamera.getWorldDirection(fwd);
          fwd.y = 0; fwd.normalize();
          _wbMesh.position.copy(player.position).addScaledVector(fwd, 3).setY(1.6);
          _wbMesh.lookAt(player.position.x, 1.6, player.position.z);
        } else {
          _wbMesh.position.set(0, 1.6, -3);
        }
      }
      builderScene.add(_wbMesh);
      if (!opts || !opts.remote) {
        _sendWS({
          type: 'whiteboard-spawn',
          position: { x: _wbMesh.position.x, y: _wbMesh.position.y, z: _wbMesh.position.z },
          quaternion: { x: _wbMesh.quaternion.x, y: _wbMesh.quaternion.y, z: _wbMesh.quaternion.z, w: _wbMesh.quaternion.w }
        });
      }
    }
    _attachWhiteboardPointerHandlers();
    _mountWhiteboardToolbar();
    showNotification('Whiteboard', 'Click + drag plane to draw · others see your strokes live');
  } else {
    _detachWhiteboardPointerHandlers();
    _unmountWhiteboardToolbar();
    if (_wbMesh) {
      builderScene.remove(_wbMesh);
      _wbMesh.geometry.dispose();
      _wbMesh.material.dispose();
      if (_wbTexture) _wbTexture.dispose();
      _wbMesh = null;
      _wbCanvas = null;
      _wbCtx = null;
      _wbTexture = null;
    }
    if (!opts || !opts.remote) _sendWS({ type: 'whiteboard-remove' });
  }
};

function toggleRoomWhiteboard() {
  if (!currentRoomSlug) { alert('Join a room first'); return; }
  roomWhiteboardActive = !roomWhiteboardActive;
  document.getElementById('btn-voice-draw')?.classList.toggle('active', roomWhiteboardActive);
  window.spawnRoomWhiteboard(roomWhiteboardActive);
}

function _onRemoteWhiteboardSpawn(data) {
  if (_wbMesh) return; // already have one — keep local (first spawner wins)
  roomWhiteboardActive = true;
  document.getElementById('btn-voice-draw')?.classList.add('active');
  window.spawnRoomWhiteboard(true, { remote: true, position: data.position, quaternion: data.quaternion });
}
function _onRemoteWhiteboardStroke(data) {
  _paintWhiteboardStroke(data.x0, data.y0, data.x1, data.y1, data.color, data.width);
}
function _onRemoteWhiteboardClear() {
  _clearWhiteboardCanvas();
}
function _onRemoteWhiteboardRemove() {
  if (!_wbMesh) return;
  roomWhiteboardActive = false;
  document.getElementById('btn-voice-draw')?.classList.remove('active');
  window.spawnRoomWhiteboard(false, { remote: true });
}

// ==========================================================================
// SCREEN SHARE — local video plane + WebRTC track add to existing voice peers
// ==========================================================================
let _screenStream = null;
let _screenMesh = null;
let _screenVideoEl = null;
let _screenSenders = {};        // uid -> RTCRtpSender for cleanup
let _remoteScreenMeshes = {};   // uid -> { mesh, video }

window.spawnScreenShareVideo = function(stream) {
  if (!builderScene || !builderCamera) return;
  if (_screenMesh) _removeLocalScreenShare();

  _screenStream = stream;
  const video = document.createElement('video');
  video.srcObject = stream;
  video.autoplay = true;
  video.muted = true;
  video.playsInline = true;
  video.style.display = 'none';
  document.body.appendChild(video);
  video.play().catch(e => console.warn('Screen video play prevented:', e));
  _screenVideoEl = video;

  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const geo = new THREE.PlaneGeometry(4.8, 2.7);
  const mat = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Screen Share (local)';
  mesh.userData.isRoomSceneObject = true;
  mesh.userData.isScreenShare = true;

  const player = _localPlayer;
  if (player && builderCamera) {
    const fwd = new THREE.Vector3();
    builderCamera.getWorldDirection(fwd);
    fwd.y = 0; fwd.normalize();
    mesh.position.copy(player.position).addScaledVector(fwd, 4).setY(2);
    mesh.lookAt(player.position.x, 2, player.position.z);
  } else {
    mesh.position.set(0, 2, -4);
  }
  builderScene.add(mesh);
  _screenMesh = mesh;

  // Push video track to every connected voice peer + renegotiate
  const videoTrack = stream.getVideoTracks()[0];
  if (videoTrack) {
    Object.entries(voicePeers).forEach(([uid, pc]) => {
      try {
        const sender = pc.addTrack(videoTrack, stream);
        _screenSenders[uid] = sender;
        _renegotiateWithPeer(uid).catch(e => console.warn('renegotiate failed', uid, e));
      } catch (e) {
        console.warn('addTrack screen share failed for', uid, e);
      }
    });
  }
};

function _removeLocalScreenShare() {
  if (_screenMesh) {
    builderScene.remove(_screenMesh);
    _screenMesh.geometry.dispose();
    if (_screenMesh.material.map) _screenMesh.material.map.dispose();
    _screenMesh.material.dispose();
    _screenMesh = null;
  }
  if (_screenVideoEl) {
    try { _screenVideoEl.pause(); _screenVideoEl.srcObject = null; _screenVideoEl.remove(); } catch {}
    _screenVideoEl = null;
  }
  if (_screenStream) {
    _screenStream.getTracks().forEach(t => { try { t.stop(); } catch {} });
    _screenStream = null;
  }
  Object.entries(_screenSenders).forEach(([uid, sender]) => {
    const pc = voicePeers[uid];
    if (pc) {
      try { pc.removeTrack(sender); _renegotiateWithPeer(uid).catch(() => {}); } catch {}
    }
  });
  _screenSenders = {};
  document.getElementById('btn-voice-screen')?.classList.remove('active');
}

async function _renegotiateWithPeer(uid) {
  const pc = voicePeers[uid];
  if (!pc) return;
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    _sendWS({ type: 'voice-offer', to: uid, sdp: pc.localDescription });
  } catch (e) { console.warn('renegotiate offer failed', e); }
}

function _spawnRemoteScreenShare(uid, stream) {
  if (_remoteScreenMeshes[uid]) _removeRemoteScreenShare(uid);
  const video = document.createElement('video');
  video.srcObject = stream;
  video.autoplay = true;
  video.muted = true;
  video.playsInline = true;
  video.style.display = 'none';
  document.body.appendChild(video);
  video.play().catch(e => console.warn('Remote screen play prevented:', e));

  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const geo = new THREE.PlaneGeometry(4.8, 2.7);
  const mat = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Screen Share (' + uid.slice(0, 6) + ')';
  mesh.userData.isRoomSceneObject = true;
  mesh.userData.isScreenShare = true;
  mesh.userData.screenShareFromUid = uid;

  // Position near the peer's avatar if known, else fallback
  const peerObj = (typeof roomPlayers === 'object' && roomPlayers && Object.values(roomPlayers).flat().find) ? null : null;
  const peerEntry = window._roomPeerObjects && window._roomPeerObjects[uid];
  if (peerEntry && peerEntry.position) {
    mesh.position.set(peerEntry.position.x, 2, peerEntry.position.z);
    mesh.lookAt(0, 2, 0);
  } else {
    mesh.position.set(0, 2, -4);
  }
  builderScene.add(mesh);
  _remoteScreenMeshes[uid] = { mesh, video };
  showNotification('Screen Share', 'A peer started screen sharing');
}

function _removeRemoteScreenShare(uid) {
  const ent = _remoteScreenMeshes[uid];
  if (!ent) return;
  try {
    builderScene.remove(ent.mesh);
    ent.mesh.geometry.dispose();
    if (ent.mesh.material.map) ent.mesh.material.map.dispose();
    ent.mesh.material.dispose();
    ent.video.pause(); ent.video.srcObject = null; ent.video.remove();
  } catch {}
  delete _remoteScreenMeshes[uid];
}

async function shareRoomScreen() {
  if (_screenStream) {
    _removeLocalScreenShare();
    return;
  }
  if (!currentRoomSlug) { alert('Join a room first'); return; }
  if (!voiceEnabled) {
    const ok = confirm('Screen share rides over the voice connection. Join voice chat first?');
    if (ok) await joinVoiceChat();
    else return;
  }
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    document.getElementById('btn-voice-screen')?.classList.add('active');
    window.spawnScreenShareVideo(stream);
    stream.getVideoTracks()[0].onended = () => _removeLocalScreenShare();
  } catch (err) {
    console.error('Screen share failed:', err);
    document.getElementById('btn-voice-screen')?.classList.remove('active');
  }
}

// ==========================================================================
// BUILDER SUB-TABS — switch between three.js Editor / SculptGL / future tools
// ==========================================================================
function switchBuilderSubtab(name) {
  document.querySelectorAll('#builder-subtabs .builder-subtab').forEach(btn => {
    const active = btn.dataset.subtab === name;
    btn.classList.toggle('active', active);
    if (active) {
      btn.style.background = 'rgba(251,191,36,0.2)';
      btn.style.color = '#fbbf24';
      const badge = btn.querySelector('span:last-child');
      if (badge) badge.style.background = 'rgba(251,191,36,0.3)';
    } else {
      btn.style.background = 'transparent';
      btn.style.color = 'var(--text-muted)';
      const badge = btn.querySelector('span:last-child');
      if (badge) badge.style.background = 'rgba(255,255,255,0.06)';
    }
  });
  // Hide all iframes, show active. Lazy-load src on first activation.
  document.querySelectorAll('[data-subtab-iframe]').forEach(iframe => {
    const active = iframe.dataset.subtabIframe === name;
    iframe.style.display = active ? 'block' : 'none';
    if (active && iframe.dataset.lazySrc && iframe.src === 'about:blank') {
      iframe.src = iframe.dataset.lazySrc;
    }
  });
  // Native Workbench container show/hide
  const workbench = document.getElementById('builder-workbench-native');
  if (workbench) {
    workbench.style.display = name === 'workbench' ? 'flex' : 'none';
    if (name === 'workbench') mountWorkbenchNativeTab();
    else unmountWorkbenchNativeTab();
  }
  // Bridge (Local GPU + Blender) container show/hide
  const bridge = document.getElementById('builder-bridge-native');
  if (bridge) {
    bridge.style.display = name === 'bridge' ? 'flex' : 'none';
    if (name === 'bridge') mountBridgeTab();
  }
  // Update "Full screen" link target
  const link = document.getElementById('builder-fullscreen-link');
  if (link) {
    const targets = { editor: '/editor/', sculpt: '/sculpt/', workbench: null };
    link.href = targets[name] || '/editor/';
  }
}

function hardReloadBuilderSubtab() {
  const activeBtn = document.querySelector('#builder-subtabs .builder-subtab.active');
  const name = activeBtn?.dataset.subtab || 'editor';
  const iframe = document.querySelector(`[data-subtab-iframe="${name}"]`);
  if (!iframe) return;
  const baseUrl = { editor: '/editor/', sculpt: '/sculpt/' }[name] || '/editor/';
  iframe.src = baseUrl + '?v=' + Date.now();
}

// ==========================================================================
// WEBXR — Oculus / Quest / Vive / Index / WMR headset detection + VR mode
// ==========================================================================
// Probes navigator.xr at page-load to show a status badge, and mounts a
// floating "Enter VR" button when a session-supported headset is connected
// (immersive-vr). When the user enters VR, the room scene switches to
// renderer.setAnimationLoop so frame timing syncs with the headset.

let _vrButtonMounted = false;
let _xrSession = null;

async function detectAndMountVRButton() {
  const hud = document.getElementById('room-hud-overlay');
  if (!hud) return;

  // Status badge — always show probed result so user knows if headset detected
  let statusBadge = document.getElementById('xr-status-badge');
  if (!statusBadge) {
    statusBadge = document.createElement('div');
    statusBadge.id = 'xr-status-badge';
    statusBadge.style.cssText = 'pointer-events: auto; position: absolute; top: 56px; right: 16px; padding: 6px 10px; background: rgba(5,7,15,0.85); backdrop-filter: blur(8px); border: 1px solid var(--border-color); border-radius: 8px; font-size: 0.65rem; z-index: 6; display: flex; align-items: center; gap: 6px; font-family: var(--font-mono), monospace;';
    hud.appendChild(statusBadge);
  }

  // Check WebXR availability
  if (!navigator.xr) {
    statusBadge.innerHTML = '<span style="color:#64748b;">⊗ WebXR not supported in this browser</span>';
    return;
  }

  let vrSupported = false, arSupported = false;
  try { vrSupported = await navigator.xr.isSessionSupported('immersive-vr'); } catch {}
  try { arSupported = await navigator.xr.isSessionSupported('immersive-ar'); } catch {}

  if (!vrSupported && !arSupported) {
    statusBadge.innerHTML = '<span style="color:#94a3b8;">🎧 WebXR enabled · no headset connected</span>';
    return;
  }

  // Detect specific device (Quest/Vive/Index/etc) via UA hints + display name
  const modes = [];
  if (vrSupported) modes.push('VR');
  if (arSupported) modes.push('AR');
  const ua = navigator.userAgent;
  let device = '';
  if (/Quest 3/i.test(ua))      device = 'Quest 3';
  else if (/Quest 2/i.test(ua)) device = 'Quest 2';
  else if (/Quest/i.test(ua))   device = 'Quest';
  else if (/OculusBrowser/i.test(ua)) device = 'Oculus';
  else if (/Vive/i.test(ua))    device = 'Vive';
  else if (/Index/i.test(ua))   device = 'Valve Index';
  else if (/Pico/i.test(ua))    device = 'Pico';
  else if (/WMR|WindowsMR/i.test(ua)) device = 'WMR';
  else device = 'XR Headset';

  statusBadge.innerHTML = `<span style="color:#10b981;">●</span> <strong>${device}</strong> ready · ${modes.join(' + ')}`;

  // Mount Enter VR / Enter AR buttons (using three.js VRButton if loaded)
  if (_vrButtonMounted) return;
  _vrButtonMounted = true;

  const xrToolbar = document.createElement('div');
  xrToolbar.id = 'xr-toolbar';
  xrToolbar.style.cssText = 'pointer-events: auto; position: absolute; top: 96px; right: 16px; display: flex; flex-direction: column; gap: 6px; z-index: 6;';
  hud.appendChild(xrToolbar);

  if (vrSupported) xrToolbar.appendChild(makeXRButton('vr', '🥽 Enter VR'));
  if (arSupported) xrToolbar.appendChild(makeXRButton('ar', '📱 Enter AR'));
}

function makeXRButton(mode, label) {
  const btn = document.createElement('button');
  btn.className = 'btn btn-primary btn-sm glow-btn';
  btn.style.cssText = 'display: flex; align-items: center; gap: 6px; font-size: 0.72rem; padding: 8px 14px; background: linear-gradient(135deg, #7c3aed 0%, #6366f1 100%); border: 1px solid #a78bfa; color: white; border-radius: 8px; cursor: pointer;';
  btn.textContent = label;
  btn.onclick = () => enterXR(mode);
  return btn;
}

// Saved state we restore on XR exit
let _xrPrevMovementActive = false;
let _xrPrevSceneFog = null;
let _xrPrevSceneBg  = null;

async function enterXR(mode) {
  if (!builderRenderer) return alert('3D scene not ready');
  if (_xrSession) return alert('Already in XR session');

  // ── 1) Release pointer lock — XR + pointer lock together crashes some browsers ──
  if (document.pointerLockElement) document.exitPointerLock();

  // ── 2) Pause our manual camera control (XR owns the camera) ──
  _xrPrevMovementActive = _roomMovementActive;
  _roomMovementActive = false;
  // Disable orbit too just in case
  if (builderControls) builderControls.enabled = false;

  // ── 3) Strip features that crash WebXR drivers ──
  // Additive-blended translucent lines (our trail) on some Quest/Vive drivers cause
  // GPU resets. Hide trails for the duration of the session.
  if (builderScene) {
    _xrPrevSceneFog = builderScene.fog;
    _xrPrevSceneBg  = builderScene.background;
    builderScene.traverse(o => {
      if (o.userData?._trailLine) o.userData._trailLine.visible = false;
      if (o.isLine && o.material?.transparent && o.material?.blending === THREE.AdditiveBlending) {
        o.visible = false;
      }
    });
  }

  const sessionType = mode === 'ar' ? 'immersive-ar' : 'immersive-vr';
  // Only require what's absolutely needed; everything else is optional so the
  // session doesn't reject on headsets that don't support extras.
  // NOTE: do NOT request 'layers' — Three.js r128 uses the legacy XRWebGLLayer
  // baseLayer API. Requesting 'layers' forces the modern Layers API and the
  // renderer's UpdateRenderState call then fails with
  // "Can't use baseLayer with layers feature requested".
  const requiredFeatures = ['local-floor'];
  const optionalFeatures = ['bounded-floor', 'hand-tracking'];
  if (mode === 'ar') optionalFeatures.push('hit-test');

  try {
    const session = await navigator.xr.requestSession(sessionType, { requiredFeatures, optionalFeatures });
    _xrSession = session;
    await builderRenderer.xr.setSession(session);

    // ── 4) Switch loop to XR-driven setAnimationLoop (RAF would not fire while presenting) ──
    if (builderAnimationId) { cancelAnimationFrame(builderAnimationId); builderAnimationId = null; }
    ROOM_DEVICE.mode = 'vr';
    _xrLastFrameT = 0;
    builderRenderer.setAnimationLoop(() => {
      try { _xrLocomotionTick(); } catch (e) { console.warn('XR locomotion error:', e); }
      try { _xrHeldBroadcastTick(); } catch (e) {}
      try { _xrPoseBroadcastTick(); } catch (e) {}
      try { animateBuilder(); } catch (e) { console.error('XR loop error:', e); }
    });

    setupXRControllers();

    session.addEventListener('end', _onXRSessionEnd);
    // Some headset drivers also send 'visibilitychange' to 'hidden' on plug-out → end too
    session.addEventListener('visibilitychange', () => {
      if (session.visibilityState === 'hidden') console.log('XR session hidden (headset removed/idle)');
    });

    const badge = document.getElementById('xr-status-badge');
    if (badge) badge.innerHTML = '<span style="color:#a78bfa;">●</span> <strong>In ' + mode.toUpperCase() + ' session</strong> · Headset active · click "Exit" or remove headset to leave';
  } catch (err) {
    console.error('XR session failed:', err);
    // Roll back state changes
    _roomMovementActive = _xrPrevMovementActive;
    if (builderScene) {
      builderScene.traverse(o => {
        if (o.userData?._trailLine) o.userData._trailLine.visible = true;
        if (o.isLine && o.material?.transparent && o.material?.blending === THREE.AdditiveBlending) {
          o.visible = true;
        }
      });
    }
    alert('Failed to enter ' + mode.toUpperCase() + ': ' + (err.message || err.name || 'unknown'));
    _xrSession = null;
  }
}

function _onXRSessionEnd() {
  _xrSession = null;
  if (builderRenderer) builderRenderer.setAnimationLoop(null);
  ROOM_DEVICE.mode = ROOM_DEVICE.isMobile ? 'mobile' : 'desktop';
  // Restore normal RAF loop
  if (typeof animateBuilder === 'function') animateBuilder();
  teardownXRControllers();
  // Restore movement + visible trails
  _roomMovementActive = _xrPrevMovementActive;
  if (builderScene) {
    builderScene.traverse(o => {
      if (o.userData?._trailLine) o.userData._trailLine.visible = true;
      if (o.isLine && o.material?.transparent && o.material?.blending === THREE.AdditiveBlending) {
        o.visible = true;
      }
    });
  }
  const badge = document.getElementById('xr-status-badge');
  if (badge) badge.innerHTML = '<span style="color:#10b981;">●</span> <strong>XR ready</strong> · click Enter VR to re-enter';
}

// Setup VR controllers — visualize, raycast, allow interaction
let _xrControllers = [];

function setupXRControllers() {
  if (!builderScene || !builderRenderer) return;
  teardownXRControllers();
  for (let i = 0; i < 2; i++) {
    const controller = builderRenderer.xr.getController(i);
    controller.addEventListener('selectstart', onXRSelectStart);
    controller.addEventListener('selectend',   onXRSelectEnd);
    controller.addEventListener('squeezestart', onXRSqueezeStart);
    builderScene.add(controller);

    // Simple ray visualizer
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -10)
    ]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xa78bfa, linewidth: 2 }));
    line.scale.z = 5;
    controller.add(line);
    _xrControllers.push(controller);
  }
}

function teardownXRControllers() {
  _xrControllers.forEach(c => {
    c.removeEventListener('selectstart', onXRSelectStart);
    c.removeEventListener('selectend', onXRSelectEnd);
    c.removeEventListener('squeezestart', onXRSqueezeStart);
    if (builderScene) builderScene.remove(c);
  });
  _xrControllers = [];
}

// ── XR Controller actions: teleport on point-and-trigger to ground; pick up object on trigger over mesh ──
const _xrRaycaster = new THREE.Raycaster();
const _xrTmpMatrix = new THREE.Matrix4();
const _xrHeldObjects = new WeakMap(); // controller → original parent reference

// Stream world transform of XR-held objects to peers (~12/sec) so others see
// the object follow the hand live instead of teleporting on release.
let _xrHeldBroadcastT = 0;
function _xrHeldBroadcastTick() {
  if (!_xrControllers.length) return;
  if (!currentRoomSlug || !socket || socket.readyState !== WebSocket.OPEN) return;
  const now = performance.now();
  if (now - _xrHeldBroadcastT < 80) return;
  let sent = false;
  for (const c of _xrControllers) {
    const held = _xrHeldObjects.get(c);
    if (!held || !held.object || !held.object.uuid) continue;
    const obj = held.object;
    const wp = new THREE.Vector3(), wq = new THREE.Quaternion(), ws = new THREE.Vector3();
    obj.matrixWorld.decompose(wp, wq, ws);
    const we = new THREE.Euler().setFromQuaternion(wq);
    socket.send(JSON.stringify({
      type: 'room-object-sync',
      action: 'move',
      seq: Date.now(),
      objectData: {
        uuid: obj.uuid,
        position: { x: wp.x, y: wp.y, z: wp.z },
        rotation: { x: we.x, y: we.y, z: we.z },
        scale:    { x: ws.x, y: ws.y, z: ws.z },
      },
    }));
    sent = true;
  }
  if (sent) _xrHeldBroadcastT = now;
}

function _xrControllerRayIntersect(controller, candidates) {
  _xrTmpMatrix.identity().extractRotation(controller.matrixWorld);
  _xrRaycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
  _xrRaycaster.ray.direction.set(0, 0, -1).applyMatrix4(_xrTmpMatrix);
  return _xrRaycaster.intersectObjects(candidates, true);
}

function onXRSelectStart(event) {
  const controller = event.target;
  controller.userData.isSelecting = true;
  if (!builderScene) return;

  // VR spawn palette takes priority: trigger over a palette row spawns it.
  if (_vrPalette && _vrPalette.visible) {
    const phit = _xrControllerRayIntersect(controller, [_vrPalette]);
    if (phit.length && phit[0].uv) { _vrPaletteSelect(phit[0].uv); return; }
  }

  // Delete mode (armed via the palette's Delete toggle): trigger on an object
  // removes it (undoable + broadcast) instead of grabbing it.
  if (_vrDeleteArmed) {
    const dcand = [];
    builderScene.traverse(o => { if (o.isMesh && !o.userData.isRemoteAvatar && o.name !== 'ground' && !o.userData.isIKHelper) dcand.push(o); });
    const dh = _xrControllerRayIntersect(controller, dcand);
    if (dh.length) {
      const dn = dh[0];
      const dFloor = (dn.object.name?.toLowerCase().includes('ground') || dn.object.name?.toLowerCase().includes('floor') || Math.abs(dn.face?.normal?.y || 0) > 0.95);
      if (!dFloor) {
        let dt = dn.object;
        for (let n = dn.object; n; n = n.parent) { if (n.userData && n.userData.isRoomSceneObject) { dt = n; break; } }
        _vrDeleteArmed = false;
        if (typeof _cmdRemoveObject === 'function' && typeof _wtPushCommand === 'function') _wtPushCommand(_cmdRemoveObject(dt));
        else if (dt.parent) dt.parent.remove(dt);
        if (_vrPalette) _drawVRPalette();
      }
    }
    return;
  }

  // Build candidate list: room scene objects + spawned entities, NOT camera/lights/grid
  const candidates = [];
  builderScene.traverse(o => {
    if (o.isMesh && !o.userData.isRemoteAvatar && o.name !== 'ground' && !o.userData.isIKHelper) {
      candidates.push(o);
    }
  });

  const hits = _xrControllerRayIntersect(controller, candidates);
  if (!hits.length) return;
  const hit = hits[0];

  // Floor hits are ignored — locomotion is handled by pressure-sensitive trigger
  // thrust (see _xrLocomotionTick). Selectstart only picks up grabbable meshes.
  const isFloor = (hit.object.name?.toLowerCase().includes('ground') ||
                   hit.object.name?.toLowerCase().includes('floor') ||
                   Math.abs(hit.face?.normal?.y || 0) > 0.95);
  if (isFloor) return;

  // Climb from the hit child mesh to the flagged room-scene root so uploaded
  // GLBs (Groups) move as a whole, not piece by piece. Non-flagged meshes
  // keep old behavior: grab the mesh itself.
  let target = hit.object;
  for (let n = hit.object; n; n = n.parent) {
    if (n.userData && n.userData.isRoomSceneObject) { target = n; break; }
  }
  if (_xrControllers.includes(target.parent)) return;
  _xrHeldObjects.set(controller, { object: target, originalParent: target.parent, originalPos: target.position.clone(), originalRot: target.rotation.clone() });
  target.userData._xrHeld = true;
  target.matrix.copy(target.matrixWorld);
  target.matrix.premultiply(new THREE.Matrix4().copy(controller.matrixWorld).invert());
  target.matrix.decompose(target.position, target.quaternion, target.scale);
  controller.add(target);
}

function onXRSelectEnd(event) {
  const controller = event.target;
  controller.userData.isSelecting = false;

  const held = _xrHeldObjects.get(controller);
  if (held && held.object) {
    // Drop object — reparent back to original parent, preserve world transform
    held.object.matrix.copy(held.object.matrixWorld);
    held.object.matrix.premultiply(new THREE.Matrix4().copy(held.originalParent.matrixWorld).invert());
    held.object.matrix.decompose(held.object.position, held.object.quaternion, held.object.scale);
    held.originalParent.add(held.object);
    _xrHeldObjects.delete(controller);
    delete held.object.userData._xrHeld;

    // Broadcast move to room peers so others see the new position
    if (currentRoomSlug && socket && socket.readyState === WebSocket.OPEN && held.object.uuid) {
      socket.send(JSON.stringify({
        type: 'room-object-sync',
        action: 'move',
        objectData: {
          uuid: held.object.uuid,
          position: { x: held.object.position.x, y: held.object.position.y, z: held.object.position.z },
          rotation: { x: held.object.rotation.x, y: held.object.rotation.y, z: held.object.rotation.z },
        },
      }));
    }
  }
}

// Probe XR on page load so the badge shows even outside rooms (informational)
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    if (navigator.xr) {
      navigator.xr.isSessionSupported('immersive-vr').then(ok => {
        if (ok) console.log('[WorldTree] WebXR VR session supported — headset detected');
        else console.log('[WorldTree] WebXR available but no immersive-vr session supported (no headset?)');
      }).catch(() => {});
    } else {
      console.log('[WorldTree] navigator.xr unavailable — WebXR not supported in this browser');
    }
  }, 1000);
});

// ==========================================================================
// DEVICE AUTO-DETECT + INPUT MODE — desktop / mobile / VR
// Locomotion: VR uses gaze-directed pressure-sensitive trigger thrust;
// mobile uses gyroscope + on-screen thrust button; desktop uses WASD+mouse.
// ==========================================================================
const ROOM_DEVICE = {
  mode: 'desktop',         // 'desktop' | 'mobile' | 'vr' (vr set when XR session active)
  isMobile: false,
  isTouch: false,
  vrSupported: false,
  arSupported: false
};

async function detectDeviceMode() {
  const ua = navigator.userAgent || '';
  const isMobileUA = /Mobi|Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const touchPoints = navigator.maxTouchPoints || 0;
  ROOM_DEVICE.isTouch = touchPoints > 0;
  ROOM_DEVICE.isMobile = isMobileUA && touchPoints > 0;

  if (navigator.xr) {
    try { ROOM_DEVICE.vrSupported = await navigator.xr.isSessionSupported('immersive-vr'); } catch {}
    try { ROOM_DEVICE.arSupported = await navigator.xr.isSessionSupported('immersive-ar'); } catch {}
  }

  if (ROOM_DEVICE.isMobile && !ROOM_DEVICE.vrSupported) ROOM_DEVICE.mode = 'mobile';
  else ROOM_DEVICE.mode = 'desktop';   // VR is opted into via Enter VR button; mode flips to 'vr' on session

  console.log('[Device] mode=', ROOM_DEVICE.mode, 'touch=', ROOM_DEVICE.isTouch, 'mobile=', ROOM_DEVICE.isMobile, 'vrSupported=', ROOM_DEVICE.vrSupported);
  return ROOM_DEVICE;
}

function applyDeviceModeControls() {
  if (ROOM_DEVICE.mode === 'mobile') {
    mountMobileControls();
  } else {
    teardownMobileControls();
  }
  // Desktop WASD already wired in enableRoomPlayerMovement(); no change needed.
}

// ──────────────────────────────────────────────────────────────────────────
// MOBILE UI CHROME — hamburger sidebar + builder drawer toggles
// CSS-driven via body classes (.mobile-sidebar-open / .mobile-builder-{left,right}-open).
// Inject buttons + wire them on DOMContentLoaded so they're always present.
// ──────────────────────────────────────────────────────────────────────────
function _mountMobileChrome() {
  if (document.getElementById('mobile-hamburger')) return;

  const burger = document.createElement('button');
  burger.id = 'mobile-hamburger';
  burger.title = 'Open menu';
  burger.innerHTML = '<i data-lucide="menu"></i>';
  burger.onclick = (e) => {
    e.stopPropagation();
    document.body.classList.toggle('mobile-sidebar-open');
  };
  document.body.appendChild(burger);

  // Tap outside the sidebar closes it
  document.addEventListener('click', (e) => {
    if (!document.body.classList.contains('mobile-sidebar-open')) return;
    if (e.target.closest('.dashboard-sidebar') || e.target.closest('#mobile-hamburger')) return;
    document.body.classList.remove('mobile-sidebar-open');
  });

  // Clicking any nav item auto-closes the drawer
  document.querySelectorAll('.sidebar-nav .nav-item').forEach(btn => {
    btn.addEventListener('click', () => document.body.classList.remove('mobile-sidebar-open'));
  });

  // Builder sidebar/properties toggles — single button cycles: left → right → off
  const builderToggle = document.createElement('button');
  builderToggle.id = 'mobile-builder-toggle';
  builderToggle.textContent = '⚙ Panels';
  builderToggle.onclick = (e) => {
    e.stopPropagation();
    const left  = document.body.classList.contains('mobile-builder-left-open');
    const right = document.body.classList.contains('mobile-builder-right-open');
    document.body.classList.remove('mobile-builder-left-open', 'mobile-builder-right-open');
    if (!left && !right) document.body.classList.add('mobile-builder-left-open');
    else if (left)       document.body.classList.add('mobile-builder-right-open');
    // else: was right → now both off
  };
  document.body.appendChild(builderToggle);

  // Tap outside builder drawers closes them
  document.addEventListener('click', (e) => {
    const leftOpen  = document.body.classList.contains('mobile-builder-left-open');
    const rightOpen = document.body.classList.contains('mobile-builder-right-open');
    if (!leftOpen && !rightOpen) return;
    if (e.target.closest('.builder-sidebar') || e.target.closest('.builder-properties-area') || e.target.closest('#mobile-builder-toggle')) return;
    document.body.classList.remove('mobile-builder-left-open', 'mobile-builder-right-open');
  });

  if (typeof lucide !== 'undefined') lucide.createIcons();
}

document.addEventListener('DOMContentLoaded', () => {
  setTimeout(_mountMobileChrome, 400);
});

// ──────────────────────────────────────────────────────────────────────────
// SUB-MENU TOGGLE — reserved input binding for future floating radial menu.
// VR: Y (left) or B (right) controller buttons. Mobile: 2-finger tap on canvas.
// Desktop: Tab key. Stub fires a notification + console hook for now.
// ──────────────────────────────────────────────────────────────────────────
function onSubMenuToggle(source) {
  console.log('[SubMenu] toggle requested from', source || 'unknown');
  showNotification?.('Sub-menu', 'Input reserved (' + (source || 'input') + ') — radial menu pending');
}
window.addEventListener('keydown', (e) => {
  if (e.key === 'Tab' && currentRoomSlug && !_xrSession) {
    e.preventDefault();
    onSubMenuToggle('keyboard-tab');
  }
});

// ──────────────────────────────────────────────────────────────────────────
// VR LOCOMOTION — gaze-directed, pressure-sensitive trigger thrust
// On each XR frame: read the thumbstick Y axis across both controllers and
// move along the XR camera forward. Push stick forward = move forward, back =
// reverse. Trigger and grip are LEFT FREE for grab / spawn-palette so objects
// in the room no longer hijack locomotion.
// Velocity = thrust * MAX_SPEED applied along XR camera forward.
// ──────────────────────────────────────────────────────────────────────────
const VR_MAX_SPEED = 4.0;          // m/s at full stick
const VR_DEADZONE = 0.15;          // thumbstick drift is larger than a trigger's
const VR_SUBMENU_BTN_IDX = 5;      // Quest Y (left) / B (right)
let _xrLastFrameT = 0;
const _xrThrustState = new WeakMap(); // inputSource → { submenuLatched }

function _xrLocomotionTick() {
  if (!_xrSession || !builderRenderer) return;
  const now = performance.now();
  const dt = _xrLastFrameT ? Math.min(0.05, (now - _xrLastFrameT) / 1000) : 0.016;
  _xrLastFrameT = now;

  let thrust = 0;
  const sources = _xrSession.inputSources || [];
  for (const src of sources) {
    if (!src.gamepad) continue;
    // Thumbstick Y. Quest reports stick on axes[2]/[3]; touchpad rigs use
    // axes[0]/[1] — prefer whichever pair is actually deflected. Stick up = -Y.
    const ax = src.gamepad.axes || [];
    let sy = 0;
    if (ax.length >= 4 && (Math.abs(ax[2]) > 0.001 || Math.abs(ax[3]) > 0.001)) sy = ax[3];
    else if (ax.length >= 2) sy = ax[1];
    thrust += -sy;

    const submenuBtn = src.gamepad.buttons[VR_SUBMENU_BTN_IDX];
    let st = _xrThrustState.get(src);
    if (!st) { st = { submenuLatched: false }; _xrThrustState.set(src, st); }
    if (submenuBtn && submenuBtn.pressed) {
      if (!st.submenuLatched) { st.submenuLatched = true; onSubMenuToggle(src.handedness + '-Y/B'); }
    } else {
      st.submenuLatched = false;
    }
  }
  thrust = Math.max(-1, Math.min(1, thrust));
  if (Math.abs(thrust) < VR_DEADZONE) return;

  // Direction = XR camera gaze (head forward)
  const xrCam = (builderRenderer.xr && builderRenderer.xr.getCamera) ? builderRenderer.xr.getCamera(builderCamera) : builderCamera;
  const fwd = new THREE.Vector3();
  xrCam.getWorldDirection(fwd);
  fwd.multiplyScalar(thrust * VR_MAX_SPEED * dt);

  // Offset XR reference space by -fwd → user appears to translate +fwd
  const baseRef = builderRenderer.xr.getReferenceSpace();
  if (baseRef && typeof XRRigidTransform === 'function') {
    const t = new XRRigidTransform({ x: -fwd.x, y: -fwd.y, z: -fwd.z });
    try { builderRenderer.xr.setReferenceSpace(baseRef.getOffsetReferenceSpace(t)); } catch {}
  }
}

// ──────────────────────────────────────────────────────────────────────────
// MOBILE LOCOMOTION — gyroscope look + on-screen thrust buttons + 2-finger
// tap for sub-menu. Same gaze-equals-direction logic as VR.
// ──────────────────────────────────────────────────────────────────────────
let _mobileThrust = 0;             // -1 reverse, 0 idle, +1 forward
let _mobileOrientHandler = null;
let _mobileTouchSubMenu = null;
let _mobileOrientPermissionAsked = false;

async function _requestMobileOrientationPermission() {
  if (_mobileOrientPermissionAsked) return true;
  _mobileOrientPermissionAsked = true;
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try {
      const result = await DeviceOrientationEvent.requestPermission();
      return result === 'granted';
    } catch {
      return false;
    }
  }
  return true;
}

function _attachMobileGyro() {
  if (_mobileOrientHandler) return;
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const q0 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));    // -PI/2 around X
  const q1 = new THREE.Quaternion();
  _mobileOrientHandler = (ev) => {
    if (!builderCamera || !_roomMovementActive || _xrSession) return;
    const alpha = ev.alpha ? THREE.MathUtils.degToRad(ev.alpha) : 0;
    const beta  = ev.beta  ? THREE.MathUtils.degToRad(ev.beta)  : 0;
    const gamma = ev.gamma ? THREE.MathUtils.degToRad(ev.gamma) : 0;
    const orient = window.orientation ? THREE.MathUtils.degToRad(window.orientation) : 0;
    euler.set(beta, alpha, -gamma, 'YXZ');
    builderCamera.quaternion.setFromEuler(euler);
    builderCamera.quaternion.multiply(q0);
    q1.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -orient);
    builderCamera.quaternion.multiply(q1);
  };
  window.addEventListener('deviceorientation', _mobileOrientHandler, true);
}

function _detachMobileGyro() {
  if (!_mobileOrientHandler) return;
  window.removeEventListener('deviceorientation', _mobileOrientHandler, true);
  _mobileOrientHandler = null;
}

function _attachMobileTwoFingerSubMenu() {
  if (_mobileTouchSubMenu) return;
  _mobileTouchSubMenu = (ev) => {
    if (ev.touches && ev.touches.length === 2) {
      ev.preventDefault();
      onSubMenuToggle('mobile-2finger');
    }
  };
  document.addEventListener('touchstart', _mobileTouchSubMenu, { passive: false });
}

function _detachMobileTwoFingerSubMenu() {
  if (!_mobileTouchSubMenu) return;
  document.removeEventListener('touchstart', _mobileTouchSubMenu);
  _mobileTouchSubMenu = null;
}

function mountMobileControls() {
  if (document.getElementById('mobile-controls')) return;
  const wrap = document.createElement('div');
  wrap.id = 'mobile-controls';
  wrap.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:50;display:flex;flex-direction:column;gap:10px;pointer-events:auto;user-select:none;-webkit-user-select:none;touch-action:none;';
  wrap.innerHTML =
    '<button id="mc-thrust-fwd" style="width:72px;height:72px;border-radius:50%;background:rgba(107,154,126,0.85);color:#fff;border:2px solid #6b9a7e;font-size:1.2rem;font-weight:600;touch-action:none;">▲</button>' +
    '<button id="mc-thrust-rev" style="width:72px;height:72px;border-radius:50%;background:rgba(176,104,104,0.85);color:#fff;border:2px solid #b06868;font-size:1.2rem;font-weight:600;touch-action:none;">▼</button>' +
    '<button id="mc-gyro-enable" style="width:72px;height:32px;border-radius:16px;background:rgba(30,30,33,0.85);color:#e5e5e7;border:1px solid #38383d;font-size:0.7rem;">Gyro</button>';
  document.body.appendChild(wrap);

  const fwd = wrap.querySelector('#mc-thrust-fwd');
  const rev = wrap.querySelector('#mc-thrust-rev');
  const gyroBtn = wrap.querySelector('#mc-gyro-enable');

  const setThrust = (v) => { _mobileThrust = v; };
  fwd.addEventListener('touchstart', (e) => { e.preventDefault(); setThrust(+1); fwd.style.background = 'rgba(107,154,126,1)'; }, { passive: false });
  fwd.addEventListener('touchend',   () => { setThrust(0); fwd.style.background = 'rgba(107,154,126,0.85)'; });
  fwd.addEventListener('mousedown',  () => setThrust(+1));
  fwd.addEventListener('mouseup',    () => setThrust(0));
  rev.addEventListener('touchstart', (e) => { e.preventDefault(); setThrust(-1); rev.style.background = 'rgba(176,104,104,1)'; }, { passive: false });
  rev.addEventListener('touchend',   () => { setThrust(0); rev.style.background = 'rgba(176,104,104,0.85)'; });
  rev.addEventListener('mousedown',  () => setThrust(-1));
  rev.addEventListener('mouseup',    () => setThrust(0));

  gyroBtn.addEventListener('click', async () => {
    const ok = await _requestMobileOrientationPermission();
    if (ok) {
      _attachMobileGyro();
      gyroBtn.textContent = 'Gyro ✓';
      gyroBtn.style.background = 'rgba(107,154,126,0.85)';
    } else {
      gyroBtn.textContent = 'Gyro ✕';
    }
  });

  _attachMobileTwoFingerSubMenu();
}

function teardownMobileControls() {
  document.getElementById('mobile-controls')?.remove();
  _mobileThrust = 0;
  _detachMobileGyro();
  _detachMobileTwoFingerSubMenu();
}

// Mobile thrust applies gaze-directed velocity into _localPlayer each frame.
// Hooks into updateRoomPlayer's animation tick via wrapper below.
function _mobileLocomotionTick(dt) {
  if (!_localPlayer || !builderCamera || _xrSession) return;
  if (Math.abs(_mobileThrust) < 0.02) return;
  const fwd = new THREE.Vector3();
  builderCamera.getWorldDirection(fwd);
  fwd.y = 0; fwd.normalize();
  _localPlayer.position.addScaledVector(fwd, _mobileThrust * VR_MAX_SPEED * dt);
}

// ==========================================================================
// SCENE → ROOM BRIDGE
// Extract the current three.js Editor scene (iframe.contentWindow.editor)
// and POST it to a room's scene.json. When players join that room, the room
// renderer loads the scene and reproduces it in builderScene.
// ==========================================================================
async function openSaveSceneToRoom() {
  const iframe = document.getElementById('builder-editor-iframe');
  if (!iframe) return alert('Editor iframe not found.');

  // Same-origin: we can reach into the iframe's window. The editor exposes
  // window.editor (set in editor/index.html: "window.editor = editor").
  let editorWin = iframe.contentWindow;
  if (!editorWin || !editorWin.editor) {
    return alert('Pro Editor not loaded yet. Open the "Scene & Script" sub-tab first, then try again.');
  }

  // Fetch list of rooms to pick from
  let rooms = [];
  try {
    const res = await fetch('/api/rooms');
    const data = await res.json();
    rooms = data.rooms || [];
  } catch (e) {
    return alert('Failed to fetch room list: ' + e.message);
  }

  if (rooms.length === 0) {
    if (confirm('No rooms exist yet. Create one in the Rooms tab first?')) {
      const tab = document.querySelector('.nav-item[data-tab="rooms"]');
      if (tab) tab.click();
    }
    return;
  }

  // Build picker modal
  let modal = document.getElementById('scene-to-room-modal');
  if (modal) modal.remove();
  modal = document.createElement('div');
  modal.id = 'scene-to-room-modal';
  modal.style.cssText = 'position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,0.7); backdrop-filter: blur(8px); display: flex; justify-content: center; align-items: center;';
  modal.innerHTML = `
    <div class="glass-panel" style="width: 480px; max-width: 90vw; padding: 24px; border-radius: 12px;">
      <h3 style="margin: 0 0 6px; font-size: 1rem;">📤 Save Scene to Room</h3>
      <p style="font-size: 0.72rem; color: var(--text-muted); margin: 0 0 16px;">Pick a multiplayer room — your current Pro Editor scene will overwrite that room's scene. All players currently inside will see the new scene.</p>
      <div id="s2r-room-list" style="display: flex; flex-direction: column; gap: 6px; max-height: 320px; overflow-y: auto;">
        ${rooms.map(r => `
          <button onclick="confirmSaveSceneToRoom('${r.slug}', '${(r.name||'').replace(/'/g,"\\\\'")}')"
                  class="btn btn-secondary" style="text-align: left; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px;">
            <div>
              <div style="font-weight: 600; font-size: 0.85rem;">${r.name}</div>
              <div style="font-size: 0.65rem; color: var(--text-muted); font-family: var(--font-mono);">/room/${r.slug} · ${r.playerCount || 0}/${r.maxPlayers} players · env: ${r.environment}</div>
            </div>
            <i data-lucide="upload" style="width: 14px; height: 14px; color: #10b981;"></i>
          </button>
        `).join('')}
      </div>
      <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px;">
        <button onclick="document.getElementById('scene-to-room-modal').remove()" class="btn btn-secondary btn-sm">Cancel</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function confirmSaveSceneToRoom(slug, name) {
  const iframe = document.getElementById('builder-editor-iframe');
  const editorWin = iframe?.contentWindow;
  if (!editorWin?.editor?.scene) return alert('Editor scene not accessible. Open the Scene & Script sub-tab first.');

  // ── Pre-flight check: is the editor scene actually populated? ──
  // Three.js's editor.scene.children includes everything user-added. Default
  // empty editor has length 0. Saving an empty scene = the room appears blank
  // when joined, which is exactly the symptom the user hit.
  const childCount = editorWin.editor.scene.children?.length ?? 0;
  console.log(`[WorldTree] editor.scene.children.length = ${childCount}`, editorWin.editor.scene.children);
  if (childCount === 0) {
    return alert(
      'The Pro Editor scene is empty — nothing to save.\n\n' +
      'In the editor: Menu → Add → Mesh → Box (or any other geometry). ' +
      'Make sure you see the new object in the SCENE outliner on the right ' +
      'before clicking "Save → Room" again.'
    );
  }

  if (!confirm(`Save ${childCount} object${childCount > 1 ? 's' : ''} to room "${name}"?\n\nAll players currently in this room will see your scene live.`)) return;

  // Serialize editor scene — three.js Scene.toJSON() format. ObjectLoader can parse it back.
  let sceneJSON;
  try {
    sceneJSON = editorWin.editor.scene.toJSON();
  } catch (e) {
    return alert('Failed to serialize scene: ' + e.message);
  }

  // Diagnostic — make sure the JSON actually has children
  const jsonChildren = sceneJSON?.object?.children?.length ?? 0;
  console.log(`[WorldTree] serialized scene JSON has ${jsonChildren} top-level children`);
  if (jsonChildren === 0) {
    return alert('Scene has children but the serialized JSON came back empty. This is a bug — report to admin.');
  }

  const payload = { format: 'threejs-editor-scene', savedAt: new Date().toISOString(), scene: sceneJSON };

  try {
    const res = await fetch(`/api/rooms/${encodeURIComponent(slug)}/scene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data.success) {
      showNotification('Scene Saved', `${jsonChildren} object(s) pushed to "${name}". Join the room to see it.`);
      document.getElementById('scene-to-room-modal')?.remove();
      // If we're currently inside this room, apply locally too (server broadcast
      // also reaches us via 'room-scene-update', but applying immediately gives
      // instant visual feedback).
      if (currentRoomSlug === slug) applyRoomSceneData(payload);
    } else {
      alert('Save failed: ' + (data.error || 'unknown'));
    }
  } catch (e) {
    alert('Save failed: ' + e.message);
  }
}

// ==========================================================================
// LOAD ROOM SCENE — called from onRoomJoined and from room-scene-update WS
// ==========================================================================
async function loadAndApplyRoomScene(slug) {
  if (!builderScene) {
    console.warn('[WorldTree] builderScene not ready — skipping scene load');
    return;
  }
  try {
    const res = await fetch(`/api/rooms/${encodeURIComponent(slug)}/scene`);
    if (res.ok) {
      const data = await res.json();
      applyRoomSceneData(data);
    }
  } catch (e) {
    console.error('[WorldTree] Failed to load room scene:', e);
  }
  // AI-built objects live in a separate small file — always apply after the
  // main scene so they survive the isRoomSceneObject purge in applyRoomSceneData.
  await loadAndApplyAiScene(slug);
  await loadAndApplyLiveObjects(slug);
}

// Re-apply objects spawned/moved during previous collaborative sessions.
// Server stores them in live-objects.json (overlay separate from scene.json).
// uuid-dedup vs the live scene prevents double-spawns after a full editor save.
async function loadAndApplyLiveObjects(slug) {
  if (!builderScene) return;
  try {
    const res = await fetch('/api/rooms/' + encodeURIComponent(slug) + '/live-objects');
    if (!res.ok) return;
    const map = await res.json();
    if (!map || typeof map !== 'object') return;
    const loader = new THREE.ObjectLoader();
    let n = 0;
    Object.keys(map).forEach(uuid => {
      const rec = map[uuid];
      if (!rec) return;
      if (builderScene.getObjectByProperty('uuid', uuid)) return; // already in scene
      if (rec.assetUrl) { _loadUploadedAssetIntoScene(rec.assetUrl, uuid, rec); n++; return; }
      if (!rec.json) return;
      try {
        const obj = loader.parse(rec.json);
        obj.userData.isRoomSceneObject = true;
        if (rec.position) obj.position.set(rec.position.x, rec.position.y, rec.position.z);
        if (rec.rotation) obj.rotation.set(rec.rotation.x, rec.rotation.y, rec.rotation.z);
        if (rec.scale)    obj.scale.set(rec.scale.x, rec.scale.y, rec.scale.z);
        obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        builderScene.add(obj);
        n++;
      } catch (e) { console.warn('[live-objects] parse failed', e); }
    });
    if (typeof _refreshOutliner === 'function') _refreshOutliner();
    console.log('[live-objects] applied ' + n + ' persisted object(s)');
  } catch (e) { console.warn('[live-objects] load failed', e); }
}

// ==========================================================================
// ASSET LIBRARY — central GLB/OBJ/texture repo, bridges sculpt → editor →
// avatar config. Files stored in /game-workspace/assets/ on VPS.
// ==========================================================================
const ASSET_TYPE_ICONS = {
  glb:  '📦', gltf: '📦',
  obj:  '🧊', stl: '🧊', ply: '🧊', fbx: '🦴',
  png:  '🖼️', jpg: '🖼️', jpeg: '🖼️', webp: '🖼️', gif: '🖼️', svg: '🖼️',
  mp4:  '🎬', webm: '🎬', mov: '🎬',
  json: '📄', txt: '📄',
};
function _ext(name) { return (name.split('.').pop() || '').toLowerCase(); }
function _fmtSize(b) { if (b < 1024) return b + 'B'; if (b < 1048576) return (b/1024).toFixed(1) + 'KB'; return (b/1048576).toFixed(1) + 'MB'; }

async function openAssetLibrary() {
  let modal = document.getElementById('asset-library-modal');
  if (modal) modal.remove();
  modal = document.createElement('div');
  modal.id = 'asset-library-modal';
  modal.style.cssText = 'position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,0.75); backdrop-filter: blur(8px); display: flex; justify-content: center; align-items: center;';
  modal.innerHTML = `
    <div class="glass-panel" style="width: 720px; max-width: 92vw; max-height: 86vh; padding: 0; border-radius: 12px; display: flex; flex-direction: column;">
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; border-bottom: 1px solid var(--border-color);">
        <div>
          <h3 style="margin: 0; font-size: 1rem;">📚 Asset Library</h3>
          <p style="margin: 4px 0 0; font-size: 0.7rem; color: var(--text-muted);">GLB / OBJ / textures shared between editor, rooms, and avatars</p>
        </div>
        <div style="display: flex; gap: 6px; align-items: center;">
          <div style="display: flex; gap: 0; border: 1px solid var(--border-color); border-radius: 6px; overflow: hidden;">
            <button id="al-tab-asset"  onclick="loadAssetLibrary('asset')"  class="btn btn-sm" style="border-radius: 0; border: none; background: rgba(167,139,250,0.2); color: #a78bfa; font-size: 0.7rem; padding: 6px 12px;">Scene Assets</button>
            <button id="al-tab-avatar" onclick="loadAssetLibrary('avatar')" class="btn btn-sm" style="border-radius: 0; border: none; background: transparent; color: var(--text-muted); font-size: 0.7rem; padding: 6px 12px;">Avatar Models</button>
          </div>
          <label class="btn btn-primary btn-sm glow-btn" style="cursor: pointer; gap: 4px; display: flex; align-items: center;">
            <i data-lucide="upload"></i> <span>Upload</span>
            <input type="file" id="asset-upload-input" multiple style="display: none;" onchange="uploadAssetFiles(event.target.files)">
          </label>
          <button onclick="window._assetSpawnMode=false; document.getElementById('asset-library-modal').remove()" class="btn btn-secondary btn-sm" style="padding: 6px;"><i data-lucide="x" style="width:14px; height:14px;"></i></button>
        </div>
      </div>
      <div style="display: flex; gap: 8px; padding: 12px 20px 0; align-items: center;">
        <input id="asset-library-search" type="text" placeholder="Search by filename..." style="flex:1; padding: 8px 10px; background: #1a1a1d; border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 6px; font-size: 0.8rem;">
        <select id="asset-library-sort" style="padding: 8px 10px; background: #1a1a1d; border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 6px; font-size: 0.78rem;">
          <option value="name-asc">Name A→Z</option>
          <option value="name-desc">Name Z→A</option>
          <option value="size-desc">Size ↓</option>
          <option value="size-asc">Size ↑</option>
          <option value="date-desc">Newest</option>
          <option value="date-asc">Oldest</option>
        </select>
        <select id="asset-library-type" style="padding: 8px 10px; background: #1a1a1d; border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 6px; font-size: 0.78rem;">
          <option value="all">All types</option>
          <option value="model">3D models</option>
          <option value="image">Images</option>
          <option value="hdr">HDRI</option>
          <option value="audio">Audio</option>
          <option value="video">Video</option>
        </select>
      </div>
      <div id="asset-library-dropzone" style="margin: 10px 20px 0; padding: 10px; border: 2px dashed rgba(167,139,250,0.25); border-radius: 8px; text-align: center; font-size: 0.75rem; color: var(--text-muted);">
        Drop GLB/GLTF/OBJ/STL/PLY/FBX/HDR or texture files here · or click Upload
      </div>
      <div id="asset-library-grid" style="flex: 1; overflow-y: auto; padding: 14px 20px 20px; display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px;">
        <div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 30px;">Loading...</div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  if (typeof lucide !== 'undefined') lucide.createIcons();

  // Wire dropzone
  const dz = document.getElementById('asset-library-dropzone');
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.style.background = 'rgba(167,139,250,0.08)'; });
  dz.addEventListener('dragleave', () => { dz.style.background = ''; });
  dz.addEventListener('drop', (e) => {
    e.preventDefault(); dz.style.background = '';
    if (e.dataTransfer.files.length) uploadAssetFiles(e.dataTransfer.files);
  });

  loadAssetLibrary('asset');

  const searchInput = document.getElementById('asset-library-search');
  const sortSel = document.getElementById('asset-library-sort');
  const typeSel = document.getElementById('asset-library-type');
  const refresh = () => _renderAssetLibraryGrid();
  if (searchInput) searchInput.addEventListener('input', refresh);
  if (sortSel) sortSel.addEventListener('change', refresh);
  if (typeSel) typeSel.addEventListener('change', refresh);
}

window._assetLibraryCategory = 'asset';
window._assetLibraryFiles = [];
async function loadAssetLibrary(category) {
  window._assetLibraryCategory = category;
  const tabA = document.getElementById('al-tab-asset');
  const tabV = document.getElementById('al-tab-avatar');
  if (!tabA || !tabV) return; // modal closed mid-flight
  tabA.style.background  = category === 'asset'  ? 'rgba(167,139,250,0.2)' : 'transparent';
  tabA.style.color       = category === 'asset'  ? '#a78bfa' : 'var(--text-muted)';
  tabV.style.background = category === 'avatar' ? 'rgba(167,139,250,0.2)' : 'transparent';
  tabV.style.color      = category === 'avatar' ? '#a78bfa' : 'var(--text-muted)';

  const grid = document.getElementById('asset-library-grid');
  if (!grid) return;
  grid.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 30px;">Loading...</div>';
  try {
    const res = await fetch(`/api/assets?category=${category}`);
    const data = await res.json();
    window._assetLibraryFiles = data.files || [];
    _renderAssetLibraryGrid();
  } catch (e) {
    grid.innerHTML = `<div style="grid-column: 1 / -1; color: #f87171;">Load failed: ${e.message}</div>`;
  }
}

const _ASSET_TYPE_GROUPS = {
  model: ['glb', 'gltf', 'obj', 'stl', 'ply', 'fbx', '3ds', 'dae', 'usdz'],
  image: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'tiff'],
  hdr:   ['hdr', 'exr'],
  audio: ['mp3', 'wav', 'ogg', 'flac', 'aac'],
  video: ['mp4', 'webm', 'mov']
};

function _renderAssetLibraryGrid() {
  const grid = document.getElementById('asset-library-grid');
  if (!grid) return;
  const category = window._assetLibraryCategory || 'asset';
  const all = window._assetLibraryFiles || [];

  const q = (document.getElementById('asset-library-search')?.value || '').trim().toLowerCase();
  const sort = document.getElementById('asset-library-sort')?.value || 'name-asc';
  const typeFilter = document.getElementById('asset-library-type')?.value || 'all';

  let files = all.slice();
  if (q) files = files.filter(f => (f.filename || '').toLowerCase().includes(q));
  if (typeFilter !== 'all') {
    const exts = _ASSET_TYPE_GROUPS[typeFilter] || [];
    files = files.filter(f => exts.includes(_ext(f.filename)));
  }
  files.sort((a, b) => {
    switch (sort) {
      case 'name-desc': return (b.filename || '').localeCompare(a.filename || '');
      case 'size-asc':  return (a.size || 0) - (b.size || 0);
      case 'size-desc': return (b.size || 0) - (a.size || 0);
      case 'date-asc':  return new Date(a.modifiedAt || 0) - new Date(b.modifiedAt || 0);
      case 'date-desc': return new Date(b.modifiedAt || 0) - new Date(a.modifiedAt || 0);
      default:          return (a.filename || '').localeCompare(b.filename || '');
    }
  });

  if (!files.length) {
    grid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 40px;">
      <div style="font-size: 2rem; margin-bottom: 8px; opacity: 0.4;">${category === 'avatar' ? '🧍' : '📦'}</div>
      <p style="margin: 0; font-size: 0.85rem;">${all.length ? 'No matches' : 'No ' + (category === 'avatar' ? 'avatar models' : 'assets') + ' yet'}</p>
      <p style="margin: 4px 0 0; font-size: 0.7rem;">${all.length ? 'Adjust search / filters' : 'Upload a file to get started'}</p>
    </div>`;
    return;
  }
  grid.innerHTML = files.map(f => renderAssetCard(f, category)).join('');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function renderAssetCard(f, category) {
  const ext = _ext(f.filename);
  const icon = ASSET_TYPE_ICONS[ext] || '📄';
  const isModel = ['glb', 'gltf', 'obj', 'stl', 'ply', 'fbx'].includes(ext);
  const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext);
  const thumb = isImage
    ? `<img src="${f.url}" style="width:100%; height:80px; object-fit:contain; background:#000;" />`
    : `<div style="height:80px; display:flex; align-items:center; justify-content:center; font-size:2.4rem;">${icon}</div>`;
  return `
    <div class="glass-panel" style="padding: 0; border-radius: 8px; overflow: hidden; border: 1px solid var(--border-color);">
      ${thumb}
      <div style="padding: 8px 10px;">
        <div style="font-size: 0.7rem; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${f.filename}">${f.filename}</div>
        <div style="font-size: 0.6rem; color: var(--text-muted); margin-top: 2px; font-family: var(--font-mono);">${ext.toUpperCase()} · ${_fmtSize(f.size)}</div>
        <div style="display: flex; gap: 4px; margin-top: 6px;">
          ${isModel && category === 'asset' && window._assetSpawnMode && currentRoomSlug ? `<button onclick="spawnAssetIntoRoom('${f.url}', '${f.filename}')" class="btn btn-primary" style="font-size:0.6rem; padding:4px 6px; flex:1;" title="Spawn into the current room"><i data-lucide="plus" style="width:10px;height:10px;"></i> Spawn in Room</button>` : ''}
          ${isModel && category === 'asset' && !window._assetSpawnMode ? `<button onclick="importAssetToEditor('${f.url}', '${f.filename}')" class="btn btn-secondary" style="font-size:0.6rem; padding:4px 6px; flex:1;" title="Import into Pro Editor scene"><i data-lucide="arrow-down-to-line" style="width:10px;height:10px;"></i> Editor</button>` : ''}
          ${isModel && category === 'avatar' ? `<button onclick="setMyAvatarModel('${f.url}', '${f.filename}')" class="btn btn-secondary" style="font-size:0.6rem; padding:4px 6px; flex:1;" title="Use as my multiplayer avatar"><i data-lucide="user" style="width:10px;height:10px;"></i> Use</button>` : ''}
          <a href="${f.url}" download="${f.filename}" class="btn btn-secondary" style="font-size:0.6rem; padding:4px 6px;" title="Download"><i data-lucide="download" style="width:10px;height:10px;"></i></a>
          <button onclick="deleteAsset('${f.filename}')" class="btn btn-secondary" style="font-size:0.6rem; padding:4px 6px; border-color:rgba(239,68,68,0.3); color:#f87171;" title="Delete"><i data-lucide="trash-2" style="width:10px;height:10px;"></i></button>
        </div>
      </div>
    </div>`;
}

async function uploadAssetFiles(files) {
  const cat = window._assetLibraryCategory || 'asset';
  for (const file of files) {
    try {
      const buf = await file.arrayBuffer();
      // Convert ArrayBuffer → base64 (chunked to avoid stack overflow on big files)
      const bytes = new Uint8Array(buf);
      let bin = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
      }
      const b64 = btoa(bin);
      const res = await fetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: file.name, mime: file.type, dataBase64: b64, category: cat }),
      });
      const data = await res.json();
      if (data.success) showNotification('Uploaded', file.name);
      else showNotification('Upload Failed', data.error || file.name, true);
    } catch (e) {
      showNotification('Upload Failed', file.name + ': ' + e.message, true);
    }
  }
  loadAssetLibrary(cat);
}

async function deleteAsset(filename) {
  if (!confirm(`Delete "${filename}"?`)) return;
  const cat = window._assetLibraryCategory || 'asset';
  try {
    const res = await fetch(`/api/assets/${encodeURIComponent(filename)}?category=${cat}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) loadAssetLibrary(cat);
    else alert('Delete failed: ' + (data.error || 'unknown'));
  } catch (e) { alert('Delete failed: ' + e.message); }
}

// Import an asset from the library into the Pro Editor iframe scene.
// Uses Editor's command/loader pipeline so it integrates with undo/redo, outliner, etc.
async function spawnAssetIntoRoom(url, filename) {
  if ((!currentRoomSlug && !_workbenchActive) || !builderScene || !builderCamera) return alert('Open a room or the Workbench first');
  const ext = _ext(filename);
  if (!['glb', 'gltf'].includes(ext)) {
    return alert('Only GLB/GLTF can be spawned directly. Other formats: open in Pro Editor first.');
  }
  if (typeof THREE.GLTFLoader !== 'function') return alert('GLTFLoader not loaded');
  showNotification?.('Spawn', 'Loading ' + filename + '...');
  try {
    const loader = new THREE.GLTFLoader();
    const gltf = await new Promise((res, rej) => loader.load(url, res, undefined, rej));
    const root = gltf.scene || gltf.scenes?.[0];
    if (!root) throw new Error('GLTF had no scene');
    root.userData.isRoomSceneObject = true;
    root.name = filename.replace(/\.(glb|gltf)$/i, '');
    root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const fwd = new THREE.Vector3();
    builderCamera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const origin = _localPlayer ? _localPlayer.position.clone() : new THREE.Vector3(0, 0, 0);
    root.position.copy(origin).addScaledVector(fwd, 3).setY(Math.max(origin.y, 0.5));
    builderScene.add(root);
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({
        type: 'room-object-sync', action: 'spawn', seq: Date.now(),
        objectData: { json: root.toJSON(), uuid: root.uuid }
      }));
    }
    window._assetSpawnMode = false;
    document.getElementById('asset-library-modal')?.remove();
    _refreshOutliner();
    showNotification?.('Spawned', filename + ' added to room');
  } catch (e) {
    console.error('spawn asset failed', e);
    alert('Spawn failed: ' + e.message);
  }
}

async function importAssetToEditor(url, filename) {
  const iframe = document.getElementById('builder-editor-iframe');
  const editorWin = iframe?.contentWindow;
  if (!editorWin || !editorWin.editor) {
    return alert('Pro Editor is not loaded. Click the "Scene & Script" sub-tab and wait for it to initialize.');
  }
  const ext = _ext(filename);
  // Fetch raw bytes, hand them to the editor's loader (same as drag-drop import)
  try {
    const fileBuf = await (await fetch(url)).blob();
    // The editor exposes editor.loader (an instance of EditorLoader). It accepts File objects.
    const file = new File([fileBuf], filename, { type: fileBuf.type });
    if (editorWin.editor.loader && typeof editorWin.editor.loader.loadFiles === 'function') {
      editorWin.editor.loader.loadFiles([file]);
      showNotification('Imported', filename + ' added to editor scene');
      // Auto-switch to Scene & Script subtab so user sees the result
      if (typeof switchBuilderSubtab === 'function') switchBuilderSubtab('editor');
    } else {
      alert('Editor loader not exposed. Try dragging the file into the editor manually.');
    }
  } catch (e) {
    alert('Import failed: ' + e.message);
  }
}

// ==========================================================================
// AVATAR CUSTOMIZATION — name, color, custom GLB model from asset library
// ==========================================================================
// ── AVATAR ×10 · AV1 — the Avatar Studio (rnd/AVATAR-X10-PLAN.md) ──
// One sectioned panel (Model · Head · Layers · Profile · Wish) that replaces the old
// single modal. Model controls are re-homed here; Profile + Wish are wired live now;
// Head + Layers are the plug points for AV3/AV4. On-demand modal (removed on close) —
// no persistent floating panel, so no body.room-open gate needed.
function _avEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

function _avStudioSectionModel(c) {
  return `<div id="avatar-sec-model" class="avatar-sec">
    <div style="display:flex; flex-direction:column; gap:14px;">
      <div>
        <label class="av-lbl">Display Name</label>
        <input id="avatar-name-input" type="text" value="${_avEsc(c.displayName)}" maxlength="24" placeholder="Your name in rooms" class="av-in">
      </div>
      <div>
        <label class="av-lbl">Body Color (light-orb fallback)</label>
        <div style="display:flex; gap:8px; align-items:center;">
          <input id="avatar-color-input" type="color" value="${c.bodyColor||'#6366f1'}" style="width:60px; height:36px; padding:0; border:none; border-radius:6px; cursor:pointer;">
          <span style="font-size:0.65rem; color:var(--text-muted); font-family:var(--font-mono);">${c.bodyColor||'#6366f1'}</span>
        </div>
      </div>
      <div>
        <label class="av-lbl">Custom 3D Model <span style="color:var(--text-muted);">(.glb / .vrm)</span></label>
        <div style="background:rgba(167,139,250,0.06); border:1px solid rgba(167,139,250,0.2); padding:10px; border-radius:6px; font-size:0.7rem;">
          <div id="avatar-model-status" style="color:${c.modelUrl ? '#10b981' : 'var(--text-muted)'};">
            ${c.modelUrl ? '✓ Using: ' + _avEsc(c.modelUrl.split('/').pop()) : 'No custom model — rendering as a light-orb'}
          </div>
          <div style="display:flex; gap:6px; margin-top:8px;">
            <button onclick="openAvatarModelPicker()" class="btn btn-primary btn-sm" style="flex:1; font-size:0.7rem; padding:6px;"><i data-lucide="package" style="width:11px; height:11px;"></i> Pick from Library</button>
            ${c.modelUrl ? '<button onclick="clearMyAvatarModel()" class="btn btn-secondary btn-sm" style="font-size:0.7rem; padding:6px;" title="Revert to light-orb">Clear</button>' : ''}
          </div>
        </div>
      </div>
      <div>
        <label class="av-lbl">Model Scale <span id="avatar-scale-val" style="color:#a78bfa; font-family:var(--font-mono); margin-left:6px;">${(c.modelScale||1).toFixed(2)}×</span></label>
        <input id="avatar-scale-input" type="range" min="0.1" max="5" step="0.05" value="${c.modelScale||1}" style="width:100%;" oninput="document.getElementById('avatar-scale-val').textContent = parseFloat(this.value).toFixed(2)+'×'">
      </div>
      <div>
        <label class="av-lbl">Ground Offset <span id="avatar-offy-val" style="color:#a78bfa; font-family:var(--font-mono); margin-left:6px;">${(c.modelOffsetY||0).toFixed(2)}m</span> <span style="color:var(--text-muted);">— seat feet on the floor</span></label>
        <input id="avatar-offy-input" type="range" min="-1.5" max="2" step="0.05" value="${c.modelOffsetY||0}" style="width:100%;" oninput="document.getElementById('avatar-offy-val').textContent = parseFloat(this.value).toFixed(2)+'m'">
      </div>
      <div>
        <label class="av-lbl">Facing <span id="avatar-roty-val" style="color:#a78bfa; font-family:var(--font-mono); margin-left:6px;">${Math.round(c.modelRotY||0)}°</span></label>
        <input id="avatar-roty-input" type="range" min="0" max="360" step="5" value="${c.modelRotY||0}" style="width:100%;" oninput="document.getElementById('avatar-roty-val').textContent = Math.round(this.value)+'°'">
      </div>
    </div></div>`;
}
function _avStudioSectionHead(c) {
  return `<div id="avatar-sec-head" class="avatar-sec" style="display:none;">
    <label class="av-lbl">🎭 Head — wear a Dreamball</label>
    <p style="margin:0 0 10px; font-size:0.66rem; color:var(--text-muted);">Pick a published dreamball (or any scene) to wear as your head. Everyone sees it.</p>
    <div id="avatar-head-status" style="font-size:0.7rem; margin-bottom:8px; color:${c.headUrl ? '#10b981' : 'var(--text-muted)'};">
      ${c.headUrl ? '✓ Wearing: ' + _avEsc(String(c.headUrl).split('/').filter(Boolean).slice(-2)[0] || c.headUrl) : 'No head attached'}
      ${c.headUrl ? ' <button onclick="_avatarSetHead(null)" class="btn btn-secondary btn-sm" style="font-size:0.62rem; padding:2px 8px; margin-left:6px;">Clear</button>' : ''}
    </div>
    <div>
      <label class="av-lbl">Head Size <span id="avatar-headscale-val" style="color:#a78bfa; font-family:var(--font-mono); margin-left:6px;">${(c.headScale||1).toFixed(2)}×</span></label>
      <input id="avatar-headscale-input" type="range" min="0.3" max="3" step="0.05" value="${c.headScale||1}" style="width:100%;" oninput="document.getElementById('avatar-headscale-val').textContent=parseFloat(this.value).toFixed(2)+'×'" onchange="_avatarSetHeadScale(parseFloat(this.value))">
    </div>
    <div id="avatar-head-gallery" style="display:flex; flex-direction:column; gap:3px; max-height:220px; overflow-y:auto; margin-top:10px;">
      <div style="font-size:0.7rem; color:var(--text-muted); padding:8px;">Loading dreamballs…</div>
    </div>
  </div>`;
}
// AV5: fill the head gallery from the published scenes (dreamballs first).
function _avatarLoadHeadGallery() {
  const box = document.getElementById('avatar-head-gallery');
  if (!box) return;
  fetch('/api/forge/scenes').then(r => r.json()).then(j => {
    const scenes = (j.scenes || j || []).filter(s => s && (s.glb_url || s.id));
    scenes.sort((a, b) => (b.dreamball_id ? 1 : 0) - (a.dreamball_id ? 1 : 0));
    if (!scenes.length) { box.innerHTML = '<div style="font-size:0.7rem; color:var(--text-muted); padding:8px;">No published scenes yet — forge one first.</div>'; return; }
    box.innerHTML = scenes.slice(0, 40).map(s => {
      const url = _avEsc(s.glb_url || ('/scenes/' + s.id + '/scene.glb')).replace(/'/g, '');
      return `<button onclick="_avatarSetHead('${url}')" style="display:flex; align-items:center; gap:8px; text-align:left; padding:7px 10px; border-radius:6px; border:1px solid var(--border-color); background:rgba(255,255,255,0.02); color:var(--text-primary); font-size:0.72rem; cursor:pointer;">
        <span>${s.dreamball_id ? '🔮' : '📦'}</span><span style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${_avEsc(s.name || s.id)}</span>
        ${s.dreamball_id ? '<span style="font-size:0.58rem; color:#a78bfa;">dreamball</span>' : ''}
      </button>`;
    }).join('');
  }).catch(() => { box.innerHTML = '<div style="font-size:0.7rem; color:var(--text-muted); padding:8px;">Could not load the gallery.</div>'; });
}
// AV5: set/clear the head live, persist, broadcast.
function _avatarSetHead(url) {
  avatarConfig.headUrl = url || null;
  saveAvatarConfig();
  if (_localPlayer) _applyAvatarHead(_localPlayer, _avatarOpts(avatarConfig));
  const st = document.getElementById('avatar-head-status');
  if (st) { st.style.color = url ? '#10b981' : 'var(--text-muted)'; st.innerHTML = url ? ('✓ Wearing: ' + _avEsc(String(url).split('/').filter(Boolean).slice(-2)[0] || url) + ' <button onclick="_avatarSetHead(null)" class="btn btn-secondary btn-sm" style="font-size:0.62rem; padding:2px 8px; margin-left:6px;">Clear</button>') : 'No head attached'; }
  showNotification(url ? 'Head attached 🔮' : 'Head removed', url ? 'Your dreamball head is on — everyone sees it.' : 'Back to your regular head.');
  if (currentRoomSlug && socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'avatar-update', avatar: avatarConfig }));
}
function _avatarSetHeadScale(v) {
  avatarConfig.headScale = v || 1;
  saveAvatarConfig();
  if (_localPlayer) _applyAvatarHead(_localPlayer, _avatarOpts(avatarConfig));
  if (currentRoomSlug && socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'avatar-update', avatar: avatarConfig }));
}
// AV3: list the loaded avatar model's named parts (deduped) with their hidden state.
function _avatarModelParts() {
  const model = _localPlayer && _localPlayer.userData && _localPlayer.userData.avatarModel;
  if (!model) return [];
  const seen = new Set(), parts = [];
  model.traverse(o => { if (o.name && (o.isMesh || o.isGroup) && !seen.has(o.name)) { seen.add(o.name); parts.push({ name: o.name, isMesh: !!o.isMesh }); } });
  return parts;
}
function _avStudioSectionLayers() {
  const parts = _avatarModelParts();
  const hidden = new Set(Array.isArray(avatarConfig.modelHidden) ? avatarConfig.modelHidden : []);
  let rows;
  if (!parts.length) {
    rows = `<div style="padding:14px; font-size:0.72rem; color:var(--text-muted);">Load a 3D model (Model tab) to see its parts here — then show/hide each one.</div>`;
  } else {
    const blend = (avatarConfig.modelBlend && typeof avatarConfig.modelBlend === 'object') ? avatarConfig.modelBlend : {};
    rows = parts.map(p => {
      const off = hidden.has(p.name);
      const nq = _avEsc(p.name).replace(/'/g, "\\'");
      const cfg = blend[p.name] || {};
      const curB = cfg.b || 'normal';
      const curO = (typeof cfg.o === 'number') ? cfg.o : 1;
      const blendSel = p.isMesh ? `<select onchange="_avatarSetBlend('${nq}','b',this.value)" title="blend mode" style="background:rgba(0,0,0,0.35); color:var(--text-primary); border:1px solid var(--border-color); border-radius:4px; font-size:0.62rem; padding:2px 3px;">
          ${['normal', 'add', 'multiply', 'subtract'].map(b => `<option value="${b}"${b === curB ? ' selected' : ''}>${b}</option>`).join('')}
        </select>
        <input type="range" min="0" max="1" step="0.05" value="${curO}" title="opacity" oninput="_avatarSetBlend('${nq}','o',parseFloat(this.value))" style="width:56px;">` : '';
      return `<div style="display:flex; align-items:center; gap:6px; padding:6px 8px; border-radius:6px; background:rgba(255,255,255,0.02);">
        <button onclick="_avatarTogglePart(this,'${nq}')" title="show/hide" style="border:none; background:transparent; cursor:pointer; font-size:0.95rem; width:22px;">${off ? '◌' : '👁'}</button>
        <span style="font-size:0.74rem; color:${off ? 'var(--text-muted)' : 'var(--text-primary)'}; flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${p.isMesh ? '▪' : '▸'} ${_avEsc(p.name)}</span>
        ${blendSel}
      </div>`;
    }).join('');
  }
  return `<div id="avatar-sec-layers" class="avatar-sec" style="display:none;">
    <label class="av-lbl">🗂 Layers — show/hide · blend · opacity</label>
    <p style="margin:0 0 10px; font-size:0.66rem; color:var(--text-muted);">Per-part visibility, blend mode (base · clothing · fx) and opacity. Everyone sees the change.</p>
    <div style="display:flex; flex-direction:column; gap:3px; max-height:280px; overflow-y:auto;">${rows}</div>
  </div>`;
}
// AV4: set a part's blend mode or opacity live, persist to avatarConfig.modelBlend, broadcast.
function _avatarSetBlend(name, key, val) {
  const model = _localPlayer && _localPlayer.userData && _localPlayer.userData.avatarModel;
  if (!model) return;
  const blend = (avatarConfig.modelBlend && typeof avatarConfig.modelBlend === 'object') ? avatarConfig.modelBlend : {};
  const cfg = blend[name] = blend[name] || {};
  cfg[key] = val;
  if ((cfg.b || 'normal') === 'normal' && (typeof cfg.o !== 'number' || cfg.o >= 1)) delete blend[name];   // default = no entry (keep config lean)
  avatarConfig.modelBlend = blend;
  _applyAvatarBlend(model, { [name]: cfg });   // live on myself
  saveAvatarConfig();
  if (currentRoomSlug && socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'avatar-update', avatar: avatarConfig }));
}
// AV3: toggle a part live on my avatar, persist to avatarConfig.modelHidden, broadcast to peers.
function _avatarTogglePart(btn, name) {
  const model = _localPlayer && _localPlayer.userData && _localPlayer.userData.avatarModel;
  if (!model) return;
  let hidden = Array.isArray(avatarConfig.modelHidden) ? avatarConfig.modelHidden.slice() : [];
  const nowHidden = !hidden.includes(name);
  if (nowHidden) hidden.push(name); else hidden = hidden.filter(n => n !== name);
  avatarConfig.modelHidden = hidden;
  model.traverse(o => { if (o.name === name) o.visible = !nowHidden; });   // live
  if (btn) btn.textContent = nowHidden ? '◌' : '👁';
  if (btn && btn.nextElementSibling) btn.nextElementSibling.style.color = nowHidden ? 'var(--text-muted)' : 'var(--text-primary)';
  saveAvatarConfig();
  if (currentRoomSlug && socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'avatar-update', avatar: avatarConfig }));
}
function _avStudioSectionProfile(c) {
  return `<div id="avatar-sec-profile" class="avatar-sec" style="display:none;">
    <p style="margin:0 0 14px; font-size:0.68rem; color:var(--text-muted);">What others see when they look deeper at you in a scape.</p>
    <div style="display:flex; flex-direction:column; gap:14px;">
      <div><label class="av-lbl">Pronouns</label>
        <input id="avatar-pronouns-input" type="text" value="${_avEsc(c.pronouns)}" maxlength="32" placeholder="they/them" class="av-in"></div>
      <div><label class="av-lbl">Bio</label>
        <textarea id="avatar-bio-input" maxlength="280" rows="3" placeholder="A line about you…" class="av-in" style="resize:vertical;">${_avEsc(c.bio)}</textarea></div>
      <div><label class="av-lbl">Links</label>
        <input id="avatar-links-input" type="text" value="${_avEsc(c.links)}" maxlength="200" placeholder="site · handle · anything" class="av-in"></div>
      <p style="margin:0; font-size:0.62rem; color:var(--text-muted); opacity:0.8;">These power the quick in-room card peers see when they click you.</p>
      <div style="border-top:1px solid var(--border-color); padding-top:12px; margin-top:2px;">
        <button onclick="openMyPassport()" class="btn btn-secondary btn-sm">🪪 View / Edit My Passport Card</button>
        <p style="margin:6px 0 0; font-size:0.62rem; color:var(--text-muted); opacity:0.8;">Your signed, cross-device profile — role, portrait, rank, stats, and privacy — synced to your IdentiKey.</p>
      </div>
      <div style="border-top:1px solid var(--border-color); padding-top:12px; margin-top:2px;">
        <button onclick="openTheThreshold()" class="btn btn-secondary btn-sm">⛩ Enter the Threshold</button>
        <p style="margin:6px 0 0; font-size:0.62rem; color:var(--text-muted); opacity:0.8;">See the nine-aspect map first, then forge your Hypersigil — your true name and North Star, public. Your shadow and origin stay in the Mirror, private, always.</p>
      </div>
      <div style="border-top:1px solid var(--border-color); padding-top:12px; margin-top:2px;">
        <button onclick="openTheMirror()" class="btn btn-secondary btn-sm">🪞 Open My Mirror</button>
        <p style="margin:6px 0 0; font-size:0.62rem; color:var(--text-muted); opacity:0.8;">Read and add to your private reflections, across all 9 domains. Only you can ever decrypt them.</p>
      </div>
      <div style="border-top:1px solid var(--border-color); padding-top:12px; margin-top:2px;">
        <button onclick="openHypersigilEditor && openHypersigilEditor()" class="btn btn-secondary btn-sm">✎ Edit My Hypersigil</button>
        <p style="margin:6px 0 0; font-size:0.62rem; color:var(--text-muted); opacity:0.8;">Already forged? Change your Ren or Telos here — no need to redo the Unconcealing.</p>
      </div>
    </div></div>`;
}
function _avStudioSectionWish() {
  return `<div id="avatar-sec-wish" class="avatar-sec" style="display:none;">
    <label class="av-lbl">★ Wish for your avatar</label>
    <p style="margin:0 0 10px; font-size:0.68rem; color:var(--text-muted);">Want your avatar to do something it can't yet? Wish it — it joins the wishlist the builders grow.</p>
    <textarea id="avatar-wish-text" rows="3" maxlength="240" placeholder="I wish my avatar could…" class="av-in" style="resize:vertical;"></textarea>
    <button onclick="sendAvatarWish()" class="btn btn-primary btn-sm glow-btn" style="margin-top:10px;">★ Send wish</button>
  </div>`;
}
function _avatarStudioTab(name) {
  document.querySelectorAll('#avatar-settings-modal .avatar-studio-tab').forEach(b => {
    const on = b.dataset.sec === name;
    b.classList.toggle('active', on);
    b.style.background = on ? 'rgba(167,139,250,0.16)' : 'transparent';
  });
  ['model', 'head', 'layers', 'profile', 'wish'].forEach(k => {
    const el = document.getElementById('avatar-sec-' + k);
    if (el) el.style.display = (k === name) ? 'block' : 'none';
  });
}
function sendAvatarWish() {
  const ta = document.getElementById('avatar-wish-text');
  const text = (ta && ta.value || '').trim();
  if (!text) { showNotification('Wish', 'Type your wish first.'); return; }
  const by = (window.__wt1 && window.__wt1()) || avatarConfig.displayName || (typeof getAccountPlayerName === 'function' ? getAccountPlayerName() : 'guest');
  fetch('/api/wishlist', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, agent: 'user', source: 'avatar-studio', context: { module: 'avatar-ui', ui: 'avatar-studio', scape: currentRoomSlug || null, by } }),
  }).then(r => r.json()).then(() => { if (ta) ta.value = ''; showNotification('Wish sent ★', 'Your avatar wish joined the wishlist.'); })
    .catch(() => showNotification('Wish', 'Could not send — try again.'));
}

// personalization phase 1: reuse the real rank/belt/portrait/stats card (farmforge/lib/passport.js)
// instead of building a 3rd profile UI — see /root/.claude-devterm3/plans/polymorphic-rolling-whisper.md
function openMyPassport() {
  if (!window.Passport) { showNotification('Passport', 'Still loading — try again in a moment.'); return; }
  window.Passport.mount({ toast: (msg) => showNotification('Passport', msg) }).openMine();
}

function openAvatarSettings() {
  let modal = document.getElementById('avatar-settings-modal');
  if (modal) modal.remove();
  modal = document.createElement('div');
  modal.id = 'avatar-settings-modal';
  modal.style.cssText = 'position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,0.7); backdrop-filter: blur(8px); display: flex; justify-content: center; align-items: center;';
  const c = avatarConfig;
  const nav = [['model', '🧍', 'Model'], ['head', '🎭', 'Head'], ['layers', '🗂', 'Layers'], ['profile', '🪪', 'Profile'], ['wish', '★', 'Wish']];
  modal.innerHTML = `
    <style>
      #avatar-settings-modal .av-lbl { display:block; font-size:0.7rem; color:var(--text-muted); margin-bottom:4px; }
      #avatar-settings-modal .av-in { width:100%; padding:8px 10px; background:rgba(0,0,0,0.3); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.8rem; outline:none; box-sizing:border-box; font-family:inherit; }
      #avatar-settings-modal .avatar-studio-tab:hover { background:rgba(167,139,250,0.10) !important; }
    </style>
    <div class="glass-panel" style="width:720px; max-width:94vw; height:520px; max-height:90vh; padding:0; border-radius:14px; display:flex; flex-direction:column; overflow:hidden;">
      <div style="padding:16px 20px 12px; border-bottom:1px solid var(--border-color);">
        <h3 style="margin:0; font-size:1rem;">🧑‍🎨 Avatar Studio</h3>
        <p style="margin:2px 0 0; font-size:0.68rem; color:var(--text-muted);">Build how others see you in scapes &amp; forges.</p>
      </div>
      <div style="flex:1; display:flex; min-height:0;">
        <div style="width:150px; border-right:1px solid var(--border-color); padding:10px 8px; display:flex; flex-direction:column; gap:4px; overflow-y:auto;">
          ${nav.map(([k, ic, lbl], i) => `<button class="avatar-studio-tab${i === 0 ? ' active' : ''}" data-sec="${k}" onclick="_avatarStudioTab('${k}')" style="text-align:left; padding:8px 10px; border-radius:8px; border:none; background:${i === 0 ? 'rgba(167,139,250,0.16)' : 'transparent'}; color:var(--text-primary); font-size:0.76rem; cursor:pointer;">${ic} ${lbl}</button>`).join('')}
        </div>
        <div style="flex:1; padding:18px 20px; overflow-y:auto;">
          ${_avStudioSectionModel(c)}
          ${_avStudioSectionHead(c)}
          ${_avStudioSectionLayers()}
          ${_avStudioSectionProfile(c)}
          ${_avStudioSectionWish()}
        </div>
      </div>
      <div style="display:flex; gap:8px; justify-content:flex-end; padding:12px 20px; border-top:1px solid var(--border-color);">
        <button onclick="document.getElementById('avatar-settings-modal').remove()" class="btn btn-secondary btn-sm">Close</button>
        <button onclick="saveAvatarSettings()" class="btn btn-primary btn-sm glow-btn"><i data-lucide="check"></i> Save</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  if (typeof lucide !== 'undefined') lucide.createIcons();
  _avatarLoadHeadGallery();   // AV5: fill the dreamball head picker
}

function saveAvatarSettings() {
  const g = (id) => document.getElementById(id);
  avatarConfig.displayName = (g('avatar-name-input')?.value || '').trim() || getAccountPlayerName();
  if (g('avatar-color-input')) avatarConfig.bodyColor = g('avatar-color-input').value;
  if (g('avatar-scale-input')) avatarConfig.modelScale = parseFloat(g('avatar-scale-input').value) || 1;
  // AV2 edit modes — ground offset + facing (applied by _applyAvatarModel, sent to peers)
  if (g('avatar-offy-input')) avatarConfig.modelOffsetY = parseFloat(g('avatar-offy-input').value) || 0;
  if (g('avatar-roty-input')) avatarConfig.modelRotY = parseFloat(g('avatar-roty-input').value) || 0;
  // AV1 profile fields — what peers see when they view deeper (AV7 card); passport sync = AV6
  if (g('avatar-pronouns-input')) avatarConfig.pronouns = g('avatar-pronouns-input').value.trim().slice(0, 32);
  if (g('avatar-bio-input')) avatarConfig.bio = g('avatar-bio-input').value.trim().slice(0, 280);
  if (g('avatar-links-input')) avatarConfig.links = g('avatar-links-input').value.trim().slice(0, 200);
  saveAvatarConfig();
  document.getElementById('avatar-settings-modal')?.remove();
  showNotification('Avatar Saved', 'Your avatar & profile were updated.');
  rebuildLocalPlayerModel();   // AV0: apply model/scale change to myself live (no rejoin)
  // Broadcast to peers (they re-render via remote-avatar-changed)
  if (currentRoomSlug && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: 'avatar-update', avatar: avatarConfig }));
  }
}

function openAvatarModelPicker() {
  // Reuse asset library but in avatar mode
  openAssetLibrary();
  setTimeout(() => loadAssetLibrary('avatar'), 100);
}

function setMyAvatarModel(url, filename) {
  avatarConfig.modelUrl = url;
  saveAvatarConfig();
  showNotification('Avatar Model Set', filename + ' is now your avatar.');
  document.getElementById('asset-library-modal')?.remove();
  // Reopen avatar settings so user sees the change
  setTimeout(openAvatarSettings, 200);
  rebuildLocalPlayerModel();   // AV0: show it on myself immediately (no rejoin)
  // Live update if in room
  if (currentRoomSlug && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: 'avatar-update', avatar: avatarConfig }));
  }
}

function clearMyAvatarModel() {
  avatarConfig.modelUrl = null;
  saveAvatarConfig();
  showNotification('Avatar Reset', 'Reverted to the light-orb.');
  document.getElementById('avatar-settings-modal')?.remove();
  setTimeout(openAvatarSettings, 100);
  rebuildLocalPlayerModel();   // AV0: revert my mesh live
  if (currentRoomSlug && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: 'avatar-update', avatar: avatarConfig }));
  }
}

// ==========================================================================
// IN-ROOM SCENE EDITOR — floating button + full-screen iframe overlay that
// loads the Pro Editor on top of the room. "Save & Apply" pushes the edited
// scene back to the room WS so all players see live updates.
// ==========================================================================
function mountInRoomEditButton(roomSlug) {
  const hud = document.getElementById('room-hud-overlay');
  if (!hud) return;
  let btn = document.getElementById('in-room-edit-btn');
  if (btn) btn.remove();
  btn = document.createElement('button');
  btn.id = 'in-room-edit-btn';
  btn.title = 'Open the Pro Editor over this room — live-edit the scene';
  btn.style.cssText = 'pointer-events: auto; position: absolute; bottom: 24px; right: 24px; padding: 10px 14px; background: linear-gradient(135deg, #7c3aed, #a78bfa); color: #fff; border: 1px solid rgba(167,139,250,0.6); border-radius: 999px; cursor: pointer; font-size: 0.75rem; font-weight: 600; display: flex; align-items: center; gap: 6px; z-index: 6; box-shadow: 0 4px 20px rgba(124,58,237,0.4);';
  btn.innerHTML = '<i data-lucide="pencil-ruler" style="width:14px;height:14px;"></i> <span>Edit Scene</span>';
  btn.onclick = () => openInRoomEditor(roomSlug);
  hud.appendChild(btn);
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function openInRoomEditor(roomSlug) {
  // Build a full-screen overlay containing an editor iframe + top toolbar
  let overlay = document.getElementById('in-room-editor-overlay');
  if (overlay) overlay.remove();

  overlay = document.createElement('div');
  overlay.id = 'in-room-editor-overlay';
  overlay.style.cssText = 'position: fixed; inset: 0; z-index: 9000; background: #050714; display: flex; flex-direction: column;';
  overlay.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 16px; background: rgba(5,7,15,0.95); border-bottom: 1px solid var(--border-color);">
      <div style="display: flex; align-items: center; gap: 10px;">
        <i data-lucide="pencil-ruler" style="width: 18px; height: 18px; color: #a78bfa;"></i>
        <h3 style="margin: 0; font-size: 0.9rem;">Edit Scene · Room <code style="color: #a78bfa;">${roomSlug}</code></h3>
        <span style="font-size: 0.62rem; padding: 2px 8px; background: rgba(167,139,250,0.15); color: #a78bfa; border-radius: 10px;">LIVE — saves push to all players in room</span>
      </div>
      <div style="display: flex; gap: 6px;">
        <button onclick="saveInRoomEditor('${roomSlug}')" class="btn btn-primary btn-sm glow-btn" style="border-color: #10b981; background: linear-gradient(135deg,#10b981,#059669);"><i data-lucide="upload-cloud" style="width:13px;height:13px;"></i> <span>Save & Apply</span></button>
        <button onclick="closeInRoomEditor()" class="btn btn-secondary btn-sm"><i data-lucide="x" style="width:13px;height:13px;"></i> <span>Close</span></button>
      </div>
    </div>
    <iframe id="in-room-editor-iframe" src="/editor/" style="flex: 1; width: 100%; border: none; background: #0c1023;" allow="fullscreen; xr-spatial-tracking; clipboard-read; clipboard-write"></iframe>
  `;
  document.body.appendChild(overlay);
  if (typeof lucide !== 'undefined') lucide.createIcons();

  // Once the editor iframe loads, pre-populate it with the room's current scene
  const iframe = document.getElementById('in-room-editor-iframe');
  iframe.addEventListener('load', async () => {
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomSlug)}/scene`);
      if (!res.ok) return;
      const data = await res.json();
      if (!data.scene || data.format !== 'threejs-editor-scene') return;
      // Wait for editor to fully initialize
      const tryLoad = () => {
        const ed = iframe.contentWindow?.editor;
        if (!ed || !ed.scene) return setTimeout(tryLoad, 200);
        try {
          ed.fromJSON({ scene: data.scene });
        } catch (e) { console.warn('Failed to preload room scene into editor:', e); }
      };
      setTimeout(tryLoad, 400);
    } catch {}
  });
}

async function saveInRoomEditor(roomSlug) {
  const iframe = document.getElementById('in-room-editor-iframe');
  const ed = iframe?.contentWindow?.editor;
  if (!ed?.scene) return alert('Editor not ready');
  try {
    const sceneJSON = ed.scene.toJSON();
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomSlug)}/scene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'threejs-editor-scene', savedAt: new Date().toISOString(), scene: sceneJSON }),
    });
    const data = await res.json();
    if (data.success) {
      showNotification('Scene Saved', 'All players in this room will see the update');
      closeInRoomEditor();
    } else alert('Save failed: ' + (data.error || 'unknown'));
  } catch (e) { alert('Save failed: ' + e.message); }
}

function closeInRoomEditor() {
  document.getElementById('in-room-editor-overlay')?.remove();
}

// ==========================================================================
// ISLAND ENVIRONMENT — default vibey tropical scene when room scene is empty.
// Ocean plane with animated sine-wave displacement, sky gradient, sand+grass
// island terrain, palm trees, warm tropical fog. All marked
// userData.isEnvironmentDefault so they're not serialized into room scene
// saves (only user content gets pushed).
// ==========================================================================
let _islandClock = { startTime: 0 };
function _seededRand(seed) { let x = Math.sin(seed) * 10000; return x - Math.floor(x); }

// Replaced by spawnRoomFlatGroundEnvironment — kept as alias for back-compat.
function spawnRoomIslandEnvironment(scene) { return spawnRoomFlatGroundEnvironment(scene); }

function spawnRoomFlatGroundEnvironment(scene) {
  if (!scene) return;

  // Clear previous env objects so re-applying doesn't duplicate. ALSO purge
  // legacy ground + grid spawned by initBuilderEngine (a 50×50 dark-blue plane
  // and a 30×30 cyan GridHelper) so they don't show through our flat env.
  const toRm = [];
  scene.traverse(o => {
    if (o.userData?.isEnvironmentDefault) return toRm.push(o);
    if (o.isGridHelper) return toRm.push(o);
    if (o.name === 'ground' && !o.userData?.isEnvironmentDefault) return toRm.push(o);
    // Legacy ground plane (PlaneGeometry 50×50) from initBuilderEngine
    if (o.isMesh && o.geometry?.parameters?.width === 50 && o.geometry?.parameters?.height === 50) return toRm.push(o);
  });
  toRm.forEach(o => o.parent?.remove(o));

  const ENV = new THREE.Group();
  ENV.name = 'FlatGroundEnvironment';
  ENV.userData.isEnvironmentDefault = true;

  // Soft neutral background — matches our dark-grey theme
  scene.background = new THREE.Color(0x141417);
  scene.fog = new THREE.FogExp2(0x141417, 0.012);

  // Ambient base light so light orbs aren't the only illumination
  const ambient = new THREE.AmbientLight(0xffffff, 0.35);
  ENV.add(ambient);

  // Subtle directional fill (top-down) — no harsh sun, no shadows yet
  const fill = new THREE.DirectionalLight(0xffffff, 0.35);
  fill.position.set(20, 40, 10);
  ENV.add(fill);

  // Large flat ground plane (100×100)
  const groundGeo = new THREE.PlaneGeometry(200, 200);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x2a2a2d,
    roughness: 0.95,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  ground.name = 'room-floor';
  ENV.add(ground);

  // Subtle grid overlay so movement scale is readable
  const grid = new THREE.GridHelper(200, 50, 0x404045, 0x303033);
  grid.position.y = 0.0;
  grid.material.opacity = 0.5;
  grid.material.transparent = true;
  ENV.add(grid);

  ENV.traverse(o => { o.userData = o.userData || {}; o.userData.isEnvironmentDefault = true; });
  scene.add(ENV);
  // Clear the ocean reference so the wave-anim loop becomes a no-op
  scene.userData._islandOcean = null;
  console.log('[WorldTree] Spawned flat ground environment');
}

// (Original island function removed — was only useful with water/sky which the
// user requested to drop. spawnRoomFlatGroundEnvironment replaces it above.)

// Hook into the render loop — animate ocean wave displacement
(function _hookOceanWaveAnim() {
  const origAnimate = window.animateBuilder;
  if (!origAnimate || origAnimate._oceanHooked) return;
  window.animateBuilder = function patchedAnimateBuilder() {
    origAnimate.apply(this, arguments);
    if (!builderScene || !builderScene.userData._islandOcean) return;
    const ocean = builderScene.userData._islandOcean;
    const base = ocean.userData._baseY;
    if (!base) return;
    const t = (performance.now() - _islandClock.startTime) * 0.001;
    const pos = ocean.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ix = i * 3;
      const x = base[ix];
      const z = base[ix + 2];
      // Combine two sine waves at different frequencies/directions for natural look
      const wave = Math.sin(x * 0.08 + t * 1.1) * 0.35
                 + Math.cos(z * 0.06 + t * 0.85) * 0.28
                 + Math.sin((x + z) * 0.05 + t * 1.4) * 0.18;
      pos.setY(i, wave);
    }
    pos.needsUpdate = true;
    // Recompute normals every few frames for proper lighting on waves
    if ((Math.floor(t * 12) % 2) === 0) ocean.geometry.computeVertexNormals();
  };
  window.animateBuilder._oceanHooked = true;
})();

function applyRoomSceneData(data) {
  if (!builderScene || !data) return;

  // ALWAYS spawn the flat-ground environment first (ground + ambient + grid).
  // The env is visual chrome and doesn't conflict with user content — without
  // it the room becomes a black void when a scene is loaded that only has a
  // small cube near origin.
  spawnRoomFlatGroundEnvironment(builderScene);

  // Clear any previously-loaded room-scene objects so swapping scenes works.
  // (spawnRoomFlatGroundEnvironment already cleared isEnvironmentDefault.)
  const toRemove = [];
  builderScene.traverse(o => { if (o.userData?.isRoomSceneObject) toRemove.push(o); });
  toRemove.forEach(o => { if (o.parent) o.parent.remove(o); });

  // Bail early if there's no user content to load on top of the env.
  const hasUserContent = (data.scene && data.scene.object && data.scene.object.children?.length)
                      || (data.entities && data.entities.length > 0);
  if (!hasUserContent) return;

  // Handle two formats:
  //   1. threejs-editor-scene wrapper { format, scene: <THREE.Scene.toJSON()> }
  //   2. Legacy {entities: [], environment} format
  const sceneJSON = data.scene && data.format === 'threejs-editor-scene' ? data.scene : null;
  if (sceneJSON) {
    try {
      const loader = new THREE.ObjectLoader();
      const loaded = loader.parse(sceneJSON);
      // Move all top-level children into our room scene
      while (loaded.children.length > 0) {
        const child = loaded.children[0];
        // Skip cameras (room has its own ArcRotate / play-mode camera) and the default grid
        if (child.isCamera || child.name === 'gridHelper' || child.isAmbientLight && child.children.length === 0) {
          loaded.remove(child);
          continue;
        }
        child.userData = child.userData || {};
        child.userData.isRoomSceneObject = true;
        // Tag descendants too so they're properly torn down on swap
        child.traverse(d => { d.userData = d.userData || {}; d.userData.isRoomSceneObject = true; });
        builderScene.add(child);  // reparenting from loaded → builderScene
      }
      const kept = builderScene.children.filter(c => c.userData?.isRoomSceneObject).length;
      console.log(`[WorldTree] Applied room scene · purged ${toRemove.length} old · loaded ${kept} new object(s)`);
      if (kept === 0) console.warn('[WorldTree] Scene loaded but no user objects survived filtering — Pro Editor scene may have been empty or contained only filtered types (camera/grid/ambient).');
    } catch (e) {
      console.error('[WorldTree] ObjectLoader failed to parse room scene:', e);
    }
  } else if (data.entities && Array.isArray(data.entities)) {
    // Legacy format — entity list. Just log for now.
    console.log(`[WorldTree] Legacy scene format with ${data.entities.length} entities (loader not implemented for this path)`);
  }
}


// ==========================================================================
// IN-VR SPAWN PALETTE — open with grip, point laser at a row, pull trigger to
// spawn an uploaded GLB into the room. Spawns flow through spawnAssetIntoRoom,
// so they broadcast to peers AND persist (live-objects.json). Build together.
// ==========================================================================
let _vrPalette = null;          // THREE.Mesh (canvas panel)
let _vrPaletteCanvas = null;
let _vrPaletteTex = null;
let _vrPaletteAssets = [];      // [{filename, url}]
let _vrPalettePage = 0;
let _vrDeleteArmed = false;
const _VR_PRIMS = [
  { type: 'cube',        label: 'Cube',      g: '■' },
  { type: 'sphere',      label: 'Sphere',    g: '●' },
  { type: 'cylinder',    label: 'Cylinder',  g: '▭' },
  { type: 'cone',        label: 'Cone',      g: '▲' },
  { type: 'torus',       label: 'Torus',     g: '◎' },
  { type: 'plane',       label: 'Plane',     g: '▬' },
  { type: 'icosphere',   label: 'Icosphere', g: '◆' },
  { type: 'light-point', label: 'Light',     g: '☼' },
];
const _VR_PAGE = 5;
const _VR_W = 512, _VR_H = 720, _VR_NAV = 48;
const _VR_HEADER = 64, _VR_ROW = 64;
const _VR_SHAPES_TOP = _VR_HEADER + 26;            // below the "SHAPES" label
const _VR_PRIM_COLS = 4, _VR_PRIM_ROWS = 2;
const _VR_PRIM_CW = (_VR_W - 32) / _VR_PRIM_COLS, _VR_PRIM_CH = 72;
const _VR_PRIM_BOT = _VR_SHAPES_TOP + _VR_PRIM_ROWS * _VR_PRIM_CH;
const _VR_ASSET_TOP = _VR_PRIM_BOT + 30;           // below the "ASSETS" label
const _VR_DELETE_H = 52;

function onXRSqueezeStart() { toggleVRSpawnPalette(); }

async function toggleVRSpawnPalette() {
  if (_vrPalette) { closeVRSpawnPalette(); return; }
  await openVRSpawnPalette();
}

async function openVRSpawnPalette() {
  if (!builderScene || !builderRenderer) return;
  // Fetch uploaded GLB/GLTF assets
  try {
    const res = await fetch('/api/assets?category=asset');
    const list = res.ok ? await res.json() : [];
    _vrPaletteAssets = (Array.isArray(list) ? list : (list.files || []))
      .filter(f => /\.(glb|gltf)$/i.test(f.filename || f.name || ''))
      .map(f => ({ filename: f.filename || f.name, url: f.url || ('/workspace/assets/' + (f.filename || f.name)) }));
  } catch (e) { _vrPaletteAssets = []; }
  _vrPalettePage = 0;

  _vrPaletteCanvas = document.createElement('canvas');
  _vrPaletteCanvas.width = _VR_W; _vrPaletteCanvas.height = _VR_H;
  _vrPaletteTex = new THREE.CanvasTexture(_vrPaletteCanvas);
  _vrPaletteTex.minFilter = THREE.LinearFilter;
  const geo = new THREE.PlaneGeometry(0.5, 0.5 * (_VR_H / _VR_W));
  const mat = new THREE.MeshBasicMaterial({ map: _vrPaletteTex, transparent: true, side: THREE.DoubleSide });
  _vrPalette = new THREE.Mesh(geo, mat);
  _vrPalette.userData.isVRPalette = true;
  _vrPalette.renderOrder = 9999;

  // Place ~1.1m in front of the user, at eye height, facing them.
  const xrCam = (builderRenderer.xr && builderRenderer.xr.getCamera) ? builderRenderer.xr.getCamera(builderCamera) : builderCamera;
  const camPos = new THREE.Vector3(); xrCam.getWorldPosition(camPos);
  const camDir = new THREE.Vector3(); xrCam.getWorldDirection(camDir); camDir.y = 0;
  if (camDir.lengthSq() < 1e-4) camDir.set(0, 0, -1);
  camDir.normalize();
  _vrPalette.position.copy(camPos).addScaledVector(camDir, 1.1);
  _vrPalette.position.y = camPos.y - 0.05;
  _vrPalette.lookAt(camPos);
  builderScene.add(_vrPalette);

  _drawVRPalette();
}

function closeVRSpawnPalette() {
  if (!_vrPalette) return;
  if (_vrPalette.parent) _vrPalette.parent.remove(_vrPalette);
  _vrPalette.geometry?.dispose();
  _vrPalette.material?.dispose();
  _vrPaletteTex?.dispose();
  _vrPalette = null; _vrPaletteCanvas = null; _vrPaletteTex = null;
  _vrDeleteArmed = false;
}

function _drawVRPalette() {
  if (!_vrPaletteCanvas) return;
  const ctx = _vrPaletteCanvas.getContext('2d');
  const W = _VR_W, H = _VR_H;
  ctx.textAlign = 'left';
  ctx.clearRect(0, 0, W, H);
  // bg + frame
  ctx.fillStyle = 'rgba(8,12,30,0.96)'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#a78bfa'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, W - 4, H - 4);
  // header
  ctx.fillStyle = '#a78bfa'; ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('BUILD', 24, 44);
  ctx.fillStyle = '#7d8bb0'; ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'right'; ctx.fillText('point + trigger \u00b7 grip closes', W - 22, 44);
  ctx.textAlign = 'left';

  // \u2500\u2500 SHAPES grid \u2500\u2500
  ctx.fillStyle = '#7d8bb0'; ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('SHAPES', 24, _VR_HEADER + 16);
  _VR_PRIMS.forEach((p, i) => {
    const col = i % _VR_PRIM_COLS, row = Math.floor(i / _VR_PRIM_COLS);
    const x = 16 + col * _VR_PRIM_CW, y = _VR_SHAPES_TOP + row * _VR_PRIM_CH;
    ctx.fillStyle = 'rgba(167,139,250,0.12)';
    ctx.fillRect(x + 4, y + 4, _VR_PRIM_CW - 8, _VR_PRIM_CH - 8);
    ctx.strokeStyle = 'rgba(167,139,250,0.35)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 4, y + 4, _VR_PRIM_CW - 8, _VR_PRIM_CH - 8);
    ctx.textAlign = 'center'; ctx.fillStyle = '#cbd5e1';
    ctx.font = '30px system-ui, sans-serif'; ctx.fillText(p.g, x + _VR_PRIM_CW / 2, y + 38);
    ctx.font = '13px system-ui, sans-serif'; ctx.fillText(p.label, x + _VR_PRIM_CW / 2, y + 60);
    ctx.textAlign = 'left';
  });

  // \u2500\u2500 ASSETS list \u2500\u2500
  ctx.fillStyle = '#7d8bb0'; ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('ASSETS', 24, _VR_PRIM_BOT + 20);
  const pageAssets = _vrPaletteAssets.slice(_vrPalettePage * _VR_PAGE, _vrPalettePage * _VR_PAGE + _VR_PAGE);
  if (!_vrPaletteAssets.length) {
    ctx.fillStyle = '#64748b'; ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('No GLB assets \u2014 upload on desktop.', 24, _VR_ASSET_TOP + 28);
  }
  pageAssets.forEach((a, i) => {
    const y = _VR_ASSET_TOP + i * _VR_ROW;
    ctx.fillStyle = (i % 2 === 0) ? 'rgba(167,139,250,0.10)' : 'rgba(167,139,250,0.04)';
    ctx.fillRect(8, y + 4, W - 16, _VR_ROW - 8);
    ctx.fillStyle = '#e5e9f5'; ctx.font = '21px system-ui, sans-serif';
    let name = (a.filename || '').replace(/\.(glb|gltf)$/i, '');
    if (name.length > 26) name = name.slice(0, 25) + '\u2026';
    ctx.fillText('\ud83d\udce6  ' + name, 24, y + _VR_ROW / 2 + 8);
  });

  // \u2500\u2500 DELETE toggle \u2500\u2500
  const navY = H - _VR_NAV;
  const delTop = navY - _VR_DELETE_H;
  ctx.fillStyle = _vrDeleteArmed ? 'rgba(220,80,80,0.45)' : 'rgba(255,255,255,0.05)';
  ctx.fillRect(8, delTop + 4, W - 16, _VR_DELETE_H - 8);
  ctx.strokeStyle = _vrDeleteArmed ? '#ef4444' : 'rgba(255,255,255,0.15)'; ctx.lineWidth = 2;
  ctx.strokeRect(8, delTop + 4, W - 16, _VR_DELETE_H - 8);
  ctx.fillStyle = _vrDeleteArmed ? '#fff' : '#cbd5e1'; ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(_vrDeleteArmed ? '\ud83d\uddd1  DELETE ON \u2014 point at an object' : '\ud83d\uddd1  Delete mode', W / 2, delTop + 32);
  ctx.textAlign = 'left';

  // \u2500\u2500 nav \u2500\u2500
  ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(0, navY, W, _VR_NAV);
  const pages = Math.max(1, Math.ceil(_vrPaletteAssets.length / _VR_PAGE));
  ctx.fillStyle = '#a78bfa'; ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('\u25c0 PREV', 24, navY + 32);
  ctx.textAlign = 'right'; ctx.fillText('NEXT \u25b6', W - 24, navY + 32);
  ctx.textAlign = 'center'; ctx.fillStyle = '#7d8bb0'; ctx.font = '16px system-ui, sans-serif';
  ctx.fillText((_vrPalettePage + 1) + ' / ' + pages, W / 2, navY + 30);
  ctx.textAlign = 'left';
  if (_vrPaletteTex) _vrPaletteTex.needsUpdate = true;
}

function _vrPaletteSelect(uv) {
  // uv: (0,0) bottom-left .. (1,1) top-left of plane. Convert to canvas pixels.
  const px = uv.x * _VR_W;
  const py = (1 - uv.y) * _VR_H;
  const navY = _VR_H - _VR_NAV;
  const delTop = navY - _VR_DELETE_H;
  const pages = Math.max(1, Math.ceil(_vrPaletteAssets.length / _VR_PAGE));

  // nav bar
  if (py >= navY) {
    if (px < _VR_W / 2) { if (_vrPalettePage > 0) { _vrPalettePage--; _drawVRPalette(); } }
    else { if (_vrPalettePage < pages - 1) { _vrPalettePage++; _drawVRPalette(); } }
    return;
  }
  // delete toggle
  if (py >= delTop) { _vrDeleteArmed = !_vrDeleteArmed; _drawVRPalette(); return; }
  // shapes grid → spawn primitive
  if (py >= _VR_SHAPES_TOP && py < _VR_PRIM_BOT && px >= 16 && px <= _VR_W - 16) {
    const col = Math.floor((px - 16) / _VR_PRIM_CW);
    const row = Math.floor((py - _VR_SHAPES_TOP) / _VR_PRIM_CH);
    const prim = _VR_PRIMS[row * _VR_PRIM_COLS + col];
    if (prim) {
      _vrFlashPaletteCell(16 + col * _VR_PRIM_CW + 4, _VR_SHAPES_TOP + row * _VR_PRIM_CH + 4, _VR_PRIM_CW - 8, _VR_PRIM_CH - 8);
      if (typeof _spawnPrimitiveInRoom === 'function') _spawnPrimitiveInRoom(prim.type);
    }
    return;
  }
  // asset rows → spawn GLB
  if (py >= _VR_ASSET_TOP && py < delTop) {
    const row = Math.floor((py - _VR_ASSET_TOP) / _VR_ROW);
    const asset = _vrPaletteAssets[_vrPalettePage * _VR_PAGE + row];
    if (!asset) return;
    _vrFlashPaletteCell(8, _VR_ASSET_TOP + row * _VR_ROW + 4, _VR_W - 16, _VR_ROW - 8);
    if (typeof spawnAssetIntoRoom === 'function') spawnAssetIntoRoom(asset.url, asset.filename);
    return;
  }
}

// Brief green flash on a palette cell to acknowledge a tap, then redraw.
function _vrFlashPaletteCell(x, y, w, h) {
  try {
    const ctx = _vrPaletteCanvas.getContext('2d');
    ctx.fillStyle = 'rgba(16,185,129,0.45)'; ctx.fillRect(x, y, w, h);
    if (_vrPaletteTex) _vrPaletteTex.needsUpdate = true;
    setTimeout(() => { if (_vrPalette) _drawVRPalette(); }, 150);
  } catch (e) {}
}
// JELLY FORGE PATCHES
let npcBotsActive = false;
(function(){
  var attempts = 0;
  var BROWN_MIN = 0x6B5000, BROWN_MAX = 0xC4A060;
  var h = setInterval(function(){
    attempts++;
    if (typeof builderScene !== "undefined" && builderScene) {
      var hidden = 0;
      builderScene.traverse(function(o) {
        var name = (o.name || "").toLowerCase();
        var isGrid = o instanceof THREE.GridHelper || o instanceof THREE.PolarGridHelper;
        var isFloor = name.indexOf("grid") >= 0 || name.indexOf("floor") >= 0 || name.indexOf("ground") >= 0 || name.indexOf("plane") >= 0;
        var isTagged = o.userData && (o.userData.isDefaultFloor || o.userData.isEnvironmentDefault);
        var isPlane = o.isMesh && o.geometry && o.geometry.type === "PlaneGeometry" && o.position.y < 0.5 && o.scale.x > 5;
        // Color-based detection: brown tones
        var isBrown = false;
        if (o.isMesh && o.material && o.material.color) {
          var hex = o.material.color.getHex();
          isBrown = (hex >= BROWN_MIN && hex <= BROWN_MAX);
        }
        if (isGrid || isFloor || isTagged || isPlane || isBrown) {
          o.visible = false;
          hidden++;
        }
      });
      if (hidden > 0 || attempts > 50) {
        clearInterval(h);
        if (attempts > 1) console.log("[X1] Floor nuke: " + hidden + " objects hidden in " + attempts + " sweeps");
      }
    }
  }, 300);
})();
var _gridEditingActive=false;
// Grid stays OFF always — only shows if user loads/creates a floor object
setInterval(function(){
  if(typeof builderScene==="undefined"||!builderScene)return;
  if(!_gridEditingActive)return;
  var o=document.getElementById("jelly-outliner");
  var ov=o&&getComputedStyle(o).display!=="none"&&o.style.transform!=="translateX(-340px)"&&o.style.transform!=="translateX(-320px)";
  var em=typeof roomEditMode!=="undefined"&&roomEditMode;
  if(!ov&&!em){builderScene.traverse(function(obj){if(obj instanceof THREE.GridHelper||obj.name==="default-grid-floor"||(obj.userData&&obj.userData.isDefaultFloor))obj.visible=false;});_gridEditingActive=false;}
},2000);
window.toggleGrid=function(){
  if(typeof builderScene==="undefined"||!builderScene)return;
  var toggled=0, anyVisible=false;
  builderScene.traverse(function(o){
    var name=(o.name||"").toLowerCase();
    var isGrid=o instanceof THREE.GridHelper||o instanceof THREE.PolarGridHelper;
    var isPlane=o.isMesh&&o.geometry&&o.geometry.type==="PlaneGeometry"&&o.position.y<0.5&&o.scale.x>5;
    var isFloor=name.indexOf("grid")>=0||name.indexOf("floor")>=0||name.indexOf("ground")>=0;
    var isTagged=o.userData&&(o.userData.isDefaultFloor||o.userData.isEnvironmentDefault);
    var isBrown=o.isMesh&&o.material&&o.material.color&&(function(){var h=o.material.color.getHex();return h>=0x6B5000&&h<=0xC4A060;})();
    if(isGrid||isFloor||isTagged||isPlane||isBrown){o.visible=!o.visible;toggled++;if(o.visible)anyVisible=true;}
  });
  // Visual feedback on checkbox
  var cb=document.getElementById('env-grid-toggle');
  if(cb){cb.checked=anyVisible;var lbl=cb.parentNode&&cb.parentNode.querySelector('span');if(lbl){lbl.textContent=anyVisible?'ON':'OFF';lbl.style.color=anyVisible?'#55bb77':'#cc5555';lbl.style.transition='color 0.3s';setTimeout(function(){lbl.style.color=anyVisible?'#55bb77':'#888';},600);}}
  try{localStorage.setItem('wt-grid-visible',anyVisible?'1':'0');}catch(e){}
  console.log('[X1] Grid toggled: '+toggled+' objects, visible='+anyVisible);
  return toggled;
};
window.toggleRoomToolsPanel=function(){var p=document.getElementById("room-tools-panel");if(!p)return;if(p.style.display!=="none"){p.style.display="none";}else{p.style.display="flex";p.style.left="auto";p.style.right="8px";p.style.top="56px";p.style.zIndex="7990";}};
window.saveRoomScene=function(){if(typeof currentRoomSlug==="undefined"||!currentRoomSlug||typeof builderScene==="undefined"||!builderScene){alert("Enter a room first.");return;}var btn=document.querySelector(".jelly-save-btn");if(btn)btn.textContent="...";var sd={entities:[],enviro:{},savedAt:new Date().toISOString()};if(builderScene.background&&builderScene.background.isColor)sd.enviro.bgColor="#"+builderScene.background.getHexString();if(builderScene.backgroundIntensity!==undefined)sd.enviro.intensity=builderScene.backgroundIntensity;if(builderScene.fog)sd.enviro.fog={density:builderScene.fog.density,color:"#"+builderScene.fog.color.getHexString()};builderScene.traverse(function(obj){if(obj===builderScene)return;if(obj.userData&&obj.userData.isDefaultFloor)return;if(obj.name&&(obj.name.indexOf("jelly-")===0||obj.name.indexOf("percy-")===0||obj.name.indexOf("drxr-")===0))return;var e={name:obj.name||"Unnamed",type:obj.type,uuid:obj.uuid,position:{x:obj.position.x,y:obj.position.y,z:obj.position.z},rotation:{x:obj.rotation.x,y:obj.rotation.y,z:obj.rotation.z},scale:{x:obj.scale.x,y:obj.scale.y,z:obj.scale.z},visible:obj.visible};if(obj.isMesh&&obj.material){var m=Array.isArray(obj.material)?obj.material[0]:obj.material;e.color=m.color?"#"+m.color.getHexString():"#fff";e.roughness=m.roughness;e.metalness=m.metalness;}if(obj.isLight){e.lightType=obj.isPointLight?"point":obj.isSpotLight?"spot":"directional";e.intensity=obj.intensity;}sd.entities.push(e);});var token=localStorage.getItem("vps_token");fetch("/api/rooms/"+currentRoomSlug+"/scene",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(sd)}).then(function(r){return r.json();}).then(function(){if(btn){btn.textContent="SAVED";btn.style.background="linear-gradient(135deg,#22aa22,#116611,#188818)";btn.style.borderColor="#44ff4488";}try{localStorage.setItem("wt-scene-backup-"+currentRoomSlug,JSON.stringify(sd));}catch(e){}setTimeout(function(){if(btn){btn.textContent="SAVE";btn.style.background="";btn.style.borderColor="";}},2000);}).catch(function(){if(btn){btn.textContent="ERR";btn.style.background="linear-gradient(135deg,#ff8800,#884400,#aa5500)";}try{localStorage.setItem("wt-scene-backup-"+currentRoomSlug,JSON.stringify(sd));}catch(e){}setTimeout(function(){if(btn){btn.textContent="SAVE";btn.style.background="";btn.style.borderColor="";}},3000);});};
document.addEventListener("keydown",function(e){if((e.ctrlKey||e.metaKey)&&e.key==="s"){e.preventDefault();if(typeof saveRoomScene==="function")saveRoomScene();}});
window.refreshScene=function(){if(typeof builderScene==="undefined"||!builderScene)return;if(!confirm("CLEAR ENTIRE SCENE?"))return;var pu=new Set();if(typeof _localPlayer!=="undefined"&&_localPlayer){pu.add(_localPlayer.uuid);_localPlayer.traverse(function(c){pu.add(c.uuid);});}if(typeof remoteAvatars!=="undefined"){Object.values(remoteAvatars).forEach(function(av){if(av.mesh){pu.add(av.mesh.uuid);av.mesh.traverse(function(c){pu.add(c.uuid);});}});}var tr=[];builderScene.traverse(function(obj){if(obj===builderScene||pu.has(obj.uuid))return;tr.push(obj);});tr.forEach(function(obj){if(obj.parent)obj.parent.remove(obj);if(obj.geometry)obj.geometry.dispose();if(obj.material){var m=obj.material;if(Array.isArray(m))m.forEach(function(x){x.dispose();});else m.dispose();}});if(builderScene.fog)builderScene.fog=null;setTimeout(function(){if(window.JellyEnvironment)window.JellyEnvironment.apply(builderScene,"spaceship");},500);if(window.JellyOutliner&&window.JellyOutliner.refresh)setTimeout(function(){window.JellyOutliner.refresh();},600);};
window.toggleEnviroPanel=function(){var p=document.getElementById("enviro-panel");if(!p)return;p.style.display=p.style.display==="block"?"none":"block";};
window.applyEnviroHDRI=function(){if(typeof builderScene==="undefined"||!builderScene)return;var url=document.getElementById("env-hdri-url").value.trim();if(!url)return;if(typeof THREE!=="undefined"&&THREE.RGBELoader){new THREE.RGBELoader().load(url,function(tex){tex.mapping=THREE.EquirectangularReflectionMapping;builderScene.background=tex;builderScene.environment=tex;});}};
window.updateEnviroRotation=function(val){if(builderScene&&builderScene.backgroundRotation)builderScene.backgroundRotation.y=parseFloat(val)*Math.PI/180;};
window.updateEnviroIntensity=function(val){if(builderScene){builderScene.backgroundIntensity=parseFloat(val);builderScene.environmentIntensity=parseFloat(val);}};
window.updateEnviroBlur=function(val){};
window.updateEnviroOffset=function(){};
window.toggleEnviroFog=function(on){var o=document.getElementById("env-fog-opts");if(o)o.style.display=on?"block":"none";};
window.updateEnviroFog=function(){if(!builderScene)return;var on=document.getElementById("env-fog-toggle");if(!on||!on.checked){builderScene.fog=null;return;}var d=parseFloat(document.getElementById("env-fog-density").value);var c=document.getElementById("env-fog-color").value;builderScene.fog=new THREE.FogExp2(c,d);};
window.updateEnviroBG=function(val){if(builderScene)builderScene.background=new THREE.Color(val);};
window.applyEnviroPreset=function(p){if(!builderScene)return;if(p==="spaceship"){builderScene.background=new THREE.Color(0x050812);builderScene.fog=null;if(window.JellyEnvironment)window.JellyEnvironment.apply(builderScene,"spaceship");}if(p==="cosmic"){builderScene.background=new THREE.Color(0x050510);if(window.JellyEnvironment)window.JellyEnvironment.apply(builderScene,"cosmic");}if(p==="default"){builderScene.background=new THREE.Color(0x111122);builderScene.fog=null;}if(p==="clear"){builderScene.background=new THREE.Color(0x000000);builderScene.fog=null;builderScene.environment=null;}};
var _uploadAudioCtx=null;
function _playJuicySound(type){try{if(!_uploadAudioCtx)_uploadAudioCtx=(window.Audiobus&&window.Audiobus.ctx())||new(window.AudioContext||window.webkitAudioContext)();var ctx=_uploadAudioCtx;var osc=ctx.createOscillator();var gain=ctx.createGain();osc.connect(gain);gain.connect(ctx.destination);if(type==="click"){osc.type="sine";osc.frequency.setValueAtTime(600,ctx.currentTime);osc.frequency.linearRampToValueAtTime(200,ctx.currentTime+0.15);gain.gain.setValueAtTime(0.1,ctx.currentTime);gain.gain.linearRampToValueAtTime(0,ctx.currentTime+0.2);osc.start();osc.stop(ctx.currentTime+0.2);}else if(type==="success"){osc.type="triangle";osc.frequency.setValueAtTime(523,ctx.currentTime);osc.frequency.setValueAtTime(659,ctx.currentTime+0.1);osc.frequency.setValueAtTime(784,ctx.currentTime+0.2);gain.gain.setValueAtTime(0.08,ctx.currentTime);gain.gain.linearRampToValueAtTime(0,ctx.currentTime+0.5);osc.start();osc.stop(ctx.currentTime+0.5);}}catch(e){}}
window.uploadEnviroFile=function(){_playJuicySound("click");var input=document.createElement("input");input.type="file";input.accept=".hdr,.exr,.mp4,.mp3,.wav,.png,.jpg,.glb,.gltf";input.onchange=function(e){var file=e.target.files[0];if(!file)return;var objUrl=URL.createObjectURL(file);var ext=file.name.split(".").pop().toLowerCase();document.getElementById("env-hdri-url").value=objUrl;if(ext==="hdr"||ext==="exr"){if(window.builderScene&&typeof THREE!=="undefined"&&THREE.RGBELoader){new THREE.RGBELoader().load(objUrl,function(tex){tex.mapping=THREE.EquirectangularReflectionMapping;window.builderScene.background=tex;window.builderScene.environment=tex;});}_playJuicySound("success");}};input.click();};

// ═══ X1: SAVE CONFIRMATION TOAST ═══
window.showSaveToast = function(objCount, lightCount, hdriName, scriptCount) {
  // Remove existing toast
  var existing = document.getElementById('save-toast');
  if (existing) existing.remove();

  var toast = document.createElement('div');
  toast.id = 'save-toast';
  toast.innerHTML = '<span style="font-size:18px;">✅</span> Saved: <b>' + (objCount||0) + '</b> objects, <b>' + (lightCount||0) + '</b> lights' + (hdriName ? ', HDRI: <b>' + hdriName + '</b>' : '') + (scriptCount ? ', <b>' + scriptCount + '</b> scripts' : '');
  toast.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:rgba(8,9,10,0.95);border:1px solid #55bb77;border-radius:8px;padding:10px 20px;color:#f7f8f8;font-size:11px;font-family:monospace;z-index:99999;animation:saveToastIn 0.4s ease, saveToastOut 0.5s 2.5s ease forwards;pointer-events:none;';
  document.body.appendChild(toast);
  setTimeout(function(){ if (toast.parentNode) toast.remove(); }, 3200);
};

// Wrap saveRoomScene to auto-toast
if (typeof window.saveRoomScene === 'function') {
  var _origSave = window.saveRoomScene;
  window.saveRoomScene = function() {
    var result = _origSave.apply(this, arguments);
    try {
      var objCount = 0, lightCount = 0;
      if (typeof builderScene !== 'undefined' && builderScene) {
        builderScene.traverse(function(o) {
          if (o.isMesh) objCount++;
          if (o.isLight) lightCount++;
        });
      }
      window.showSaveToast(objCount, lightCount, null, 0);
    } catch(e) { console.warn('Save toast error:', e); }
    return result;
  };
}
