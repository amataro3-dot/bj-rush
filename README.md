# BJ RUSH(バスジャムラッシュ)

駐車場に詰まったバスを出して、乗客を乗せるパズル。最大8人が同じ盤面を同時に解いて、速さを競う。Muddy's Games(muddys-games.com)のゲーム。

- 仕様・引き継ぎメモ: `amataro3-dot/muddys-notes` の `bj-rush/`
- ファイル
  - `index.html` `style.css` … 画面
  - `main.js` … 画面の切りかえ・ひとり練習・対戦(ルーム)
  - `game.js` … ゲーム画面(ひとり練習・対戦・観戦で同じもの)
  - `board.js` … 盤面づくり(番号から同じ盤面)とルール。node でも動く
  - `draw.js` … バス・人・乗り場の絵(SVG)
  - `net.js` … Firebase(サイト共通のプロジェクト、場所は `bj-rooms`)
  - `i18n.js` … 日本語・English・한국어
  - `backguard.js` … 戻るボタンの確認(全ゲーム共通)
- 道具
  - `node tools/set-version.mjs 2` … キャッシュよけの版の番号を全部そろえる
  - `node tools/check-i18n.mjs` … 翻訳の足し忘れを見つける
  - `node tests/board_test.mjs` … 盤面づくりのテスト(どの番号も解けるか・人数と定員が合うか)
