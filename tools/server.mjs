// 서버 세 개를 다루는 도구예요. 깃허브가 버튼을 누를 때 대신 실행해 줘요.
//   pick   <dev|test|prod> <사이트폴더> <지금커밋> [back]  올릴 커밋 고르기 (순서를 안 지키면 여기서 멈춰요)
//   build  <dev|test|prod> <사이트폴더> <커밋>             그 서버 폴더만 새로 쓰기
//   verify <사이트폴더> <커밋>                             테스트 서버 확인 통과 도장 찍기
//   overlay <dev|test|prod> <나올폴더> <커밋>              오버레이 프로그램에 넣을 화면 만들기
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const LABEL = { dev: '개발 서버', test: '테스트 서버', prod: '운영' };
const book = site => path.join(site, 'servers.json');
const read = site => { try { return JSON.parse(fs.readFileSync(book(site), 'utf8')); } catch { return {}; } };
const write = (site, s) => fs.writeFileSync(book(site), JSON.stringify(s, null, 2) + '\n');
const need = target => { if (!LABEL[target]) throw new Error(`서버 이름은 dev, test, prod 중 하나예요: ${target}`); };

export function pick(target, site, now, back = false) {
  need(target);
  const s = read(site);
  if (target === 'dev') return now;
  if (target === 'test') { if (!s.dev) throw new Error('개발 서버에 올린 게 아직 없어요. 먼저 1번이 초록색으로 끝나야 해요.'); return s.dev.commit; }
  if (back) { if (!s.prod?.prev) throw new Error('되돌아갈 이전 운영 버전이 없어요.'); return s.prod.prev; }
  if (!s.test) throw new Error('테스트 서버에 올린 게 없어요. 2번을 먼저 누르세요.');
  if (s.test.verified !== s.test.commit) throw new Error('테스트 서버 확인을 통과하지 못했어요. 2번이 초록색으로 끝나야 운영에 올릴 수 있어요.');
  return s.test.commit;
}

function copyWeb(target, out, commit, csp) {
  fs.cpSync(WEB, out, { recursive: true });
  const c = commit.slice(0, 7);
  fs.writeFileSync(path.join(out, 'env.js'), `window.ENV = { name: '${target}', label: '${LABEL[target]}', commit: '${c}', real: ${target === 'prod'} };\n`);
  let html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  html = html.replace(/(src|href)="((?:data\/)?[\w-]+\.(?:js|css))"/g, `$1="$2?v=${c}"`);
  // 지금 앱은 어디로도 데이터를 보내지 않아요. 실수로 보내려고 해도 브라우저가 막아요.
  if (csp) html = html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="connect-src 'none'; form-action 'none'">${target === 'prod' ? '' : '\n<meta name="robots" content="noindex">'}`);
  fs.writeFileSync(path.join(out, 'index.html'), html);
}

export function build(target, site, commit) {
  need(target);
  fs.mkdirSync(site, { recursive: true });
  const out = target === 'prod' ? site : path.join(site, target);
  // 운영은 맨 위 폴더라서, 다른 서버 폴더와 기록은 남기고 나머지만 비워요.
  const keep = target === 'prod' ? ['dev', 'test', 'servers.json', '.git'] : [];
  if (fs.existsSync(out)) for (const f of fs.readdirSync(out)) if (!keep.includes(f)) fs.rmSync(path.join(out, f), { recursive: true });
  copyWeb(target, out, commit, true);
  fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({ server: target, commit }) + '\n');
  const s = read(site), old = s[target] || {};
  s[target] = { commit, time: new Date().toISOString() };
  if (target === 'prod') { const prev = old.commit && old.commit !== commit ? old.commit : old.prev; if (prev && prev !== commit) s.prod.prev = prev; }
  write(site, s);
}

export function verify(site, commit) {
  const s = read(site);
  if (s.test?.commit !== commit) throw new Error('테스트 서버에 있는 버전과 달라요.');
  s.test.verified = commit; write(site, s);
}

const [, self, cmd, ...a] = process.argv;
if (self && path.resolve(self) === fileURLToPath(import.meta.url)) {
  try {
    if (cmd === 'pick') console.log(pick(a[0], a[1], a[2], a[3] === 'back'));
    else if (cmd === 'build') build(a[0], a[1], a[2]);
    else if (cmd === 'verify') verify(a[0], a[1]);
    else if (cmd === 'overlay') { need(a[0]); fs.rmSync(a[1], { recursive: true, force: true }); copyWeb(a[0], a[1], a[2], false); }
    else throw new Error('모르는 명령이에요: ' + cmd);
  } catch (e) { console.error('멈춤: ' + e.message); process.exit(1); }
}
