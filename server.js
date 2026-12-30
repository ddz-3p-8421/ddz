
/* ===================================================================
 * 斗地主 · 三个人三台手机 —— 单文件服务器（index.html 和 rules.js 已内嵌）
 * 部署：把这个文件丢到任何能跑 Node 的地方，启动命令 node server.js
 * 本地试跑：node server.js 然后打开 http://127.0.0.1:8124/
 * =================================================================== */
const RULES_SRC = "/*\n * 斗地主规则引擎（服务端和手机端共用同一份代码）\n * 牌 id: 0..51 普通牌 (value = floor(id/4)+3, suit = id%4)\n *        52 小王, 53 大王\n */\n(function (root, factory) {\n  if (typeof module === 'object' && module.exports) module.exports = factory();\n  else root.Rules = factory();\n})(typeof self !== 'undefined' ? self : this, function () {\n  'use strict';\n\n  var VALUE = function (c) { return c >= 52 ? (c === 52 ? 16 : 17) : Math.floor(c / 4) + 3; };\n  var SUIT = function (c) { return c >= 52 ? -1 : c % 4; };\n\n  function counts(cards) {\n    var m = {};\n    for (var i = 0; i < cards.length; i++) {\n      var v = VALUE(cards[i]);\n      m[v] = (m[v] || 0) + 1;\n    }\n    return m;\n  }\n\n  function kv(cnt) {\n    var out = [];\n    for (var k in cnt) if (cnt.hasOwnProperty(k)) out.push([+k, cnt[k]]);\n    return out;\n  }\n\n  /* 解析牌型 -> { t: 类型, v: 主值, n: 张数 } 或 null */\n  function parse(cards) {\n    var n = cards.length;\n    if (!n) return null;\n    var cnt = counts(cards);\n    var ks = kv(cnt).sort(function (a, b) { return a[0] - b[0]; });\n    var k = ks.length;\n\n    if (n === 2 && cnt[16] === 1 && cnt[17] === 1) return { t: 'rocket', v: 100, n: 2 };\n    if (n === 4 && k === 1) return { t: 'bomb', v: ks[0][0], n: 4 };\n    if (n === 1) return { t: 'single', v: ks[0][0], n: 1 };\n    if (n === 2 && k === 1) return { t: 'pair', v: ks[0][0], n: 2 };\n    if (n === 3 && k === 1) return { t: 'triple', v: ks[0][0], n: 3 };\n\n    if (n === 4 && k === 2) {\n      for (var i = 0; i < k; i++) if (ks[i][1] === 3) return { t: 'triple1', v: ks[i][0], n: 4 };\n    }\n    if (n === 5 && k === 2) {\n      var tri = null, pai = null;\n      for (i = 0; i < k; i++) {\n        if (ks[i][1] === 3) tri = ks[i][0];\n        if (ks[i][1] === 2) pai = ks[i][0];\n      }\n      if (tri !== null && pai !== null) return { t: 'triple2', v: tri, n: 5 };\n    }\n    // 四带二（两张单牌，或两对）\n    if (n === 6 || n === 8) {\n      var quad = null;\n      for (i = 0; i < k; i++) if (ks[i][1] === 4) quad = ks[i][0];\n      if (quad !== null) {\n        var restN = n - 4, restCnt = 0, okSingle = true, pairCnt = 0;\n        for (i = 0; i < k; i++) {\n          if (ks[i][0] === quad) continue;\n          restCnt += ks[i][1];\n          if (ks[i][1] !== 2) okSingle = false;\n          if (ks[i][1] === 2) pairCnt++;\n        }\n        if (restCnt === restN) {\n          if (n === 6 && okSingle) return { t: 'four2', v: quad, n: 6 };\n          if (n === 6 && restN === 2) return { t: 'four2', v: quad, n: 6 };\n          if (n === 8 && pairCnt === 2 && restN === 4) return { t: 'four2p', v: quad, n: 8 };\n        }\n      }\n    }\n\n    // 顺子\n    if (n >= 5 && k === n) {\n      var seq = true;\n      for (i = 1; i < k; i++) if (ks[i][0] !== ks[i - 1][0] + 1) { seq = false; break; }\n      if (seq && ks[k - 1][0] <= 14) return { t: 'straight', v: ks[0][0], n: n };\n    }\n    // 连对\n    if (n >= 6 && n % 2 === 0 && k === n / 2) {\n      var allPair = true, seq2 = true;\n      for (i = 0; i < k; i++) {\n        if (ks[i][1] !== 2) { allPair = false; break; }\n        if (i && ks[i][0] !== ks[i - 1][0] + 1) { seq2 = false; break; }\n      }\n      if (allPair && seq2 && ks[k - 1][0] <= 14) return { t: 'pairs', v: ks[0][0], n: n };\n    }\n\n    // 飞机（纯 / 带单 / 带对）\n    var plane = tryPlane(cnt, n);\n    if (plane) return plane;\n\n    return null;\n  }\n\n  function tryPlane(cnt, n) {\n    for (var len = Math.floor(n / 3); len >= 2; len--) {\n      for (var s = 3; s + len - 1 <= 14; s++) {\n        var ok = true;\n        for (var v = s; v < s + len; v++) if ((cnt[v] || 0) < 3) { ok = false; break; }\n        if (!ok) continue;\n        var rest = {}, restN = 0, allPair = true, maxCnt = 0;\n        for (var key in cnt) {\n          if (!cnt.hasOwnProperty(key)) continue;\n          var vv = +key, c = cnt[key];\n          if (vv >= s && vv < s + len) c -= 3;\n          if (c > 0) { rest[vv] = c; restN += c; if (c !== 2) allPair = false; if (c > maxCnt) maxCnt = c; }\n        }\n        if (n === 3 * len && restN === 0) return { t: 'plane', v: s, n: n };\n        if (n === 4 * len && restN === len && maxCnt <= 2) return { t: 'plane1', v: s, n: n };\n        if (n === 5 * len && restN === 2 * len && allPair) return { t: 'plane2', v: s, n: n };\n      }\n    }\n    return null;\n  }\n\n  /* a 能否压过 b（b 为 null 表示自由出牌） */\n  function beats(a, b) {\n    if (!a) return false;\n    if (!b) return true;\n    if (a.t === 'rocket') return true;\n    if (b.t === 'rocket') return false;\n    if (a.t === 'bomb' && b.t !== 'bomb') return true;\n    if (b.t === 'bomb' && a.t !== 'bomb') return false;\n    return a.t === b.t && a.n === b.n && a.v > b.v;\n  }\n\n  /* ---------------- 提示：从手牌里找一手能压过 last 的牌 ---------------- */\n  function byValue(hand) {\n    var m = {};\n    for (var i = 0; i < hand.length; i++) {\n      var v = VALUE(hand[i]);\n      (m[v] = m[v] || []).push(hand[i]);\n    }\n    return m;\n  }\n\n  function takeN(map, v, n) {\n    var arr = map[v];\n    if (!arr || arr.length < n) return null;\n    return arr.slice(0, n);\n  }\n\n  function smallestSingle(hand) {\n    if (!hand.length) return null;\n    var best = hand[0];\n    for (var i = 1; i < hand.length; i++) if (VALUE(hand[i]) < VALUE(best)) best = hand[i];\n    return [best];\n  }\n\n  function findHint(hand, last) {\n    if (!last) return smallestSingle(hand);\n    var info = last.info;\n    var map = byValue(hand);\n    var vals = Object.keys(map).map(Number).sort(function (a, b) { return a - b; });\n    var i, v, res;\n\n    function pushBomb() {\n      for (var j = 0; j < vals.length; j++) {\n        var vv = vals[j];\n        if (map[vv].length === 4 && (info.t !== 'bomb' || vv > info.v)) return map[vv].slice(0, 4);\n      }\n      if (map[16] && map[17]) return [map[16][0], map[17][0]];\n      return null;\n    }\n\n    if (info.t === 'single') {\n      for (i = 0; i < vals.length; i++) if (vals[i] > info.v) return [map[vals[i]][0]];\n      return pushBomb();\n    }\n    if (info.t === 'pair') {\n      for (i = 0; i < vals.length; i++) {\n        v = vals[i];\n        if (v > info.v && map[v].length >= 2) return map[v].slice(0, 2);\n      }\n      return pushBomb();\n    }\n    if (info.t === 'triple') {\n      for (i = 0; i < vals.length; i++) {\n        v = vals[i];\n        if (v > info.v && map[v].length >= 3) return map[v].slice(0, 3);\n      }\n      return pushBomb();\n    }\n    if (info.t === 'triple1' || info.t === 'triple2') {\n      var need = info.t === 'triple1' ? 1 : 2;\n      for (i = 0; i < vals.length; i++) {\n        v = vals[i];\n        if (v <= info.v || map[v].length < 3) continue;\n        var base = map[v].slice(0, 3);\n        for (var j = 0; j < vals.length; j++) {\n          var w = vals[j];\n          if (w === v) continue;\n          if (need === 1) {\n            if (map[w].length >= 1) return base.concat([map[w][0]]);\n          } else {\n            if (map[w].length >= 2) return base.concat(map[w].slice(0, 2));\n          }\n        }\n      }\n      return pushBomb();\n    }\n    if (info.t === 'straight') {\n      var len = info.n;\n      for (i = 0; i + len <= vals.length; i++) {\n        var s = vals[i];\n        if (s + len - 1 > 14) break;\n        var ok = true, out = [];\n        for (var q = 0; q < len; q++) {\n          var vq = s + q;\n          if (!map[vq] || map[vq].length < 1) { ok = false; break; }\n          out.push(map[vq][0]);\n        }\n        if (ok && s > info.v) return out;\n      }\n      return pushBomb();\n    }\n    if (info.t === 'pairs') {\n      var plen = info.n / 2;\n      for (i = 0; i + plen <= vals.length; i++) {\n        var ps = vals[i];\n        if (ps + plen - 1 > 14) break;\n        var ok2 = true, out2 = [];\n        for (q = 0; q < plen; q++) {\n          var vp = ps + q;\n          if (!map[vp] || map[vp].length < 2) { ok2 = false; break; }\n          out2 = out2.concat(map[vp].slice(0, 2));\n        }\n        if (ok2 && ps > info.v) return out2;\n      }\n      return pushBomb();\n    }\n    if (info.t === 'bomb') {\n      for (i = 0; i < vals.length; i++) {\n        v = vals[i];\n        if (v > info.v && map[v].length === 4) return map[v].slice(0, 4);\n      }\n      if (map[16] && map[17]) return [map[16][0], map[17][0]];\n      return null;\n    }\n    if (info.t === 'rocket') return null;\n\n    // 四带二 / 飞机等：找同主值更大的结构\n    if (info.t === 'four2' || info.t === 'four2p') {\n      for (i = 0; i < vals.length; i++) {\n        v = vals[i];\n        if (v > info.v && map[v].length === 4) {\n          var quad = map[v].slice(0, 4);\n          var needN = info.n === 6 ? 2 : 2;\n          var others = [];\n          for (j = 0; j < vals.length && others.length < (info.n === 6 ? 2 : 4); j++) {\n            var wv = vals[j];\n            if (wv === v) continue;\n            var take = info.n === 6 ? Math.min(2, map[wv].length) : (map[wv].length >= 2 ? 2 : 0);\n            if (take) others = others.concat(map[wv].slice(0, take));\n          }\n          if (others.length === (info.n === 6 ? 2 : 4)) return quad.concat(others);\n        }\n      }\n      return pushBomb();\n    }\n\n    // 飞机系列\n    var kinds = { plane: 3, plane1: 4, plane2: 5 };\n    if (kinds.hasOwnProperty(info.t)) {\n      var klen = info.n / kinds[info.t];\n      for (var st = 3; st + klen - 1 <= 14; st++) {\n        var good = true, trip = [];\n        for (q = 0; q < klen; q++) {\n          var vv2 = st + q;\n          if (!map[vv2] || map[vv2].length < 3) { good = false; break; }\n          trip = trip.concat(map[vv2].slice(0, 3));\n        }\n        if (!good || st <= info.v) continue;\n        if (info.t === 'plane') return trip;\n        var wing = [];\n        var needW = info.t === 'plane1' ? klen : klen * 2;\n        for (j = 0; j < vals.length && wing.length < needW; j++) {\n          var ww = vals[j];\n          if (ww >= st && ww < st + klen) continue;\n          if (info.t === 'plane1') wing.push(map[ww][0]);\n          else if (map[ww].length >= 2) wing = wing.concat(map[ww].slice(0, 2));\n        }\n        if (wing.length === needW) return trip.concat(wing);\n      }\n      return pushBomb();\n    }\n    return pushBomb();\n  }\n\n  /* 校验一手牌是否在自己的手牌里 */\n  function hasCards(hand, cards) {\n    var pool = hand.slice();\n    for (var i = 0; i < cards.length; i++) {\n      var idx = pool.indexOf(cards[i]);\n      if (idx < 0) return false;\n      pool.splice(idx, 1);\n    }\n    return true;\n  }\n\n  return {\n    VALUE: VALUE,\n    SUIT: SUIT,\n    parse: parse,\n    beats: beats,\n    findHint: findHint,\n    smallestSingle: smallestSingle,\n    hasCards: hasCards,\n    counts: counts\n  };\n});\n";
const HTML_SRC = "<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"utf-8\" />\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,maximum-scale=1,minimum-scale=1,user-scalable=no,viewport-fit=cover\" />\n<meta name=\"apple-mobile-web-app-capable\" content=\"yes\" />\n<meta name=\"format-detection\" content=\"telephone=no\" />\n<meta name=\"theme-color\" content=\"#0d2b21\" />\n<title>斗地主 · 三个人联机</title>\n<style>\n  * { margin: 0; padding: 0; box-sizing: border-box; -webkit-tap-highlight-color: transparent; }\n  html, body {\n    height: 100%; overflow: hidden; background: #0a1f18;\n    font-family: -apple-system, BlinkMacSystemFont, \"PingFang SC\", \"Hiragino Sans GB\", \"Microsoft YaHei\", sans-serif;\n    -webkit-user-select: none; user-select: none; touch-action: manipulation;\n  }\n  #app {\n    position: fixed; inset: 0; display: flex; flex-direction: column;\n    background: radial-gradient(120% 80% at 50% 0%, #1d5a44 0%, #123a2c 45%, #08201a 100%);\n    color: #f2e9d8;\n    padding-bottom: env(safe-area-inset-bottom);\n    max-width: 560px; margin: 0 auto;\n  }\n\n  /* ---------- 顶部三家信息 ---------- */\n  #topbar { display: flex; gap: 6px; padding: 8px 8px 4px; }\n  .chip {\n    flex: 1; min-width: 0; padding: 6px 7px; border-radius: 10px;\n    background: rgba(255,255,255,0.055); border: 1px solid rgba(255,255,255,0.07);\n    transition: .2s;\n  }\n  .chip.turn { background: rgba(245,196,81,0.16); border-color: rgba(245,196,81,0.65); box-shadow: 0 0 14px rgba(245,196,81,0.22); }\n  .chip.me { border-color: rgba(255,255,255,0.22); }\n  .chip .nm { font-size: 11px; font-weight: 700; display: flex; align-items: center; gap: 3px; color: #cfe6dc; white-space: nowrap; overflow: hidden; }\n  .chip .nm i { font-style: normal; font-size: 9px; padding: 0 4px; border-radius: 4px; background: #f5c451; color: #3a2400; font-weight: 800; }\n  .chip .st { display: flex; justify-content: space-between; align-items: baseline; margin-top: 2px; }\n  .chip .cnt { font-size: 17px; font-weight: 800; color: #fff; line-height: 1; }\n  .chip .cnt small { font-size: 9px; font-weight: 600; color: #9dc0b2; margin-left: 1px; }\n  .chip .sc { font-size: 11px; font-weight: 700; color: #f5c451; }\n  .chip .sc.neg { color: #ff8f8f; }\n  .chip.out { opacity: .45; }\n\n  /* ---------- 中间牌桌 ---------- */\n  #board { flex: 1; position: relative; display: flex; flex-direction: column; align-items: center; padding: 2px 10px 0; min-height: 0; }\n  #bottomRow { display: flex; align-items: center; gap: 5px; height: 46px; }\n  #bottomRow .lbl { font-size: 10px; color: #8fb3a6; letter-spacing: 1px; }\n  #center { flex: 1; width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; min-height: 0; }\n  .playtag { font-size: 11px; color: #a9c8bb; background: rgba(0,0,0,0.22); padding: 2px 10px; border-radius: 10px; }\n  .playrow { display: flex; justify-content: center; flex-wrap: wrap; gap: 2px; }\n  .pass-tip { font-size: 15px; font-weight: 800; color: #9dc0b2; opacity: .9; }\n  .ghost { font-size: 13px; color: #8fb3a6; }\n\n  /* ---------- 牌 ---------- */\n  .card {\n    position: relative; background: #fffdf8; border-radius: 6px;\n    box-shadow: 0 2px 5px rgba(0,0,0,0.35), inset 0 0 0 1px rgba(0,0,0,0.08);\n    display: flex; flex-direction: column; align-items: center; justify-content: flex-start;\n    font-weight: 800; color: #1d1d1d; overflow: hidden;\n  }\n  .card.red { color: #d8324a; }\n  .card .r { line-height: 1.05; }\n  .card .s { line-height: 1; }\n  .card .big { font-size: 10px; letter-spacing: 0; }\n  .card.joker .r { font-size: 11px; writing-mode: vertical-rl; letter-spacing: 1px; margin-top: 3px; }\n  .handcard { width: 46px; height: 64px; position: absolute; bottom: 0; transition: transform .12s ease; }\n  .handcard .r { font-size: 17px; margin-top: 3px; }\n  .handcard .s { font-size: 13px; margin-top: -1px; }\n  .handcard.sel { transform: translateY(-16px); }\n  .handcard.sel::after { content: ''; position: absolute; inset: 0; border: 2px solid #f5c451; border-radius: 6px; }\n  .playcard { width: 38px; height: 54px; }\n  .playcard .r { font-size: 14px; margin-top: 2px; }\n  .playcard .s { font-size: 11px; }\n  .minicard { width: 26px; height: 36px; }\n  .minicard .r { font-size: 11px; margin-top: 1px; }\n  .minicard .s { font-size: 8px; }\n\n  /* ---------- 底部操作 ---------- */\n  #actions { height: 60px; display: flex; align-items: center; justify-content: center; gap: 10px; padding: 0 10px; }\n  button {\n    font-family: inherit; border: 0; border-radius: 22px; font-weight: 800; font-size: 15px;\n    padding: 10px 22px; color: #22301f; background: linear-gradient(#ffe08a, #f5c451);\n    box-shadow: 0 3px 0 #b98f24, 0 6px 14px rgba(0,0,0,0.3);\n    transition: transform .08s, opacity .15s;\n  }\n  button:active { transform: translateY(2px); box-shadow: 0 1px 0 #b98f24; }\n  button.ghostbtn { background: rgba(255,255,255,0.14); color: #e9f2ee; box-shadow: none; border: 1px solid rgba(255,255,255,0.22); }\n  button.hintbtn { background: linear-gradient(#8de3ff, #4ec3ea); box-shadow: 0 3px 0 #2b7f9c; color: #06222e; }\n  button:disabled { opacity: .35; }\n  .bidbtn { min-width: 68px; padding: 10px 0; }\n\n  /* ---------- 手牌 ---------- */\n  #handWrap { height: 92px; position: relative; padding: 0 8px; }\n  #hand { position: absolute; left: 8px; right: 8px; bottom: 6px; height: 76px; }\n  .myscore { position: absolute; right: 12px; top: -2px; font-size: 11px; color: #9dc0b2; }\n\n  /* ---------- 弹层 ---------- */\n  #modal { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(4,14,11,0.82); backdrop-filter: blur(3px); z-index: 20; padding: 20px; }\n  #modal.hidden { display: none; }\n  .panel { width: 100%; max-width: 340px; background: linear-gradient(#1b4a38, #123327); border: 1px solid rgba(245,196,81,0.3); border-radius: 18px; padding: 22px 20px; text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,0.5); }\n  .panel h1 { font-size: 24px; letter-spacing: 2px; color: #ffe6ac; margin-bottom: 4px; }\n  .panel .sub { font-size: 12px; color: #9dc0b2; margin-bottom: 18px; }\n  .panel .code { font-size: 40px; font-weight: 900; letter-spacing: 6px; color: #f5c451; margin: 6px 0 2px; }\n  .panel .tip { font-size: 12px; color: #9dc0b2; margin-bottom: 16px; }\n  .panel button { width: 100%; margin-top: 10px; }\n  .panel input {\n    width: 100%; margin-top: 10px; padding: 12px; border-radius: 12px; text-align: center;\n    font-size: 22px; letter-spacing: 6px; font-weight: 800; font-family: inherit;\n    border: 1px solid rgba(255,255,255,0.2); background: rgba(0,0,0,0.3); color: #fff; outline: none;\n  }\n  .panel input::placeholder { font-size: 14px; letter-spacing: 2px; color: #6f9186; font-weight: 500; }\n  .panel .or { font-size: 11px; color: #7f9e93; margin: 16px 0 2px; letter-spacing: 1px; }\n  .seats { display: flex; gap: 8px; margin: 14px 0 4px; }\n  .seat { flex: 1; padding: 8px 4px; border-radius: 10px; background: rgba(255,255,255,0.06); font-size: 12px; color: #9dc0b2; border: 1px dashed rgba(255,255,255,0.14); }\n  .seat.filled { border-style: solid; color: #e9f2ee; border-color: rgba(245,196,81,0.4); background: rgba(245,196,81,0.1); }\n  .resline { display: flex; justify-content: space-between; font-size: 14px; padding: 7px 2px; border-bottom: 1px dashed rgba(255,255,255,0.08); }\n  .resline b { color: #f5c451; }\n  .resline .plus { color: #7ee0a0; } .resline .minus { color: #ff8f8f; }\n  .bigres { font-size: 26px; font-weight: 900; color: #ffe6ac; margin: 6px 0 12px; }\n  .err { color: #ff9a9a; font-size: 12px; margin-top: 10px; }\n\n  /* ---------- 提示条 ---------- */\n  #toast {\n    position: fixed; left: 50%; top: 22%; transform: translate(-50%, 0);\n    background: rgba(0,0,0,0.78); color: #fff; padding: 9px 18px; border-radius: 20px;\n    font-size: 13px; font-weight: 700; opacity: 0; pointer-events: none; transition: opacity .25s;\n    z-index: 40; white-space: nowrap; max-width: 90vw; overflow: hidden; text-overflow: ellipsis;\n  }\n  #toast.show { opacity: 1; }\n  .badge { position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%); font-size: 40px; font-weight: 900; color: rgba(255,255,255,0.14); pointer-events: none; }\n\n  /* ---------- 快捷语 / 表情 ---------- */\n  #chatbtns { position: absolute; right: 6px; top: 4px; display: flex; flex-direction: column; gap: 7px; z-index: 6; }\n  #chatbtns button {\n    width: 38px; height: 38px; border-radius: 50%; padding: 0; font-size: 17px;\n    background: rgba(255,255,255,0.11); border: 1px solid rgba(255,255,255,0.18);\n    box-shadow: 0 2px 6px rgba(0,0,0,0.3); color: #fff;\n  }\n  #bubbles { position: absolute; left: 0; right: 0; top: 66px; height: 0; z-index: 7; pointer-events: none; }\n  .bubble {\n    position: absolute; transform: translateX(-50%); max-width: 44vw;\n    background: rgba(6,20,16,0.92); border: 1px solid rgba(245,196,81,0.35);\n    color: #fff; font-size: 12px; line-height: 1.35; padding: 7px 10px; border-radius: 12px;\n    text-align: center; opacity: 0; transition: opacity .18s, margin-top .18s; margin-top: 4px;\n  }\n  .bubble.on { opacity: 1; margin-top: 0; }\n  .bubble .em { font-size: 26px; line-height: 1.1; display: block; }\n  .bubble::after {\n    content: ''; position: absolute; top: -5px; left: 50%; margin-left: -5px; width: 10px; height: 10px;\n    background: rgba(6,20,16,0.92); border-left: 1px solid rgba(245,196,81,0.35);\n    border-top: 1px solid rgba(245,196,81,0.35); transform: rotate(45deg);\n  }\n  #sayMask { position: fixed; inset: 0; background: rgba(0,0,0,0.45); z-index: 29; opacity: 0; pointer-events: none; transition: opacity .2s; }\n  #sayMask.on { opacity: 1; pointer-events: auto; }\n  #sayPanel {\n    position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; max-width: 560px; margin: 0 auto;\n    background: linear-gradient(#1b4a38, #0f2a21); border-top-left-radius: 18px; border-top-right-radius: 18px;\n    padding: 12px 12px calc(12px + env(safe-area-inset-bottom));\n    box-shadow: 0 -12px 40px rgba(0,0,0,0.55); transform: translateY(110%); transition: transform .22s;\n  }\n  #sayPanel.on { transform: translateY(0); }\n  #sayPanel .tabs { display: flex; gap: 8px; margin-bottom: 10px; }\n  #sayPanel .tabs button { flex: 1; padding: 9px 0; font-size: 13px; border-radius: 12px; background: rgba(255,255,255,0.08); color: #cfe6dc; box-shadow: none; }\n  #sayPanel .tabs button.on { background: linear-gradient(#ffe08a, #f5c451); color: #22301f; }\n  .saygrid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; max-height: 44vh; overflow-y: auto; }\n  .saygrid.small { grid-template-columns: repeat(5, 1fr); }\n  .saygrid button {\n    padding: 11px 6px; font-size: 12.5px; font-weight: 600; border-radius: 12px; line-height: 1.3;\n    background: rgba(255,255,255,0.09); color: #eef6f2; border: 1px solid rgba(255,255,255,0.09);\n    box-shadow: none; white-space: normal;\n  }\n  .saygrid button.emobtn { font-size: 24px; padding: 8px 0; }\n</style>\n</head>\n<body>\n<div id=\"app\">\n  <div id=\"topbar\"></div>\n  <div id=\"board\">\n    <div id=\"chatbtns\">\n      <button id=\"btnSay\">💬</button>\n      <button id=\"btnEmo\">😊</button>\n    </div>\n    <div id=\"bottomRow\"></div>\n    <div id=\"center\"></div>\n  </div>\n  <div id=\"actions\"></div>\n  <div id=\"handWrap\">\n    <div id=\"hand\"></div>\n  </div>\n</div>\n<div id=\"bubbles\"></div>\n<div id=\"sayMask\"></div>\n<div id=\"sayPanel\">\n  <div class=\"tabs\">\n    <button id=\"tabSay\" class=\"on\">快捷语</button>\n    <button id=\"tabEmo\" class=\"\">表情</button>\n  </div>\n  <div id=\"sayGrid\" class=\"saygrid\"></div>\n</div>\n<div id=\"modal\" class=\"hidden\"></div>\n<div id=\"toast\"></div>\n\n<script src=\"rules.js\"></script>\n<script>\n(function () {\n  'use strict';\n  var R = window.Rules;\n  var NAME = { 16: '小王', 17: '大王' };\n  var SUITS = ['♠', '♥', '♣', '♦'];\n  var TYPE_ERR = {\n    NOT_YOUR_TURN: '还没轮到你', BAD_PATTERN: '牌型不对', TOO_SMALL: '管不上，换一手',\n    MUST_PLAY: '你是先手，必须出牌', NOT_YOUR_CARD: '牌不在手里', EMPTY: '先选牌',\n    NO_ROOM: '房间没了', NO_PLAYER: '连接已断开', FULL: '房间满了', PLAYING: '这局已经开始了',\n    TOO_FAST: '慢点，别刷屏', BAD_SAY: '发不出去'\n  };\n\n  var S = {\n    code: '', pid: '', seat: 0, name: '',\n    st: null, sel: {}, handKey: '', ended: '', lastEventT: 0, lastChatT: 0, pollTimer: 0, busy: false\n  };\n  var SAY = { tab: 'text', open: false };\n\n  var $ = function (id) { return document.getElementById(id); };\n  var toastTimer = 0;\n  function toast(msg) {\n    var t = $('toast');\n    t.textContent = msg;\n    t.classList.add('show');\n    clearTimeout(toastTimer);\n    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1600);\n  }\n\n  /* ---------------- 网络 ---------------- */\n  function api(path, body) {\n    return fetch(path, {\n      method: 'POST',\n      headers: { 'Content-Type': 'application/json' },\n      body: JSON.stringify(body || {})\n    }).then(function (r) { return r.json(); });\n  }\n\n  function join(code, cb) {\n    api('api/join', { code: code || '', name: S.name || '' }).then(function (res) {\n      if (!res.ok) { cb && cb(res); return; }\n      S.code = res.code;\n      S.pid = res.pid;\n      S.seat = res.seat;\n      S.st = res;\n      try { location.hash = 'c=' + res.code; } catch (e) {}\n      startPolling();\n      render();\n      cb && cb(null, res);\n    }).catch(function () { cb && cb({ err: 'NETWORK' }); });\n  }\n\n  function sync() {\n    if (!S.code || !S.pid) return;\n    api('api/sync', { code: S.code, pid: S.pid }).then(function (res) {\n      if (!res.ok) {\n        if (res.err === 'NO_ROOM' || res.err === 'NO_PLAYER') {\n          stopPolling();\n          showJoin('连接已断开，重新加入');\n        }\n        return;\n      }\n      S.st = res;\n      render();\n    }).catch(function () {});\n  }\n\n  function startPolling() {\n    stopPolling();\n    S.pollTimer = setInterval(sync, 700);\n  }\n  function stopPolling() { if (S.pollTimer) clearInterval(S.pollTimer); S.pollTimer = 0; }\n\n  function act(path, body) {\n    if (S.busy) return;\n    S.busy = true;\n    api(path, Object.assign({ code: S.code, pid: S.pid }, body || {})).then(function (res) {\n      S.busy = false;\n      if (!res.ok) { toast(TYPE_ERR[res.err] || '操作失败'); return; }\n      if (res.actionErr) { toast(TYPE_ERR[res.actionErr] || '操作失败'); }\n      S.st = res;\n      render();\n    }).catch(function () { S.busy = false; toast('网络不好，再试一次'); });\n  }\n\n  /* ---------------- 牌面 ---------------- */\n  function rankText(v) {\n    if (v === 16) return '小';\n    if (v === 17) return '大';\n    if (v === 15) return '2';\n    if (v === 14) return 'A';\n    if (v === 13) return 'K';\n    if (v === 12) return 'Q';\n    if (v === 11) return 'J';\n    return String(v);\n  }\n\n  function cardEl(id, cls) {\n    var v = R.VALUE(id), s = R.SUIT(id);\n    var d = document.createElement('div');\n    d.className = 'card ' + (cls || '');\n    if (v >= 16) {\n      d.className += ' joker' + (v === 17 ? ' red' : '');\n      d.innerHTML = '<div class=\"r\">' + (v === 17 ? '大王' : '小王') + '</div>';\n    } else {\n      if (s === 1 || s === 3) d.className += ' red';\n      d.innerHTML = '<div class=\"r\">' + rankText(v) + '</div><div class=\"s\">' + SUITS[s] + '</div>';\n    }\n    return d;\n  }\n\n  /* ---------------- 渲染 ---------------- */\n  function render() {\n    var st = S.st;\n    if (!st) return;\n    renderTop(st);\n    renderBoard(st);\n    renderHand(st);\n    renderActions(st);\n    if (st.phase === 'lobby') showLobby(st);\n    else if (st.phase === 'over') showResult(st);\n    else if ($('modal') && !$('modal').classList.contains('hidden')) $('modal').classList.add('hidden');\n\n    if (st.event && st.event.t !== S.lastEventT) {\n      S.lastEventT = st.event.t;\n      if (st.event.text && st.event.seat >= 0) toast(st.event.text);\n    }\n\n    if (st.chat && st.chat.t !== S.lastChatT) {\n      S.lastChatT = st.chat.t;\n      showBubble(st.chat);\n    }\n  }\n\n  function renderTop(st) {\n    var box = $('topbar');\n    var html = '';\n    for (var i = 0; i < 3; i++) {\n      var p = st.players[i];\n      if (!p) {\n        html += '<div class=\"chip\"><div class=\"nm\">等待中…</div><div class=\"st\"><span class=\"cnt\">-</span></div></div>';\n        continue;\n      }\n      var cls = 'chip' + (p.isTurn ? ' turn' : '') + (p.seat === S.seat ? ' me' : '') + (p.count === 0 && st.landlord === p.seat ? '' : '');\n      html += '<div class=\"' + cls + '\" style=\"border-left:3px solid ' + p.color + '\">' +\n        '<div class=\"nm\">' + (p.seat === S.seat ? '我' : p.name) + (p.isLandlord ? ' <i>地主</i>' : '') + '</div>' +\n        '<div class=\"st\"><span class=\"cnt\">' + p.count + '<small>张</small></span>' +\n        '<span class=\"sc' + (p.score < 0 ? ' neg' : '') + '\">' + (p.score > 0 ? '+' : '') + p.score + '</span></div>' +\n        '</div>';\n    }\n    box.innerHTML = html;\n  }\n\n  function renderBoard(st) {\n    var br = $('bottomRow');\n    br.innerHTML = '';\n    if (st.phase === 'play' || st.phase === 'over') {\n      var lbl = document.createElement('span');\n      lbl.className = 'lbl';\n      lbl.textContent = '底牌';\n      br.appendChild(lbl);\n      for (var i = 0; i < st.bottom.length; i++) br.appendChild(cardEl(st.bottom[i], 'minicard'));\n    }\n\n    var c = $('center');\n    c.innerHTML = '';\n    if (st.phase === 'bid') {\n      var g = document.createElement('div');\n      g.className = 'ghost';\n      g.textContent = '叫分阶段：' + (st.bidHigh > 0 ? '当前 ' + st.bidHigh + ' 分' : '还没人叫');\n      c.appendChild(g);\n      return;\n    }\n    if (!st.last) {\n      var g2 = document.createElement('div');\n      g2.className = 'ghost';\n      g2.textContent = st.phase === 'play' ? (st.turn === S.seat ? '你先出牌' : '等 ' + nameOf(st, st.turn) + ' 出牌') : '';\n      c.appendChild(g2);\n      return;\n    }\n    var tag = document.createElement('div');\n    tag.className = 'playtag';\n    tag.textContent = (st.last.seat === S.seat ? '我' : nameOf(st, st.last.seat)) + ' 出的';\n    c.appendChild(tag);\n    var row = document.createElement('div');\n    row.className = 'playrow';\n    for (var j = 0; j < st.last.cards.length; j++) row.appendChild(cardEl(st.last.cards[j], 'playcard'));\n    c.appendChild(row);\n    if (st.passSeats && st.passSeats.length) {\n      var pt = document.createElement('div');\n      pt.className = 'pass-tip';\n      pt.textContent = '不要';\n      c.appendChild(pt);\n    }\n  }\n\n  function nameOf(st, seat) {\n    if (seat === S.seat) return '我';\n    var p = st.players[seat];\n    return p ? p.name : ('玩家' + (seat + 1));\n  }\n\n  function renderHand(st) {\n    var hand = (st.hand || []).slice().sort(function (a, b) { return R.VALUE(b) - R.VALUE(a) || a - b; });\n    var key = st.dealId + ':' + hand.join(',');\n    var wrap = $('hand');\n    if (key !== S.handKey) {\n      S.handKey = key;\n      S.sel = {};\n      wrap.innerHTML = '';\n      var n = hand.length;\n      var w = wrap.clientWidth || 360;\n      var cw = 46;\n      var step = n > 1 ? Math.min(cw + 2, (w - cw - 4) / (n - 1)) : 0;\n      for (var i = 0; i < n; i++) {\n        (function (id, idx) {\n          var el = cardEl(id, 'handcard');\n          el.style.left = (idx * step) + 'px';\n          el.style.zIndex = idx + 1;\n          el.dataset.id = id;\n          el.addEventListener('click', function () {\n            if (!S.st || S.st.turn !== S.seat || S.st.phase !== 'play') { toast('还没轮到你'); return; }\n            if (S.sel[id]) { delete S.sel[id]; } else { S.sel[id] = 1; }\n            el.classList.toggle('sel');\n          });\n          wrap.appendChild(el);\n        })(hand[i], i);\n      }\n    }\n  }\n\n  function renderActions(st) {\n    var box = $('actions');\n    box.innerHTML = '';\n    var myTurn = (st.phase === 'bid' || st.phase === 'play') && st.turn === S.seat;\n\n    if (st.phase === 'bid') {\n      if (!myTurn) { box.innerHTML = '<button disabled class=\"ghostbtn\">等别人叫分…</button>'; return; }\n      addBtn(box, '不叫', 'ghostbtn bidbtn', function () { S.sel = {}; act('api/bid', { v: 0 }); });\n      for (var v = 1; v <= 3; v++) {\n        (function (vv) {\n          var b = addBtn(box, vv + ' 分', 'bidbtn' + (vv < 3 ? '' : ''), function () { S.sel = {}; act('api/bid', { v: vv }); });\n          if (vv <= st.bidHigh) b.disabled = true;\n        })(v);\n      }\n      return;\n    }\n    if (st.phase !== 'play') return;\n\n    if (!myTurn) {\n      box.innerHTML = '<button disabled class=\"ghostbtn\">' + (st.turn === S.seat ? '' : '等 ' + nameOf(st, st.turn) + ' 出牌…') + '</button>';\n      return;\n    }\n    addBtn(box, '提示', 'hintbtn', doHint);\n    if (st.last && st.last.seat !== S.seat) addBtn(box, '不出', 'ghostbtn', function () { S.sel = {}; act('api/pass'); });\n    addBtn(box, '出牌', '', doPlay);\n  }\n\n  function addBtn(box, text, cls, fn) {\n    var b = document.createElement('button');\n    b.textContent = text;\n    if (cls) b.className = cls;\n    b.addEventListener('click', fn);\n    box.appendChild(b);\n    return b;\n  }\n\n  /* ---------------- 动作 ---------------- */\n  function doHint() {\n    var st = S.st;\n    var hand = st.hand.slice();\n    var last = st.last ? { info: R.parse(st.last.cards) } : null;\n    var hint = R.findHint(hand, last);\n    if (!hint || !hint.length) { toast('没有能压过的牌'); return; }\n    S.sel = {};\n    var nodes = $('hand').childNodes;\n    for (var i = 0; i < nodes.length; i++) {\n      var el = nodes[i];\n      var id = +el.dataset.id;\n      if (hint.indexOf(id) >= 0) { S.sel[id] = 1; el.classList.add('sel'); }\n      else el.classList.remove('sel');\n    }\n  }\n\n  function doPlay() {\n    var st = S.st;\n    var ids = Object.keys(S.sel).map(Number);\n    if (!ids.length) { toast('先选牌'); return; }\n    var info = R.parse(ids);\n    if (!info) { toast('牌型不对'); return; }\n    if (st.last && !R.beats(info, R.parse(st.last.cards))) { toast('管不上，换一手'); return; }\n    S.sel = {};\n    act('api/play', { cards: ids });\n  }\n\n  /* ---------------- 快捷语 / 表情 ---------------- */\n  function openSay(tab) {\n    SAY.tab = tab || 'text';\n    SAY.open = true;\n    renderSay();\n    $('sayPanel').classList.add('on');\n    $('sayMask').classList.add('on');\n  }\n  function closeSay() {\n    SAY.open = false;\n    $('sayPanel').classList.remove('on');\n    $('sayMask').classList.remove('on');\n  }\n  function renderSay() {\n    var st = S.st;\n    if (!st) return;\n    $('tabSay').className = SAY.tab === 'text' ? 'on' : '';\n    $('tabEmo').className = SAY.tab === 'emote' ? 'on' : '';\n    var g = $('sayGrid');\n    g.className = 'saygrid' + (SAY.tab === 'emote' ? ' small' : '');\n    g.innerHTML = '';\n    var list = SAY.tab === 'text' ? (st.phrases || []) : (st.emotes || []);\n    for (var i = 0; i < list.length; i++) {\n      (function (idx) {\n        var b = document.createElement('button');\n        if (SAY.tab === 'text') {\n          b.textContent = list[idx];\n        } else {\n          b.className = 'emobtn';\n          b.textContent = list[idx].e;\n          b.title = list[idx].n;\n        }\n        b.onclick = function () { closeSay(); act('api/say', { kind: SAY.tab, i: idx }); };\n        g.appendChild(b);\n      })(i);\n    }\n  }\n  function showBubble(chat) {\n    var box = $('bubbles');\n    if (!box) return;\n    var d = document.createElement('div');\n    d.className = 'bubble';\n    if (chat.kind === 'emote') {\n      d.innerHTML = '<span class=\"em\">' + chat.emoji + '</span>';\n    } else {\n      d.textContent = chat.text;\n    }\n    var w = ($('app') && $('app').clientWidth) || window.innerWidth || 390;\n    d.style.left = ((chat.seat + 0.5) * (w / 3)) + 'px';\n    d.style.top = '0px';\n    box.appendChild(d);\n    setTimeout(function () { d.classList.add('on'); }, 16);\n    setTimeout(function () {\n      d.classList.remove('on');\n      setTimeout(function () { if (d.parentNode && d.parentNode.removeChild) d.parentNode.removeChild(d); }, 260);\n    }, 3200);\n  }\n\n  /* ---------------- 弹层 ---------------- */\n  function showJoin(msg) {\n    var m = $('modal');\n    m.classList.remove('hidden');\n    var nm = String(S.name || '').replace(/\"/g, '');\n    m.innerHTML =\n      '<div class=\"panel\">' +\n      '<h1>斗 地 主</h1>' +\n      '<div class=\"sub\">三个人 · 三台手机 · 同一局</div>' +\n      (msg ? '<div class=\"err\">' + msg + '</div>' : '') +\n      '<input id=\"mName\" maxlength=\"6\" placeholder=\"你的昵称（比如 豹哥）\" value=\"' + nm + '\" style=\"font-size:16px;letter-spacing:1px;margin-bottom:10px\" />' +\n      '<button id=\"mCreate\">创建房间</button>' +\n      '<div class=\"or\">— 或者加入别人的房间 —</div>' +\n      '<input id=\"mCode\" inputmode=\"numeric\" maxlength=\"4\" placeholder=\"输入 4 位房间号\" />' +\n      '<button id=\"mJoin\" class=\"ghostbtn\">加入房间</button>' +\n      '</div>';\n    var readName = function () {\n      var el = $('mName');\n      var v = el && el.value ? String(el.value).trim().slice(0, 6) : '';\n      S.name = v;\n      try { if (v) localStorage.setItem('ddz_name', v); } catch (e) {}\n      return v;\n    };\n    $('mCreate').onclick = function () {\n      readName();\n      join('', function (err) { if (err) toast(TYPE_ERR[err.err] || '连不上服务器'); });\n    };\n    $('mJoin').onclick = function () {\n      readName();\n      var v = ($('mCode').value || '').replace(/\\D/g, '');\n      if (v.length !== 4) { toast('房间号是 4 位数'); return; }\n      join(v, function (err) { if (err) toast(TYPE_ERR[err.err] || '连不上服务器'); });\n    };\n  }\n\n  function showLobby(st) {\n    var m = $('modal');\n    m.classList.remove('hidden');\n    var seats = '';\n    for (var i = 0; i < 3; i++) {\n      var p = st.players[i];\n      seats += '<div class=\"seat' + (p ? ' filled' : '') + '\">' + (p ? (p.seat === S.seat ? '我' : p.name) : '空位') + '</div>';\n    }\n    var meP = st.players[S.seat];\n    var ready = meP && meP.ready;\n    m.innerHTML =\n      '<div class=\"panel\">' +\n      '<div class=\"sub\">把这 4 位号发给另外两个人</div>' +\n      '<div class=\"code\">' + st.code + '</div>' +\n      '<div class=\"seats\">' + seats + '</div>' +\n      '<div class=\"tip\">三个人打开同一个网址，输入房间号</div>' +\n      '<button id=\"mReady\"' + (ready ? ' disabled' : '') + '>' + (ready ? '已准备，等其他人…' : (st.players.length < 3 ? '准备（还差 ' + (3 - st.players.length) + ' 人）' : '开始')) + '</button>' +\n      '</div>';\n    $('mReady').onclick = function () { if (ready) return; act('api/ready'); };\n  }\n\n  function showResult(st) {\n    if (st.result === null) {\n      var m0 = $('modal');\n      m0.classList.remove('hidden');\n      m0.innerHTML = '<div class=\"panel\"><h1>本局作废</h1><div class=\"sub\">有人掉线了</div>' +\n        '<button id=\"mAgain\">回大厅</button></div>';\n      $('mAgain').onclick = function () { act('api/ready'); };\n      return;\n    }\n    var r = st.result;\n    var landlordWon = r.win === 'landlord';\n    var meWon = (st.seat === r.landlord) ? landlordWon : !landlordWon;\n    var m = $('modal');\n    m.classList.remove('hidden');\n    var lines = '';\n    for (var i = 0; i < 3; i++) {\n      var p = st.players[i];\n      if (!p) continue;\n      var d = r.delta[i] || 0;\n      lines += '<div class=\"resline\"><span>' + (i === r.landlord ? '地主 · ' : '农民 · ') + (p.seat === S.seat ? '我' : p.name) + '</span>' +\n        '<span><b class=\"' + (d >= 0 ? 'plus' : 'minus') + '\">' + (d > 0 ? '+' : '') + d + '</b></span></div>';\n    }\n    var meP = st.players[S.seat];\n    m.innerHTML =\n      '<div class=\"panel\">' +\n      '<div class=\"bigres\" style=\"color:' + (meWon ? '#7ee0a0' : '#ff9a9a') + '\">' + (meWon ? '你赢了' : '你输了') + '</div>' +\n      '<div class=\"sub\">' + (landlordWon ? '地主赢' : '农民赢') + ' · 底分 ' + r.base + ' · 倍数 x' + r.mult + (r.spring ? ' · ' + r.spring : '') + '</div>' +\n      lines +\n      '<div class=\"sub\" style=\"margin-top:14px\">当前总分 ' + (meP ? (meP.score > 0 ? '+' : '') + meP.score : 0) + '</div>' +\n      '<button id=\"mAgain\">再来一局</button>' +\n      '</div>';\n    $('mAgain').onclick = function () { act('api/ready'); };\n  }\n\n  /* ---------------- 启动 ---------------- */\n  function boot() {\n    try { S.name = localStorage.getItem('ddz_name') || ''; } catch (e) { S.name = ''; }\n    $('btnSay').onclick = function () { openSay('text'); };\n    $('btnEmo').onclick = function () { openSay('emote'); };\n    $('tabSay').onclick = function () { SAY.tab = 'text'; renderSay(); };\n    $('tabEmo').onclick = function () { SAY.tab = 'emote'; renderSay(); };\n    $('sayMask').onclick = closeSay;\n    var hash = (location.hash || '').replace(/^#/, '');\n    var q = {};\n    hash.split('&').forEach(function (kv) {\n      var a = kv.split('=');\n      q[a[0]] = a[1];\n    });\n    if (q.c && /^\\d{4}$/.test(q.c)) {\n      join(q.c, function (err) { showJoin(err && err.err === 'NO_ROOM' ? '房间不存在，可能已经结束了' : (err ? '连不上服务器' : '')); });\n    } else {\n      showJoin('');\n    }\n    window.addEventListener('resize', function () {\n      S.handKey = '';\n      if (S.st) render();\n    });\n  }\n\n  boot();\n})();\n</script>\n</body>\n</html>\n";
const __path = require('path');
const __fs = require('fs');
const __EMBED = { 'index.html': HTML_SRC, 'rules.js': RULES_SRC };
const __origReadFile = __fs.readFile;
__fs.readFile = function (p) {
  const args = Array.prototype.slice.call(arguments);
  const key = __path.basename(String(p));
  if (__EMBED[key] !== undefined) {
    const cb = args[args.length - 1];
    process.nextTick(function () { cb(null, Buffer.from(__EMBED[key], 'utf8')); });
    return undefined;
  }
  return __origReadFile.apply(__fs, args);
};

