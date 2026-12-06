// Runs bot games from the command line and prints one line per game. Use it to tune Data.BALANCE.
//
//   npm run bots -- '<json array of configs>' [workers]
//
// Each config is passed to the bot, plus:
//   bot:  'mixed' (default) or 'analytic'
//   seed: seed for Math.random (default 1). The same seed and config give the same game.
// Example:
//   npm run bots -- '[{"bot":"analytic","map":"hotdesk","diff":"crunch"},{"map":"startup","strategy":"spammix"}]' 2
const { chromium } = require('@playwright/test');
const config = require('../playwright.config.js');
const { openGame, runBot, describeResult } = require('./helpers');

const cfgs = JSON.parse(process.argv[2] || '[]');
const workers = parseInt(process.argv[3] || '4', 10);
if (!cfgs.length) {
  console.log('Usage: npm run bots -- \'[{"bot":"analytic","map":"startup","diff":"crunch"}]\' [workers]');
  process.exit(1);
}

(async () => {
  const browser = await chromium.launch(config.use.launchOptions);
  const queue = cfgs.slice();
  async function worker() {
    while (queue.length) {
      const cfg = queue.shift();
      const page = await browser.newPage();
      await openGame(page, { seed: cfg.seed !== undefined ? cfg.seed : 1, noRender: true, bots: true });
      const r = await runBot(page, cfg.bot || 'mixed', cfg);
      console.log(describeResult(r));
      if (page.errors.length) console.log('  page errors:', page.errors.join(' | '));
      await page.close();
    }
  }
  await Promise.all(Array.from({ length: Math.min(workers, cfgs.length) }, worker));
  await browser.close();
})();
