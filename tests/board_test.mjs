// 盤面づくりのテスト: node tests/board_test.mjs [1つあたりの数]
import { makeBoard, makeCode, SIZE, checkSeq, newState, blockerOf, depart, boardOne, isDone, isStuck, packState, unpackState, parseCode } from '../board.js?v=1';
const N = +process.argv[2] || 60; let bad = 0;
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.log('NG', m, a, b); bad++; } };
eq(parseCode('ns-123'), { d: 'N', l: 'S', n: 123 }, 'parse'); eq(parseCode('Ｈ－００１２'), { d: 'H', l: 'M', n: 12 }, 'zen'); eq(parseCode('x-1'), null, 'bad');
eq(makeCode('N', 'M', 48213), 'N-48213', 'code'); eq(makeCode('H', 'L', 7), 'HL-00007', 'code2');
for (const d of 'ENH') for (const l of 'SML') {
  const t0 = Date.now(); let fr = 0, tot = 0, cells = 0;
  for (let i = 0; i < N; i++) {
    const code = makeCode(d, l, i * 1237 % 100000);
    const B = makeBoard(code);
    if (!checkSeq(B, B.K)) { console.log('解けない', code); bad++; }
    // 同じ番号は同じ盤面(キャッシュを通さずに比べるため、文字にして比べる)
    const st = newState(B); const g0 = B.buses.filter(b => !blockerOf(B, st.lot, b.id)).length; fr += g0;
    tot += B.total; cells += B.buses.reduce((a, b) => a + b.len, 0);
    const counts = {}; B.queue.forEach(c => counts[c] = (counts[c] || 0) + 1); const caps = {}; B.buses.forEach(b => caps[b.col] = (caps[b.col] || 0) + b.cap); eq(counts, caps, 'count ' + code);
    if (new Set(B.buses.map(b => b.col)).size !== B.nc) { console.log('色が足りない', code); bad++; }
    const p = packState(st); const s2 = unpackState(B, p); eq(packState(s2), p, 'pack');
  }
  const [nb, C, R] = SIZE[d][l];
  console.log(`${d}${l} バス${nb} ${C}x${R} 乗客 平均${(tot / N).toFixed(0)} うまり${(cells / N / C / R * 100).toFixed(0)}% はじめに出せる ${(fr / N).toFixed(1)}台  ${((Date.now() - t0) / N).toFixed(1)}ms/盤面`);
}
// でたらめに遊ぶと、詰むこともある(詰みの判定が働くか)
{ const B = makeBoard('H-00001'); let stuck = 0;
  for (let k = 0; k < 200; k++) { const st = newState(B); for (let g = 0; g < 2000; g++) { while (boardOne(B, st)); if (isDone(st) || isStuck(B, st)) break; const free = B.buses.filter(b => st.lot[b.id] && !blockerOf(B, st.lot, b.id)); if (!free.length) break; depart(B, st, free[Math.floor(Math.random() * free.length)].id); } if (isStuck(B, st)) stuck++; }
  console.log('H-00001 でたらめ200回のうち 詰み', stuck); }
console.log(bad ? `NG ${bad}` : 'OK');
process.exit(bad ? 1 : 0);
