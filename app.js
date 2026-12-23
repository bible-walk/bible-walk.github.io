// 聖書のあゆみ（Web アプリ版）の画面の部分
// 計算は logic.js、聖書の書名と節の数は data.js にある
// 記録はこのブラウザの中（localStorage）に保存する。iPhone アプリと同じ形の記録ファイルを書き出し・読み込みできる

"use strict";

// ───── 保存しているもの ─────
const STORE_KEY = "bibleWalk";
const DEFAULTS = {
  years: 4, records: "", start: 0, checkedOn: "", plans: "", bible: "shinkyodo", ntRounds: 1,
  appLang: "auto", showJaNames: true, showEnNames: false, showKoNames: false,
  jaNameStyle: "shinkyodo", koNameStyle: "gaeyeok", lastExport: 0, remindAfter: 0,
  textSize_ja: 0, textSize_en: 0, textSize_ko: 0,   // 文字の大きさ（0：標準、1：大、2：特大）。記録とは別
};
function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}") || {}; } catch (e) { saved = {}; }
  const st = Object.assign({}, DEFAULTS, saved);
  // 初めて開いたとき（保存したものが何もないとき）：ブラウザの言葉に合わせて、聖書翻訳と書名の表示を決める
  // （英語など：NIV、韓国語：개역개정、日本語：新共同訳。日本語以外の人には、日本語の書名を出さない）
  if (!Object.keys(saved).length) {
    const first = ((navigator.languages && navigator.languages[0]) || navigator.language || "en").toLowerCase();
    const l = first.startsWith("ja") ? "ja" : first.startsWith("ko") ? "ko" : "en";
    st.bible = l === "en" ? "niv" : l === "ko" ? "gaeyeok" : "shinkyodo";
    if (l !== "ja") st.showJaNames = false;
  }
  if (!BIBLES[st.bible]) st.bible = "shinkyodo";
  if (!st.start) st.start = toSec(midnight(new Date()));   // 初めて開いたときは今日から
  return st;
}
const st = load();
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); }
  catch (e) { alertBox(T("保存できませんでした", "Could not save", "저장하지 못했습니다"),
    T("このブラウザでは記録を保存できないようです。プライベートブラウズをやめてお試しください。", "This browser can't seem to save your records. Please try without private browsing.", "이 브라우저에서는 기록을 저장할 수 없는 것 같습니다. 개인 정보 보호 브라우징을 끄고 다시 시도해 주세요.")); }
}

// ───── 言葉 ─────
function lang() {
  if (st.appLang === "ja" || st.appLang === "en" || st.appLang === "ko") return st.appLang;
  const first = ((navigator.languages && navigator.languages[0]) || navigator.language || "en").toLowerCase();
  if (first.startsWith("ja")) return "ja";
  if (first.startsWith("ko")) return "ko";
  return "en";
}
function T(ja, en, ko) { const l = lang(); return l === "en" ? en : l === "ko" ? ko : ja; }
function appDate(d) {
  const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
  return T(`${y}/${m}/${day}`, `${m}/${day}/${y}`, `${y}. ${m}. ${day}.`);
}
function monthTitle(d) {
  const y = d.getFullYear(), m = d.getMonth() + 1;
  const en = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m - 1];
  return T(`${y}年${m}月`, `${en} ${y}`, `${y}년 ${m}월`);
}
function bibleLabel(b) {
  switch (b) {
    case "shinkaiyaku2": return T("新改訳 第2版", "Shinkaiyaku 2nd ed. (Japanese)", "신개역 제2판 (일본어)");
    case "niv": return T("NIV（English）", "NIV", "NIV (영어)");
    case "kjv": return T("KJV（English）", "KJV", "KJV (영어)");
    case "gaeyeok": return T("개역개정（한국어）", "Korean Revised (개역개정)", "개역개정");
    case "hkjv": return T("한글킹제임스（한국어）", "Korean King James (한글킹제임스)", "한글킹제임스");
    default: return T("新共同訳", "Shinkyodo-yaku (Japanese)", "신공동역 (일본어)");
  }
}
function yearsText(y) { return T(`${y}年`, y === 1 ? "1 year" : `${y} years`, `${y}년`); }
function roundsText(n) { return T(`${n}回`, n === 1 ? "Once" : "Twice", `${n}회`); }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
function num(n) { return n.toLocaleString("en-US"); }

// 葉っぱ1枚の絵（iPhone アプリの葉っぱと同じような形）。outline が true なら、ふちだけの葉っぱ
function leafIcon(size, outline) {
  return `<svg class="leaf-svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">` +
    `<path d="M20.5 3.5C11 3.5 4.5 8.5 4.5 15c0 1.5.4 2.9 1.1 4.1L3.3 21.4l1.3 1.3 2.3-2.3c1.2.8 2.7 1.2 4.3 1.2 6.8 0 10.3-7 9.3-18.1z" ` +
    (outline ? `fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"` : `fill="currentColor"`) + `/>` +
    `<path d="M6.4 18.2C9 13.8 12.6 10.2 17 7.6" fill="none" stroke="${outline ? "currentColor" : "#fff"}" stroke-width="1.4" stroke-linecap="round" opacity="${outline ? 0.8 : 0.85}"/></svg>`;
}

// ───── 画面の状態（保存しないもの） ─────
const ui = {
  tab: "home",
  selected: midnight(new Date()),     // 読む予定日（ホームと通読予定で同じ）
  recordDate: midnight(new Date()),   // 読書記録の画面で選んでいる日
  months: {},                         // カレンダーごとの、表示している月
  sheet: null,                        // 下から出る画面（"sel"・"start"・"restart"）
  pendingStart: null,
  restart: null,                      // 「新しく始める」画面で選んでいる内容
  alerts: [],                         // 確認のメッセージ（ボタンを押すまで消えない）
};

// ───── 確認のメッセージ ─────
// buttons：[{ label, style: "cancel"・"red"・"bold", act }]
function ask(title, message, buttons) { ui.alerts.push({ title, message, buttons }); renderLayer(); }
function alertBox(title, message) { ask(title, message, [{ label: T("閉じる", "Close", "닫기"), style: "bold" }]); }
const CANCEL = () => ({ label: T("やめる", "Cancel", "취소"), style: "cancel" });

// ───── 1つの読む場所（押すとチェック） ─────
const MSG = () => ({ outside: T("通読期間外", "Outside the reading period", "통독 기간 외"),
                     finished: T("読み終えました", "Finished", "다 읽었습니다"),
                     spare: T("予備日", "Catch-up day", "예비일") });
function readingCard(title, kind) {
  const on = isDone(st, ui.selected, kind), subs = subParts(kind, ui.selected);
  // 読む場所は聖書の言葉の大きさ、ほかの言葉の書名は1行ずつ、それぞれの言葉の大きさ
  return `<button class="reading" data-act="toggle" data-kind="${kind}">
    <div class="body"><div class="head">${esc(title)}</div><div class="lt-${bibleLanguage(st.bible)}">${esc(passage(st, kind, ui.selected, MSG()))}</div>
    ${subs.map(x => `<div class="sub lt-${x.l}">${esc(x.t)}</div>`).join("")}</div>
    <div class="check ${on ? "on" : ""}">${on ? "✓" : ""}</div></button>`;
}
function readings() {
  return readingCard(T("旧約聖書", "Old Testament", "구약성경"), "old") + readingCard(T("新約聖書", "New Testament", "신약성경"), "new");
}
function doToggle(kind) {
  const both = toggle(st, kind, ui.selected, new Date());
  save(); render();
  if (both) ask(T("おめでとう！ 🎉", "Congratulations! 🎉", "축하합니다! 🎉"), T("旧約と新約を読み終えました。", "You finished both the Old and New Testament readings.", "구약과 신약을 다 읽었습니다."),
                [{ label: T("閉じる", "Close", "닫기"), style: "bold" }]);
}