/*
 * 斗地主 · 三人联机 —— 零依赖 Node 服务器
 * 启动：node server.js   （或双击 start.bat）
 * 端口：环境变量 PORT，默认 8124
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
/* ---- 内嵌的牌型引擎 ---- */
const Rules = (function () {
  const module = { exports: {} };
  const fn = new Function('module', 'exports', RULES_SRC);
  fn(module, module.exports);
  return module.exports;
})();

const PORT = parseInt(process.env.PORT || '8124', 10);
const MAXP = 3;
const COLORS = ['#2ee6f0', '#ffb340', '#a78bfa'];
const BID_TIME = 22000;
const PLAY_TIME = 45000;
const STALE = 20000;

/* 快捷语（服务器保管，客户端只能选序号，不能自己输入文字） */
const PHRASES = [
  '快点吧，等的花都谢了',
  '这你不踹一脚？',
  '你在玩泥巴？？',
  '小树不修不直溜，人不修理艮啾啾',
  '给搭档递根烟',
  '给地主递根烟',
  '豹哥说话',
  '立东说话',
  '晓晨说话',
  '一手好牌打得稀烂',
  '这牌我让了，你们打',
  '别急着出，先想想'
];

/* 表情：照着腾讯斗地主那套来 */
const EMOTES = [
  { e: '😊', n: '微笑' }, { e: '😂', n: '大笑' }, { e: '😡', n: '生气' },
  { e: '😭', n: '哭泣' }, { e: '😅', n: '流汗' }, { e: '🤮', n: '呕吐' },
  { e: '😉', n: '眨眼' }, { e: '👏', n: '鼓掌' }, { e: '🌹', n: '鲜花' },
  { e: '🥚', n: '鸡蛋' }
];
const rooms = new Map();

