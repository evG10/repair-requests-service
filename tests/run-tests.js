const { spawn } = require('child_process');
const path = require('path');

// Простой тестовый раннер без внешних зависимостей
const tests = [
  { name: 'Создание заявки', file: 'test-requests.js' },
  { name: 'Защита от гонок (race condition)', file: 'test-race-condition.js' }
];

async function runTests() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  Запуск автотестов');
  console.log('═══════════════════════════════════════════════════════════\n');

  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    process.stdout.write(`Тест: ${test.name}... `);
    
    const result = await runTestFile(test.file);
    
    if (result.success) {
      console.log('✅ PASSED');
      passed++;
    } else {
      console.log('❌ FAILED');
      if (result.error) {
        console.log(`   Ошибка: ${result.error}`);
      }
      failed++;
    }
  }

  console.log('\n═══════════════════════════════════════════════════════════');
  console.log(`  Результаты: ${passed} прошло, ${failed} не прошло`);
  console.log('═══════════════════════════════════════════════════════════');

  process.exit(failed > 0 ? 1 : 0);
}

function runTestFile(filename) {
  return new Promise((resolve) => {
    const testPath = path.join(__dirname, filename);
    const child = spawn('node', [testPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 30000
    });

    let output = '';
    let errorOutput = '';

    child.stdout.on('data', (data) => {
      output += data.toString();
    });

    child.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    child.on('close', (code) => {
      resolve({
        success: code === 0,
        output,
        error: errorOutput || (code !== 0 ? `Exit code: ${code}` : null)
      });
    });

    child.on('error', (err) => {
      resolve({
        success: false,
        error: err.message
      });
    });
  });
}

runTests();