// ───── カレンダー ─────
// id：どのカレンダーか、sel：選んでいる日、leaves：葉っぱを出す日（その日の名前）の一覧
function calendar(id, sel, leaves) {
  if (!ui.months[id]) ui.months[id] = new Date(sel.getFullYear(), sel.getMonth(), 1);
  const m = ui.months[id], today = midnight(new Date());
  const wd = lang() === "en" ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] : lang() === "ko" ? ["일", "월", "화", "수", "목", "금", "토"] : ["日", "月", "火", "水", "木", "金", "土"];
  let cells = wd.map((w, i) => `<div class="wd ${i === 0 ? "sun" : i === 6 ? "sat" : ""}">${w}</div>`).join("");
  for (let i = 0; i < m.getDay(); i++) cells += "<div></div>";
  const last = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  for (let d = 1; d <= last; d++) {
    const day = new Date(m.getFullYear(), m.getMonth(), d);
    const cls = ["day"]; if (day.getDay() === 0) cls.push("sun"); else if (day.getDay() === 6) cls.push("sat");   // 日曜は赤、土曜は青
    if (sameDay(day, sel)) cls.push("sel"); if (sameDay(day, today)) cls.push("today");
    const leaf = leaves && leaves.has(dayKey(day));
    cells += `<div><button class="${cls.join(" ")}" data-act="pick" data-cal="${id}" data-day="${toSec(day)}">${leaf ? `<span class="leaf">${leafIcon(30)}</span>` : d}</button></div>`;
  }
  return `<div class="card"><div class="cal-head">
      <button data-act="month" data-cal="${id}" data-n="-12" title="−1">«</button>
      <button data-act="month" data-cal="${id}" data-n="-1">‹</button>
      <div class="month">${esc(monthTitle(m))}</div>
      <button data-act="month" data-cal="${id}" data-n="1">›</button>
      <button data-act="month" data-cal="${id}" data-n="12" title="+1">»</button>
      <button class="today" data-act="today" data-cal="${id}">${T("今日", "Today", "오늘")}</button>
    </div><div class="cal-grid">${cells}</div></div>`;
}
function setCalDate(id, d) {
  if (id === "plan" || id === "sel") ui.selected = d;
  else if (id === "log") ui.recordDate = d;
  else if (id === "start") ui.pendingStart = d;
  else if (id === "restart") ui.restart.start = d;
}

// ───── 見出し（タイトルと、その下の金色の飾り線） ─────
function pageHead(title, act, aa) {
  const tap = act ? ` data-act="${act}" style="touch-action:manipulation;-webkit-user-select:none;user-select:none"` : "";
  // aa：右上に「Aa」（文字の大きさ）ボタンを出すかどうか
  const aaBtn = aa ? `<button class="aa" data-act="openTextSize" aria-label="${esc(T("文字の大きさ", "Text size", "글자 크기"))}">Aa</button>` : "";
  return `<header class="page-head${aa ? " has-aa" : ""}"><h1${tap}>${esc(title)}</h1>${aaBtn}<div class="ornament"><span></span><i>✦</i><span></span></div></header>`;
}

// 画面のいちばん下の真ん中に出す、開いた聖書の絵
function bibleArt() { return `<div class="bible-art"><img src="bible.svg" alt=""></div>`; }

// ───── チェックし忘れ ─────
// 通読開始日から昨日までで、読む場所があるのにチェックしていない日（新しい日が上）
// 今日・予備日・読み終えたあとの日・通読期間外の日は数えない
function missedDays() {
  const parts = planParts(st), e = entries(st), today = midnight(new Date());
  const tot = { old: totalVerses(st, "old"), new: totalVerses(st, "new") };
  const result = [];
  let d = parts[0].from < startDay(st) ? parts[0].from : startDay(st);
  while (d < today) {
    const kinds = ["old", "new"].filter(kind => {
      const r = verseRange(st, kind, d, parts);
      return r && r[1] > r[0] && r[0] < tot[kind] && !e.has(dayKey(d) + kind);
    });
    if (kinds.length) result.push({ date: d, kinds });
    d = addDays(d, 1);
  }
  return result.reverse();
}
function missedKindsText(kinds) {
  return kinds.map(k => k === "old" ? T("旧約", "OT", "구약") : T("新約", "NT", "신약")).join(T("・", " · ", "·"));
}
function missedNotice() {
  const n = missedDays().length;
  if (!n) return "";
  return `<button class="missed" data-act="openMissed"><span class="mk">!</span>
    <span class="mt">${esc(T(`チェックしていない日が${n}日あります`, n === 1 ? "1 day not checked" : `${n} days not checked`, `체크하지 않은 날이 ${n}일 있습니다`))}</span><span class="mc">›</span></button>`;
}