const now = () => Date.now();
const nextSeat = (s) => (s + 1) % 3;

/* ---------------- 工具 ---------------- */
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function newCode() {
  let c;
  do { c = String(1000 + Math.floor(Math.random() * 9000)); } while (rooms.has(c));
  return c;
}

function createRoom() {
  const r = {
    code: newCode(),
    phase: 'lobby',
    players: [],
    hands: [[], [], []],
    bottom: [],
    landlord: -1,
    base: 1,
    mult: 1,
    turn: 0,
    bid: { high: 0, highSeat: -1, acted: 0, order: [0, 1, 2], idx: 0 },
    last: null,
    passSeats: [],
    played: [0, 0, 0],
    deadline: 0,
    result: null,
    event: null,
    chat: null,
    dealId: 0,
    touched: now()
  };
  rooms.set(r.code, r);
  return r;
}

function touch(r) { r.touched = now(); }

/* ---------------- 发牌 / 叫分 ---------------- */
function deal(r) {
  const deck = [];
  for (let i = 0; i < 54; i++) deck.push(i);
  shuffle(deck);
  r.hands = [
    deck.slice(0, 17).sort((a, b) => a - b),
    deck.slice(17, 34).sort((a, b) => a - b),
    deck.slice(34, 51).sort((a, b) => a - b)
  ];
  r.bottom = deck.slice(51, 54).sort((a, b) => a - b);
  r.dealId++;
  r.landlord = -1;
  r.base = 1;
  r.mult = 1;
  r.last = null;
  r.passSeats = [];
  r.played = [0, 0, 0];
  r.result = null;
  r.phase = 'bid';
  const start = Math.floor(Math.random() * 3);
  r.bid = { high: 0, highSeat: -1, acted: 0, order: [start, nextSeat(start), nextSeat(nextSeat(start))], idx: 0 };
  r.turn = r.bid.order[0];
  r.deadline = now() + BID_TIME;
  for (const p of r.players) p.ready = false;
  setEvent(r, r.turn, '请叫分');
}

