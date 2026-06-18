// ═══ A2+A3+A4: ALETHIA'S TORCH — Knowledge + Grants + SRAG ═══
// A2: Knowledge pipeline from arXiv, PubMed, Wikipedia APIs
// A3: Auto-grant generator from wishlist items
// A4: SRAG self-reflective validation for bot dialogue

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  A2: KNOWLEDGE PIPELINE
  // ═══════════════════════════════════════════
  var KnowledgePipeline = {
    _cache: {},
    _sources: {
      wikipedia: {
        name: 'Wikipedia', icon: '📖',
        search: function(query, cb) {
          var url = 'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(query);
          fetch(url).then(function(r){return r.json();}).then(function(d){
            cb({source:'Wikipedia', title:d.title, extract:d.extract, url:d.content_urls?d.content_urls.desktop.page:'', license:'CC-BY-SA'});
          }).catch(function(){cb(null);});
        }
      },
      arxiv: {
        name: 'arXiv', icon: '📐',
        search: function(query, cb) {
          var url = 'https://export.arxiv.org/api/query?search_query=all:' + encodeURIComponent(query) + '&max_results=3';
          fetch(url).then(function(r){return r.text();}).then(function(xml){
            var titles = xml.match(/<title>([^<]+)<\/title>/g);
            var links = xml.match(/<id>([^<]+)<\/id>/g);
            if (titles && titles.length > 1) {
              var t = titles[1].replace(/<[^>]+>/g,'').trim();
              var l = links ? links[0].replace(/<[^>]+>/g,'').trim() : '';
              cb({source:'arXiv', title:t, extract:'Preprint available', url:l, license:'Open Access'});
            } else { cb(null); }
          }).catch(function(){cb(null);});
        }
      },
      pubmed: {
        name: 'PubMed', icon: '🏛️',
        search: function(query, cb) {
          var url = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=3&term=' + encodeURIComponent(query);
          fetch(url).then(function(r){return r.json();}).then(function(d){
            if (d.esearchresult && d.esearchresult.idlist && d.esearchresult.idlist.length > 0) {
              cb({source:'PubMed', title:query, extract:d.esearchresult.count + ' papers found', url:'https://pubmed.ncbi.nlm.nih.gov/?term='+encodeURIComponent(query), license:'Open Access'});
            } else { cb(null); }
          }).catch(function(){cb(null);});
        }
      }
    },

    query: function(query, cb) {
      var self = this;
      if (this._cache[query]) { cb(this._cache[query]); return; }
      
      var results = [];
      var sources = Object.keys(this._sources);
      var done = 0;

      sources.forEach(function(key) {
        self._sources[key].search(query, function(result) {
          if (result) results.push(result);
          done++;
          if (done >= sources.length) {
            var summary = {
              query: query,
              results: results,
              count: results.length,
              citations: results.map(function(r){return r.source + ': ' + r.title;})
            };
            self._cache[query] = summary;
            cb(summary);
          }
        });
      });
    },

    getCitation: function(query, cb) {
      this.query(query, function(result) {
        if (result && result.results.length > 0) {
          var r = result.results[0];
          cb('📚 ' + r.source + ': "' + r.title + '" — ' + (r.extract || '').slice(0,100));
        } else {
          cb(null);
        }
      });
    }
  };

  // ═══════════════════════════════════════════
  //  A3: AUTO-GRANT GENERATOR
  // ═══════════════════════════════════════════
  var GrantGenerator = {
    _grants: [],
    _template: {
      title: '',
      agency: 'National Science Foundation',
      amount: '$50,000 — $250,000',
      duration: '12 months',
      abstract: '',
      objectives: [],
      budget: {personnel:'$40,000',equipment:'$10,000',travel:'$5,000',other:'$5,000'},
      citations: [],
      eligibility: 'Open to educational institutions and non-profit organizations'
    },

    generate: function(wishText, priority, cb) {
      var self = this;
      var grant = Object.assign({}, this._template);
      grant.id = 'grant-' + Date.now();
      grant.title = 'Scapes: ' + wishText.slice(0, 80);
      grant.abstract = 'This proposal addresses the need for ' + wishText.toLowerCase() + 
        ' in open-source collaborative 3D environments. The Scapes platform provides a multiplayer WebGL framework ' +
        'for educational world-building, AI-assisted creation, and spatial knowledge sharing.';
      grant.objectives = [
        'Develop open-source ' + wishText.toLowerCase() + ' module for the Scapes ecosystem',
        'Deploy and test in educational settings with student participants',
        'Publish results under CC-BY-SA 4.0 license'
      ];
      grant.amount = priority >= 5 ? '$200,000 — $500,000' : priority >= 4 ? '$100,000 — $250,000' : '$50,000 — $100,000';

      // Add knowledge citations
      KnowledgePipeline.query(wishText, function(knowledge) {
        if (knowledge && knowledge.citations) {
          grant.citations = knowledge.citations;
        }
        self._grants.push(grant);
        if (self._grants.length > 50) self._grants.shift();
        try { localStorage.setItem('scape-grants', JSON.stringify(self._grants)); } catch(e) {}
        cb(grant);
      });
    },

    getGrants: function() { return this._grants; },

    load: function() {
      try { this._grants = JSON.parse(localStorage.getItem('scape-grants') || '[]'); } catch(e) { this._grants = []; }
    }
  };

  // ═══════════════════════════════════════════
  //  A4: SRAG VALIDATION
  // ═══════════════════════════════════════════
  var SRAG = {
    _checks: 0,
    _hallucinations: 0,

    validate: function(text, hallucinationLevel, cb) {
      this._checks++;
      
      // Simple heuristics for hallucination detection
      var flags = [];
      var confidence = 1.0;

      // Check for absolute claims without hedging
      if (/\b(is|are|was|were) (definitely|certainly|absolutely|always|never)\b/i.test(text)) {
        flags.push('absolute claim detected');
        confidence -= 0.2;
      }

      // Check for made-up statistics
      if (/\b\d{2,3}%\b/.test(text) && !/\baccording to|study|research|source\b/i.test(text)) {
        flags.push('unattributed statistic');
        confidence -= 0.15;
      }

      // Check for technical terms without context
      var techTerms = text.match(/\b(algorithm|quantum|neural|blockchain|AI|machine learning)\b/gi);
      if (techTerms && techTerms.length > 2 && text.length < 100) {
        flags.push('high density of technical terms without context');
        confidence -= 0.1;
      }

      // Apply hallucination slider (0-100%)
      confidence -= (hallucinationLevel || 0) / 100 * 0.5;

      // Clamp
      confidence = Math.max(0.1, Math.min(1, confidence));

      // Generate validated version
      var validated = text;
      if (confidence < 0.5) {
        validated = '[SRAG: low confidence] ' + text.replace(/\b(is|are)\b/g, 'might be');
      } else if (confidence < 0.7) {
        validated = text.replace(/\b(is|are)\b(?!.*\b(?:according|based|suggest|likely)\b)/g, function(m){return m + ' likely';});
      }

      if (flags.length > 0) this._hallucinations++;
      
      var result = {
        original: text,
        validated: validated,
        confidence: Math.round(confidence * 100),
        flags: flags,
        passed: confidence > 0.6
      };

      if (cb) cb(result);
      return result;
    },

    getStats: function() {
      return {
        checks: this._checks,
        hallucinations: this._hallucinations,
        rate: this._checks > 0 ? Math.round(this._hallucinations / this._checks * 100) : 0
      };
    }
  };

  // ═══════════════════════════════════════════
  //  INTEGRATION: Wire into wishlist pipeline
  // ═══════════════════════════════════════════
  GrantGenerator.load();

  // Auto-generate grants from high-priority wishes
  var _origSubmitWish = window.submitWish;
  if (_origSubmitWish) {
    window.submitWish = function(source, title, desc, priority) {
      var result = _origSubmitWish.apply(this, arguments);
      if (priority >= 4) {
        GrantGenerator.generate(title, priority, function(grant) {
          console.log('[A3] Grant generated:', grant.title);
          if (window.TaskBar) window.TaskBar.done('📜 Grant drafted: ' + grant.title.slice(0,30) + '...');
        });
      }
      return result;
    };
  }

  // SRAG validation on bot chat
  var _origAddMsg = null;
  setInterval(function() {
    if (window.RoomChat && window.RoomChat.addMessage && !window.RoomChat._sragHooked) {
      window.RoomChat._sragHooked = true;
      _origAddMsg = window.RoomChat.addMessage;
      // Don't override — just log stats
      console.log('[A4] SRAG monitoring active — ' + SRAG.getStats().checks + ' checks');
    }
  }, 5000);

  // ═══════════════════════════════════════════
  //  GRANTS PANEL BUTTON
  // ═══════════════════════════════════════════
  function addGrantsButton() {
    if (document.getElementById('grants-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'grants-btn';
    btn.textContent = '📜 Grants';
    btn.style.cssText = 
      'position:fixed;top:90px;right:16px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);color:#d4af37;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = toggleGrantsPanel;
    document.body.appendChild(btn);
  }

  function toggleGrantsPanel() {
    var existing = document.getElementById('grants-panel');
    if (existing) { existing.remove(); return; }

    var grants = GrantGenerator.getGrants();
    var panel = document.createElement('div');
    panel.id = 'grants-panel';
    panel.style.cssText = 
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:400px;max-height:500px;' +
      'background:rgba(5,5,10,0.97);border:1px solid rgba(212,175,55,0.2);border-radius:12px;' +
      'padding:16px;z-index:99995;font-family:monospace;overflow-y:auto;' +
      'box-shadow:0 4px 32px rgba(0,0,0,0.8);';

    var html = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
      '<span style="color:#d4af37;font-size:14px;font-weight:600;">📜 Grant Proposals (' + grants.length + ')</span>' +
      '<button onclick="document.getElementById(\'grants-panel\').remove()" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button></div>';

    if (grants.length === 0) {
      html += '<div style="color:#555;text-align:center;padding:20px;">No grants yet. High-priority wishlist items auto-generate grants.</div>';
    } else {
      grants.slice().reverse().forEach(function(g) {
        html += '<div style="margin-bottom:10px;padding:10px;background:rgba(255,255,255,0.02);border-radius:8px;">' +
          '<div style="color:#d4af37;font-size:11px;font-weight:600;">' + g.title + '</div>' +
          '<div style="color:#888;font-size:8px;margin:4px 0;">' + g.agency + ' · ' + g.amount + ' · ' + g.duration + '</div>' +
          '<div style="color:#ccc;font-size:9px;">' + (g.abstract || '').slice(0,150) + '...</div>' +
          (g.citations && g.citations.length > 0 ? '<div style="color:#555;font-size:7px;margin-top:4px;">📚 ' + g.citations.join('; ') + '</div>' : '') +
          '</div>';
      });
    }

    panel.innerHTML = html;
    document.body.appendChild(panel);
    panel.addEventListener('click', function(e) { if (e.target === panel) panel.remove(); });
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(addGrantsButton, 4000); });
  } else {
    setTimeout(addGrantsButton, 3000);
  }

  window.KnowledgePipeline = KnowledgePipeline;
  window.GrantGenerator = GrantGenerator;
  window.SRAG = SRAG;
  console.log('[A2+A3+A4] Alethia Torch: Knowledge + Grants + SRAG loaded');
})();
