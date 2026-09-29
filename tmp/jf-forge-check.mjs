import puppeteer from 'puppeteer-core';
import { readFileSync } from 'fs';
const code = readFileSync('public/jellyforge/jellyforge-forge.js', 'utf8');
const b = await puppeteer.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', e => errors.push(String(e)));
await p.setContent('<!doctype html><html><body></body></html>');
await p.evaluate(code);
const r = await p.evaluate(() => {
  const ents = [
    { id: 'player', kind: 'player', label: 'you', radius: 0.5, frequency: 'violet', pos: { x: 0, y: 0, z: 0 }, mesh: null },
    { id: 'ally', kind: 'ally', label: 'ally', radius: 0.08, frequency: 'azure', pos: { x: 6, y: 0.5, z: 3 }, mesh: null },
    { id: 'friend-0', kind: 'friend', label: 'crimson', radius: 0.06, frequency: 'crimson', pos: { x: -6, z: 3 }, mesh: null }
  ];
  const selected = [];
  const api = window.JellyforgeForge.mount({
    getEntities: () => ents,
    onSelect: e => selected.push(e.id),
    onEdit: () => {}, onToggle: () => {}, applyWorld: () => {}, toast: () => {}
  });
  api.show();
  const rows = document.querySelectorAll('#jf-forge #jf-rows [data-id]').length;
  const propsEmpty = document.getElementById('jf-props').textContent.indexOf('select an object') >= 0;
  document.querySelector('#jf-forge #jf-rows [data-id="player"]').click();
  const propsHasRadius = document.getElementById('jf-props').innerHTML.indexOf('radius') >= 0;
  return { mounted: !!api, rows: rows, propsEmptyInitially: propsEmpty, selected: selected, propsShowsRadius: propsHasRadius };
});
console.log('RESULT', JSON.stringify(r), 'errors:', JSON.stringify(errors));
await b.close();