function finishBid(r) {
  if (r.bid.high === 0) {
    setEvent(r, -1, '三家都不叫，重新发牌');
    deal(r);
    return;
  }
  r.landlord = r.bid.highSeat;
  r.base = r.bid.high;
  r.hands[r.landlord] = r.hands[r.landlord].concat(r.bottom).sort((a, b) => a - b);
  r.phase = 'play';
  r.turn = r.landlord;
  r.last = null;
  r.passSeats = [];
  r.deadline = now() + PLAY_TIME;
  setEvent(r, r.landlord, seatName(r, r.landlord) + ' 当地主 · 底分 ' + r.base);
}

function doBid(r, seat, v) {
  if (r.phase !== 'bid') return 'NOT_BIDDING';
  if (r.turn !== seat) return 'NOT_YOUR_TURN';
  if (v !== 0 && (v < 1 || v > 3 || v <= r.bid.high)) return 'BAD_BID';
  if (v > 0) { r.bid.high = v; r.bid.highSeat = seat; }
  r.bid.acted++;
  setEvent(r, seat, v === 0 ? '不叫' : ('叫 ' + v + ' 分'));
  if (v === 3) { finishBid(r); return null; }
  if (r.bid.acted >= 3) { finishBid(r); return null; }
  r.bid.idx++;
  r.turn = r.bid.order[r.bid.idx];
  r.deadline = now() + BID_TIME;
  return null;
}

