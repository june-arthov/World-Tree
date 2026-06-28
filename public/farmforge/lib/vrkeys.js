/* vrkeys.js — on-screen / OpenXR keyboard for the in-scene console (plan 20 DTD1).
 * So a dreamer on mobile or in flat-VR can type into the live terminal without a physical
 * keyboard. Pure UI: each key calls onKey(seq) with the raw byte(s) xterm wants (term.input).
 * The host (devpanel) wires onKey -> the same-origin iframe's window.term.input(seq,true).
 *   VRKeys.mount({ onKey, toast }) -> { toggle(), show(), hide(), el }
 */
(function (root) {
  'use strict';
  // rows of [label, sequence] — sequence is what gets fed to term.input
  var ROWS = [
    [['1','1'],['2','2'],['3','3'],['4','4'],['5','5'],['6','6'],['7','7'],['8','8'],['9','9'],['0','0'],['-','-']],
    [['q','q'],['w','w'],['e','e'],['r','r'],['t','t'],['y','y'],['u','u'],['i','i'],['o','o'],['p','p'],['/','/']],
    [['a','a'],['s','s'],['d','d'],['f','f'],['g','g'],['h','h'],['j','j'],['k','k'],['l','l'],['.','.']],
    [['z','z'],['x','x'],['c','c'],['v','v'],['b','b'],['n','n'],['m','m'],['_','_'],[':',':']]
  ];
  var SPECIAL = [
    ['⇧','shift'],['⌫','\x7f'],['Tab','\t'],['Esc','\x1b'],['^C','\x03'],
    ['Space','space'],['↵ Enter','\r'],['←','\x1b[D'],['↑','\x1b[A'],['↓','\x1b[B'],['→','\x1b[C']
  ];

  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var onKey = opts.onKey || function(){}, toast = opts.toast || function(){};
    var shift = false;

    var css = document.createElement('style');
    css.textContent = [
      '#wt-kbd{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:2147483646;display:none;',
        'flex-direction:column;gap:4px;width:min(98vw,560px);background:rgba(8,12,20,.95);border:1px solid rgba(54,230,255,.4);',
        'border-radius:12px;padding:8px;box-shadow:0 12px 40px rgba(0,0,0,.6);font-family:ui-monospace,monospace;}',
      '#wt-kbd.show{display:flex;}',
      '#wt-kbd .r{display:flex;gap:4px;justify-content:center;}',
      '#wt-kbd button{flex:1;min-width:0;height:38px;border-radius:7px;border:1px solid #2a3850;background:#141c2a;color:#cfe9ff;',
        'font-size:15px;cursor:pointer;-webkit-tap-highlight-color:transparent;}',
      '#wt-kbd button:active{background:#1f3148;}',
      '#wt-kbd button.sp{flex:1.6;font-size:12px;color:#9fe6ff;} #wt-kbd button.space{flex:5;}',
      '#wt-kbd button.on{background:linear-gradient(#36e6ff,#2b7fd0);color:#042634;}'
    ].join('');
    document.head.appendChild(css);

    var el = document.createElement('div'); el.id = 'wt-kbd';
    function render(){
      var html = ROWS.map(function(row){
        return '<div class="r">' + row.map(function(k){
          var lab = shift ? k[0].toUpperCase() : k[0];
          return '<button data-s="' + (k[1].length===1 ? (shift?k[1].toUpperCase():k[1]) : k[1]) + '">' + lab + '</button>';
        }).join('') + '</div>';
      }).join('');
      html += '<div class="r">' + SPECIAL.map(function(k){
        var cls = k[1]==='space' ? 'sp space' : 'sp';
        return '<button class="' + cls + (k[1]==='shift'&&shift?' on':'') + '" data-s="' + k[1] + '">' + k[0] + '</button>';
      }).join('') + '</div>';
      el.innerHTML = html;
    }
    render();
    document.body.appendChild(el);

    el.addEventListener('click', function(e){
      var b = e.target.closest('button'); if (!b) return; var s = b.dataset.s;
      if (s === 'shift'){ shift = !shift; render(); return; }
      if (s === 'space') s = ' ';
      try { onKey(s); } catch (err) { toast('no terminal to type into yet'); }
      if (shift && s.length===1){ shift = false; render(); }   // one-shot shift
    });

    function show(){ el.classList.add('show'); } function hide(){ el.classList.remove('show'); }
    function toggle(){ el.classList.contains('show') ? hide() : show(); }
    return { toggle: toggle, show: show, hide: hide, el: el };
  }
  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.VRKeys = API;
})(typeof window !== 'undefined' ? window : globalThis);
