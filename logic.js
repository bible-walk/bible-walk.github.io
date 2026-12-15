// 聖書のあゆみ（Web アプリ版）の計算の部分
// iPhone アプリ（ContentView.swift）と同じ決まりで計算する。画面の部分は app.js
// 記録の形も iPhone アプリと同じ（日付は「その日の0時」の秒の数）

"use strict";

// ───── 日付 ─────
const DAY_MS = 86400000;
function midnight(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function toSec(d) { return Math.floor(d.getTime() / 1000); }
function fromSec(s) { return new Date(s * 1000); }
function dayKey(d) { return String(toSec(midnight(d))); }   // 記録に使う、その日の名前
function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
function addMonths(d, n) {
  const r = new Date(d.getFullYear(), d.getMonth() + n, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
  // 1/31 の1か月後のように日がない月は、その月の最後の日にする（iPhone と同じ）
  if (r.getMonth() !== ((d.getMonth() + n) % 12 + 12) % 12) return new Date(d.getFullYear(), d.getMonth() + n + 1, 0, d.getHours(), d.getMinutes(), d.getSeconds());
  return r;
}
function addYears(d, y) {
  const r = new Date(d.getFullYear() + y, d.getMonth(), d.getDate());
  if (r.getMonth() !== d.getMonth()) return new Date(d.getFullYear() + y, d.getMonth() + 1, 0);   // 2/29 → 2/28
  return r;
}
function dayCount(a, b) { return Math.round((midnight(b) - midnight(a)) / DAY_MS); }
function sameDay(a, b) { return dayCount(a, b) === 0; }

// ───── 翻訳 ─────
const BIBLE_CHOICES = ["shinkyodo", "shinkaiyaku2", "niv", "kjv", "gaeyeok", "hkjv"];
function bibleLanguage(b) {
  if (b === "niv" || b === "kjv") return "en";
  if (b === "gaeyeok" || b === "hkjv") return "ko";
  return "ja";
}
function books(b, kind) { return (BIBLES[b] || BIBLES.shinkyodo)[kind]; }   // [[書名, [節の数]], ...]
// 聖書の全部の節を1列に並べたもの（書の番号・章・節）。翻訳ごとに1回だけ作る
const flatCache = {};
function flat(b, kind) {
  const key = b + "/" + kind;
  if (!flatCache[key]) {
    const list = [];
    books(b, kind).forEach(([, verses], bi) => verses.forEach((count, ci) => {
      for (let v = 1; v <= count; v++) list.push([bi, ci + 1, v]);
    }));
    flatCache[key] = list;
  }
  return flatCache[key];
}
function bookTotal(bk) { return bk.reduce((a, [, v]) => a + v.reduce((x, y) => x + y, 0), 0); }
// 旧約の何節目かを、別の翻訳の「同じ書の、ほぼ同じ場所」の何節目かに直す
function convertOld(index, fromBooks, toBooks) {
  let rest = index, toStart = 0;
  for (let i = 0; i < Math.min(fromBooks.length, toBooks.length); i++) {
    const aLen = fromBooks[i][1].reduce((x, y) => x + y, 0), bLen = toBooks[i][1].reduce((x, y) => x + y, 0);
    if (rest < aLen) return toStart + Math.floor(rest * bLen / aLen);
    rest -= aLen; toStart += bLen;
  }
  return toStart;
}
// 新約の何節目か（2回読むときは2回分の通し番号）を、別の翻訳の数え方に直す
function convertNew(index, fromBooks, toBooks) {
  const ft = bookTotal(fromBooks), tt = bookTotal(toBooks);
  return Math.floor(index / ft) * tt + convertOld(index % ft, fromBooks, toBooks);
}

// ───── 記録 ─────
// st：保存しているもの全部（years, records, start, checkedOn, plans, bible, ntRounds など）
function entries(st) { return new Set(st.records.split("|").filter(x => x)); }
function checkDays(st) {
  const m = {};
  st.checkedOn.split("|").forEach(pair => { const p = pair.split("="); if (p.length === 2 && !(p[0] in m)) m[p[0]] = p[1]; });
  return m;
}
function isDone(st, date, kind) { return entries(st).has(dayKey(date) + kind); }
// 実際に読んだ日（葉っぱを付ける日）の一覧（その日の名前）
function readDayKeys(st) {
  const s = new Set();
  entries(st).forEach(e => { if (e.endsWith("actual")) s.add(e.slice(0, -6)); });
  return s;
}
// チェックを付ける・外す（date：読む予定日、now：今）。両方読んだら true を返す（おめでとうを出す）
function toggle(st, kind, date, now) {
  const e = entries(st), days = checkDays(st);
  const k = dayKey(date) + kind;
  if (e.has(k)) {
    e.delete(k);
    const day = days[k];
    delete days[k];
    if (day !== undefined && !Object.values(days).includes(day)) e.delete(day + "actual");   // 同じ日のチェックがほかになければ「読んだ日」も消す
  } else {
    const today = dayKey(now);
    e.add(k); e.add(today + "actual");
    days[k] = today;
  }
  st.records = [...e].sort().join("|");
  st.checkedOn = Object.keys(days).map(key => key + "=" + days[key]).sort().join("|");
  return e.has(dayKey(date) + "old") && e.has(dayKey(date) + "new");
}

// ───── 計画の区切り（案C） ─────
function startDay(st) { return midnight(fromSec(st.start)); }
function endDate(st, y) { return addYears(startDay(st), y); }
function lastDay(st, y) { return addDays(endDate(st, y), -1); }
function totalVerses(st, kind) { return kind === "old" ? flat(st.bible, "old").length : flat(st.bible, "new").length * st.ntRounds; }
function planParts(st) {
  const saved = st.plans.split(";").map(item => {
    const n = item.split(",").map(Number);
    if ((n.length !== 4 && n.length !== 6) || n.some(isNaN)) return null;
    return { from: midnight(fromSec(n[0])), end: midnight(fromSec(n[1])), oldStart: n[2], newStart: n[3],
             oldGoal: n.length === 6 ? n[4] : null, newGoal: n.length === 6 ? n[5] : null };
  }).filter(x => x);
  return saved.length ? saved : [{ from: startDay(st), end: endDate(st, st.years), oldStart: 0, newStart: 0, oldGoal: null, newGoal: null }];
}
function planText(st, parts) {
  return parts.map(p => [toSec(p.from), toSec(p.end), p.oldStart, p.newStart,
    p.oldGoal ?? totalVerses(st, "old"), p.newGoal ?? totalVerses(st, "new")].join(",")).join(";");
}
// その日に読む節の範囲 [始め, 終わり)。通読期間外なら null
function verseRange(st, kind, date, partsIn) {
  const d = midnight(date), parts = partsIn || planParts(st);
  let i = -1;
  parts.forEach((p, j) => { if (p.from <= d) i = j; });
  if (i < 0 || !(d < parts[i].end)) return null;
  const part = parts[i];
  const begin = kind === "old" ? part.oldStart : part.newStart;
  const goalSaved = kind === "old" ? part.oldGoal : part.newGoal;
  const goal = goalSaved ?? totalVerses(st, kind);
  const days = Math.max(dayCount(part.from, part.end), 1), day = dayCount(part.from, d);
  const rest = Math.max(goal - begin, 0);
  let lo = begin + Math.floor(day * rest / days), hi = begin + Math.floor((day + 1) * rest / days);
  // 新約を2回読むとき：1回目の最後と2回目の最初が同じ日にならないように、日数を分ける
  const oneRound = flat(st.bible, "new").length;
  if (kind === "new" && begin < oneRound && goal > oneRound && days >= 2) {
    const firstDays = Math.min(Math.max(Math.round(days * (oneRound - begin) / rest), 1), days - 1);
    if (day < firstDays) {
      const r1 = oneRound - begin;
      lo = begin + Math.floor(day * r1 / firstDays); hi = begin + Math.floor((day + 1) * r1 / firstDays);
    } else {
      const r2 = goal - oneRound, d2 = day - firstDays, secondDays = days - firstDays;
      lo = oneRound + Math.floor(d2 * r2 / secondDays); hi = oneRound + Math.floor((d2 + 1) * r2 / secondDays);
    }
  }
  // 次の区切りがあるときは、次の区切りの最初の節の手前で止める
  if (i + 1 < parts.length && parts[i + 1].from < part.end) {
    const next = parts[i + 1], ns = kind === "old" ? next.oldStart : next.newStart;
    lo = Math.min(lo, ns); hi = Math.min(hi, ns);
    if (dayCount(d, next.from) === 1) hi = ns;
  }
  return [lo, hi];
}
// 期間を newYears 年に変えたときの新しい区切り。変えられないときは null
function newPart(st, newYears, now) {
  const newEnd = endDate(st, newYears);
  const checked = [];
  entries(st).forEach(item => {
    for (const kind of ["old", "new"]) if (item.endsWith(kind)) {
      const t = Number(item.slice(0, -kind.length));
      if (!isNaN(t)) checked.push({ date: fromSec(t), kind });
    }
  });
  let from = midnight(now) > startDay(st) ? midnight(now) : startDay(st);
  if (checked.length) {
    const last = new Date(Math.max(...checked.map(c => c.date.getTime())));
    if (last >= from) from = addDays(last, 1);
  }
  if (!(from < newEnd)) return null;
  const readUpTo = kind => Math.max(0, ...checked.filter(c => c.kind === kind).map(c => (verseRange(st, kind, c.date) || [0, 0])[1]));
  const startAt = kind => { const r = verseRange(st, kind, from); return r ? r[0] : readUpTo(kind); };
  return { from, end: newEnd, oldStart: startAt("old"), newStart: startAt("new"), oldGoal: null, newGoal: null };
}
function changeYears(st, newYears, now) {
  const part = newPart(st, newYears, now);
  if (!part) return false;
  st.plans = planText(st, planParts(st).filter(p => p.from < part.from).concat([part]));
  st.years = newYears;
  return true;
}
function changeRounds(st, n, now) {
  const cap = flat(st.bible, "new").length * n;
  const part = newPart(st, st.years, now);
  if (!part) return false;
  const before = planParts(st).filter(p => p.from < part.from).map(p => ({
    from: p.from, end: p.end, oldStart: p.oldStart, newStart: Math.min(p.newStart, cap),
    oldGoal: p.oldGoal ?? totalVerses(st, "old"), newGoal: p.newGoal ?? totalVerses(st, "new") }));
  const next = { from: part.from, end: part.end, oldStart: part.oldStart, newStart: Math.min(part.newStart, cap),
                 oldGoal: totalVerses(st, "old"), newGoal: cap };
  st.plans = planText(st, before.concat([next]));
  st.ntRounds = n;
  return true;
}
function changeBible(st, nb) {
  const fo = books(st.bible, "old"), to = books(nb, "old"), fn = books(st.bible, "new"), tn = books(nb, "new");
  if (st.plans) {
    st.plans = planText(st, planParts(st).map(p => ({
      from: p.from, end: p.end,
      oldStart: convertOld(p.oldStart, fo, to), newStart: convertNew(p.newStart, fn, tn),
      oldGoal: convertOld(p.oldGoal ?? totalVerses(st, "old"), fo, to),
      newGoal: convertNew(p.newGoal ?? totalVerses(st, "new"), fn, tn) })));
  }
  st.bible = nb;
}
function setStart(st, date) { st.start = toSec(midnight(date)); st.plans = ""; }

// ───── 読む場所の文字 ─────
function verseText(name, c, v, lang) {
  if (lang === "en") return (name === "Psalms" ? "Psalm" : name) + " " + c + ":" + v;
  if (lang === "ko") return name + " " + c + "장 " + v + "절";
  return name + " " + c + "章" + v + "節";
}
// msg：{ outside, finished, spare }（画面の言葉で）
function passage(st, kind, date, msg) {
  const r = verseRange(st, kind, date);
  if (!r) return msg.outside;
  const all = flat(st.bible, kind), rounds = kind === "old" ? 1 : st.ntRounds, bk = books(st.bible, kind);
  if (r[0] >= all.length * rounds) return msg.finished;
  if (r[1] <= r[0]) return msg.spare;
  const s = all[r[0] % all.length], e = all[(r[1] - 1) % all.length], lang = bibleLanguage(st.bible);
  const from = verseText(bk[s[0]][0], s[1], s[2], lang);
  if (s[0] !== e[0]) return from + (lang === "ja" ? "〜" : lang === "en" ? "–" : "~") + verseText(bk[e[0]][0], e[1], e[2], lang);
  if (lang === "en") {
    if (s[1] !== e[1]) return from + "–" + e[1] + ":" + e[2];
    return s[2] === e[2] ? from : from + "–" + e[2];
  }
  if (lang === "ko") {
    if (s[1] !== e[1]) return from + "~" + e[1] + "장 " + e[2] + "절";
    return s[2] === e[2] ? from : from + "~" + e[2] + "절";
  }
  if (s[1] !== e[1]) return from + "〜" + e[1] + "章" + e[2] + "節";
  return s[2] === e[2] ? from : from + "〜" + e[2] + "節";
}
// i 番目の書の、ほかの言葉の書名（設定でオンにしたもの。選んでいる翻訳と同じ言葉は出さない）
function otherNames(st, kind, i) {
  const main = bibleLanguage(st.bible), out = [];
  const name = b => { const bk = books(b, kind); return i < bk.length ? bk[i][0] : ""; };
  if (st.showJaNames && main !== "ja") out.push(name(st.jaNameStyle));
  if (st.showEnNames && main !== "en") out.push(name("niv"));
  if (st.showKoNames && main !== "ko") out.push(name(st.koNameStyle));
  return out;
}
function subLine(st, kind, date) {
  const r = verseRange(st, kind, date);
  if (!r || r[1] <= r[0]) return null;
  const all = flat(st.bible, kind), rounds = kind === "old" ? 1 : st.ntRounds;
  if (r[0] >= all.length * rounds) return null;
  const s = all[r[0] % all.length][0], e = all[(r[1] - 1) % all.length][0];
  const a = otherNames(st, kind, s), b = otherNames(st, kind, e);
  if (!a.length) return null;
  return (s === e ? a : a.map((x, j) => x + "〜" + b[j])).join(" ・ ");
}

// ───── 進み具合・あゆみ ─────
function readRanges(st, kind) {
  const parts = planParts(st), ranges = [];
  entries(st).forEach(item => {
    if (!item.endsWith(kind)) return;
    const t = Number(item.slice(0, -kind.length));
    if (isNaN(t)) return;
    const r = verseRange(st, kind, fromSec(t), parts);
    if (r && r[1] > r[0]) ranges.push(r);
  });
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  ranges.forEach(r => {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else merged.push([r[0], r[1]]);
  });
  return merged;
}
function readCount(st, kind) { return readRanges(st, kind).reduce((a, r) => a + r[1] - r[0], 0); }
function bookBoxes(st, kind) {
  const bk = books(st.bible, kind), rounds = kind === "old" ? 1 : st.ntRounds;
  const per = flat(st.bible, kind).length, ranges = readRanges(st, kind), result = [];
  let begin = 0;
  bk.forEach(([name, verses], i) => {
    const len = verses.reduce((x, y) => x + y, 0);
    let done = 0, reach = null;
    for (let round = 0; round < rounds; round++) {
      const s = begin + round * per, e = s + len;
      if (ranges.some(r => r[0] <= s && r[1] >= e)) { done++; continue; }
      const tops = ranges.filter(r => r[0] < e && r[1] > s).map(r => Math.min(r[1], e) - 1);
      if (tops.length) {
        let rest = Math.max(...tops) - s, chapter = 1;
        for (const count of verses) { if (rest < count) break; rest -= count; chapter++; }
        reach = chapter;
      }
      break;
    }
    result.push({ name, sub: otherNames(st, kind, i), done, reach });
    begin += len;
  });
  return result;
}
// 読み終えた・期間が終わったときの合図（"done"・"over"・null）
function finishedState(st, now) {
  if (readCount(st, "old") >= totalVerses(st, "old") && readCount(st, "new") >= totalVerses(st, "new")) return "done";
  const parts = planParts(st);
  if (midnight(now) >= parts[parts.length - 1].end) return "over";
  return null;
}
// 書き出しのお知らせを出すか（最後に書き出した日、まだなら通読開始日から1か月）
function exportDue(st, now) {
  if (!entries(st).size || !st.start) return false;
  const due = addMonths(fromSec(st.lastExport > 0 ? st.lastExport : st.start), 1);
  return now >= due && now.getTime() / 1000 >= st.remindAfter;
}
