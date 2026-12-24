#!/usr/bin/env node
// Nowstep: Google Play phone screenshots (1080x1920 PNG), made from the REAL app in this folder, served at its own
// address from disk. Nothing goes online: every other request is refused. No ratings, reviews or badges on the images.
// Usage: PW_MODULE=<playwright-core> CHROME=<chromium> node scripts/generate-store-shots.js [outDir]
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'store', 'screenshots'));
const HOST = 'https://harelos.github.io/nowstep/';
const NOW = new Date('2027-01-18T08:05:00-05:00').getTime();
const pw = () => { for (const t of [process.env.PW_MODULE, 'playwright', 'playwright-core'].filter(Boolean)) { try { return require(t); } catch (e) { /* next */ } } throw new Error('Playwright not found'); };
const b64 = (f) => 'data:font/woff2;base64,' + fs.readFileSync(path.join(__dirname, f)).toString('base64');
const FACES = `@font-face{font-family:'Space Grotesk';src:url(${b64('space-grotesk.woff2')}) format('woff2');font-weight:500 700}
@font-face{font-family:'Space Mono';src:url(${b64('space-mono-400.woff2')}) format('woff2');font-weight:400}
@font-face{font-family:'Space Mono';src:url(${b64('space-mono-700.woff2')}) format('woff2');font-weight:700}`;
const MINE = [
  { name: 'Leave for work', steps: [{ name: 'Shoes on', min: 1 }, { name: 'Pack your bag', min: 3 }, { name: 'Keys, wallet, phone', min: 1 }, { name: 'Out of the door', min: 1 }] },
  { name: 'Sunday laundry', steps: [{ name: 'Load the machine', min: 3 }, { name: 'Set a timer for it', min: 1 }, { name: 'Hang it up', min: 10 }] },
];
const PLAY = (pro) => `window.getDigitalGoodsService = async () => ({
  getDetails: async ids => ids.filter(i => i === 'pro_yearly').map(i => ({ itemId: i, price: { currency: 'USD', value: '19.99' } })),
  listPurchases: async () => ${pro ? "[{ itemId: 'pro_yearly', purchaseToken: 'store-shot' }]" : '[]'} });
  window.__said=[];try{speechSynthesis.speak=(u)=>window.__said.push(u.text)}catch(e){}`;
