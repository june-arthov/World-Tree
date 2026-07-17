/* no-login.js — purge the login + agent entry points from the public front door.
 * Owner's call (2026-07-16): the site opens freely, no login wall, no agent. Isolated
 * add-on injected on the catch-all so it needs no edits to the big portal SPA. Reversible
 * by dropping the inject.
 */
(function () {
  'use strict';
  function purge() {
    // drop the login view entirely
    var lv = document.getElementById('login-view'); if (lv) lv.remove();
    // hide any control that navigates to login (buttons use onclick="router.navigate('login')")
    document.querySelectorAll('[onclick*="login"]').forEach(function (el) { el.style.display = 'none'; });
    // hide any stray links to /login or /agent
    document.querySelectorAll('a[href*="/login"], a[href*="/agent"], a[href*="#login"]').forEach(function (a) { a.style.display = 'none'; });
    // if we somehow landed on the login hash, bounce home
    if ((location.hash || '').replace('#', '') === 'login') { location.hash = 'landing'; }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', purge);
  else purge();
  // in-app hash routing can't be caught by nginx — bounce #login here
  window.addEventListener('hashchange', function () {
    if ((location.hash || '').replace('#', '') === 'login') location.hash = 'landing';
  });
})();
