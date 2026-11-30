import assert from 'node:assert/strict';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.BX_TEST_URL || 'http://127.0.0.1:8080';
const b = await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
try {
  for (const first of ['/', '/about/']) {
    const page = await b.newPage({reducedMotion:'reduce',viewport:{width:first==='/'?1440:390,height:844}});
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    await page.goto(base+first,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('audio').currentTime>.5);
    await page.evaluate(()=>{
      const audio = document.querySelector('audio');
      window.continuity = {audio, interruptions:[]};
      for (const type of ['pause','seeking','emptied','loadstart','ended']) {
        audio.addEventListener(type,()=>window.continuity.interruptions.push(type));
      }
    });
    async function check(path, action) {
      const start = await page.evaluate(()=>document.querySelector('audio').currentTime);
      await action();
      await page.waitForFunction(path=>location.pathname+location.hash===path &&
        (path === '/about/' ? document.querySelector('[data-yarn-globe]') :
          path === '/' ? document.querySelector('#home:not([inert])') : document.querySelector('#exchange.is-open')),path);
      await page.waitForFunction(t=>document.querySelector('audio').currentTime>t+.12,start);
      const sample = await page.evaluate(()=>({
        same:window.continuity?.audio===document.querySelector('audio'),
        time:document.querySelector('audio').currentTime,
        interruptions:window.continuity?.interruptions,
      }));
      assert.equal(sample.same,true);
      assert.deepEqual(sample.interruptions,[]);
      console.log(first,path,start.toFixed(2),'->',sample.time.toFixed(2));
    }
    async function menu(href) {
      if(await page.locator('.menu-toggle').isVisible()) await page.locator('.menu-toggle').click();
      await page.locator('.navigation a[href="'+href+'"]').first().click();
    }
    if(first==='/') await check('/about/',()=>menu('/about/'));
    await check('/about/',()=>menu('/about/'));
    await check('/#exchange',()=>page.locator('.btn[href="/#exchange"]').first().click());
    await check('/about/',()=>page.goBack());
    await check('/#exchange',()=>page.goForward());
    await check('/about/',()=>menu('/about/'));
    await check('/',()=>page.locator('header .brand').click());
    await check('/about/',()=>menu('/about/'));
    await page.locator('.sound-toggle').click();
    await page.waitForFunction(()=>document.querySelector('audio').paused);
    await menu('/#exchange');
    await page.locator('#exchange.is-open').waitFor();
    assert.equal(await page.locator('.sound-toggle').getAttribute('data-sound'),'off');
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await b.close(); }
