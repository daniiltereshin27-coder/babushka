import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.BX_TEST_URL || 'http://127.0.0.1:8080';
const profile = await mkdtemp(join(tmpdir(), 'babushka-sound-'));
const launch = () => chromium.launchPersistentContext(profile, {
  channel:'chrome', args:['--autoplay-policy=no-user-gesture-required'], reducedMotion:'reduce',
});
const silent = async page => {
  await page.waitForFunction(() => {
    const audio = document.querySelector('audio');
    return audio?.muted && audio.paused && document.querySelector('.sound-toggle')?.dataset.sound === 'off';
  });
};
const playing = page => page.waitForFunction(() => document.querySelector('.sound-toggle')?.dataset.sound === 'playing');
let ctx;
try {
  ctx = await launch();
  const page = await ctx.newPage();
  await page.goto(base+'/', {waitUntil:'domcontentloaded'});
  await playing(page);
  const about = await ctx.newPage();
  await about.goto(base+'/about/', {waitUntil:'domcontentloaded'});
  await page.bringToFront();
  await playing(page);
  await page.locator('.sound-toggle').click();
  await silent(page);
  await silent(about);
  await page.locator('#exchange-button').click();
  await page.locator('#exchange.is-open').waitFor();
  await silent(page);
  await page.reload({waitUntil:'domcontentloaded'});
  await silent(page);
  await page.locator('.navigation a[href="/about/"]').click();
  await silent(page);
  await page.goBack({waitUntil:'domcontentloaded'});
  await silent(page);
  await ctx.close();

  ctx = await launch();
  const next = await ctx.newPage();
  await next.goto(base+'/about/', {waitUntil:'domcontentloaded'});
  await silent(next);
  await next.keyboard.press('Tab');
  await next.waitForTimeout(10200); // Covers the automatic music startup timer.
  await silent(next);
  await next.locator('.sound-toggle').click();
  await playing(next);
  await next.reload({waitUntil:'domcontentloaded'});
  assert.equal(await next.evaluate(() => localStorage.getItem('bx-site-muted')), 'no');
  await playing(next);

  await next.evaluate(() => {
    localStorage.removeItem('bx-site-muted');
    sessionStorage.setItem('bx-site-muted','yes');
  });
  await next.reload({waitUntil:'domcontentloaded'});
  await silent(next);
  assert.equal(await next.evaluate(() => localStorage.getItem('bx-site-muted')), 'yes');
  console.log('PASS mute persists across clicks, tabs, reload, history and browser restart; explicit unmute and legacy preference migration work.');
} finally {
  await ctx?.close();
  await rm(profile, {recursive:true, force:true});
}