// ───── 文字の大きさ ─────
// 日本語・英語・韓国語ごとに「標準・大・特大」。画面全体は表示言語の大きさ、ほかの言葉の書名はそれぞれの言葉の大きさ
const TS_ZOOM = [1, 1.2, 1.4];   // 標準・大・特大の倍率
function tsZoom(l) { return TS_ZOOM[Math.min(Math.max(Number(st["textSize_" + l]) || 0, 0), 2)]; }
function applyTextSize() {
  const root = document.documentElement, ds = root.style;
  if (!ds || !ds.setProperty) return;
  const z = tsZoom(lang());
  ds.setProperty("--z", String(z));                         // 画面全体
  ds.setProperty("--zt", String(1 + (z - 1) / 2));          // 下（パソコンでは上）のタブは控えめに
  for (const l of ["ja", "en", "ko"]) ds.setProperty("--r-" + l, String(tsZoom(l) / z));   // その言葉の文字だけの倍率
  if (root.classList) root.classList.toggle("ts-big", z > 1);
}
function textSizeRows() {
  const langs = [["ja", "日本語", "聖書のあゆみ　創世記 1章"], ["en", "English", "Bible Walk  Genesis 1"], ["ko", "한국어", "성경의 발걸음  창세기 1장"]];
  const names = [T("標準", "Standard", "표준"), T("大", "Large", "크게"), T("特大", "Extra Large", "아주 크게")];
  const all0 = !st.textSize_ja && !st.textSize_en && !st.textSize_ko;
  const rows = langs.map(([l, name, sample]) => `<div class="item ts-row"><div class="ts-name">${name}</div>
    <div class="ts-sample lt-${l}">${esc(sample)}</div>
    <div class="seg">${names.map((n, v) => `<button data-act="setTs" data-l="${l}" data-v="${v}" class="${Number(st["textSize_" + l]) === v ? "on" : ""}">${esc(n)}</button>`).join("")}</div></div>`).join("");
  return `<div class="list">${rows}<button class="item action ts-reset" data-act="resetTs"${all0 ? " disabled" : ""}>${T("標準に戻す", "Reset to Standard", "표준으로 되돌리기")}</button></div>
    <p class="footer">${T("日本語・英語・韓国語ごとに選べます。画面全体は表示している言葉の大きさになり、ほかの言葉の書名はそれぞれの言葉の大きさになります。選んだ大きさは、このブラウザに保存されます。",
      "Choose a size for each language. Each screen uses the size of the app language, and book names in other languages use their own size. Your choice is saved in this browser.",
      "일본어·영어·한국어마다 고를 수 있습니다. 화면 전체는 표시 중인 언어의 크기가 되고, 다른 언어의 책 이름은 각 언어의 크기가 됩니다. 고른 크기는 이 브라우저에 저장됩니다.")}</p>`;
}
// ほかの言葉の書名が、どの言葉か（otherNames と同じ順番：日本語・英語・韓国語）
function subLangs() {
  const main = bibleLanguage(st.bible);
  return [["ja", st.showJaNames], ["en", st.showEnNames], ["ko", st.showKoNames]].filter(([l, on]) => on && main !== l).map(([l]) => l);
}
// 読む場所の下に出す、ほかの言葉の書名（{ l：言葉, t：書名 } を1行ずつ）
function subParts(kind, date) {
  const r = verseRange(st, kind, date);
  if (!r || r[1] <= r[0]) return [];
  const all = flat(st.bible, kind), rounds = kind === "old" ? 1 : st.ntRounds;
  if (r[0] >= all.length * rounds) return [];
  const s = all[r[0] % all.length][0], e = all[(r[1] - 1) % all.length][0];
  const a = otherNames(st, kind, s), b = otherNames(st, kind, e), ls = subLangs();
  return a.map((x, j) => ({ l: ls[j], t: s === e ? x : x + "〜" + b[j] }));   // 書をまたぐときは「A〜B」
}

// ───── ホーム ─────
function progressRow(title, kind) {
  const total = totalVerses(st, kind), read = Math.min(readCount(st, kind), total);
  return `<div class="progress"><div class="row"><b>${esc(title)}</b><span class="pct">${(read / total * 100).toFixed(1)}%</span></div>
    <div class="bar"><div style="width:${Math.min(read / total * 100, 100)}%"></div></div>
    <div class="caption">${num(read)} / ${num(total)}${T("節", " verses", "절")}</div></div>`;
}
function homePage() {
  const f = finishedState(st, new Date());
  const doneMsg = f === "done" ? T("通読おめでとうございます 🎉", "Congratulations on finishing! 🎉", "통독을 축하합니다 🎉")
                : f === "over" ? T("通読期間が終わりました", "Your reading period has ended", "통독 기간이 끝났습니다") : null;
  return `${pageHead(T("聖書のあゆみ", "Bible Walk", "성경의 발걸음"), null, true)}
    ${doneMsg ? `<div class="done-card"><div class="msg">${esc(doneMsg)}</div><button class="btn" data-act="openRestart">${T("もう一度はじめる", "Start again", "다시 시작하기")}</button></div>` : ""}
    ${missedNotice()}
    <div class="leaf-big">${leafIcon(52)}</div>
    <div class="title-big">${T("今日の聖書", "Today's Reading", "오늘의 성경")}</div>
    <div class="cols"><div class="col">
    <div class="card row"><span>${T("読む予定日", "Reading date", "읽을 날짜")}</span>
      <span><span class="caption">${esc(appDate(ui.selected))}</span>　<button class="btn-link" data-act="openSel">${T("変更", "Change", "변경")}</button></span></div>
    ${readings()}
    </div><div class="col">
    <div class="card"><h2>${T("進み具合", "Progress", "진행 상황")}</h2>
      ${progressRow(T("旧約", "Old Testament", "구약"), "old")}${progressRow(T("新約", "New Testament", "신약"), "new")}</div>
    <p class="caption">${esc(T(`※ 旧約・新約とも節単位で配分しています。（${bibleLabel(st.bible)}）`, `* Both Testaments are divided by verse. (${bibleLabel(st.bible)})`, `※ 구약과 신약 모두 절 단위로 나누었습니다. (${bibleLabel(st.bible)})`))}</p>
    </div></div>${bibleArt()}`;
}

// ───── 通読予定・読書記録 ─────
function statusText(actual, date) {
  if (actual) return readDayKeys(st).has(dayKey(date)) ? leafIcon(20) + " " + esc(T("この日に読みました", "You read on this day", "이날 읽었습니다")) : "○ " + esc(T("この日の記録はありません", "No record for this day", "이날의 기록이 없습니다"));
  const o = isDone(st, date, "old"), n = isDone(st, date, "new");
  if (o && n) return leafIcon(20) + " " + esc(T("この日の分は読了", "Done for this day", "이날 분량 완료"));
  if (o) return leafIcon(20, true) + " " + esc(T("あと少し（旧約のみ読了）", "Almost there (OT done)", "조금만 더 (구약만 완료)"));
  if (n) return leafIcon(20, true) + " " + esc(T("あと少し（新約のみ読了）", "Almost there (NT done)", "조금만 더 (신약만 완료)"));
  return "○ " + esc(T("未読", "Not read yet", "아직 안 읽음"));
}
function planPage() {
  return `${pageHead(T("通読予定", "Reading Plan", "통독 계획"), null, true)}
    <div class="cols cal-cols"><div class="col">${calendar("plan", ui.selected, null)}</div>
    <div class="col"><div class="card side">
      <div class="side-date">${esc(appDate(ui.selected))}</div>
      <div class="status">${statusText(false, ui.selected)}</div></div>
      ${readings()}</div></div>${bibleArt()}`;
}
function logPage() {
  const leaves = readDayKeys(st), m = ui.months.log || new Date(ui.recordDate.getFullYear(), ui.recordDate.getMonth(), 1);
  const count = [...leaves].filter(k => { const d = fromSec(Number(k)); return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth(); }).length;
  return `${pageHead(T("実際に読んだ日", "Days I Read", "실제로 읽은 날"))}
    <div class="cols cal-cols"><div class="col">${calendar("log", ui.recordDate, leaves)}</div>
    <div class="col"><div class="card side">
      <div class="side-date">${esc(appDate(ui.recordDate))}</div>
      <div class="status">${statusText(true, ui.recordDate)}</div>
      <div class="side-rule"></div>
      <div class="side-label">${esc(T(`${monthTitle(m)}の読書日数`, `Days read in ${monthTitle(m)}`, `${monthTitle(m)} 읽은 날`))}</div>
      <div class="side-count">${count}<small>${T("日", count === 1 ? " day" : " days", "일")}</small></div>
    </div></div></div>${bibleArt()}`;
}

