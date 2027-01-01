// 실행 파일 만들기 설정. 테스트용과 운영용은 이름도, 저장 폴더도 달라요.
const prod = process.env.TARGET === 'prod';
module.exports = {
  appId: prod ? 'dev.alexhong.one-more-turn' : 'dev.alexhong.one-more-turn.test',
  productName: prod ? 'One More Turn' : 'One More Turn Test',
  publish: null,
  directories: { output: 'release' },
  files: ['overlay/**/*', 'overlay-web/**/*', 'mod/**/*', 'package.json', '!node_modules/**/*'],
  win: { target: 'portable' },
  portable: { artifactName: prod ? 'one-more-turn.exe' : 'one-more-turn-test.exe' },
  mac: {
    target: [{ target: 'zip', arch: ['arm64', 'x64'] }], category: 'public.app-category.games',
    identity: '-', hardenedRuntime: false, notarize: false, // 애플 개발자 계정이 없어서 임시 서명만 해요
    extendInfo: { LSUIElement: true },
    artifactName: (prod ? 'one-more-turn' : 'one-more-turn-test') + '-mac-${arch}.zip',
  },
};
