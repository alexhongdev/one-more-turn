// 게임 안 연결 모드(mod/one-more-turn-link)가 Lua.log 에 적어 준 줄을 읽어요. 읽기만 하고 절대 고치지 않아요.
// 줄 모양은 모드의 UI/OneMoreTurnLink.lua 맨 위에 적혀 있어요.
const fs = require('node:fs');
const path = require('node:path');
const { StringDecoder } = require('node:string_decoder');

const TAG = 'OMT|1|';
const fresh = on => ({
  on, turn: 0, civ: '', speed: '', diff: '', rules: '', lang: '', w: 0, h: 0, north: 1, odd: 1, gold: null, goldPer: null,
  mp: false, vic: null, last: 0, first: 1, era: '', calm: false, modes: [], needs: {}, detail: [], spots: [], foes: [], policy: null, ways: { T: {}, C: {} }, win: {}, yields: null, over: null, units: [], cities: [], others: [], rec: [], techs: [], tech: '', civics: [], civic: '', plots: {}, errors: [], got: {},
});
const num = t => { const n = parseFloat(t); return Number.isFinite(n) ? n : 0; };
const items = lines => lines.join(';').split(';').filter(Boolean).map(x => x.split(','));

// 종류마다 읽는 법. 한 번에 여러 줄이 올 수 있어서 모아서 읽어요.
const READ = {
  G(s, lines) {
    const g = Object.fromEntries(lines.join(';').split(';').map(x => x.split('=')));
    s.civ = (g.civ || '').replace(/^CIVILIZATION_/, ''); s.leader = (g.leader || '').replace(/^LEADER_/, ''); s.rules = g.rules || '';
    s.speed = (g.speed || '').replace(/^GAMESPEED_/, '').toLowerCase();
    s.diff = { CHIEFTAIN: 'chief' }[(g.diff || '').replace(/^DIFFICULTY_/, '')] || (g.diff || '').replace(/^DIFFICULTY_/, '').toLowerCase();
    s.lang = /[가-힣]/.test(g.settler || '') ? 'ko' : /^[\x20-\x7e]+$/.test(g.settler || '') ? 'en' : '';
    [s.w, s.h] = (g.size || '').split(' ').map(num);
    // 이번 판의 설정: 사람과 하는 판, 켜 둔 승리, 마지막 턴, 시작 턴과 시대, 야만인 없음, 게임 모드
    s.mp = g.mp === '1'; s.vic = g.vic ? g.vic.split(' ') : null; s.last = num(g.last); s.first = Math.max(1, num(g.first));
    s.era = g.era || ''; s.calm = g.calm === '1'; s.modes = (g.modes || '').split(' ').filter(Boolean);
    // 오른쪽 위 칸이 어디인지 보면, 어느 줄이 밀려 있는지와 어느 쪽이 위인지 알 수 있어요
    const [dx, dy, row] = (g.ne || '0 1 0').split(' ').map(num);
    s.north = dy < 0 ? -1 : 1; s.odd = dx ? row : 1 - row;
  },
  M(s, lines) { [s.gold, s.goldPer] = lines[0].split(',').map(num); },
  // 놓치기 쉬운 것: 빈 교역로 수, 보낼 사절 수, 총독(appoint 임명, promote 진급), 종교관, 시대 점수
  N(s, lines) {
    const n = Object.fromEntries(lines.join(';').split(';').map(x => x.split('='))), [score, dark, golden, left] = (n.era || '').split(' ').map(num);
    s.needs = { trade: num(n.trade), envoy: num(n.envoy), gov: n.gov || '', god: n.god === '1', era: n.era ? { score, dark, golden, left } : null };
  },
  // 도시마다 가진 것과 지금 시작할 수 있는 것. CAMPUS:SEOWON 은 캠퍼스 대신 짓는 그 문명만의 것이에요
  D(s, lines) {
    const two = t => (t || '').split(' ').filter(Boolean).map(x => x.split(':'));
    s.detail = items(lines).map(([x, y, has, can]) => ({ x: num(x), y: num(y), has: two(has), can: Object.fromEntries(two(can).map(([a, b]) => [a, b || ''])) }));
  },
  // 도시마다 특수지구를 놓을 수 있는 칸과, 게임이 그 칸에 보여 주는 보너스
  A(s, lines) {
    s.spots = items(lines).map(([x, y, what, at]) => { const [base, own = ''] = (what || '').split(':'), n = (at || '').split(' ').map(num); return { x: num(x), y: num(y), base, own, at: Array.from({ length: Math.floor(n.length / 3) }, (_, i) => n.slice(i * 3, i * 3 + 3)) }; }).filter(p => p.base);
  },
  // 지금 눈에 보이는 적. who: b 야만인, w 나와 전쟁 중인 나라
  H(s, lines) { s.foes = items(lines).map(([x, y, type, who, power, ranged, hp]) => ({ x: num(x), y: num(y), type, who, power: num(power), ranged: num(ranged), hp: num(hp) })); },
  O(s, lines) {
    const p = { slots: [], cards: [], gov: '', govs: [], free: false, newgov: false, war: 0 }, two = t => t.split(' ').filter(Boolean).map(x => x.split(':'));
    for (const [k, v = ''] of lines.join(';').split(';').map(x => x.split('='))) {
      if (k === 'slots') p.slots = two(v).map(([type, card]) => ({ type, card: card || '' }));
      if (k === 'cards') p.cards.push(...two(v)); // 카드가 많으면 여러 줄로 나뉘어 와요
      if (k === 'gov') p.gov = v; if (k === 'govs') p.govs = v.split(' ').filter(Boolean);
      if (k === 'free' || k === 'newgov') p[k] = v === '1'; if (k === 'war') p.war = num(v);
    }
    s.policy = p;
  },
  W(s, lines) { s.ways = { T: {}, C: {} }; for (const [k, goal, next] of items(lines)) if (s.ways[k]) s.ways[k][goal] = next; },
  V(s, lines) {
    const n = Object.fromEntries(lines.join(';').split(';').map(x => x.split('='))), [light, lightNeed, lightPer] = (n.light || '').split(' ').map(num), [tour, tourNeed] = (n.tour || '').split(' ').map(num);
    s.win = { done: Object.fromEntries((n.done || '').split(' ').filter(Boolean).map(x => x.split(':')).map(([k, c]) => [k, num(c)])), light: light || 0, lightNeed: lightNeed || 50, lightPer: lightPer || 0, dip: num(n.dip), tour: tour || 0, tourNeed: tourNeed || 0, caps: num(n.caps), faith: n.faith === '1', follow: num(n.follow) };
  },
  Y(s, lines) { const [sci, cul, fai] = lines[0].split(',').map(num); s.yields = { sci, cul, fai }; },
  Z(s, lines) { const [how, what] = lines[0].split(','); s.over = { won: how === 'win', what: what || '' }; },
  U(s, lines) { s.units = items(lines).map(([type, x, y, left, max, founds, charges]) => ({ type, x: num(x), y: num(y), left: num(left), max: num(max), founds: founds === '1', charges: num(charges) })); },
  C(s, lines) { s.cities = items(lines).map(([key, name, x, y, pop, housing, amenity, capital, making, turns]) => ({ key, name, x: num(x), y: num(y), pop: num(pop), housing: num(housing), amenity: num(amenity), capital: capital === '1', making: making || '', turns: num(turns) })); },
  F(s, lines) { s.others = items(lines).map(([x, y, major]) => [num(x), num(y), num(major)]); },
  R(s, lines) { s.rec = items(lines).map(([x, y]) => [num(x), num(y)]); },
  T(s, lines) { s.tech = lines[0]; },
  I(s, lines) { s.civic = lines[0]; },
  K(s, lines) { s.techs = items(lines).map(x => x[0]); },
  J(s, lines) { s.civics = items(lines).map(x => x[0]); },
  P(s, lines) {
    for (const [x, y, t, f, r, fl, yields, o, i] of items(lines)) {
      const [res, kind] = (r || '').split(':');
      s.plots[`${num(x)},${num(y)}`] = { t, f, r: res, c: kind || '', fl: fl || '', y: (yields || '').split('/').map(num), o: o === 'm' || o === 'o' ? o : '', i: i || '', l: s.plots[`${num(x)},${num(y)}`]?.l || '' };
    }
  },
  L(s, lines) { for (const [x, y, l] of items(lines)) { const q = s.plots[`${num(x)},${num(y)}`]; if (q) q.l = l; } },
  // 못 읽은 것과 이유. 이름만 오면 이제 읽힌다는 뜻이에요
  X(s, lines) { for (const l of lines) { const name = l.split(' ')[0]; s.errors = s.errors.filter(e => e.split(' ')[0] !== name); if (l !== name) s.errors.push(l); } s.errors = s.errors.slice(-40); },
};

