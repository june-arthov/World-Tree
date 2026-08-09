/* first-contact.js — Gate 02 of the Awakening Sequence: First Contact.
 * On a traveler's first arrival at the dashboard, Merlin (the real Claude API at
 * /api/merlin/ask) turns to face them and asks one thing: what do you want to make
 * real? Their answer is welcomed and crystallized into their first DreamSeed
 * (stored locally + handed to window.DreamseedRegistry if present) — so a new user
 * lands with intent instead of an empty dashboard.
 * Shows once (localStorage flag). Skippable. Wrapped so it can never block the app.
 */
(function () {
  'use strict';
  var FLAG = 'wt_first_contact_done';

  function userName() {
    try { var u = JSON.parse(localStorage.getItem('vps_user') || '{}'); return u.name || u.email || 'traveler'; }
    catch (e) { return 'traveler'; }
  }

  function mount() {
    try {
      if (localStorage.getItem(FLAG)) return;
      if (document.getElementById('fc-veil')) return;

      var style = document.createElement('style');
      style.textContent = [
        '#fc-veil{position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;',
        'background:radial-gradient(120% 90% at 50% 0%,rgba(36,26,85,.96),rgba(18,12,42,.98));backdrop-filter:blur(6px);',
        'font-family:system-ui,-apple-system,"Segoe UI",sans-serif;animation:fc-fade .5s ease}',
        '@keyframes fc-fade{from{opacity:0}to{opacity:1}}',
        '#fc-card{max-width:520px;width:90%;padding:34px 32px;border:1px solid #322561;border-radius:16px;',
        'background:linear-gradient(180deg,#1E1650,#161031);box-shadow:0 24px 80px rgba(0,0,0,.5);text-align:center;color:#ECE6FF}',
        '#fc-eyebrow{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.66rem;letter-spacing:.3em;',
        'text-transform:uppercase;color:#57E2CE;margin:0 0 14px}',
        '#fc-q{font-family:"Palatino Linotype",Palatino,Georgia,serif;font-size:1.7rem;line-height:1.2;margin:0 0 6px}',
        '#fc-sub{color:#9A8DC6;font-size:.95rem;margin:0 0 20px}',
        '#fc-input{width:100%;box-sizing:border-box;background:rgba(0,0,0,.28);border:1px solid #322561;border-radius:10px;',
        'color:#ECE6FF;font-size:1rem;padding:13px 15px;resize:vertical;min-height:74px;font-family:inherit}',
        '#fc-input:focus{outline:none;border-color:#F5BE4F}',
        '.fc-row{display:flex;gap:10px;margin-top:16px;justify-content:center}',
        '.fc-btn{font-family:ui-monospace,Menlo,monospace;font-size:.74rem;letter-spacing:.12em;text-transform:uppercase;',
        'border-radius:999px;padding:11px 20px;cursor:pointer;border:1px solid #322561;background:transparent;color:#9A8DC6}',
        '.fc-btn.go{background:#F5BE4F;border-color:#F5BE4F;color:#161031;font-weight:600}',
        '.fc-btn:disabled{opacity:.5;cursor:default}',
        '#fc-reply{margin-top:20px;padding:16px;border-left:2px solid #F5BE4F;background:rgba(245,190,79,.06);',
        'text-align:left;color:#D8D0F2;font-size:.98rem;line-height:1.55;display:none}',
        '#fc-seed{font-family:ui-monospace,Menlo,monospace;font-size:.66rem;letter-spacing:.16em;color:#57E2CE;margin-top:12px;display:none}'
      ].join('');
      document.head.appendChild(style);

      var veil = document.createElement('div');
      veil.id = 'fc-veil';
      veil.innerHTML =
        '<div id="fc-card" role="dialog" aria-modal="true" aria-label="First contact with Merlin">' +
        '<p id="fc-eyebrow">Gate 02 &middot; First Contact</p>' +
        '<h2 id="fc-q">What do you want to make real?</h2>' +
        '<p id="fc-sub">Xibu\'s bell led you here. Now Merlin, the dojo\'s Mythos Holder, is listening — your answer becomes your first DreamSeed.</p>' +
        '<textarea id="fc-input" placeholder="A place where my friends and I can…"></textarea>' +
        '<div id="fc-reply"></div><div id="fc-seed"></div>' +
        '<div class="fc-row">' +
        '<button class="fc-btn skip" id="fc-skip" type="button">Not yet</button>' +
        '<button class="fc-btn go" id="fc-go" type="button">Plant the seed</button>' +
        '</div></div>';
      document.body.appendChild(veil);

      var input = veil.querySelector('#fc-input');
      var go = veil.querySelector('#fc-go');
      var skip = veil.querySelector('#fc-skip');
      var reply = veil.querySelector('#fc-reply');
      var seedEl = veil.querySelector('#fc-seed');
      setTimeout(function () { try { input.focus(); } catch (e) {} }, 200);

      function close() { try { localStorage.setItem(FLAG, '1'); } catch (e) {} veil.remove(); }
      skip.addEventListener('click', close);

      go.addEventListener('click', function () {
        var vision = (input.value || '').trim();
        if (!vision) { input.focus(); return; }
        go.disabled = true; skip.disabled = true;
        go.textContent = 'Listening…';
        var prompt = 'A new traveler named ' + userName() + ' just arrived in the World-Tree. ' +
          'They want to make real: "' + vision + '". As Merlin, Supreme Architect and Mythos Holder, ' +
          'welcome them warmly in 2-3 sentences and name the first DreamSeed crystal for this project. ' +
          'End with: DREAMSEED: <a short evocative name>.';
        fetch('/api/merlin/ask', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: prompt, username: userName() })
        }).then(function (r) { return r.json(); }).then(function (d) {
          var txt = (d && (d.text || d.reply || d.message)) || 'Welcome, traveler. The lattice remembers you.';
          // This is somebody's FIRST contact with Merlin. Presenting a stored line as a living greeting
          // is the one place the lie costs most, so it is marked here too — quietly, but marked.
          if (d && d.fallback) txt += '\n\n— stored greeting · the live Merlin is offline';
          var name = (txt.match(/DREAMSEED:\s*(.+)$/im) || [])[1] || vision.slice(0, 32);
          txt = txt.replace(/DREAMSEED:\s*.+$/im, '').trim();
          reply.textContent = txt; reply.style.display = 'block';
          var seed = { id: 'seed-' + Date.now(), name: name.trim(), vision: vision, born: new Date().toISOString() };
          try { localStorage.setItem('wt_dreamseed', JSON.stringify(seed)); } catch (e) {}
          try { if (window.DreamseedRegistry && window.DreamseedRegistry._seed) window.DreamseedRegistry._seed.intent = vision; } catch (e) {}
          seedEl.textContent = '◈ DreamSeed planted · ' + seed.name; seedEl.style.display = 'block';
          go.textContent = 'Enter →'; go.disabled = false;
          go.onclick = close;
        }).catch(function () {
          reply.textContent = 'Merlin is meditating (offline) — your seed is saved. Welcome, ' + userName() + '.';
          reply.style.display = 'block';
          try { localStorage.setItem('wt_dreamseed', JSON.stringify({ vision: vision, born: new Date().toISOString() })); } catch (e) {}
          go.textContent = 'Enter →'; go.disabled = false; go.onclick = close;
        });
      });
    } catch (e) { if (window.console) console.warn('[first-contact] skipped:', e); }
  }

  // fire when the dashboard route becomes active
  function watch() {
    var view = document.getElementById('dashboard-view');
    if (!view) return;
    function check() { if (view.classList.contains('active')) setTimeout(mount, 600); }
    new MutationObserver(check).observe(view, { attributes: true, attributeFilter: ['class'] });
    check();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
  else watch();
})();
