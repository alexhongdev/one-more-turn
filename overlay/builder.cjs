// 설치 파일 만들기 설정. 테스트용과 운영용은 이름, 저장 폴더, 새 버전을 받는 곳이 모두 달라요.
// 저장소 이름과 저장 폴더는 처음 이름(one-more-turn)을 그대로 써요. 바꾸면 쓰던 기록과 주소가 끊겨요.
const prod = process.env.TARGET === 'prod', file = prod ? 'fate6' : 'fate6-test';
module.exports = {
  appId: prod ? 'dev.alexhong.one-more-turn' : 'dev.alexhong.one-more-turn.test',
  productName: prod ? 'Fate 6' : 'Fate 6 Test',
  extraMetadata: { name: file }, // 설치되는 폴더 이름
  publish: { provider: 'generic', url: process.env.OMT_FEED || `https://github.com/alexhongdev/one-more-turn/releases/download/app-${prod ? 'prod' : 'test'}` },
  directories: { output: 'release' },
  files: ['overlay/**/*', 'overlay-web/**/*', 'mod/**/*', 'package.json', '!overlay/icon.svg'],
  electronLanguages: ['ko', 'en-US'],
  win: { target: 'nsis', icon: 'overlay/icon.png' },
  nsis: {
    oneClick: true, perMachine: false, shortcutName: prod ? '운명6' : '운명6 테스트', createDesktopShortcut: 'always', runAfterFinish: true,
    artifactName: `${file}-setup.exe`, differentialPackage: false, include: 'overlay/installer.nsh',
  },
  mac: {
    target: [{ target: 'zip', arch: ['arm64', 'x64'] }], category: 'public.app-category.games', icon: 'overlay/icon.png',
    identity: '-', hardenedRuntime: false, notarize: false, // 애플 개발자 계정이 없어서 임시 서명만 해요
    extendInfo: { LSUIElement: true },
    artifactName: file + '-mac-${arch}.zip',
  },
};