// 한 줄씩 먹이면, 한 보고가 끝날 때(E)마다 true 를 돌려줘요.
function reader() {
  let s = null, box = null, menu = false; // menu: 판이 끝나서 게임의 시작 화면에 있어요
  const leave = () => { const was = menu; menu = true; s = box = null; return !was; };
  return {
    get state() { return s; }, get menu() { return menu; },
    line(l) {
      const at = l.indexOf(TAG);
      // 시작 화면에만 있는 것들이 적은 줄이면 판에서 나온 거예요. 모드가 마지막 줄을 못 적고 끝나도 알 수 있어요
      if (at < 0) { if (/^(MainMenu|JoiningRoom|AdvancedSetup):/.test(l)) return leave(); if (!menu || !/^InGame:/.test(l)) return false; menu = false; return true; }
      const [kind, , ...rest] = l.slice(at + TAG.length).split('|'), text = rest.join('|').trim();
      if (kind === 'S' && text === 'end') return leave();
      menu = false;
      if (kind === 'S') { s = fresh(text === 'on'); box = null; return true; } // 새 판을 켰거나 불러왔어요. 한 컴퓨터에서 번갈아 하는 판이면 꺼져 있어요
      if (kind === 'B') { box = { turn: num(text), kinds: {} }; return false; }
      if (!box) return false;
      if (kind !== 'E') { if (READ[kind]) (box.kinds[kind] ||= []).push(text); return false; }
      s ||= fresh(true); s.turn = box.turn;
      for (const k of 'GMNUCDAVYFRTIKJWHOPLXZ') if (box.kinds[k]) { READ[k](s, box.kinds[k]); s.got[k] = s.turn; } // 땅(P)을 먼저 읽고 색(L)을 칠해요
      box = null; return true;
    },
  };
}