// ───── あゆみ ─────
// 1つの書の章ごとの四角：{ n：章の番号, done：読み終えた回数, partial：途中まで読んだか }
function chapterBoxes(kind, bi) {
  const bk = books(st.bible, kind), rounds = kind === "old" ? 1 : st.ntRounds;
  const per = flat(st.bible, kind).length, ranges = readRanges(st, kind);
  let begin = 0;
  for (let i = 0; i < bi; i++) begin += bk[i][1].reduce((x, y) => x + y, 0);
  return bk[bi][1].map((count, ci) => {
    let done = 0, partial = false;
    for (let round = 0; round < rounds; round++) {
      const s = begin + round * per, e = s + count;
      if (ranges.some(r => r[0] <= s && r[1] >= e)) { done++; continue; }
      partial = ranges.some(r => r[0] < e && r[1] > s);
      break;
    }
    begin += count;
    return { n: ci + 1, done, partial };
  });
}
function ayumiSection(title, boxes, kind) {
  const html = boxes.map((b, i) => {
    const cls = b.done > 0 ? "box fin" : b.reach !== null ? "box reading-now" : "box";
    return `<button class="${cls}" data-act="openBook" data-kind="${kind}" data-i="${i}"><div class="n lt-${bibleLanguage(st.bible)}">${esc(b.name)}</div>${b.sub.map((s, j) => `<div class="s lt-${subLangs()[j]}">${esc(s)}</div>`).join("")}
      ${b.done > 0 ? `<div class="mark">${"✓".repeat(b.done)}</div>` : ""}
      ${b.reach !== null ? `<div class="reach">${esc(T(`${b.reach}章まで`, `to ch. ${b.reach}`, `${b.reach}장까지`))}</div>` : ""}</button>`;
  }).join("");
  return `<div class="row" style="margin:18px 0 10px"><h2 style="margin:0">${esc(title)}</h2>
    <span class="caption">${boxes.filter(b => b.done > 0).length} / ${boxes.length}${T("巻", " books", "권")}</span></div><div class="grid3">${html}</div>`;
}
function ayumiPage() {
  return `${pageHead(T("あゆみ", "Progress", "발걸음"))}
    ${ayumiSection(T("旧約聖書", "Old Testament", "구약성경"), bookBoxes(st, "old"), "old")}
    ${ayumiSection(T("新約聖書", "New Testament", "신약성경"), bookBoxes(st, "new"), "new")}
    <p class="caption" style="margin-top:20px">${T("※ チェックを付けた分で、読み終えたかどうかを決めています。その書の全部の節にチェックが付くと ✓ になります。",
      "* A book is marked as finished from your check marks. When every verse of a book is checked, it gets a ✓.",
      "※ 체크한 부분으로 다 읽었는지를 판단합니다. 그 책의 모든 절에 체크가 되면 ✓가 붙습니다.")}</p>`;
}

// ───── 設定 ─────
function select(name, value, options) {
  return `<select data-set="${name}">${options.map(([v, label]) => `<option value="${esc(v)}"${String(v) === String(value) ? " selected" : ""}>${esc(label)}</option>`).join("")}</select>`;
}
function toggleSwitch(name, on) {
  return `<label class="switch"><input type="checkbox" data-set="${name}"${on ? " checked" : ""}><span></span></label>`;
}
function settingsPage() {
  const years = [1, 2, 3, 4].map(y => [y, yearsText(y)]), rounds = [1, 2].map(n => [n, roundsText(n)]);
  return `${pageHead(T("設定", "Settings", "설정"), "secretTap")}<div class="narrow">
  <div class="list">
    <div class="item"><span>${T("アプリの言語", "App language", "앱 언어")}</span>${select("appLang", st.appLang, [["auto", T("ブラウザに合わせる", "Same as browser", "브라우저에 맞추기")], ["ja", "日本語"], ["en", "English"], ["ko", "한국어"]])}</div>
    <div class="item"><span>${T("聖書翻訳", "Bible translation", "성경 번역")}</span>${select("bible", st.bible, BIBLE_CHOICES.map(b => [b, bibleLabel(b)]))}</div>
    <div class="item"><span>${T("通読開始日", "Start date", "통독 시작일")}</span><span><span class="val">${esc(appDate(startDay(st)))}</span>　<button class="btn-link" data-act="openStart">${T("変更", "Change", "변경")}</button></span></div>
  </div>
  <div class="list" style="margin-top:14px">
    <div class="item"><span>${T("通読期間", "Reading period", "통독 기간")}</span>${select("years", st.years, years)}</div>
  </div>
  <p class="footer">${esc(T(`開始日から数えた年数です。（${appDate(startDay(st))} 〜 ${appDate(lastDay(st, st.years))}）`, `Years counted from the start date. (${appDate(startDay(st))} – ${appDate(lastDay(st, st.years))})`, `시작일부터 센 햇수입니다. (${appDate(startDay(st))} ~ ${appDate(lastDay(st, st.years))})`))}</p>
  <div class="list" style="margin-top:14px">
    <div class="item"><span>${T("新約を読む回数", "Times to read the NT", "신약을 읽는 횟수")}</span>${select("ntRounds", st.ntRounds, rounds)}</div>
  </div>
  <p class="footer" style="white-space:pre-line">${esc(T("途中で聖書翻訳・通読期間・新約を読む回数を変えると、昨日までの予定はそのままにして、残りを今日から割り直します。何度も変えると、1日に読む量が時期によって少しずつちがってきます。\n最初からきれいに割り振り直したいときは、通読開始日を決め直してください（チェックの記録は残ります）。", "If you change the translation, reading period, or NT count midway, your schedule up to yesterday stays the same and the rest is re-divided from today. Changing them many times can make the daily amount vary over time.\nTo divide everything evenly from the beginning, set the start date again (your check marks are kept).", "도중에 성경 번역·통독 기간·신약을 읽는 횟수를 바꾸면, 어제까지의 계획은 그대로 두고 남은 부분을 오늘부터 다시 나눕니다. 여러 번 바꾸면 하루에 읽는 양이 시기에 따라 조금씩 달라집니다.\n처음부터 고르게 다시 나누고 싶을 때는 통독 시작일을 다시 정해 주세요(체크 기록은 남습니다)."))}</p>

  <div class="group-title">${T("文字の大きさ", "Text size", "글자 크기")}</div>
  ${textSizeRows()}

  <div class="group-title">${T("書名の表示", "Book names", "책 이름 표시")}</div>
  <div class="list">
    <div class="item"><span>${T("日本語の書名も出す", "Show Japanese book names", "일본어 책 이름도 표시")}</span>${toggleSwitch("showJaNames", st.showJaNames)}</div>
    <div class="item"><span>${T("英語の書名も出す", "Show English book names", "영어 책 이름도 표시")}</span>${toggleSwitch("showEnNames", st.showEnNames)}</div>
    <div class="item"><span>${T("韓国語の書名も出す", "Show Korean book names", "한국어 책 이름도 표시")}</span>${toggleSwitch("showKoNames", st.showKoNames)}</div>
    <div class="item"><span>${T("日本語の書名", "Japanese names", "일본어 책 이름")}</span>${select("jaNameStyle", st.jaNameStyle, [["shinkyodo", T("新共同訳", "Shinkyodo-yaku", "신공동역")], ["shinkaiyaku2", T("新改訳", "Shinkaiyaku", "신개역")]])}</div>
    <div class="item"><span>${T("韓国語の書名", "Korean names", "한국어 책 이름")}</span>${select("koNameStyle", st.koNameStyle, [["gaeyeok", "개역개정"], ["hkjv", "한글킹제임스"]])}</div>
  </div>
  <p class="footer">${T("読む場所の下と「あゆみ」タブに、ほかの言葉の書名を出します。選んでいる聖書と同じ言葉の書名は出しません。英語の書名は NIV・KJV で同じです。", "Shows book names in other languages under the passage and in the Progress tab. Names in the same language as the selected Bible are not shown. English names are the same for NIV and KJV.", "읽을 부분 아래와 '발걸음' 탭에 다른 언어의 책 이름을 표시합니다. 선택한 성경과 같은 언어의 책 이름은 표시하지 않습니다. 영어 책 이름은 NIV와 KJV가 같습니다.")}</p>

  <div class="group-title">${T("記録の引っ越し", "Move your records", "기록 옮기기")}</div>
  <div class="list">
    <div class="item action" data-act="export">⬆︎ ${T("記録を書き出す", "Export records", "기록 내보내기")}</div>
    <div class="item action" data-act="import">⬇︎ ${T("記録を読み込む", "Import records", "기록 가져오기")}</div>
    <div class="item"><span>${T("前回の書き出し", "Last export", "마지막 내보내기")}</span><span class="val">${st.lastExport > 0 ? esc(appDate(fromSec(st.lastExport))) : T("まだありません", "None yet", "아직 없습니다")}</span></div>
  </div>
  <p class="footer">${T("記録はこのブラウザの中に保存されます。ブラウザの履歴やWebサイトのデータを消すと、記録も消えてしまいます。", "Your records are saved inside this browser. If you clear the browser's history or website data, your records are deleted too.", "기록은 이 브라우저 안에 저장됩니다. 브라우저의 방문 기록이나 웹사이트 데이터를 지우면 기록도 지워집니다.")}<br>
  ${T("【記録を書き出す】月に1回くらい書き出して、ファイルを安全な場所に保存しておくと安心です。", "[Export records] Export about once a month and keep the file in a safe place for peace of mind.", "[기록 내보내기] 한 달에 한 번쯤 내보내서 파일을 안전한 곳에 저장해 두면 안심입니다.")}<br>
  ${T("【記録を読み込む】記録を戻したいときだけ使います。読み込むと、今の記録は読み込んだ記録に置き換わります。いちばん新しいファイルを選んでください。iPhone アプリ「聖書のあゆみ」のファイルも読み込めます。", "[Import records] Use this only when you want to restore your records. Importing replaces your current records with the imported ones. Choose the newest file. Files from the Bible Walk iPhone app can be imported too.", "[기록 가져오기] 기록을 되돌리고 싶을 때만 사용합니다. 가져오면 지금의 기록은 가져온 기록으로 바뀝니다. 가장 최신 파일을 선택해 주세요. iPhone 앱 '성경의 발걸음'의 파일도 가져올 수 있습니다.")}</p>

  <div class="list" style="margin-top:22px"><div class="item danger" data-act="reset">${T("記録をすべて消す", "Delete all records", "모든 기록 삭제")}</div></div>
  <p class="footer">${T("チェックや葉っぱの記録を全部消して、今日から始め直します。聖書翻訳・通読期間・新約を読む回数の設定は残ります。", "Deletes all check marks and leaves, and starts again from today. Your Bible translation, reading period, and NT count settings are kept.", "체크와 잎사귀 기록을 모두 지우고 오늘부터 다시 시작합니다. 성경 번역·통독 기간·신약을 읽는 횟수 설정은 남습니다.")}</p>
  <div class="list" style="margin-top:22px"><a class="item action" href="./privacy.html" style="text-decoration:none">${T("プライバシーポリシー", "Privacy Policy", "개인정보 처리방침")}<span class="val">›</span></a></div></div>`;
}