/* ---------------- 出牌 ---------------- */
function doPlay(r, seat, cards) {
  if (r.phase !== 'play') return 'NOT_PLAYING';
  if (r.turn !== seat) return 'NOT_YOUR_TURN';
  if (!Array.isArray(cards) || !cards.length) return 'EMPTY';
  if (!Rules.hasCards(r.hands[seat], cards)) return 'NOT_YOUR_CARD';
  const info = Rules.parse(cards);
  if (!info) return 'BAD_PATTERN';
  if (r.last && !Rules.beats(info, r.last.info)) return 'TOO_SMALL';

  const hand = r.hands[seat].slice();
  for (const c of cards) hand.splice(hand.indexOf(c), 1);
  r.hands[seat] = hand.sort((a, b) => a - b);

  r.last = { seat: seat, cards: cards.slice(), info: info };
  r.passSeats = [];
  r.played[seat]++;

  if (info.t === 'bomb' || info.t === 'rocket') {
    r.mult *= 2;
    setEvent(r, seat, (info.t === 'rocket' ? '王炸' : '炸弹') + '！倍数 x' + r.mult);
  } else {
    setEvent(r, seat, typeName(info));
  }

  if (r.hands[seat].length === 0) {
    settle(r, seat);
    return null;
  }
  r.turn = nextSeat(seat);
  r.deadline = now() + PLAY_TIME;
  return null;
}

