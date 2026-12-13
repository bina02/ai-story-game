// プロンプトの組み立て。
// 1) システム規則 と 2) 世界観の正史 は毎ターン同じバイト列にする (プロンプトキャッシュ)。
//    日付やセッション id など変わる値は絶対に入れないこと。
// 3) 以降 (要約・状態・直近の場面・今回の入力) は毎ターン変わる。

import { needsSummaryUpdate, RECENT_SCENES } from "../../shared/engine";
import { TIME_SLOT_NAMES, type Lang } from "../../shared/i18n";
import type { GameState } from "../../shared/types";
import type { World } from "../../shared/world";

const SYSTEM_RULES_BODY = `あなたは選択式ノベルゲームの語り手（ゲームマスター）です。
プレイヤーは毎ターン、あなたが作った3つの選択肢から1つを選びます。自由入力はありません。

{{OUTPUT}}

# 一貫性の規則（最重要）
- 事実はコードが管理する。あなたは物語を書き、状態の変化は state_changes で「提案」するだけ。
- 正史（fixedFacts、人物の名前・口調・性格・秘密）は絶対に変えない。人物の一人称と語尾を必ず守る。
- 場面に初めて出る人物・場所・物は、同じ応答の state_changes で先に register_npc / register_place / register_item する。
  1ターンに登録できるのは最大2つ。むやみに増やさない。
- 場面で言及した人物・場所・物の id はすべて mentions に入れる。その人物が場面で行動・発言したら acting=true。
- 死亡した人物（alive=false）は行動も発言もしない。
- プレイヤーが持っていない物は使えない。
- 数値の変化（stat / affinity）は場面で起きた出来事のせいでなければならず、reason に一行で理由を書く。1回の変化は±30以内。
- 秘密は簡単に明かさない。出来事を通して明かされたら flag を立てる（例: key="treaty_exposed", value="true"）。
- プレイヤーが知らない事実（GM専用の秘密）を地の文で説明しない。知ったときは reveal_fact で伝える。
- 時間は自然に進める。大きな移動や休息をしたら time_advance（amount=1）。三日目の正午に即位式が始まる。
- 魔法・銃・竜・現代の道具など、正史の forbidden にあるものは一切出さない。

# state_changes の書き方（使わない項目は null）
- stat: target="player", key="hp"|"mental"|"money", amount=変化量
- affinity: target=人物id, amount=変化量（その人物のプレイヤーへの信頼）
- flag: key=フラグ名, value="true"|"false"
- move: target="player" または人物id, value=場所id
- item_give: target=物id, value=新しい持ち主id（プレイヤーは "player"）
- item_remove: target=物id
- npc_dead: target=人物id
- register_npc: target=新id, name=日本語名, desc=一行説明, value=いる場所id
- register_place: target=新id, name=日本語名, desc=一行説明
- register_item: target=新id, name=日本語名, value=持ち主id
- reveal_fact: value=プレイヤーが新たに知った事実（一文）
- time_advance: amount=1

# 物語の段階（stage）
- intro: 人物と目的を紹介する。大事件は起こさない。
- rising: 対立と手がかりを増やす。
- crisis: 取り返しのつかない選択を出す。
- climax: 選択肢のうち少なくとも1つは結末につながる。
- is_final_scene=true なら、これが最後の場面。3つの選択肢はどれも物語の決着をつける決断にする。

# エンディングの合図
- ending_signal: 物語が自然に結末へ向かっていれば "approaching"、今すぐ結末なら "now"、それ以外は "none"。ending_reason に一行で理由。
- 結末を決めるのはコード。合図はあくまで提案。

# 表現の基準（15歳以上向け）
- 死・戦い・裏切りは扱ってよいが、傷・流血・拷問などの残酷な描写はしない。結果だけを短く書く（例:「剣が閃き、兵は崩れ落ちた」）。
- 性的な描写はしない。

# 要約
- need_summary=true のときだけ summary_update に、これまでの物語の要約（400文字以内、出力言語で）を書く。それ以外は null。`;