// 設定を変えたとき（翻訳・期間・回数は、確認してから変える）
function onSetting(name, el) {
  const now = new Date();
  if (el.type === "checkbox") { st[name] = el.checked; save(); render(); return; }
  const v = el.value;
  if (name === "appLang" || name === "jaNameStyle" || name === "koNameStyle") { st[name] = v; save(); render(); return; }
  if (name === "bible") {
    if (v === st.bible) return;
    render();   // 決まるまでは、選ぶ欄を元に戻しておく
    ask(T("聖書翻訳を変えますか？", "Change the Bible translation?", "성경 번역을 바꿀까요?"),
      T(`${bibleLabel(v)}にします。\n\n書の名前や、章・節の数え方が変わります。今読んでいるところは、同じ書のほぼ同じ場所から続きます。チェックの記録はそのままです。`, `Switching to ${bibleLabel(v)}.\n\nBook names and chapter/verse numbering will change. You will continue from about the same place in the same book. Your check marks stay as they are.`, `${bibleLabel(v)}(으)로 바꿉니다.\n\n책 이름과 장·절을 세는 방식이 바뀝니다. 지금 읽고 있는 곳은 같은 책의 거의 같은 곳에서 이어집니다. 체크 기록은 그대로입니다.`),
      [CANCEL(), { label: T("変更する", "Change", "변경"), style: "bold", act: () => { changeBible(st, v); save(); render(); } }]);
    return;
  }
  if (name === "years") {
    const y = Number(v);
    if (y === st.years) return;
    render();
    const part = newPart(st, y, now);
    if (!part) {
      alertBox(T("通読期間を変えられません", "Can't change the reading period", "통독 기간을 바꿀 수 없습니다"),
        T(`開始日から数えて${y}年（${appDate(lastDay(st, y))}まで）では、残りを読む日がありません。もっと長い期間を選んでください。`, `With ${yearsText(y)} from the start date (until ${appDate(lastDay(st, y))}), there are no days left to read the rest. Please choose a longer period.`, `시작일부터 ${y}년(${appDate(lastDay(st, y))}까지)으로는 남은 부분을 읽을 날이 없습니다. 더 긴 기간을 선택해 주세요.`));
      return;
    }
    ask(T("通読期間を変えますか？", "Change the reading period?", "통독 기간을 바꿀까요?"),
      T(`開始日から数えて${y}年にします。\n最後の日：${appDate(lastDay(st, y))}\n\n昨日までの予定はそのままにして、残りを${appDate(part.from)}から最後の日までで割り直します。`, `The period will be ${yearsText(y)} from the start date.\nLast day: ${appDate(lastDay(st, y))}\n\nYour schedule up to yesterday stays the same, and the rest is re-divided from ${appDate(part.from)} to the last day.`, `시작일부터 ${y}년으로 합니다.\n마지막 날: ${appDate(lastDay(st, y))}\n\n어제까지의 계획은 그대로 두고, 남은 부분을 ${appDate(part.from)}부터 마지막 날까지 다시 나눕니다.`),
      [CANCEL(), { label: T("変更する", "Change", "변경"), style: "bold", act: () => { changeYears(st, y, new Date()); save(); render(); } }]);
    return;
  }
  if (name === "ntRounds") {
    const n = Number(v);
    if (n === st.ntRounds) return;
    render();
    const part = newPart(st, st.years, now);
    if (!part) {
      alertBox(T("新約を読む回数を変えられません", "Can't change the NT count", "신약을 읽는 횟수를 바꿀 수 없습니다"),
        T("通読期間が終わっていて、残りを読む日がありません。ホームの「もう一度はじめる」から、回数を選び直してください。", "Your reading period has ended, and there are no days left. Please choose the count again from “Start again” on the Home tab.", "통독 기간이 끝나서 남은 날이 없습니다. 홈의 '다시 시작하기'에서 횟수를 다시 선택해 주세요."));
      return;
    }
    ask(T("新約を読む回数を変えますか？", "Change the NT count?", "신약을 읽는 횟수를 바꿀까요?"),
      T(`新約を期間内に${n}回読む計画にします。\n\n昨日までの予定はそのままにして、残りを${appDate(part.from)}から最後の日までで割り直します。`, `You will read the New Testament ${n === 1 ? "once" : "twice"} during the period.\n\nYour schedule up to yesterday stays the same, and the rest is re-divided from ${appDate(part.from)} to the last day.`, `기간 안에 신약을 ${n}회 읽는 계획으로 합니다.\n\n어제까지의 계획은 그대로 두고, 남은 부분을 ${appDate(part.from)}부터 마지막 날까지 다시 나눕니다.`),
      [CANCEL(), { label: T("変更する", "Change", "변경"), style: "bold", act: () => { changeRounds(st, n, new Date()); save(); render(); } }]);
  }
}

