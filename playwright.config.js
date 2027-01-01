const exe = process.env.CHROME_PATH;
module.exports = {
  testDir: 'tests',
  reporter: process.env.CI ? [['list'], ['github']] : 'list', // 깃허브에서는 실패한 이유를 실행 화면에 바로 보여 줘요
  use: { baseURL: 'http://127.0.0.1:4173', launchOptions: exe ? { executablePath: exe } : {} },
  projects: [
    { name: 'app', testMatch: ['app.spec.js', 'tools.spec.js', 'mod.spec.js', 'land.spec.js'] },
    { name: 'live', testMatch: 'live.spec.js', timeout: 420000 },
    { name: 'overlay', testMatch: 'overlay.spec.js', timeout: 60000 },
  ],
  webServer: process.env.LIVE_URL || process.env.NO_SERVER ? undefined : { command: 'node tools/serve.mjs', url: 'http://127.0.0.1:4173/one-more-turn/', reuseExistingServer: false },
};
