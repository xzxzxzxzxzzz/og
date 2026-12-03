import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'

const fixture=process.env.GAME_URL ? null : await preview({base:'/og/',preview:{host:'127.0.0.1',port:0}})
const base=process.env.GAME_URL ?? 'http://127.0.0.1:'+fixture.httpServer.address().port+'/og/'
async function stopFixture() {
  const server=fixture?.httpServer
  if (server?.listening) await new Promise((resolve,reject)=>{
    server.close(error=>error ? reject(error) : resolve())
    server.closeAllConnections()
  })
}
const safari=process.env.BROWSER==='webkit'
const path=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
const browser=safari ? await webkit.launch() : await chromium.launch(path ? {
  executablePath:path,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox'],
} : {args:['--enable-unsafe-swiftshader']})
const errors=[]
let testingOffline=false
const watch=page=>{
  page.on('pageerror',error=>errors.push(String(error)))
  page.on('console',message=>{if (message.type()==='error') errors.push(message.text())})
  page.on('response',response=>{if (response.status()>=400) errors.push(response.status()+' '+response.url())})
  page.on('requestfailed',request=>{if (!testingOffline && request.failure()?.errorText!=='net::ERR_ABORTED') errors.push(request.url()+' '+request.failure()?.errorText)})
}
const waitText=(page,id,value)=>page.waitForFunction(([id,value])=>document.getElementById(id)?.textContent===value,[id,value])
const menu=(page,label)=>page.getByRole('button',{name:label,exact:true}).click()
const afterPaint=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
await mkdir('artifacts',{recursive:true})
try {
  const desktop=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1})
  const page=await desktop.newPage()
  watch(page)
  await page.goto(base)
  await page.locator('canvas.world').waitFor()
  await page.waitForFunction(()=>document.querySelector('canvas.world').width>innerWidth*.5)
  await afterPaint(page)
  await page.screenshot({path:`artifacts/${safari?'webkit':'chromium'}-menu.png`})

  await page.locator('[data-action=loadout]').click()
  await page.getByRole('button',{name:/Overlook/}).click()
  await menu(page,'Back')
  await menu(page,'Settings')
  await menu(page,'Graphics')
  await page.getByLabel('Frame rate limit').selectOption('60')
  await page.getByLabel('Graphics preset').selectOption('High')
  assert.equal(await page.getByLabel('Anti-aliasing (FXAA)').isChecked(),true)
  await page.locator('canvas.world').evaluate(canvas=>new Promise((resolve,reject)=>requestAnimationFrame(()=>{
    requestAnimationFrame(()=>{
      const gl=canvas.getContext('webgl2')
      if (!gl || gl.isContextLost() || gl.getError()!==gl.NO_ERROR) reject(new Error('High preset WebGL error'))
      else resolve(true)
    })
  })))
  await page.getByLabel('Graphics preset').selectOption('Low')
  await menu(page,'Back')
  await page.reload()
  await menu(page,'Settings')
  await menu(page,'Graphics')
  assert.equal(await page.getByLabel('Frame rate limit').inputValue(),'60')
  assert.equal(await page.getByLabel('Graphics preset').inputValue(),'Low')
  await menu(page,'Back')
  await page.locator('[data-action=practice]').click()
  await waitText(page,'weapon-name','OVERLOOK')
  await page.keyboard.press('Shift')
  await page.locator('#scope-mask').waitFor()
  await page.keyboard.press('2')
  await waitText(page,'weapon-name','HUSH 12')
  await menu(page,'Inspect weapon')
  await waitText(page,'status','INSPECTING')
  await page.screenshot({path:`artifacts/${safari?'webkit':'chromium'}-inspect.png`})
  await page.keyboard.press('3')
  await waitText(page,'weapon-name','FIELD KNIFE')
  await page.keyboard.press('Escape')
  await page.getByRole('heading',{name:'Paused'}).waitFor()
  await menu(page,'Resume')
  await menu(page,'Scoreboard')
  await page.getByRole('heading',{name:'Scoreboard'}).waitFor()
  await menu(page,'Back')
  await menu(page,'Pause')
  await menu(page,'Exit match')
  await menu(page,'Settings')
  await menu(page,'Gameplay')
  await page.getByLabel('Bot count').selectOption('7')
  await menu(page,'Back')
  await page.locator('[data-action=match]').click()
  await waitText(page,'match-mode','TDM')
  await page.waitForFunction(()=>document.querySelector('#timer').textContent!=='05:00')
  await menu(page,'Scoreboard')
  assert.equal(await page.locator('.table tbody tr').count(),10)
  assert.equal(await page.locator('.table .you').count(),1)
  await page.screenshot({path:`artifacts/${safari?'webkit':'chromium'}-scoreboard.png`})
  await menu(page,'Back')
  await page.screenshot({path:`artifacts/${safari?'webkit':'chromium'}-match.png`})
  await menu(page,'Pause')
  await menu(page,'Exit match')
  await page.locator('[data-action=defuse]').click()
  await waitText(page,'weapon-name','HUSH 12')
  await waitText(page,'match-mode','ROUND 1')
  await menu(page,'Buy')
  await page.getByRole('heading',{name:'Buy equipment'}).waitFor()
  await page.getByRole('button',{name:/Body armor/}).click()
  await page.locator('.board-meta').getByText('$150',{exact:true}).waitFor()
  await page.screenshot({path:`artifacts/${safari?'webkit':'chromium'}-defuse-shop.png`})
  await menu(page,'Back')
  await menu(page,'Scoreboard')
  assert.equal(await page.locator('.table tbody tr').count(),12)
  await menu(page,'Back')
  console.log('Desktop flow: WebGL, loadout, scope, inspect, pause, persisted graphics, bot match, Defuse 5v5 and purchasing passed.')
  await desktop.close()

  const mobile=await browser.newContext({viewport:{width:1024,height:768},hasTouch:true,isMobile:true,deviceScaleFactor:1})
  const pad=await mobile.newPage()
  watch(pad)
  await pad.goto(base)
  await pad.locator('canvas.world').waitFor()
  await menu(pad,'Settings')
  await menu(pad,'Edit HUD layout')
  const before=(await pad.locator('[data-control=jump]').boundingBox())
  await pad.mouse.move(before.x+before.width/2,before.y+before.height/2)
  await pad.mouse.down()
  await pad.mouse.move(before.x-52,before.y-24)
  await pad.mouse.up()
  await menu(pad,'Done')
  await menu(pad,'Back')
  await pad.reload()
  await pad.locator('[data-action=practice]').click()
  const after=await pad.locator('[data-control=jump]').boundingBox()
  assert.ok(after.x<before.x-36,'HUD layout should persist across reload')
  await waitText(pad,'rounds','30')
  assert.equal(await pad.evaluate(()=>{
    const game=document.getElementById('game')
    const blocked=['gesturestart','gesturechange','dblclick','contextmenu','selectstart','touchmove']
      .every(type=>!game.dispatchEvent(new Event(type,{bubbles:true,cancelable:true})))
    return blocked && getComputedStyle(game).touchAction==='none'
  }),true)
  await pad.getByRole('button',{name:'Pause',exact:true}).tap()
  await pad.getByRole('heading',{name:'Paused'}).waitFor()
  assert.equal(await pad.evaluate(()=>document.getElementById('game').dispatchEvent(new Event('gesturestart',{bubbles:true,cancelable:true}))),true)
  await pad.getByRole('button',{name:'Resume',exact:true}).tap()

  if (!safari) {
    const cdp=await mobile.newCDPSession(pad)
    const center=async(selector,id)=>{
      const b=await pad.locator(selector).boundingBox()
      return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2),id}
    }
    const joy=await center('[data-control=move]',1)
    const fire=await center('[data-control=fire]',2)
    const aim={x:678,y:320,id:3}
    const point=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    await pad.screenshot({path:'artifacts/ipad-practice.png'})
    const scale=await pad.evaluate(()=>visualViewport.scale)
    await point('touchStart',[{x:516,y:167,id:5},{x:600,y:167,id:6}])
    await point('touchMove',[{x:459,y:167,id:5},{x:668,y:167,id:6}])
    await point('touchEnd',[])
    assert.equal(await pad.evaluate(()=>visualViewport.scale),scale)
    // Reset the view after the pinch probe also exercised the aim owner.
    await menu(pad,'Pause')
    await menu(pad,'Restart match')
    await waitText(pad,'rounds','30')
    await point('touchStart',[aim])
    await point('touchMove',[{...aim,x:aim.x-121}])
    await point('touchEnd',[])
    await point('touchStart',[fire])
    await waitText(pad,'harbor-score','1')
    await point('touchEnd',[])
    await pad.locator('#feed .feed-head i').waitFor()
    await menu(pad,'Pause')
    await menu(pad,'Restart match')
    await waitText(pad,'rounds','30')
    await point('touchStart',[joy,fire,aim])
    await point('touchMove',[{...joy,y:joy.y-54},fire,{...aim,x:aim.x-100}])
    await pad.waitForTimeout(490)
    await point('touchEnd',[])
    const left=Number(await pad.locator('#rounds').textContent())
    assert.ok(left<29 && left>0,`Unexpected remaining ammo: ${left}`)
    await pad.screenshot({path:'artifacts/ipad-multitouch.png'})
    const initial=await pad.locator('#reserve').textContent()
    await pad.getByRole('button',{name:'Reload',exact:true}).tap()
    await waitText(pad,'rounds','30')
    assert.notEqual(await pad.locator('#reserve').textContent(),initial)
    await point('touchStart',[fire])
    await pad.evaluate(()=>window.dispatchEvent(new Event('blur')))
    await pad.getByRole('heading',{name:'Paused'}).waitFor()
    await point('touchEnd',[])
    await menu(pad,'Resume')
    const afterBlur=await pad.locator('#rounds').textContent()
    await pad.waitForTimeout(350)
    assert.equal(await pad.locator('#rounds').textContent(),afterBlur)
    console.log('iPad simulation: pinch suppression, interrupted fire, swipe-to-headshot, three simultaneous touch contacts, held fire, reload and HUD layout persistence passed.')
  }
  await pad.setViewportSize({width:844,height:390})
  await pad.waitForFunction(()=>{
    const canvas=document.querySelector('canvas.world')
    return Math.abs(canvas.width/canvas.height-innerWidth/innerHeight)<.02 &&
      document.querySelector('.move-stick').getBoundingClientRect().width<88
  })
  await afterPaint(pad)
  await pad.screenshot({path:`artifacts/${safari?'webkit':'chromium'}-phone.png`})
  const fireBox=await pad.locator('[data-control=fire]').boundingBox()
  assert.ok(fireBox && fireBox.x+fireBox.width<=844 && fireBox.y+fireBox.height<=390)
  await pad.setViewportSize({width:390,height:844})
  await pad.getByText('Rotate to landscape').waitFor()
  await pad.waitForFunction(()=>!document.documentElement.classList.contains('match-active'))
  await pad.setViewportSize({width:1194,height:834})
  await pad.locator('#rotate').waitFor({state:'hidden'})
  await pad.getByRole('heading',{name:'Paused'}).waitFor()
  await pad.waitForFunction(()=>!!navigator.serviceWorker.controller)
  testingOffline=true
  if (fixture) {
    await stopFixture()
    await pad.goto('about:blank')
    await pad.goto(base)
  } else {
    await mobile.setOffline(true)
    await pad.reload()
  }
  await pad.locator('[data-action=practice]').click()
  await waitText(pad,'rounds','30')
  if (!fixture) await mobile.setOffline(false)
  testingOffline=false
  console.log('Viewport flow: 1024×768, 844×390, portrait prompt, 1194×834 and service-worker offline reload passed.')
  await mobile.close()
  assert.deepEqual(errors,[])
} catch (error) {
  for (const context of browser.contexts()) for (const page of context.pages()) {
    await page.screenshot({path:`artifacts/failure-${safari?'webkit':'chromium'}.png`,timeout:5000}).catch(()=>{})
  }
  if (errors.length) console.error(errors)
  throw error
} finally {
  await browser.close()
  await stopFixture()
}