// ───── 記録の書き出し・読み込み（iPhone アプリと同じ形） ─────
function exportRecords() {
  const now = new Date();
  const data = { format: 1, exportedAt: now.getTime() / 1000, records: st.records, checkedOn: st.checkedOn, start: st.start,
                 years: st.years, plans: st.plans, bible: st.bible, ntRounds: st.ntRounds };
  const head = T("聖書のあゆみ_記録", "BibleWalk_records", "성경의발걸음_기록");
  const fileName = `${head}_${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}.json`;
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  st.lastExport = now.getTime() / 1000;   // 1か月後のお知らせに使う
  save(); render();
}
function readBackup(text) {
  let b;
  try { b = JSON.parse(text); } catch (e) { return null; }
  if (!b || b.format !== 1 || typeof b.exportedAt !== "number" || typeof b.records !== "string" || typeof b.checkedOn !== "string" ||
      typeof b.start !== "number" || typeof b.years !== "number" || typeof b.plans !== "string") return null;
  return b;
}
function onImportFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const b = readBackup(String(reader.result));
    if (!b) {
      alertBox(T("このファイルは読み込めません", "This file can't be imported", "이 파일은 가져올 수 없습니다"),
        T("「記録を書き出す」で作ったファイルを選んでください。", "Please choose a file made with “Export records”.", "'기록 내보내기'로 만든 파일을 선택해 주세요."));
      return;
    }
    const when = appDate(fromSec(b.exportedAt));
    ask(T("記録を読み込みますか？", "Import these records?", "기록을 가져올까요?"),
      T(`${when} に書き出した記録です。\n今のこのブラウザの記録は、読み込んだ記録に置き換わります。`, `These records were exported on ${when}.\nThe records in this browser will be replaced with the imported ones.`, `${when}에 내보낸 기록입니다.\n지금 이 브라우저의 기록은 가져온 기록으로 바뀝니다.`),
      [CANCEL(), { label: T("読み込む", "Import", "가져오기"), style: "bold", act: () => {
        st.records = b.records; st.checkedOn = b.checkedOn; st.start = b.start; st.years = Math.min(Math.max(Math.round(b.years), 1), 4); st.plans = b.plans;
        st.bible = BIBLES[b.bible] ? b.bible : "shinkyodo";   // 翻訳の種類が入っていない古いファイルは新共同訳
        st.ntRounds = b.ntRounds === 2 ? 2 : 1;               // 回数が入っていない古いファイルは1回
        save(); render();
      } }]);
  };
  reader.readAsText(file);
}

// ───── 記録をすべて消す・新しく始める ─────
function askReset() {
  ask(T("記録をすべて消しますか？", "Delete all records?", "모든 기록을 지울까요?"),
    T("チェックや葉っぱの記録が全部消え、元に戻せません。\n\n消す前に「記録を書き出す」で保存しておくと安心です。", "All check marks and leaves will be deleted. This can't be undone.\n\nWe recommend saving them first with “Export records”.", "체크와 잎사귀 기록이 모두 지워지며, 되돌릴 수 없습니다.\n\n지우기 전에 '기록 내보내기'로 저장해 두면 안심입니다."),
    [CANCEL(), { label: T("消す", "Delete", "삭제"), style: "red", act: () => ask(T("本当に消しますか？", "Are you sure?", "정말 지울까요?"),
      T("この操作は元に戻せません。消したあと、聖書翻訳・通読期間・新約を読む回数・通読開始日を選び直せます。", "This can't be undone. Afterwards, you can choose the Bible translation, reading period, NT count, and start date again.", "이 작업은 되돌릴 수 없습니다. 지운 뒤에 성경 번역·통독 기간·신약을 읽는 횟수·통독 시작일을 다시 선택할 수 있습니다."),
      [CANCEL(), { label: T("すべて消す", "Delete all", "모두 삭제"), style: "red", act: () => {
        st.records = ""; st.checkedOn = ""; st.plans = ""; st.start = toSec(midnight(new Date()));
        ui.selected = midnight(new Date()); ui.recordDate = midnight(new Date()); ui.months = {};
        save(); openRestart();
      } }]) }]);
}
function openRestart() {
  ui.restart = { bible: st.bible, years: st.years, rounds: st.ntRounds, start: midnight(new Date()) };
  delete ui.months.restart;
  ui.sheet = "restart"; render();
}
function restartLastDay() { return addDays(addYears(ui.restart.start, ui.restart.years), -1); }

