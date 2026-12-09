// 翻訳の足し忘れを見つける道具。bj-rush のフォルダで `node tools/check-i18n.mjs` と打つ。
// - main.js・game.js の T('…') の文が、i18n.js の辞書にあるか
// - index.html の data-t・data-ph の文が、辞書にあるか
// - 辞書の英語・韓国語の {n} などが、日本語と同じか
// 何も出なければ OK。
import fs from 'fs';
import { I18N } from '../i18n.js';
const problems = [];
const want = new Set(['かんたん', 'ふつう', 'むずかしい', '短い', '長い']);
for (const f of ['main.js', 'game.js']) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\bT\('((?:[^'\\]|\\.)*)'/g)) want.add(m[1]);
}
const html = fs.readFileSync('index.html', 'utf8');
for (const m of html.matchAll(/data-t>([^<]+)</g)) want.add(m[1]);
for (const m of html.matchAll(/data-ph="([^"]+)"/g)) want.add(m[1]);
for (const s of want) if (!I18N[s]) problems.push('辞書にない: ' + s);
const ph = s => (s.match(/\{\w+\}/g) || []).sort().join(',');
for (const [k, v] of Object.entries(I18N)) {
  if (!Array.isArray(v) || v.length !== 2 || !v[0] || !v[1]) { problems.push(`I18N["${k}"] は [英語, 韓国語] にする`); continue; }
  v.forEach((t, i) => { if (ph(t) !== ph(k)) problems.push(`I18N["${k}"] の${i ? '韓国語' : '英語'}の {…} が日本語とちがう`); });
  if (!want.has(k)) problems.push('使っていない: ' + k);
}
if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
console.log(`OK: 翻訳の足し忘れなし(${Object.keys(I18N).length} 文)`);
