// 빌드(에뮬레이터 모드) → 미리보기 서버 → 에뮬레이터 안에서 테스트 → 정리
const { spawn, spawnSync } = require('child_process');

const run = (cmd, args) => spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });

if (run('npx', ['vite', 'build', '--mode', 'emulator']).status !== 0) process.exit(1);
const preview = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { stdio: 'ignore', detached: true });

let code = 1;
try {
  spawnSync('node', ['-e', 'setTimeout(()=>{},2000)']);
  code = run('npx', ['firebase', 'emulators:exec', '--project', 'demo-couplebudget', '--only', 'auth,firestore', 'node e2e/run.cjs']).status ?? 1;
} finally {
  try { process.kill(-preview.pid); } catch { preview.kill(); }
}
process.exit(code);
