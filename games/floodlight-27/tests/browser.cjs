'use strict';
const assert=require('node:assert/strict');

module.exports=async function football(page,home) {
  await page.goto(home);
  const $=selector=>page.locator(selector);
  const click=selector=>$(selector).click();
  await click('[data-game="floodlight-27"] a');
  await $('.gallery').waitFor();
  assert.equal(await $('h1').innerText(),'Floodlight 27');
  assert.equal(await $('.strip button').count(),5);
  await click('.start');
  await $('#home .choose').waitFor();
  for(const viewport of [{width:390,height:844},{width:844,height:390},{width:1080,height:680}]) {
    await page.setViewportSize(viewport);
    for(const key of ['#home .choose','#away .choose','#swap','#level','#duration','#start']) {
      const rect=await $(key).boundingBox();
      assert.ok(rect && rect.x>=0 && rect.y>=0 && rect.x+rect.width<=viewport.width+1 &&
        rect.y+rect.height<=viewport.height+1, key+' outside '+JSON.stringify(viewport));
    }
  }
  await click('#home .choose');
  await click('[data-kind="country"]');
  await $('input[type=search]').fill('Gabon');
  await click('#results button');
  await click('#away .team-name');
  await $('input[type=search]').fill('Arsenal');
  await click('#results button');
  await click('#swap');
  assert.equal((await $('#home .team-name').innerText()).trim(),'Arsenal');
  await click('#swap');
  await $('#level').selectOption('5');
  await $('#duration').selectOption('3');
  assert.match(await $('#levelLabel').innerText(),/Legendary/);
  await click('#start');
  await $('#hud').waitFor();
  assert.equal(await $('#left').innerText(),'GAB');
  assert.match(await $('#restart').innerText(),/Kick-off/);
  await click('#pause');
  await click('#subs');
  await click('[data-out="1"]');
  await click('[data-in="1"]');
  assert.match(await $('#panel p').innerText(),/1 \/ 6/);
  await click('#dismiss');
  await click('#resume');
  for (const view of ['Wide','End line','Close','Broadcast']) {
    await page.keyboard.press('c');
    assert.equal(await $('#camera span').innerText(),view);
  }
  await page.keyboard.press('j');
  await page.waitForFunction(()=>document.getElementById('clock').textContent!=='00:00');
  await page.keyboard.down('d');
  await page.keyboard.press('h');
  await page.keyboard.up('d');
  await page.keyboard.press('Escape');
  await $('#resume').waitFor();
  await click('#commands');
  await $('.controls').waitFor();
  await click('#dismiss');
  await click('#exit');
  await click('#back');
  await $('.gallery').waitFor();
  console.log('Floodlight 27 passed selection, layouts, substitutions, WebGL kick-off, cameras, pause and exit.');
};