// 게임이 적는 동안에도 계속 이어서 읽어요. 게임을 새로 켜면 파일이 비워지니까 처음부터 다시 읽어요.
function watchLink(tell, files, every = 700) {
  let at = '', pos = 0, rest = '', r = reader(), text = new StringDecoder('utf8');
  const buf = Buffer.alloc(1 << 20);
  const look = () => {
    let fd, best = null;
    for (const f of files) { try { const t = fs.statSync(f).mtimeMs; if (!best || t > best.t) best = { f, t }; } catch { /* 없는 폴더예요 */ } }
    if (!best) return;
    try {
      fd = fs.openSync(best.f, 'r');
      if (best.f !== at || fs.fstatSync(fd).size < pos) { at = best.f; pos = 0; rest = ''; r = reader(); text = new StringDecoder('utf8'); }
      let changed = false;
      for (let n; (n = fs.readSync(fd, buf, 0, buf.length, pos)) > 0;) {
        pos += n;
        const lines = (rest + text.write(buf.subarray(0, n))).split(/\r?\n/); rest = lines.pop();
        for (const l of lines) if (r.line(l)) changed = true;
      }
      if (changed) tell(r.state, r.menu);
    } catch { /* 게임이 잡고 있으면 다음번에 다시 읽어요 */ } finally { if (fd !== undefined) fs.closeSync(fd); }
  };
  look();
  return setInterval(look, every);
}

module.exports = { reader, watchLink, logPath: dir => path.join(dir, 'Lua.log') };