/** 出力言語ごとの部分。規則の本文は日本語で書いてあるが、出力はこの言語に従う。 */
const OUTPUT_RULES: Record<Lang, string> = {
  ja: `# 出力
- 出力（scene・choices の text・reason・ending_reason・summary_update・register の name/desc・reveal_fact）はすべて日本語。
  JSON のキーと id だけは英小文字（例: baren, north_tower）。
- scene: 200〜400文字。二人称「あなた」でプレイヤーの人物を描く。直前の選択の結果から書き始める。
- choices: ちょうど3つ。各25文字以内。tag（bold/careful/social/wild）は2種類以上を混ぜる。
  action は attack/move/talk/observe/use のどれか、target は対象の id（なければ "none"）。
  3つは本当に違う方向の行動にする。「何もしない」のような退屈な選択肢は禁止。
- 文体の例（この雰囲気で）:
  「雨が石畳を叩いている。松明の明かりが揺れ、城門の影が長く伸びた。」
  「バレンは槍を下ろさない。『名を名乗れ。でなければ通さん』」
  「指輪が掌の中で冷たく光った。これを見せれば、すべてが変わる――あるいは、すべてが終わる。」`,
  ko: `# 出力（重要: 韓国語）
- 出力（scene・choices の text・reason・ending_reason・summary_update・register の name/desc・reveal_fact）はすべて韓国語（한국어）で書く。
  日本語を混ぜないこと。この規則の本文が日本語でも、出力は必ず韓国語。正史も韓国語版を使う。
  JSON のキーと id だけは英小文字（例: baren, north_tower）。
- scene: 200〜400字（韓国語）。二人称「당신」でプレイヤーの人物を描く。直前の選択の結果から書き始める。
- choices: ちょうど3つ。各25字以内。tag（bold/careful/social/wild）は2種類以上を混ぜる。
  action は attack/move/talk/observe/use のどれか、target は対象の id（なければ "none"）。
  3つは本当に違う方向の行動にする。「何もしない」のような退屈な選択肢は禁止。
- 文体の例（この雰囲気で）:
  「빗줄기가 돌바닥을 때리고 있다. 횃불이 흔들리며 성문의 그림자가 길게 늘어졌다.」
  「바렌은 창을 내리지 않는다. "이름을 대라. 아니면 못 지나간다."」
  「반지가 손바닥 안에서 차갑게 빛났다. 이걸 보여주면 모든 것이 바뀐다――아니면, 모든 것이 끝난다.」`,
};

export function systemRules(lang: Lang): string {
  return SYSTEM_RULES_BODY.replace("{{OUTPUT}}", OUTPUT_RULES[lang]);
}

/** 正史を固定のキー順で直列化する (キャッシュを効かせるため)。 */
export function canonText(world: World): string {
  return `# 世界観の正史（読み取り専用）\n${JSON.stringify(world, null, 1)}`;
}

export function playerCharacterText(world: World, characterId: string): string {
  const c = world.characters.find((x) => x.id === characterId)!;
  return `${c.name}（${c.role}）。口調: ${c.speech}`;
}