function doPass(r, seat) {
  if (r.phase !== 'play') return 'NOT_PLAYING';
  if (r.turn !== seat) return 'NOT_YOUR_TURN';
  if (!r.last) return 'MUST_PLAY';
  r.passSeats.push(seat);
  setEvent(r, seat, '不要');
  if (r.passSeats.length >= 2) {
    r.last = null;
    r.passSeats = [];
  }
  r.turn = nextSeat(seat);
  r.deadline = now() + PLAY_TIME;
  return null;
}

function settle(r, winnerSeat) {
  const landlordWon = winnerSeat === r.landlord;
  const farmers = [0, 1, 2].filter((s) => s !== r.landlord);
  let spring = null;
  if (landlordWon && farmers.every((s) => r.played[s] === 0)) { r.mult *= 2; spring = '春天'; }
  if (!landlordWon && r.played[r.landlord] <= 1) { r.mult *= 2; spring = '反春天'; }

  const unit = r.base * r.mult;
  const delta = [0, 0, 0];
  delta[r.landlord] = landlordWon ? 2 * unit : -2 * unit;
  for (const s of farmers) delta[s] = landlordWon ? -unit : unit;
  for (let s = 0; s < 3; s++) if (r.players[s]) r.players[s].score += delta[s];

  r.result = {
    win: landlordWon ? 'landlord' : 'farmer',
    landlord: r.landlord,
    base: r.base,
    mult: r.mult,
    spring: spring,
    delta: delta,
    winnerSeat: winnerSeat
  };
  r.phase = 'over';
  r.deadline = 0;
  for (const p of r.players) p.ready = false;
  setEvent(r, -1, (landlordWon ? '地主赢' : '农民赢') + ' · ' + (r.base * r.mult) + ' 分');
}

