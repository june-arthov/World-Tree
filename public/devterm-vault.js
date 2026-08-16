/* devterm-vault.js — THE MEMORY VAULT, EMBODIED IN THE TERMINAL.
 *
 * The vault is markdown on disk. Markdown on disk is storage, not memory — you only feel it
 * as memory when you can SEE what is remembered, follow how it connects, and add to it
 * without leaving what you were doing. That is what this panel is.
 *
 * Vault pattern: Jared Rhodenizer's AI Memory Vault
 * (https://github.com/jaredrhod/ai-memory-vault, CC BY-NC-SA 4.0). Idea credited; this panel
 * and the service behind it are ours.
 *
 * ─── HOUSE RULES THIS FOLLOWS (CLAUDE.md, learned the hard way here) ─────────────
 * · Registers with DevtermLayers rather than inventing a fifth panel framework or picking a
 *   z-index by taste — the repo already lost a day to a 10-way z-index war.
 * · Injected into the ttyd page by nginx sub_filter, like every other devterm-* module.
 * · Null-guards every global. `typeof x !== 'undefined'` is WRONG here (typeof null is not
 *   'undefined'), so truthiness is checked.
 * · 44px minimum touch targets — master works from a phone and drops are constant.
 * · Collapsed by default: a terminal is for the terminal. Memory should be one tap away, not
 *   in the way.
 *
 * ─── WHAT IT SHOWS, AND WHY EACH PART EARNS ITS SPACE ────────────────────────────
 * · NOTES by folder — what is remembered.
 * · BACKLINKS on every note — computed, never authored, because a hand-kept list rots on the
 *   first rename. Opening a note and seeing who points at it is most of why a vault beats a
 *   pile of files.
 * · WANTED — links to notes nobody has written yet. A broken link is a to-do list, and this
 *   is the only place in the system that treats absence as a prompt rather than an error.
 * · SEARCH with the matching line, not just the filename, so you can judge a hit without
 *   opening it.
 * · JOT — append a line to today's daily note without leaving the terminal. Append-only by
 *   design: a write that silently replaces a day's log is the same loss as a reset eating
 *   untracked files.
 */
