// Optional integration test for a browser-capable runner. No build or test-only game mode.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {once} = require('node:events');

async function run() {
  const root=path.resolve(__dirname,'..');
  const server=http.createServer((req,res)=>{
    const file=req.url==='/'?'/index.html':req.url;
    if(!/^\/(index\.html|style\.css|src\/[a-z]+\.js)$/.test(file)){
      res.writeHead(404);res.end();return;
    }
    res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html');
    res.end(fs.readFileSync(path.join(root,file)));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  let browser;
  try {
    browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
    const page=await browser.newPage({viewport:{width:1080,height:680}});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))console.error(m.text())});
    await page.goto('http://127.0.0.1:'+server.address().port);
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
    assert.deepEqual(errors,[]);
    console.log('Chromium passed WebGL, desktop and narrow layouts, audio, setup, driving, results and rematch checks.');
  } finally {
    await browser?.close();
    server.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