/* ---------------- 超时托管 ---------------- */
function autoMove(r) {
  if (r.phase === 'bid') { doBid(r, r.turn, 0); return; }
  if (r.phase === 'play') {
    if (r.last) doPass(r, r.turn);
    else {
      const hand = r.hands[r.turn];
      const one = Rules.smallestSingle(hand);
      if (one && one.length) doPlay(r, r.turn, one);
      else doPass(r, r.turn);
    }
  }
}

function tick(r) {
  touch(r);
  const t = now();
  if ((r.phase === 'bid' || r.phase === 'play') && r.deadline && t > r.deadline) {
    autoMove(r);
  }
  if ((r.phase === 'lobby' || r.phase === 'over') && r.players.length === 3 && r.players.every((p) => p.ready)) {
    deal(r);
  }
}

/* ---------------- 掉线处理 ---------------- */
function dropStale(r) {
  const t = now();
  for (let i = r.players.length - 1; i >= 0; i--) {
    const p = r.players[i];
    if (t - p.last <= STALE) continue;
    if (r.phase === 'bid' || r.phase === 'play') {
      // 打牌中途掉线：本局作废，回大厅
      r.phase = 'over';
      r.result = null;
      setEvent(r, -1, p.name + ' 掉线，本局作废');
      for (const q of r.players) q.ready = false;
      return;
    }
    r.players.splice(i, 1);
  }
  if (!r.players.length) rooms.delete(r.code);
}

