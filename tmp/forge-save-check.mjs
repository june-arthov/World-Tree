import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=swiftshader'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', e => errors.push(String(e)));
p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await p.goto('http://127.0.0.1:3000/forge/?scene=7caf1634', { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise(r => setTimeout(r, 4000));
const r = await p.evaluate(() => {
  const out = { hasSaveBall: typeof window.saveBall === 'function', hasSaveToForge: typeof window.saveToForge === 'function' };
  // find an imported object in editRoot and check it now has kind + srcUrl
  try {
    const er = window.__forge && window.__forge.editRoot;
    if (er) {
      let imported = 0, kinded = 0;
      er.children.forEach(o => { if (o.userData.imported) imported++; if (o.userData.kind) kinded++; });
      out.editRootChildren = er.children.length;
      out.imported = imported;
      out.kinded = kinded;
      // the imported model should now carry kind='import' + a srcUrl
      const imp = er.children.find(o => o.userData.kind === 'import');
      out.importHasSrc = !!(imp && imp.userData.srcUrl);
      out.importSrc = imp ? imp.userData.srcUrl : null;
    }
  } catch (e) { out.err = String(e); }
  return out;
});
console.log('RESULT', JSON.stringify(r));
console.log('ERRORS', errors.length ? errors.slice(0, 10) : 'none');
await b.close();