const SHOTS = [
  { file: '01-just-the-next-step.png', title: 'Stuck? Do just <b>the next step</b>', sub: 'Pick one and tap play. The first step takes a minute.',
    async prep() {}, async expect(p) { return /Do just the next step/.test(await p.textContent('#hd')) && (await p.locator('.starter').count()) === 4; } },
  { file: '02-one-step-one-timer.png', title: 'One step. One timer. <b>Nothing else.</b>', sub: 'No list staring at you. No choosing. Tap Done and the next step shows up.',
    async prep(p) { await p.click('[data-starter=morning]'); await p.click('.donebtn >> nth=0'); await p.clock.runFor(23000); },
    async expect(p) { return (await p.textContent('#run-step')) === 'Drink some water' && (await p.textContent('#run-timer')) === '0:37'; } },
  { file: '03-read-aloud.png', pro: true, say: 'Now: Dishes to the kitchen. 2 minutes.', title: 'It <b>reads each step aloud</b>', sub: 'Put the phone down and keep moving. The first routine has the voice on. After that it is part of Pro.',
    async prep(p) { await p.click('[data-starter=reset]'); await p.click('.donebtn >> nth=0'); await p.clock.runFor(41000); },
    async expect(p) { return (await p.evaluate(() => window.__said)).includes('Now: Dishes to the kitchen. 2 minutes') && !(await p.isVisible('#voicehint')); } },
  { file: '04-build-your-own.png', title: 'Build your own, <b>step by step</b>', sub: 'Name the steps, give each one minutes, press play. Two of your own are free.',
    async prep(p) { await p.click('text=+ Build your own'); await p.fill('#r-name', 'Gym warm-up');
      const n = p.locator('#steps .nm'), m = p.locator('#steps .mn'); const s = [['Fill the bottle', 1], ['Change clothes', 4], ['Walk on the treadmill', 8]];
      for (let i = 0; i < 3; i++) { await n.nth(i).fill(s[i][0]); await m.nth(i).fill(String(s[i][1])); }
      await p.click('text=+ Add step'); await n.nth(3).fill('Stretch'); await m.nth(3).fill('5'); await p.evaluate(() => document.activeElement.blur()); },
    async expect(p) { return (await p.inputValue('#r-name')) === 'Gym warm-up' && (await p.locator('#steps .step').count()) === 4; } },
  { file: '05-you-did-it.png', runs: 6, title: 'Finished is <b>finished</b>', sub: 'No streak to lose and nothing to catch up on.',
    async prep(p) { await p.click('[data-starter=unstick]'); for (let i = 0; i < 4; i++) { await p.clock.runFor(55000); await p.click('#runner .donebtn'); } },
    async expect(p) { return /You did it/.test(await p.textContent('#complete')) && await p.isVisible('#complete') && !(await p.isVisible('#taste')); } },
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
(async () => {
  const browser = await pw().chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--headless=new'] });
  fs.mkdirSync(OUT, { recursive: true }); const raw = fs.mkdtempSync(path.join(os.tmpdir(), 'nowstep-shots-'));
  try {
    for (const shot of SHOTS) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US', timezoneId: 'America/New_York', serviceWorkers: 'block' });
      await ctx.route('**/*', (route) => {
        const u = new URL(route.request().url()); if (!u.href.startsWith(HOST)) return route.abort();
        const f = path.join(ROOT, u.pathname.slice(new URL(HOST).pathname.length) || 'index.html');
        if (!f.startsWith(ROOT) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' } });
      });
      const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(String(e)));
      await page.clock.install({ time: NOW }); await page.addInitScript(PLAY(!!shot.pro)); await page.goto(HOST);
      await page.evaluate(([r, n]) => { localStorage.clear(); if (n) { localStorage.setItem('ns_runs', n); localStorage.setItem('ns_routines', JSON.stringify(r)); } }, [MINE, shot.runs || 0]);
      await page.reload(); await page.addStyleTag({ content: FACES }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400); await page.clock.runFor(300);
      if (shot.pro && !(await page.evaluate(() => Billing.isPro()))) throw new Error(shot.file + ': Pro did not switch on');
      await shot.prep(page);
      if (!(await shot.expect(page))) throw new Error(shot.file + ': the screen is not in the expected state');
      if (errors.length) throw new Error(shot.file + ': ' + errors[0]);
      await page.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
      await page.screenshot({ path: path.join(raw, shot.file) }); await ctx.close();
    }
    const css = `${FACES}html,body{margin:0;width:1080px;height:1920px;overflow:hidden;background:#F3EBDC}
.cap{position:absolute;left:76px;right:76px;top:100px;text-align:center}
h1{margin:0;font:700 74px/1.08 'Space Grotesk';letter-spacing:-.03em;color:#211D16;text-wrap:balance}h1 b{color:#C9472A;font-weight:700}
p{margin:24px auto 0;max-width:880px;font:500 35px/1.4 'Space Grotesk';color:#6F6656;text-wrap:balance}
.ph{position:absolute;left:180px;top:450px;width:720px;height:1440px;border-radius:60px;overflow:hidden;border:10px solid #211D16;box-shadow:0 40px 90px -20px rgba(33,29,22,.45);box-sizing:content-box;margin-left:-10px}

.say{position:absolute;left:76px;top:560px;width:560px;padding:30px 36px;background:#211D16;color:#FBF7F0;font:700 40px/1.3 'Space Grotesk';border-radius:34px 34px 34px 8px;box-shadow:0 24px 50px -12px rgba(33,29,22,.5)}
.ph img{display:block;width:720px;height:1440px}`;
    const fp = await (await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })).newPage();
    for (const shot of SHOTS) {
      await fp.setContent(`<!doctype html><style>${css}</style><div class="cap"><h1>${shot.title}</h1><p>${shot.sub}</p></div><div class="ph"><img src="data:image/png;base64,${fs.readFileSync(path.join(raw, shot.file)).toString('base64')}"></div>${shot.say ? `<div class="say">${shot.say}</div>` : ''}`);
      await fp.evaluate(() => document.fonts.ready); await fp.waitForTimeout(150); await fp.screenshot({ path: path.join(OUT, shot.file) });
    }
  } finally { await browser.close(); fs.rmSync(raw, { recursive: true, force: true }); }
  console.log('5 shots in', OUT);
})().catch((e) => { console.error(e); process.exit(1); });