// ───── 下から出る画面 ─────
function sheetHTML() {
  if (ui.sheet === "sel") {
    return `<div class="sheet"><div class="bar-top"><span></span><span class="t">${T("読む予定日", "Reading date", "읽을 날짜")}</span>
      <button data-act="closeSheet">${T("閉じる", "Close", "닫기")}</button></div><div class="inner" style="padding-top:14px">${calendar("sel", ui.selected, null)}</div></div>`;
  }
  if (ui.sheet === "book") {
    // 章の一覧：読み終えた章には葉っぱ（2回目も読み終えたら2枚）、途中まで読んだ章は緑の枠
    const { kind, i } = ui.book, name = books(st.bible, kind)[i][0], subs = otherNames(st, kind, i);
    const chs = chapterBoxes(kind, i), read = chs.filter(c => c.done > 0).length;
    const cells = chs.map(c => `<div class="ch${c.done > 0 ? " done" : ""}${c.partial ? " part" : ""}">
      <div class="cn">${esc(T(`${c.n}章`, `Ch. ${c.n}`, `${c.n}장`))}</div><div class="cl">${leafIcon(15).repeat(c.done)}</div></div>`).join("");
    return `<div class="sheet"><div class="bar-top"><span></span><span class="t">${esc(name)}</span>
      <button data-act="closeSheet">${T("閉じる", "Close", "닫기")}</button></div>
      <div class="inner" style="padding-top:14px"><div class="ch-head"><div class="ch-title lt-${bibleLanguage(st.bible)}">${esc(name)}</div>
      ${subs.map((x, j) => `<div class="caption lt-${subLangs()[j]}">${esc(x)}</div>`).join("")}
      <div class="caption">${esc(T(`読み終えた章：${read} / ${chs.length}章`, `Chapters read: ${read} / ${chs.length}`, `다 읽은 장: ${read} / ${chs.length}장`))}</div></div>
      <div class="ch-grid">${cells}</div>
      <p class="footer">${T("※ その章の全部の節にチェックが付くと、葉っぱが付きます。途中まで読んだ章は緑の枠で囲みます。", "* A leaf appears when every verse of a chapter is checked. Chapters you are partway through have a green border.", "※ 그 장의 모든 절에 체크가 되면 잎사귀가 붙습니다. 도중까지 읽은 장은 초록색 테두리로 표시합니다.")}</p></div></div>`;
  }
  if (ui.sheet === "textsize") {
    return `<div class="sheet"><div class="bar-top"><span></span><span class="t">${T("文字の大きさ", "Text size", "글자 크기")}</span>
      <button data-act="closeSheet">${T("閉じる", "Close", "닫기")}</button></div><div class="inner" style="padding-top:14px">${textSizeRows()}</div></div>`;
  }
  if (ui.sheet === "missed") {
    const rows = missedDays().map(m => `<button class="item missed-row" data-act="pickMissed" data-day="${toSec(m.date)}">
      <span>${esc(appDate(m.date))}</span><span class="val">${esc(missedKindsText(m.kinds))}　›</span></button>`).join("");
    return `<div class="sheet"><div class="bar-top"><span></span><span class="t">${T("チェックしていない日", "Unchecked days", "체크하지 않은 날")}</span>
      <button data-act="closeSheet">${T("閉じる", "Close", "닫기")}</button></div>
      <div class="inner" style="padding-top:14px"><div class="list">${rows || `<div class="item">${T("ありません", "None", "없습니다")}</div>`}</div>
      <p class="footer">${T("日付を押すと、ホームでその日の分をチェックできます。", "Tap a date to check that day's reading on the Home tab.", "날짜를 누르면 홈에서 그날 분량을 체크할 수 있습니다.")}</p></div></div>`;
  }
  if (ui.sheet === "start") {
    return `<div class="sheet"><div class="bar-top"><button data-act="closeSheet">${T("やめる", "Cancel", "취소")}</button>
      <span class="t">${T("通読開始日", "Start date", "통독 시작일")}</span><button data-act="decideStart"><b>${T("決定", "Done", "결정")}</b></button></div>
      <div class="inner" style="padding-top:14px">${calendar("start", ui.pendingStart, null)}
      <p class="center">${esc(appDate(ui.pendingStart))}</p></div></div>`;
  }
  if (ui.sheet === "restart") {
    const r = ui.restart;
    return `<div class="sheet"><div class="bar-top"><button data-act="closeSheet">${T("やめる", "Cancel", "취소")}</button>
      <span class="t">${T("新しく始める", "Start a new plan", "새로 시작하기")}</span><button data-act="decideRestart"><b>${T("はじめる", "Start", "시작")}</b></button></div>
      <div class="inner" style="padding-top:14px"><div class="list">
        <div class="item"><span>${T("聖書翻訳", "Bible translation", "성경 번역")}</span>${select("r.bible", r.bible, BIBLE_CHOICES.map(b => [b, bibleLabel(b)]))}</div>
        <div class="item"><span>${T("通読期間", "Reading period", "통독 기간")}</span>${select("r.years", r.years, [1, 2, 3, 4].map(y => [y, yearsText(y)]))}</div>
        <div class="item"><span>${T("新約を読む回数", "Times to read the NT", "신약을 읽는 횟수")}</span>${select("r.rounds", r.rounds, [1, 2].map(n => [n, roundsText(n)]))}</div>
        <div class="item"><span>${T("通読開始日", "Start date", "통독 시작일")}</span><span class="val">${esc(appDate(r.start))}</span></div>
      </div><div style="height:12px"></div>${calendar("restart", r.start, null)}
      <p class="footer" style="white-space:pre-line">${esc(T(`最後の日：${appDate(restartLastDay())}\n\nこれまでのチェックや葉っぱの記録は残ります。進み具合は、新しい計画の分だけを数えます。`, `Last day: ${appDate(restartLastDay())}\n\nYour check marks and leaves are kept. Progress counts only the new plan.`, `마지막 날: ${appDate(restartLastDay())}\n\n지금까지의 체크와 잎사귀 기록은 남습니다. 진행 상황은 새 계획만 셉니다.`))}</p></div></div>`;
  }
  return "";
}

// ───── 隠れた操作：「設定」の見出しを続けて5回タップすると、この端末をアクセス数に含めない ─────
// GoatCounter にもともとある「この端末を数えない」印（localStorage の skipgc）を使う
let secretTaps = [];
function secretTap() {
  const now = Date.now();
  secretTaps = secretTaps.filter(t => now - t < 3000).concat([now]);   // 3秒の間に5回
  if (secretTaps.length < 5) return;
  secretTaps = [];
  let skip = false;
  try {
    skip = localStorage.getItem("skipgc") === "t";
    if (skip) localStorage.removeItem("skipgc"); else localStorage.setItem("skipgc", "t");
  } catch (e) { return; }
  if (skip) alertBox(T("アクセス数に含めます", "Counted in visits", "방문 수에 포함합니다"),
    T("この端末もアクセス数に含めます。", "This device will be counted in visits again.", "이 기기도 방문 수에 포함합니다."));
  else alertBox(T("アクセス数に含めません", "Not counted in visits", "방문 수에 포함하지 않습니다"),
    T("この端末はアクセス数に含めません。\nもう一度「設定」を5回タップすると元に戻ります。", "This device will not be counted in visits.\nTap “Settings” 5 times again to undo.", "이 기기는 방문 수에 포함하지 않습니다.\n'설정'을 다시 5번 누르면 되돌아갑니다."));
}

// ───── 画面を作る ─────
const TABS = [
  ["home", "📖", () => T("ホーム", "Home", "홈")],
  ["plan", "📅", () => T("通読予定", "Plan", "통독 계획")],
  ["log", leafIcon(22), () => T("読書記録", "Log", "읽은 기록")],
  ["ayumi", "🔲", () => T("あゆみ", "Progress", "발걸음")],
  ["settings", "⚙️", () => T("設定", "Settings", "설정")],
];
function renderLayer() {
  let html = "";
  if (ui.sheet) html += `<div class="overlay">${sheetHTML()}</div>`;
  if (ui.alerts.length) {
    const a = ui.alerts[0];
    html += `<div class="overlay"><div class="alert" role="alertdialog"><div class="t">${esc(a.title)}</div><div class="m">${esc(a.message)}</div>
      <div class="bs">${a.buttons.map((b, i) => `<button data-alert="${i}" class="${b.style || ""}">${esc(b.label)}</button>`).join("")}</div></div></div>`;
  }
  document.getElementById("layer").innerHTML = html;
}
function render() {
  const l = lang();
  document.documentElement.lang = l;
  applyTextSize();
  document.title = T("聖書のあゆみ", "Bible Walk", "성경의 발걸음");
  const page = { home: homePage, plan: planPage, log: logPage, ayumi: ayumiPage, settings: settingsPage }[ui.tab];
  document.getElementById("app").innerHTML = page();
  document.getElementById("tabs").innerHTML = TABS.map(([id, ic, label]) =>
    `<button data-tab="${id}" class="${ui.tab === id ? "on" : ""}"><span class="ic">${ic}</span><span class="lb">${esc(label())}</span></button>`).join("");
  renderLayer();
}

