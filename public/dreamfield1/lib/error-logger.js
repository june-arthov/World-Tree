/* error-logger.js — a global error catcher that reports the FULL stack (not just the message),
   so an intermittent race can be pinned to the exact file+line the next time it fires. Load this
   EARLY (first script). Surfaces the error in a red HUD badge too, so it's visible without devtools.
*/
(function () {
  'use strict';
  function report(where, err) {
    var msg = err && (err.stack || err.message || String(err));
    try { console.error('[err:' + where + ']', msg); } catch (e) {}
    try {
      var b = document.getElementById('df-err');
      if (!b) {
        b = document.createElement('div');
        b.id = 'df-err';
        b.style.cssText = 'position:fixed;right:12px;bottom:56px;z-index:2147483600;max-width:55vw;background:rgba(30,8,8,.96);border:1px solid #804040;border-radius:8px;padding:7px 11px;color:#e8c8c8;font:10px ui-monospace,monospace;white-space:pre-wrap;';
        document.body.appendChild(b);
      }
      b.textContent = '[err] ' + msg;
    } catch (e) {}
  }
  window.addEventListener('error', function (e) { report('window', e.error || e.message); });
  window.addEventListener('unhandledrejection', function (e) { report('promise', e.reason); });
})();
