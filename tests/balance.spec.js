// Balance checks with the bots. Each test plays whole 50-Sprint games, so these are slow.
// Run them with: npm run test:balance
// Math.random is seeded (seed 1), so every game repeats exactly. A balance change can turn a result,
// so a failing test here means "check the balance", not necessarily a bug.
const { test, expect } = require('@playwright/test');
const { openGame, runBot, describeResult } = require('./helpers');

const MAPS = ['startup', 'cubicle_farm', 'atrium', 'openplan', 'csuite', 'hotdesk'];
const GAME_TIMEOUT = 25 * 60 * 1000;

async function play(page, bot, cfg) {
  await openGame(page, { seed: 1, noRender: true, bots: true });
  const r = await runBot(page, bot, cfg);
  test.info().annotations.push({ type: 'result', description: describeResult(r) });
  expect(page.errors, 'page errors').toEqual([]);
  return r;
}

test.describe('@balance analytical bot', () => {
  test.describe.configure({ timeout: GAME_TIMEOUT });

  for (const map of MAPS) {
    test(`wins ${map} on standard`, async ({ page }) => {
      const r = await play(page, 'analytic', { map });
      expect(r.victory, describeResult(r)).toBe(true);
    });
  }

  for (const map of MAPS) {
    test(`wins ${map} on Crunch`, async ({ page }) => {
      test.fixme(map === 'hotdesk', 'With seed 1 the analytical bot loses Hot Desk Hub on Crunch at Sprint 9');
      const r = await play(page, 'analytic', { map, diff: 'crunch' });
      expect(r.victory, describeResult(r)).toBe(true);
    });
  }
});

test.describe('@balance mixed bot', () => {
  test.describe.configure({ timeout: GAME_TIMEOUT });

  for (const map of MAPS) {
    test(`reaches Sprint 40 on ${map}`, async ({ page }) => {
      const r = await play(page, 'mixed', { map, strategy: 'smart' });
      expect(r.wave, describeResult(r)).toBeGreaterThanOrEqual(40);
    });
  }
});

test.describe('@balance tower spam fails', () => {
  test.describe.configure({ timeout: GAME_TIMEOUT });
  const SPAM = [
    { strategy: 'spammix' },
    ...['airpods', 'postit', 'firewall', 'duck', 'hr', 'auditor', 'printer'].map((type) => ({ strategy: 'spam', type })),
    ...['duck', 'firewall', 'airpods'].map((type) => ({ strategy: 'mono', type }))
  ];

  for (const map of ['startup', 'hotdesk']) {
    for (const s of SPAM) {
      test(`${s.strategy}${s.type ? ' ' + s.type : ''} loses before Sprint 30 on ${map}`, async ({ page }) => {
        const r = await play(page, 'mixed', Object.assign({ map }, s));
        expect(r.gameOver, describeResult(r)).toBe(true);
        expect(r.wave, describeResult(r)).toBeLessThan(30);
      });
    }
  }
});