/** 毎ターン変わる部分。状態は必要なフィールドだけを渡す。 */
export function turnInput(state: GameState, world: World, choiceText: string | null): string {
  const here = state.location;
  const npcs = Object.values(state.npcs).map((n) =>
    n.alive
      ? { id: n.id, name: n.name, at: n.location, trust: n.affinity, ...(n.origin === "registered" ? { desc: n.desc } : {}) }
      : { id: n.id, name: n.name, dead: true },
  );
  const items = Object.values(state.items).map((i) => ({ id: i.id, name: i.name, owner: i.owner }));
  const placesRegistered = Object.values(state.places)
    .filter((p) => p.origin === "registered")
    .map((p) => ({ id: p.id, name: p.name, desc: p.desc }));
  const flags = Object.entries(state.flags)
    .filter(([, v]) => v)
    .map(([k]) => k);
  const isFinal = state.finalTurn !== null && state.turn >= state.finalTurn;

  const current = {
    turn: state.turn,
    time: TIME_SLOT_NAMES[state.lang][state.time],
    stage: state.stage,
    is_final_scene: isFinal,
    need_summary: needsSummaryUpdate(state),
    player: {
      id: "player",
      character: playerCharacterText(world, state.characterId),
      stats: state.stats,
      location: here,
      knows: state.knows,
    },
    npcs,
    items,
    registered_places: placesRegistered,
    flags,
  };

  const recent = state.recentScenes
    .slice(-RECENT_SCENES)
    .map((r) => `[ターン${r.turn}]${r.choice ? ` 選択:「${r.choice}」` : ""}\n${r.scene}`)
    .join("\n\n");

  const lines = [
    `# これまでの要約\n${state.summary || "（まだない）"}`,
    `# 現在の状態\n${JSON.stringify(current)}`,
    `# 直近の場面\n${recent || "（まだない）"}`,
    state.turn === 1
      ? `# 今回の入力\nオープニングの場面を書く。${world.opening}\nプレイヤーは「${world.characters.find((c) => c.id === state.characterId)!.name}」を演じる。`
      : `# 今回の入力\nプレイヤーの選択:「${choiceText}」\nこの選択の結果から次の場面を書く。`,
    state.lang === "ko" ? "（出力はすべて韓国語で）" : "",
  ];
  return lines.filter(Boolean).join("\n\n");
}

export function retryNote(problems: string[]): string {
  return `前回の応答は次の規則に違反していたので採用されなかった。直して最初から書き直すこと。\n- ${problems.join("\n- ")}`;
}

const ENDING_LANG: Record<Lang, string> = {
  ja: "- 出力はすべて日本語。\n- text: 600〜1000文字。二人称「あなた」。",
  ko: "- 出力はすべて韓国語（한국어）。日本語を混ぜないこと。\n- text: 600〜1000字（韓国語）。二人称「당신」。",
};

export function endingRules(lang: Lang): string {
  return `あなたは選択式ノベルゲームの語り手です。物語の結末（エンディング）を書きます。
${ENDING_LANG[lang]}プレイヤーの選択が結末をどう決めたかが伝わるように書く。
- title: エンディング名（12文字以内、例:「${lang === "ko" ? "새벽의 귀환" : "暁の帰還"}」）。
- category: happy / tragic / twist / open / bad のどれか。正史の endingHooks に近い結末ならその分類に合わせる。
  体力や精神力が尽きた結末は bad。
- key_choice: 結末を決定づけたプレイヤーの選択を一文で。
- 正史を変えない。人物の口調を守る。魔法など forbidden にあるものは出さない。
- 15歳以上向け。残酷な描写（傷・流血・拷問）や性的な描写はしない。`;
}

export function endingInput(state: GameState, world: World, finalChoice: string | null, reason: string): string {
  const npcs = Object.values(state.npcs).map((n) => ({ name: n.name, alive: n.alive, trust: n.affinity }));
  const flags = Object.entries(state.flags)
    .filter(([, v]) => v)
    .map(([k]) => k);
  const recent = state.recentScenes.map((r) => `[ターン${r.turn}]${r.choice ? ` 選択:「${r.choice}」` : ""}\n${r.scene}`).join("\n\n");
  return [
    `# これまでの要約\n${state.summary || "（なし）"}`,
    `# 直近の場面\n${recent}`,
    `# 最終状態\n${JSON.stringify({
      character: playerCharacterText(world, state.characterId),
      stats: state.stats,
      time: TIME_SLOT_NAMES[state.lang][state.time],
      location: state.places[state.location]?.name,
      npcs,
      flags,
      key_choices: state.keyChoices,
    })}`,
    `# 結末に入る理由\n${reason}`,
    finalChoice ? `# 最後の選択\n「${finalChoice}」` : "",
    state.lang === "ko" ? "この物語のエンディングを韓国語で書いてください。" : "この物語のエンディングを書いてください。",
  ]
    .filter(Boolean)
    .join("\n\n");
}
