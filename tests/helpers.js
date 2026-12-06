const path = require('path');
const fs = require('fs');

const GAME_URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
const BOT_FILES = ['mixed-bot.js', 'analytic-bot.js'].map((f) => path.join(__dirname, 'bots', f));

// Opens the game and collects page errors in page.errors.
// opts.seed:   replace Math.random with a seeded generator, so bot games repeat exactly
// opts.noRender: stop the render loop (bots advance the game with Engine.simulate)
// opts.bots:   load the bots as window.TDBots.mixed and window.TDBots.analytic
async function openGame(page, opts = {}) {
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  if (opts.seed !== undefined) {
    await page.addInitScript((seed) => {
      let s = seed >>> 0 || 1;
      Math.random = () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
    }, opts.seed);
  }
  if (opts.noRender) {
    await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  }
  await page.addInitScript(() => { try { localStorage.clear(); } catch (e) { /* file:// may block storage */ } });
  await page.goto(GAME_URL);
  await page.waitForFunction(() => window.TD && window.TD.Engine);
  if (opts.bots) {
    for (const f of BOT_FILES) await page.addScriptTag({ content: fs.readFileSync(f, 'utf8') });
  }
}

// Closes the start screen so that canvas clicks reach the game
async function closeStartScreen(page) {
  await page.click('#btn-launch-game');
  await page.waitForTimeout(200);
}

// Plays one whole game with a bot. bot is 'mixed' or 'analytic'.
async function runBot(page, bot, cfg) {
  return page.evaluate(([b, c]) => window.TDBots[b](c), [bot, cfg]);
}

// One line per game, for logs
function describeResult(r) {
  const leaks = r.log.filter((l) => l.lost > 0).map((l) => `${l.w}:-${l.lost}`).join(' ');
  const end = r.victory ? 'WIN' : r.gameOver ? 'LOSS' : 'stop';
  return `${JSON.stringify(r.cfg)} => Sprint ${r.wave} ${end}, lives ${r.lives}, towers ${r.towers}, peak ${r.peak} enemies | leaks ${leaks || '-'}`;
}

module.exports = { GAME_URL, openGame, closeStartScreen, runBot, describeResult };
