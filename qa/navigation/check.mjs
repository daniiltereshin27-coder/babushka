import assert from 'node:assert/strict';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.BX_TEST_URL || 'http://127.0.0.1:8080';
const browser = await chromium.launch({channel:'chrome'});

async function check(width) {
  const mobile = width < 901;
  const ctx = await browser.newContext({
    viewport:{width, height:mobile ? 844 : 900}, isMobile:mobile, hasTouch:mobile,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const goto = path => page.goto(base + path, {waitUntil:'domcontentloaded'});
  const visible = selector => page.locator(selector).waitFor({state:'visible'});
  const closed = selector => page.locator(selector).waitFor({state:'hidden'});
  const menu = async href => {
    if (mobile) await page.locator('.menu-toggle').click();
    await page.locator('.navigation a[href="'+href+'"]').first().click();
  };
  await page.addInitScript(() => {
    window.entryFrames = [];
    let lastURL;
    let captured;
    function sample() {
      requestAnimationFrame(sample);
      if (lastURL !== location.href) {
        lastURL = location.href;
        window.entryFrames = [];
        captured = false;
      }
      if (captured || !['#exchange','#rules','#contacts'].includes(location.hash)) return;
      const desk = document.querySelector('#exchange');
      if (desk) {
        const css = getComputedStyle(desk);
        window.entryFrames.push({
          hero:getComputedStyle(document.querySelector('#home')).display,
          desk:css.visibility, opacity:css.opacity,
        });
        captured = desk.classList.contains('is-open');
      }
    }
    requestAnimationFrame(sample);
  });
  await page.route('**/desk.js*', async route => {
    await new Promise(resolve => setTimeout(resolve, 750));
    await route.continue();
  });
  const verifyEntry = async () => {
    await visible('#exchange.is-open');
    await page.waitForFunction(() => window.entryFrames.length > 0);
    const frames = await page.evaluate(() => window.entryFrames);
    assert.ok(frames.every(f => f.hero === 'none' && f.desk === 'visible' && f.opacity === '1'), JSON.stringify(frames));
    assert.deepEqual(await page.evaluate(() => performance.getEntriesByType('resource')
      .map(r => r.name).filter(url => /(?:scene-(?:dark|lit)|intro-(?:960|1600)|desk-flight-)/.test(url))), []);
    return frames.length;
  };

  await goto('/about/');
  await menu('/#exchange');
  const samples = await verifyEntry();
  await page.reload({waitUntil:'domcontentloaded'});
  await verifyEntry();
  await page.goBack();
  assert.equal(new URL(page.url()).pathname, '/about/');
  await page.goForward();
  await verifyEntry();
  await page.locator('header .brand').click();
  await visible('.hero.is-revealed');
  await menu('#exchange');
  await visible('#exchange.is-open');
  await page.goBack();
  await closed('#exchange.is-open');
  await page.goForward();
  await visible('#exchange.is-open');

  for (const hash of ['#contacts','#rules']) {
    await goto('/about/');
    await menu('/'+hash);
    await verifyEntry();
    await visible(hash === '#rules' ? '#request-document' : '#request-name');
    await page.keyboard.press('Escape');
    await closed('#quote-dialog');
    await page.waitForURL(url => url.hash === '#exchange');
  }
  await page.locator('[data-request="feedback"]').click();
  await visible('#request-name');
  await page.locator('[data-document="rules"]').click();
  await visible('#request-document');
  await page.locator('#document-back').click();
  await visible('#request-name');
  await page.keyboard.press('Escape');
  await closed('#quote-dialog');

  if (mobile) {
    await page.locator('#send-picker').click();
    await visible('#currency-picker');
    await page.keyboard.press('Escape');
    await closed('#currency-picker');
  }
  await page.locator('[data-city-open]:visible').first().click();
  await visible('#city-dialog');
  await page.keyboard.press('Escape');
  await closed('#city-dialog');

  await goto('/about/');
  await page.locator('.btn[href="/#exchange"]').last().click();
  await verifyEntry();
  await goto('/?src=USDT_TRC20&dst=USD&city='+encodeURIComponent('Москва, Россия')+'#exchange');
  await verifyEntry();
  assert.equal(await page.locator('#receive-city').inputValue(), 'Москва, Россия');
  assert.equal(await page.locator('#send-currency').inputValue(), 'USDT_TRC20');

  await goto('/about/');
  if (mobile) await page.locator('.menu-toggle').click();
  await page.locator('.navigation .button--outline').click();
  await verifyEntry();
  await goto('/about/');
  await page.locator('.btn[href="/#exchange"]').first().click();
  await verifyEntry();

  await goto('/');
  await page.waitForFunction(() => document.querySelector('#home').dataset.state === 'loop');
  await page.locator('#exchange-button').click();
  if (!mobile) await visible('.desk-flight.is-visible');
  await visible('#exchange.is-open');
  await menu('/about/');
  await page.waitForURL('**/about/');
  assert.equal(new URL(page.url()).pathname, '/about/');
  if (mobile) await page.locator('.menu-toggle').click();
  assert.equal(await page.locator('.navigation [aria-disabled="true"]').textContent(), 'Партнёры');
  await page.locator('.navigation [aria-disabled="true"]').click({force:true});
  assert.equal(new URL(page.url()).pathname, '/about/');
  assert.deepEqual(errors, []);
  await ctx.close();
  console.log(width+'px: direct entry ('+samples+' sampled frames), reload, history, menu, CTA, dialogs, city link and home transition passed.');
}
try { for (const width of [1440,390]) await check(width); }
finally { await browser.close(); }