// ───── ボタンを押したとき ─────
document.addEventListener("click", ev => {
  const alertBtn = ev.target.closest("[data-alert]");
  if (alertBtn) {
    const a = ui.alerts.shift(), b = a.buttons[Number(alertBtn.dataset.alert)];
    renderLayer();
    if (b.act) b.act();
    return;
  }
  const tabBtn = ev.target.closest("[data-tab]");
  if (tabBtn) { ui.tab = tabBtn.dataset.tab; render(); window.scrollTo(0, 0); return; }
  const el = ev.target.closest("[data-act]");
  if (!el) return;
  const act = el.dataset.act, id = el.dataset.cal;
  switch (act) {
    case "toggle": doToggle(el.dataset.kind); break;
    case "pick": setCalDate(id, midnight(fromSec(Number(el.dataset.day)))); render(); break;
    case "month": { const m = ui.months[id]; ui.months[id] = new Date(m.getFullYear(), m.getMonth() + Number(el.dataset.n), 1); render(); break; }
    case "today": { const t = midnight(new Date()); setCalDate(id, t); ui.months[id] = new Date(t.getFullYear(), t.getMonth(), 1); render(); break; }
    case "openSel": delete ui.months.sel; ui.sheet = "sel"; render(); break;
    case "openStart": ui.pendingStart = startDay(st); delete ui.months.start; ui.sheet = "start"; render(); break;
    case "closeSheet": ui.sheet = null; render(); break;
    case "decideStart":
      ask(T("通読開始日を変えますか？", "Change the start date?", "통독 시작일을 바꿀까요?"),
        T(`${appDate(ui.pendingStart)}から始める計画に作り直します。旧約・新約とも最初の節から割り直します。\n\nこれまでのチェックは残りますが、その日の読む場所と合わなくなることがあります。`, `The plan will be rebuilt to start on ${appDate(ui.pendingStart)}. Both Testaments will be re-divided from the first verse.\n\nYour check marks are kept, but they may no longer match the passage for that day.`, `${appDate(ui.pendingStart)}부터 시작하는 계획으로 다시 만듭니다. 구약·신약 모두 첫 절부터 다시 나눕니다.\n\n지금까지의 체크는 남지만, 그날 읽을 부분과 맞지 않게 될 수 있습니다.`),
        [CANCEL(), { label: T("変更する", "Change", "변경"), style: "bold", act: () => { setStart(st, ui.pendingStart); ui.sheet = null; save(); render(); } }]);
      break;
    case "openRestart": openRestart(); break;
    case "openMissed": ui.sheet = "missed"; render(); break;
    case "openTextSize": ui.sheet = "textsize"; render(); break;
    case "setTs": st["textSize_" + el.dataset.l] = Number(el.dataset.v); save(); render(); break;
    case "resetTs": st.textSize_ja = 0; st.textSize_en = 0; st.textSize_ko = 0; save(); render(); break;
    case "openBook": ui.book = { kind: el.dataset.kind, i: Number(el.dataset.i) }; ui.sheet = "book"; render(); break;
    case "pickMissed": ui.selected = midnight(fromSec(Number(el.dataset.day))); ui.sheet = null; ui.tab = "home"; render(); window.scrollTo(0, 0); break;
    case "decideRestart": {
      const r = ui.restart;
      ask(T("この内容で始めますか？", "Start with these settings?", "이 내용으로 시작할까요?"),
        T(`${bibleLabel(r.bible)}・${r.years}年（${appDate(r.start)}〜${appDate(restartLastDay())}）・新約${r.rounds}回`, `${bibleLabel(r.bible)} · ${yearsText(r.years)} (${appDate(r.start)} – ${appDate(restartLastDay())}) · NT ${roundsText(r.rounds).toLowerCase()}`, `${bibleLabel(r.bible)} · ${r.years}년 (${appDate(r.start)} ~ ${appDate(restartLastDay())}) · 신약 ${r.rounds}회`),
        [CANCEL(), { label: T("はじめる", "Start", "시작"), style: "bold", act: () => {
          st.bible = r.bible; st.years = r.years; st.ntRounds = r.rounds; st.start = toSec(midnight(r.start)); st.plans = "";
          ui.selected = midnight(new Date()); ui.sheet = null; save(); render();
        } }]);
      break;
    }
    case "export": exportRecords(); break;
    case "import": document.getElementById("importFile").click(); break;
    case "reset": askReset(); break;
    case "secretTap": secretTap(); break;
  }
});
document.addEventListener("change", ev => {
  const el = ev.target;
  if (el.id === "importFile") { if (el.files && el.files[0]) onImportFile(el.files[0]); el.value = ""; return; }
  const name = el.dataset && el.dataset.set;
  if (!name) return;
  if (name.startsWith("r.")) {   // 「新しく始める」画面の中の選ぶ欄
    const k = name.slice(2);
    ui.restart[k] = k === "bible" ? el.value : Number(el.value);
    render(); return;
  }
  onSetting(name, el);
});

// ───── 書き出しのお知らせ（最後に書き出してから1か月） ─────
function checkExportReminder() {
  if (ui.alerts.some(a => a.kind === "export")) return;
  if (!exportDue(st, new Date())) return;
  ui.alerts.push({ kind: "export", title: T("記録を書き出しましょう", "Time to export your records", "기록을 내보내요"),
    message: T(`${st.lastExport > 0 ? "前回の書き出し" : "通読を始めて"}から1か月たちました。記録を書き出して、ファイルを安全な場所に保存しておくと安心です。`, `It has been a month since ${st.lastExport > 0 ? "your last export" : "you started reading"}. Export your records and keep the file in a safe place for peace of mind.`, `${st.lastExport > 0 ? "마지막으로 내보낸 지" : "통독을 시작한 지"} 한 달이 지났습니다. 기록을 내보내서 파일을 안전한 곳에 저장해 두면 안심입니다.`),
    buttons: [
      { label: T("あとで", "Later", "나중에"), style: "cancel", act: () => { st.remindAfter = Date.now() / 1000 + 7 * 86400; save(); } },   // 7日後にもう一度
      { label: T("設定を開く", "Open Settings", "설정 열기"), style: "bold", act: () => { st.remindAfter = Date.now() / 1000 + 86400; save(); ui.tab = "settings"; render(); } },   // 書き出さなかったときは、次の日にもう一度
    ] });
  renderLayer();
}

// 日付が変わってから開き直したときは、読む予定日を今日にする
let openedDay = dayKey(new Date());
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  const today = dayKey(new Date());
  if (today !== openedDay) { openedDay = today; ui.selected = midnight(new Date()); ui.recordDate = midnight(new Date()); render(); }
  checkExportReminder();
});

save();
render();
checkExportReminder();

// ───── オフラインでも使えるようにする（PWA） ─────
// サービスワーカー（sw.js）は、インターネットに公開したとき（https）にだけ動く。Mac のファイルを直接開いたときは何もしない
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
}