/* ---------------- 工具函数 ---------------- */
function seatName(r, seat) {
  const p = r.players[seat];
  return p ? p.name : ('玩家' + (seat + 1));
}

function setEvent(r, seat, text) {
  r.event = { seat: seat, text: text, t: now() };
}

const TYPE_CN = {
  single: '单张', pair: '一对', triple: '三张', triple1: '三带一', triple2: '三带二',
  straight: '顺子', pairs: '连对', plane: '飞机', plane1: '飞机带单', plane2: '飞机带对',
  four2: '四带二', four2p: '四带两对', bomb: '炸弹', rocket: '王炸'
};

function typeName(info) {
  return (TYPE_CN[info.t] || '出牌') + ' ' + rankName(info.v);
}

function rankName(v) {
  if (v === 16) return '小王';
  if (v === 17) return '大王';
  if (v === 15) return '2';
  if (v === 14) return 'A';
  if (v === 13) return 'K';
  if (v === 12) return 'Q';
  if (v === 11) return 'J';
  return String(v);
}

function playerView(r, p, seat) {
  return {
    seat: p.seat,
    name: p.name,
    color: p.color,
    score: p.score,
    count: r.hands[p.seat] ? r.hands[p.seat].length : 0,
    ready: p.ready,
    passed: r.passSeats.indexOf(p.seat) >= 0,
    isLandlord: r.landlord === p.seat,
    isTurn: (r.phase === 'bid' || r.phase === 'play') && r.turn === p.seat,
    bid: null
  };
}

function state(r, seat) {
  const showBottom = r.phase === 'play' || r.phase === 'over';
  const me = r.players[seat];
  return {
    ok: true,
    code: r.code,
    phase: r.phase,
    dealId: r.dealId,
    seat: seat,
    hand: me ? r.hands[seat].slice() : [],
    turn: r.turn,
    landlord: r.landlord,
    base: r.base,
    mult: r.mult,
    bottom: showBottom ? r.bottom.slice() : [],
    players: r.players.map((p) => playerView(r, p, seat)),
    last: r.last ? { seat: r.last.seat, cards: r.last.cards.slice(), type: r.last.info.t } : null,
    canPass: !!(r.last && r.last.seat !== seat && r.phase === 'play'),
    canBid: r.phase === 'bid' && r.turn === seat,
    bidHigh: r.bid.high,
    deadline: r.deadline,
    result: r.result,
    event: r.event,
    chat: r.chat,
    phrases: PHRASES,
    emotes: EMOTES,
    count: r.players.length
  };
}

function send(res, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(body);
}

function readBody(req, cb) {
  let buf = '';
  req.on('data', (c) => { buf += c; if (buf.length > 1e6) req.destroy(); });
  req.on('end', () => {
    let o = {};
    try { o = buf ? JSON.parse(buf) : {}; } catch (e) { o = {}; }
    cb(o);
  });
}

function roomOf(code) {
  const r = rooms.get(String(code || '').trim());
  if (r) { tick(r); dropStale(r); }
  return r || null;
}

/* ---------------- 路由 ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'content-type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
    });
    return res.end();
  }

  if (p === '/api/join' && req.method === 'POST') {
    return readBody(req, (b) => {
      let r = roomOf(b.code);
      if (b.code && !r) return send(res, { ok: false, err: 'NO_ROOM' });
      if (r && r.players.length >= MAXP) return send(res, { ok: false, err: 'FULL' });
      if (r && (r.phase === 'bid' || r.phase === 'play')) return send(res, { ok: false, err: 'PLAYING' });
      if (!r) r = createRoom();
      const seat = r.players.length;
      const pl = {
        id: 'p' + Math.random().toString(36).slice(2, 9),
        seat: seat,
        name: (b.name || '').slice(0, 8) || ('玩家' + (seat + 1)),
        color: COLORS[seat % 3],
        score: 0,
        ready: false,
        last: now()
      };
      r.players.push(pl);
      touch(r);
      const st = state(r, pl.seat);
      st.pid = pl.id;
      send(res, st);
    });
  }

  if (p === '/api/sync' && req.method === 'POST') {
    return readBody(req, (b) => {
      const r = roomOf(b.code);
      if (!r) return send(res, { ok: false, err: 'NO_ROOM' });
      const pl = r.players.find((x) => x.id === b.pid);
      if (!pl) return send(res, { ok: false, err: 'NO_PLAYER' });
      pl.last = now();
      send(res, state(r, pl.seat));
    });
  }

  const act = (fn) => readBody(req, (b) => {
    const r = roomOf(b.code);
    if (!r) return send(res, { ok: false, err: 'NO_ROOM' });
    const pl = r.players.find((x) => x.id === b.pid);
    if (!pl) return send(res, { ok: false, err: 'NO_PLAYER' });
    pl.last = now();
    const err = fn(r, pl.seat, b);
    tick(r);
    const st = state(r, pl.seat);
    if (err) st.actionErr = err;
    send(res, st);
  });

  if (p === '/api/ready' && req.method === 'POST') return act((r, seat) => { r.players[seat].ready = true; return null; });
  if (p === '/api/bid' && req.method === 'POST') return act((r, seat, b) => doBid(r, seat, b.v | 0));
  if (p === '/api/play' && req.method === 'POST') return act((r, seat, b) => doPlay(r, seat, b.cards));
  if (p === '/api/pass' && req.method === 'POST') return act((r, seat) => doPass(r, seat));
  if (p === '/api/say' && req.method === 'POST') return act((r, seat, b) => {
    const t = now();
    if (r.chat && t - r.chat.t < 900) return 'TOO_FAST';
    const i = parseInt(b.i, 10) || 0;
    if (b.kind === 'emote') {
      if (i < 0 || i >= EMOTES.length) return 'BAD_SAY';
      r.chat = { seat: seat, kind: 'emote', text: EMOTES[i].n, emoji: EMOTES[i].e, t: t };
    } else {
      if (i < 0 || i >= PHRASES.length) return 'BAD_SAY';
      r.chat = { seat: seat, kind: 'text', text: PHRASES[i], t: t };
    }
    return null;
  });

  if (p === '/api/leave' && req.method === 'POST') {
    return readBody(req, (b) => {
      const r = rooms.get(String(b.code || ''));
      if (r) {
        const i = r.players.findIndex((x) => x.id === b.pid);
        if (i >= 0 && (r.phase === 'lobby' || r.phase === 'over')) {
          r.players.splice(i, 1);
          r.players.forEach((x, k) => { x.seat = k; x.color = COLORS[k % 3]; });
        }
      }
      send(res, { ok: true });
    });
  }

  // 静态文件
  let file = p === '/' ? '/index.html' : p;
  const abs = path.join(__dirname, path.normalize(file).replace(/^([/\\])+/, ''));
  if (!abs.startsWith(__dirname)) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(abs, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('not found'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(abs)] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
});

setInterval(() => {
  for (const [code, r] of rooms) {
    try {
      dropStale(r);
      if (!r.players.length) { rooms.delete(code); continue; }
      tick(r);
      if (now() - r.touched > 30 * 60 * 1000) rooms.delete(code);
    } catch (e) { console.error('tick error', code, e.message); }
  }
}, 1000);

server.listen(PORT, '0.0.0.0', () => {
  console.log('斗地主服务器已启动');
  console.log('本机:  http://127.0.0.1:' + PORT + '/');
  for (const list of Object.values(os.networkInterfaces())) {
    for (const it of list || []) {
      if (it.family === 'IPv4' && !it.internal) console.log('手机:  http://' + it.address + ':' + PORT + '/');
    }
  }
});

module.exports = { server, rooms };
