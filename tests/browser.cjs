// Optional browser integration tests against the Node app or the built site.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {createServer} = require('../server');
const {normalizeBase} = require('../server/build');
const {createStaticServer} = require('./static-server.cjs');
const {once} = require('node:events');

async function run() {
  const built=process.env.PLAYDECK_STATIC==='1';
  const base=built ? normalizeBase(process.env.SITE_BASE) : '/';
  const server=built ? createStaticServer(base) : createServer();
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  let browser;
  try {
    browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
    const page=await browser.newPage({viewport:{width:1080,height:680}});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))console.error(m.text())});
    const home='http://127.0.0.1:'+server.address().port+base;
    page.on('response',response=>{
      if (response.status()>=400 && new URL(response.url()).pathname!=='/favicon.ico') {
        errors.push(response.status()+' '+response.url());
      }
    });
    assert.equal((await page.goto(home)).status(),200,home);
    const listing=page.locator('[data-game="apex-shift"]');
    const gallery=page.locator('.gallery');
    const checkWidth=async()=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
      await page.waitForFunction(()=>Array.from(document.images).every(img=>img.loading==='lazy'||img.complete&&img.naturalWidth>0));
    };
    await checkWidth();
    if(await page.locator('.trailer').count()){
      await page.locator('.trailer').click();
      await page.waitForFunction(()=>document.querySelector('dialog video')?.currentTime>0);
      await page.keyboard.press('Escape');
      await page.locator('dialog').waitFor({state:'hidden'});
    }
    await page.locator('[data-view="grid"]').click();
    assert.equal(await page.locator('.cards').getAttribute('data-layout'),'grid');
    await page.locator('[data-view="list"]').click();
    await listing.locator('.save').click();
    await page.getByRole('link',{name:'Saved',exact:true}).click();
    await listing.waitFor();
    await page.reload();
    assert.equal(await listing.locator('.save').getAttribute('aria-pressed'),'true');
    await listing.locator('.save').click();
    await page.getByText('No saved games yet').waitFor();
    await page.locator('.brand').click();
    await page.setViewportSize({width:390,height:844});
    await checkWidth();
    const search=page.getByRole('searchbox');
    await search.fill('no such game');
    await page.getByText('No matching games').waitFor();
    await search.fill('apex');
    // The title link covers the entire card, including its artwork.
    const cover=await listing.locator('.cover').boundingBox();
    await page.mouse.click(cover.x+cover.width/2,cover.y+cover.height/2);
    await gallery.waitFor();
    await checkWidth();
    assert.equal(await page.locator('h1').innerText(),'Apex Shift');
    await page.locator('.strip button').nth(1).click();
    await page.locator('.stage .enlarge:visible').click();
    await page.locator('dialog img').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.strip button').nth(1).press('ArrowRight');
    assert.match(await page.locator('.stage .enlarge:visible img').getAttribute('alt'),/Lunar Halo/);
    await page.locator('.back').click();
    await page.locator('.feature .primary').click();
    await gallery.waitFor();
    if(!page.url().endsWith('/games/apex-shift/')){
      await page.locator('.back').click();
      await listing.getByRole('link').click();
    }
    await page.setViewportSize({width:1080,height:680});
    await checkWidth();
    await page.locator('.stage video').evaluate(el=>el.play());
    await page.waitForFunction(()=>document.querySelector('.stage video').currentTime>0);
    await page.locator('.strip button').nth(2).click();
    assert.ok(await page.locator('.stage video').evaluate(el=>el.paused));
    await page.getByRole('link',{name:'Start',exact:true}).click();
    await page.locator('#setup').waitFor();
    console.log('Playdeck passed catalog, trailer, search, saved games, gallery and launch checks.');
    assert.equal(await page.locator('#error').innerText(),'');
    const title=()=>page.locator('h1').innerText();
    const click=id=>page.locator('#'+id).click();
    async function layout(){
      const box=selector=>page.locator(selector).boundingBox();
      const [details,chosen,go,footer]=await Promise.all([
        box('#details'),box('.card[aria-pressed=true]'),box('#continue'),box('footer')
      ]);
      const size=page.viewportSize();
      for(const rect of [details,chosen,go,footer]){
        assert.ok(rect && rect.x>=-1 && rect.x+rect.width<=size.width+1,JSON.stringify(rect));
      }
      assert.ok(details.y+details.height<=chosen.y+1,'selection obscures details');
      assert.ok(go.y+go.height<=footer.y+1,'footer obscures continue');
    }
    assert.match(await title(),/Vanta GT/i);
    assert.equal(await page.locator('.stat').count(),5);
    assert.equal(await page.locator('.card img').count(),5);
    await layout();
    await click('next');
    assert.match(await title(),/Kairo RS/i);
    await click('settings');
    await page.locator('#song').selectOption('3');
    await click('close');
    await click('continue');
    await click('next');
    await click('next');
    assert.match(await title(),/Lunar Halo/i);
    await page.setViewportSize({width:390,height:844});
    // CSS hides cards four and five before the resize handler replaces the
    // desktop cards. Measure the selection only once that replacement ends.
    await page.locator('#cards .card').nth(3).waitFor({state:'detached'});
    await page.locator('.card[aria-pressed=true]').waitFor();
    assert.equal(await page.locator('.card:visible').count(),3);
    await layout();
    await page.setViewportSize({width:960,height:600});
    await click('continue');
    await page.getByRole('button',{name:'Fewer AI opponents'}).click();
    await page.getByRole('button',{name:'Fewer Laps'}).click();
    await click('continue');
    await page.locator('#hud').waitFor();
    assert.match(await page.locator('#rank').innerText(),/\/\s*5/);
    await page.keyboard.down('w');
    await page.waitForFunction(()=>Number(document.getElementById('velocity').textContent)>5,null,{timeout:90000});
    await page.keyboard.up('w');
    await page.keyboard.press('c');
    await page.keyboard.press('r');
    await page.waitForFunction(()=>document.getElementById('velocity').textContent==='0');
    await page.keyboard.press('Escape');
    await click('resume');
    await click('pause');
    await page.setViewportSize({width:390,height:844});
    await click('restart');
    assert.equal(await page.locator('#time').innerText(),'00:00.000');
    await page.keyboard.down('w');
    await page.locator('#again').waitFor({timeout:300000});
    await page.keyboard.up('w');
    assert.equal(await page.locator('.standings > div').count(),5);
    assert.match(await page.locator('.standings .you').innerText(),/Kairo RS/i);
    const finishTime=await page.locator('.standings .you strong').innerText();
    assert.match(finishTime,/^\d\d:\d\d\.\d{3}$/);
    assert.notEqual(finishTime,'00:00.000');
    assert.deepEqual(await page.locator('.times b').allInnerTexts(),[finishTime,finishTime]);
    assert.equal(await page.locator('#time').innerText(),finishTime);
    for(const viewport of [{width:390,height:844},{width:1080,height:680}]){
      await page.setViewportSize(viewport);
      for(const id of ['.standings .you','#again','#exit']){
        const box=await page.locator(id).boundingBox();
        assert.ok(box && box.x>=0 && box.y>=0 && box.x+box.width<=viewport.width &&
          box.y+box.height<=viewport.height,id+' outside results viewport');
      }
    }
    await click('again');
    assert.equal(await page.locator('#time').innerText(),'00:00.000');
    assert.equal(await page.locator('#velocity').innerText(),'0');
    await click('pause');
    await click('exit');
    assert.match(await title(),/Kairo RS/i);
    await click('leave');
    await gallery.waitFor();
    await page.locator('.back').click();
    await listing.waitFor();
    await require('../games/floodlight-27/tests/browser.cjs')(page,home);
    assert.deepEqual(errors,[]);
    console.log('Chromium passed WebGL, desktop and narrow layouts, audio, setup, driving, results and rematch checks.');
  } finally {
    await browser?.close();
    server.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