(function (root) {
  'use strict';

  // ── pure helpers, node-testable (`node public/devterm-vault.js`) ───────────────────────
  function todayNote(d) {
    const dt = d || new Date();
    const p = (n) => String(n).padStart(2, '0');
    return '01 - Daily Notes/' + dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate()) + '.md';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  // folder "04 - Systems" -> "Systems"; the numeric prefix orders the vault, it is not a name
  function pretty(folder) { return String(folder || '').replace(/^\d+\s*-\s*/, '') || 'root'; }

  if (typeof document === 'undefined') {
    const API = { todayNote: todayNote, esc: esc, pretty: pretty };
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (root && !root.DevtermVault) root.DevtermVault = API;
    return;
  }

  const CSS = `
  /* Z-INDEX: DELIBERATELY SUBORDINATE, NOT ESCALATED. Measured on the live page, the existing
   * HUD already sits at 2147483646 — the z-index war reached max int long before I arrived,
   * and CLAUDE.md records a day lost to exactly that. So this panel takes 2147483644: ABOVE
   * dt-frame (…640) so it is visible over the terminal, and BELOW dt-pod (…645) and
   * dt-mobile-bar (…646) so it can never cover somebody else's controls. Losing on purpose is
   * the only move that does not make the war worse.
   *
   * And because it sits below them, it also moves OUT OF THEIR WAY: top clears the 134px-tall
   * dt-pod at top-right, bottom clears the 89px dt-mobile-bar. Both offsets are measured from
   * the live page, not guessed. */
  #dtv-tab{position:fixed;right:0;top:46%;transform:translateY(-50%);z-index:2147483644;
    min-width:44px;min-height:52px;padding:8px 10px;border:1px solid rgba(140,220,255,.32);
    border-right:0;border-radius:12px 0 0 12px;background:rgba(6,10,16,.92);color:#bfe4ff;
    font:600 15px/1.1 ui-monospace,monospace;cursor:pointer;backdrop-filter:blur(6px);
    display:flex;align-items:center;justify-content:center;letter-spacing:.02em}
  #dtv-tab:hover{background:rgba(12,22,34,.97);color:#e8f6ff}
  #dtv{position:fixed;right:0;top:156px;bottom:100px;width:min(430px,100vw);z-index:2147483644;
    border-radius:12px 0 0 12px;
    background:rgba(5,8,13,.97);border-left:1px solid rgba(140,220,255,.22);
    backdrop-filter:blur(9px);display:none;flex-direction:column;
    font:13px/1.55 ui-sans-serif,system-ui,sans-serif;color:#dbe7f5}
  #dtv.on{display:flex}
  #dtv header{padding:11px 13px;border-bottom:1px solid rgba(140,220,255,.16);
    display:flex;gap:9px;align-items:center;flex:0 0 auto}
  #dtv header b{font:600 13px/1.2 ui-monospace,monospace;color:#bfe4ff;letter-spacing:.03em}
  #dtv header .sp{flex:1}
  #dtv button{min-height:44px;min-width:44px;padding:0 11px;border-radius:9px;cursor:pointer;
    border:1px solid rgba(140,220,255,.26);background:rgba(12,20,30,.9);color:#cfe6f8;
    font:13px ui-sans-serif,system-ui,sans-serif}
  #dtv button:hover{background:rgba(20,34,48,.95);color:#fff}
  #dtv input,#dtv textarea{width:100%;padding:11px;min-height:44px;border-radius:9px;
    border:1px solid rgba(140,220,255,.22);background:rgba(3,6,10,.92);color:#e8f2ff;
    font:13px ui-sans-serif,system-ui,sans-serif}
  #dtv .body{flex:1 1 auto;overflow:auto;padding:12px 13px;-webkit-overflow-scrolling:touch}
  #dtv .grp{margin:0 0 6px;font:600 10.5px/1.6 ui-monospace,monospace;letter-spacing:.12em;
    text-transform:uppercase;color:#6f8299}
  #dtv .note{display:block;width:100%;text-align:left;padding:10px 11px;margin-bottom:6px;
    border-radius:10px;border:1px solid rgba(140,220,255,.14);background:rgba(10,16,24,.7);
    color:#dbe7f5;cursor:pointer;min-height:44px}
  #dtv .note:hover{border-color:rgba(140,220,255,.4);background:rgba(16,26,38,.9)}
  #dtv .note .t{font-weight:600;color:#eaf4ff}
  #dtv .note .m{font:10.5px ui-monospace,monospace;color:#6f8299;margin-top:2px}
  #dtv .want{display:inline-block;margin:0 5px 5px 0;padding:7px 10px;min-height:44px;
    line-height:30px;border-radius:999px;border:1px dashed rgba(255,207,122,.5);
    color:#ffcf7a;font:11px ui-monospace,monospace;background:rgba(40,30,10,.35)}
  #dtv pre.md{white-space:pre-wrap;word-break:break-word;font:12px/1.65 ui-monospace,monospace;
    color:#cfdcea;margin:0}
  #dtv .lnk{display:inline-block;margin:0 5px 5px 0;padding:6px 10px;min-height:44px;
    line-height:32px;border-radius:999px;border:1px solid rgba(140,220,255,.3);
    background:rgba(10,20,30,.8);color:#bfe4ff;cursor:pointer;font:11px ui-monospace,monospace}
  #dtv .hit{padding:9px 10px;margin-bottom:6px;border-left:2px solid rgba(140,220,255,.45);
    background:rgba(10,16,24,.6);border-radius:0 8px 8px 0;cursor:pointer}
  #dtv .hit .l{font:10.5px ui-monospace,monospace;color:#93a7bd;margin-top:3px}
  #dtv .foot{flex:0 0 auto;padding:9px 13px;border-top:1px solid rgba(140,220,255,.16);
    font:10px ui-monospace,monospace;color:#5d6f84}
  @media (max-width:520px){ #dtv{width:100vw;top:150px;bottom:96px;border-radius:12px 12px 0 0} }
  `;

  function el(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  const api = (p) => fetch(p, { credentials: 'same-origin' }).then((r) => r.json());

  function mount() {
    if (document.getElementById('dtv')) return;
    const style = el('style'); style.textContent = CSS; document.head.appendChild(style);

    const tab = el('button'); tab.id = 'dtv-tab'; tab.textContent = '🧠'; tab.title = 'memory vault';
    const panel = el('div'); panel.id = 'dtv';

    const head = el('header');
    const title = el('b', null, 'VAULT');
    const count = el('span'); count.style.cssText = 'font:10.5px ui-monospace,monospace;color:#6f8299';
    const sp = el('span', 'sp');
    const jotBtn = el('button', null, '✎'); jotBtn.title = 'jot to today';
    const close = el('button', null, '✕');
    head.append(title, count, sp, jotBtn, close);

    const search = el('div');
    search.style.cssText = 'padding:10px 13px 0;flex:0 0 auto';
    const input = el('input'); input.placeholder = 'search the vault…'; input.type = 'search';
    search.appendChild(input);

    const body = el('div', 'body');
    const foot = el('div', 'foot',
      'vault pattern: <a href="https://github.com/jaredrhod/ai-memory-vault" target="_blank" '
      + 'rel="noopener" style="color:#7fb6d8">Jared Rhodenizer</a> · CC BY-NC-SA 4.0');

    panel.append(head, search, body, foot);
    document.body.appendChild(tab);
    document.body.appendChild(panel);

    const open = (on) => { panel.classList.toggle('on', on); if (on) showIndex(); };
    tab.onclick = () => open(!panel.classList.contains('on'));
    close.onclick = () => open(false);

    /* Registering with the existing layer registry rather than inventing another one, and
     * failing silently if it is absent — this panel must work on a page where the registry
     * has not loaded, not throw and take the rest of the HUD down with it. */
    try {
      if (root.DevtermLayers && typeof root.DevtermLayers.register === 'function') {
        root.DevtermLayers.register({ id: 'dtv', name: '🧠 Memory Vault', el: panel, tier: 'front' });
        /* THE REGISTRY'S TIERS PREDATE THE MAX-INT HUD, so registering alone makes a panel
         * INVISIBLE. register() writes inline z-index 999996 for tier 'front', but dt-pod,
         * dt-frame and dtc-stage now sit at 2147483630-646 — measured, not assumed. The result
         * was this panel rendering UNDERNEATH the compositor's wallpaper image: hit-testing
         * found an <img> over the middle of it while the header alone stayed clickable.
         *
         * So the tier is re-asserted afterwards rather than fought at source: registering keeps
         * the panel visible in LAYER STACK (good citizenship), and this line keeps it on screen.
         * Patching devterm-layers.js myself would be editing another agent's module to fix a
         * drift they may already be handling — reported to them instead. */
        panel.style.zIndex = '2147483644';
        tab.style.zIndex = '2147483644';
      }
    } catch (e) { /* a HUD registry is a nicety, never a dependency */ }

    function showIndex() {
      body.innerHTML = '<div class="grp">loading…</div>';
      api('/api/vault').then((j) => {
        if (!j || j.error) { body.innerHTML = '<div class="grp">vault unavailable</div>'; return; }
        count.textContent = j.count + ' notes';
        body.innerHTML = '';
        const groups = {};
        (j.notes || []).forEach((n) => { (groups[n.folder || ''] = groups[n.folder || ''] || []).push(n); });
        Object.keys(groups).sort().forEach((f) => {
          body.appendChild(el('div', 'grp', esc(pretty(f))));
          groups[f].forEach((n) => {
            const b = el('button', 'note',
              '<div class="t">' + esc(n.title) + '</div>'
              + '<div class="m">' + (n.type ? esc(n.type) + ' · ' : '')
              + n.links + ' link' + (n.links === 1 ? '' : 's')
              + ' · ' + esc(String(n.updated).slice(0, 10)) + '</div>');
            b.onclick = () => showNote(n.path);
            body.appendChild(b);
          });
        });
        if ((j.wanted || []).length) {
          body.appendChild(el('div', 'grp', 'wanted — linked, not yet written'));
          const wrap = el('div');
          j.wanted.forEach((w) => wrap.appendChild(
            el('span', 'want', esc(w.name) + ' ×' + w.referencedBy)));
          body.appendChild(wrap);
        }
      }).catch(() => { body.innerHTML = '<div class="grp">vault unreachable</div>'; });
    }

    function showNote(p) {
      body.innerHTML = '<div class="grp">opening…</div>';
      api('/api/vault/note?path=' + encodeURIComponent(p)).then((j) => {
        if (!j || j.error) { body.innerHTML = '<div class="grp">' + esc((j && j.error) || 'failed') + '</div>'; return; }
        body.innerHTML = '';
        const back = el('button'); back.textContent = '← all notes';
        back.style.cssText = 'margin-bottom:10px';
        back.onclick = showIndex;
        body.appendChild(back);
        body.appendChild(el('div', 'grp', esc(pretty(p.split('/')[0]))));
        const pre = el('pre', 'md'); pre.textContent = j.text || '';
        body.appendChild(pre);

        if ((j.links || []).length) {
          body.appendChild(el('div', 'grp', 'links to'));
          const w = el('div');
          j.links.forEach((l) => {
            const c = el('span', 'lnk', esc(l.name) + (l.path ? '' : ' ·wanted'));
            if (l.path) c.onclick = () => showNote(l.path);
            else c.style.opacity = '.55';
            w.appendChild(c);
          });
          body.appendChild(w);
        }
        // the half a plain file system cannot give you
        body.appendChild(el('div', 'grp', 'referenced by'));
        if ((j.backlinks || []).length) {
          const w = el('div');
          j.backlinks.forEach((b) => {
            const c = el('span', 'lnk', esc(b.title));
            c.onclick = () => showNote(b.path);
            w.appendChild(c);
          });
          body.appendChild(w);
        } else {
          body.appendChild(el('div', 'grp', 'nothing points here yet'));
        }
      }).catch(() => { body.innerHTML = '<div class="grp">failed to open</div>'; });
    }

    let t = null;
    input.addEventListener('input', () => {
      clearTimeout(t);
      const q = input.value.trim();
      if (q.length < 2) { showIndex(); return; }
      t = setTimeout(() => {
        api('/api/vault/search?q=' + encodeURIComponent(q)).then((j) => {
          body.innerHTML = '';
          body.appendChild(el('div', 'grp', (j.count || 0) + ' note(s) matching "' + esc(q) + '"'));
          (j.hits || []).forEach((h) => {
            const d = el('div', 'hit',
              '<div class="t"><b>' + esc(h.title) + '</b></div>'
              + (h.matches || []).map((m) => '<div class="l">' + m.line + ': ' + esc(m.text) + '</div>').join(''));
            d.onclick = () => showNote(h.path);
            body.appendChild(d);
          });
        }).catch(() => {});
      }, 180);
    });

    jotBtn.onclick = () => {
      body.innerHTML = '';
      body.appendChild(el('div', 'grp', 'jot → ' + esc(todayNote())));
      const ta = el('textarea'); ta.rows = 5;
      ta.placeholder = 'what happened, what you learned, what is next…';
      body.appendChild(ta);
      const row = el('div'); row.style.cssText = 'display:flex;gap:8px;margin-top:9px';
      const save = el('button', null, 'append');
      const cancel = el('button', null, 'cancel');
      row.append(save, cancel); body.appendChild(row);
      const msg = el('div', 'grp'); body.appendChild(msg);
      cancel.onclick = showIndex;
      save.onclick = () => {
        const text = ta.value.trim();
        if (!text) return;
        const stamp = new Date().toISOString().slice(11, 16);
        save.disabled = true; msg.textContent = 'saving…';
        fetch('/api/vault/note', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ path: todayNote(), text: '- **' + stamp + '** — ' + text }),
        }).then((r) => r.json().then((j) => ({ ok: r.ok, j }))).then((o) => {
          save.disabled = false;
          // writes require owner auth by design — say so plainly instead of failing silently
          msg.textContent = o.ok ? 'appended to today' :
            (o.j && o.j.error === 'unauthorized' ? 'sign in as owner to write' : 'write refused');
          if (o.ok) setTimeout(showIndex, 700);
        }).catch(() => { save.disabled = false; msg.textContent = 'write failed'; });
      };
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();

  root.DevtermVault = { todayNote: todayNote, esc: esc, pretty: pretty, mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
