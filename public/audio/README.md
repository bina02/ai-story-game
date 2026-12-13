# 音源とライセンス

このフォルダの音源はすべて、公開リポジトリに置いて再配布してよいライセンスのものです。

## BGM — Tanner Helland「Free original music for games and film」

- 作曲: Tanner Helland — https://github.com/tannerhelland/free-music (https://tannerhelland.com/music.html)
- ライセンス: Creative Commons 表示 4.0 国際 (CC BY 4.0) — https://creativecommons.org/licenses/by/4.0/
- 変更点: 音量をそろえ (loudnorm -19 LUFS)、64kbps の MP3 に変換。曲名はファイル名を変えただけで中身は原曲のまま。

| ファイル | 原曲 | 使う場面 |
|---|---|---|
| bgm/title.mp3 | Destiny | タイトル・メニュー |
| bgm/ch1.mp3 | Surreptitious | 1章「城門の夜」(一日目・夜) |
| bgm/ch2.mp3 | Unknown | 2章「噂と手がかり」(二日目・朝〜昼) |
| bgm/ch3.mp3 | Ominosity | 3章「鍵」(二日目・夕) |
| bgm/ch4.mp3 | The Haunting | 4章「北塔」(二日目・夜〜三日目・朝) |
| bgm/ch5.mp3 | Defiance | 5章「即位式」(三日目・正午) |
| bgm/tense.mp3 | Assault on Mist Castle | 危機 (体力・精神力が 30 以下、または危機・クライマックス段階) |
| bgm/good.mp3 | Daybreak | ハッピー・どんでん返し・余韻のエンディング |
| bgm/bad.mp3 | Hidden Tears | 悲劇・バッドエンド |

## 効果音

- Kenney「Interface Sounds」— https://kenney.nl/assets/interface-sounds — CC0 (パブリックドメイン、表記不要)
  - se/tap.mp3 = click_002 / se/choice.mp3 = confirmation_001 / se/back.mp3 = back_004
  - se/page.mp3 = scratch_004 / se/up.mp3 = maximize_009 / se/down.mp3 = minimize_008
- 自作 (このリポジトリの `tools/synth-se.py` で合成) — se/chapter.mp3 (鐘)、se/coin.mp3 (硬貨)、se/endGood.mp3、se/endBad.mp3

ゲーム内の「クレジット」画面 (`src/credits.ts`) にも同じ内容を表示しています。曲を差し替えたら両方を更新してください。
