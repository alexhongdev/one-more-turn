// 이 화면이 어느 서버인지 알려 주는 파일이에요.
// 서버에 올릴 때 tools/server.mjs 가 알맞은 내용으로 새로 써요. 직접 고치지 마세요.
// real 이 true 인 곳은 운영뿐이에요. 나중에 로그인, 알림, 통계를 붙이면 반드시 real 일 때만 켜요.
window.ENV = { name: 'dev', label: '개발 (내 컴퓨터)', commit: '', real: false };
