const { defineConfig } = require('@playwright/test');

// The game is a static page, so tests open index.html straight from disk.
// SwiftShader renders WebGL on the CPU, so the tests also run on machines without a GPU.
module.exports = defineConfig({
  testDir: './tests',
  testMatch: '*.spec.js',
  timeout: 120 * 1000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    browserName: 'chromium',
    viewport: { width: 1400, height: 860 },
    launchOptions: {
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    }
  }
});
