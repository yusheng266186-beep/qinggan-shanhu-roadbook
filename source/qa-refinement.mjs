import { chromium } from './qa-runtime/node_modules/playwright-core/index.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

// Run only after the new build is ready:
// node source/qa-refinement.mjs [absolute HTML path]
// These checks exercise reader-visible behavior; they do not change site code.
const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const onlyArg = args.find(arg => arg.startsWith('--only='));
const expectedArg = args.find(arg => arg.startsWith('--expect-sha='));
const only = onlyArg ? new Set(onlyArg.slice(7).split(',').filter(Boolean)) : null;
const file = resolve(args.find(arg => !arg.startsWith('--')) || root + '/山湖之间-自贡往返青甘八日.html');
const url = pathToFileURL(file).href;
const output = root + '/验收/全面优化';
const htmlBytes = await readFile(file);
const htmlHash = createHash('sha256').update(htmlBytes).digest('hex');
if (expectedArg) assert.equal(htmlHash, expectedArg.slice(13), '测试输入必须与最终候选SHA一致');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const checks = [], errors = [];
const defaults = { viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', offline: true };

async function reader(options = {}) {
  const context = await browser.newContext({ ...defaults, ...options });
  // Keep every check on one exact build even if another agent rebuilds the file.
  // This preserves the real file URL, base paths, history and localStorage scope.
  await context.route(url, route => route.fulfill({ status: 200, contentType: 'text/html;charset=utf-8', body: htmlBytes }));
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.setDefaultNavigationTimeout(30000);
  page.on('pageerror', error => errors.push(error.message));
  return { context, page };
}
async function settle(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
async function open(page, hash = '') {
  await page.goto(url + hash, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.classList.contains('js-enabled'));
  await page.evaluate(() => document.fonts.ready);
  await settle(page);
}
async function reload(page) {
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.classList.contains('js-enabled'));
  await settle(page);
}
async function active(page) {
  return page.evaluate(() => ({ id: document.activeElement.id, tag: document.activeElement.tagName, text: document.activeElement.textContent.trim().slice(0, 100), visible: !!document.activeElement.getClientRects().length }));
}
async function filters(page) {
  return page.evaluate(() => Object.fromEntries(['place-search', 'place-day', 'place-type'].map(id => [id, document.getElementById(id).value])));
}
async function currentDay(page) { return page.locator('.daytab[aria-current="step"]').getAttribute('data-day'); }
async function waitDay(page, n) { await page.waitForFunction(n => document.getElementById('tab-' + n).getAttribute('aria-current') === 'step', n); }
async function scene(page, id) { await page.waitForFunction(id => document.body.dataset.scene === id && document.body.dataset.sceneReady === 'true', id); }
async function chapter(page, id) {
  const menu = page.locator('#menu-button');
  if (await menu.isVisible() && await menu.getAttribute('aria-expanded') !== 'true') await menu.click();
  await page.locator(`#main-nav a[href="#${id}"]`).click();
  await settle(page);
}
async function headingGeometry(page, selector) {
  return page.locator(selector).evaluate(el => {
    const box = el.getBoundingClientRect();
    const mast = document.querySelector('.topbar').getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, mastTop: mast.top, mastBottom: mast.bottom, height: innerHeight, focus: el === document.activeElement };
  });
}
async function openChaka(page, { lookup = true } = {}) {
  if (lookup) {
    await page.locator('#clear-places').click();
    await page.locator('#place-search').fill('茶卡');
    await page.locator('#place-day').selectOption('6');
    await page.locator('#place-type').selectOption('sight');
  }
  const trigger = page.locator('#place-chaka [data-place="chaka"]').first();
  await trigger.scrollIntoViewIfNeeded();
  await trigger.focus();
  const origin = await page.evaluate(() => ({ y: scrollY, scene: document.body.dataset.scene }));
  const saved = await filters(page);
  await trigger.click();
  await page.locator('#detail-dialog').waitFor({ state: 'visible' });
  return { trigger, origin, saved };
}
async function gallery(page) {
  return page.evaluate(() => {
    const src = document.querySelector('.modal-photo')?.src || '';
    return {
    number: document.querySelector('.photo-nav>span')?.textContent.trim(),
    alt: document.querySelector('.modal-photo')?.alt,
    src: src.startsWith('data:') ? `embedded:${src.length}:${src.slice(-64)}` : src,
    caption: document.querySelector('.local-gallery figcaption')?.textContent.trim(),
    selected: [...document.querySelectorAll('[data-gallery-index][aria-pressed="true"]')].map(b => +b.dataset.galleryIndex),
    focusInside: document.getElementById('detail-dialog').contains(document.activeElement),
    hash: location.hash, scene: document.body.dataset.scene
    };
  });
}
async function budget(page) {
  return page.evaluate(() => ({
    people: +document.querySelector('[data-people][aria-pressed="true"]').dataset.people,
    premium: document.getElementById('premium').value,
    driver: document.getElementById('driver-included').checked,
    options: Object.fromEntries([...document.querySelectorAll('.budget-options input[type="checkbox"]')].map(n => [n.id, n.checked])),
    total: Number(document.getElementById('budget-total').textContent.replace(/[^0-9.]/g, '')),
    done: [...document.querySelectorAll('[data-task]:checked')].map(n => n.dataset.task).sort()
  }));
}
async function setPremium(page, value) { await page.locator('#premium').fill(String(value)); await page.locator('#premium').dispatchEvent('input'); }
async function setD7(page, mode) { await page.locator(`input[name="d7-plan"][value="${mode}"]`).check(); await settle(page); }
async function d7(page) {
  return page.evaluate(() => ({
    mode: document.querySelector('input[name="d7-plan"]:checked')?.value,
    summary: document.getElementById('d7-plan-summary')?.textContent.trim(),
    museum: document.getElementById('option-museum').checked,
    riyue: document.getElementById('option-riyue').checked,
    agenda: [...document.querySelectorAll('#day-7 .agenda-item')].map(el => ({ id: el.id, title: el.querySelector('h4')?.textContent.trim(), time: el.querySelector('time')?.textContent.trim(), detail: el.querySelector('.full-summary')?.textContent.trim() }))
  }));
}
function checkD7(state, mode) {
  assert.equal(state.mode, mode);
  assert.equal(state.museum, mode === 'museum');
  assert.equal(state.riyue, mode === 'riyue');
  assert.match(state.summary, mode === 'rest' ? /休息|休整/ : mode === 'museum' ? /博物|藏博/ : /日月山/);
}
async function run(id, title, task) {
  if (only && !only.has(id)) return;
  const start = Date.now();
  try { const evidence = await task(); checks.push({ id, title, status: 'passed', evidence, duration_ms: Date.now() - start }); console.log('PASS', id, title); }
  catch (error) { checks.push({ id, title, status: 'failed', reason: error.message, stack: error.stack?.split('\n').slice(0, 5).join('\n'), duration_ms: Date.now() - start }); console.log('FAIL', id, title, error.message); }
}
async function withReader(task, options = {}) {
  const r = await reader(options);
  try { return await task(r.page); } finally { await r.context.close(); }
}

await run('01', '桌面和手机目录常驻，日签吸顶避开实测目录高度', async () => {
  const evidence = [];
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    evidence.push(await withReader(async page => {
      await open(page, '#day-4');
      await page.locator('#d4-drive').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await settle(page);
      const value = await page.evaluate(() => {
        const mast = document.querySelector('.topbar').getBoundingClientRect(), rail = document.querySelector('.daytabs').getBoundingClientRect();
        const css = getComputedStyle(document.documentElement);
        return { width: innerWidth, mastTop: mast.top, mastBottom: mast.bottom, railTop: rail.top, railBottom: rail.bottom, measuredMast: parseFloat(css.getPropertyValue('--mast-height')), measuredRail: parseFloat(css.getPropertyValue('--day-rail-height')) };
      });
      assert.ok(Math.abs(value.mastTop) < 2 && value.mastBottom > 20, '顶部目录应仍在视口顶部');
      assert.ok(value.railTop >= value.mastBottom - 2, '日签不能盖住目录');
      assert.ok(Math.abs(value.measuredMast - value.mastBottom) < 3, '目录高度变量应取实际高度');
      assert.ok(value.measuredRail > 20 && Math.abs(value.measuredRail - (value.railBottom - value.railTop)) < 3);
      return value;
    }, { viewport }));
  }
  return evidence;
});
await run('02', '桌面与手机常用章节和D6锚点标题均露出吸顶控件下方', async () => {
  const results = [];
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    results.push(await withReader(async page => {
      await open(page); const evidence = [];
      for (const id of ['stay', 'food', 'places', 'budget', 'prepare', 'return']) {
        await chapter(page, id); const value = await headingGeometry(page, `#${id} h2`);
        assert.ok(value.top >= value.mastBottom - 2 && value.top < value.height / 2, `${id}标题应可见且位于视口上部`);
        evidence.push({ id, ...value });
      }
      await page.locator('#tab-6').click(); await waitDay(page, 6); await settle(page);
      const day = await page.locator('#day-title-6').evaluate(el => ({ title: el.getBoundingClientRect().top, railBottom: document.querySelector('.daytabs').getBoundingClientRect().bottom }));
      assert.ok(day.title >= day.railBottom - 2 && day.title < 450, 'D6标题不能被目录或日签覆盖');
      return { viewport, chapters: evidence, day };
    }, { viewport }));
  }
  return results;
});
await run('03', '手机目录Esc关闭后焦点回目录按钮', () => withReader(async page => {
  await open(page); await page.locator('#menu-button').click(); await page.locator('#main-nav a').first().focus(); await page.keyboard.press('Escape');
  assert.equal(await page.locator('#menu-button').getAttribute('aria-expanded'), 'false');
  assert.equal((await active(page)).id, 'menu-button');
  return active(page);
}, { viewport: { width: 390, height: 844 } }));
await run('04', '手机键盘选择章节后聚焦该标题并从章内继续Tab', () => withReader(async page => {
  await open(page); await page.locator('#menu-button').click(); await page.locator('#main-nav a[href="#food"]').focus(); await page.keyboard.press('Enter'); await settle(page);
  assert.equal(await page.locator('#menu-button').getAttribute('aria-expanded'), 'false');
  const position = await headingGeometry(page, '#food h2');
  assert.equal(position.focus, true, '美食章标题应获得焦点');
  assert.ok(position.top >= position.mastBottom - 2);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.getElementById('food').contains(document.activeElement)), true, 'Tab应从目标章节继续');
  return { position, nextFocus: await active(page) };
}, { viewport: { width: 390, height: 844 } }));
await run('05', '日签方向键依据焦点日，Home/End亦同步阅读日', () => withReader(async page => {
  await open(page, '#day-1'); await page.locator('#tab-4').focus(); await page.keyboard.press('ArrowRight'); await waitDay(page, 5);
  assert.equal((await active(page)).id, 'tab-5');
  await page.keyboard.press('ArrowLeft'); await waitDay(page, 4); assert.equal((await active(page)).id, 'tab-4');
  await page.keyboard.press('Home'); await waitDay(page, 1); await page.keyboard.press('End'); await waitDay(page, 8);
  assert.equal((await active(page)).id, 'tab-8');
  assert.equal(await page.locator('.day-panel:visible').count(), 8);
  return { selected: await currentDay(page), focus: await active(page) };
}));
await run('06', '减少动态时当天查址不调用平滑滚动', () => withReader(async page => {
  await open(page, '#day-3');
  await page.evaluate(() => { window.__scrollCalls = []; const original = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function (options) { window.__scrollCalls.push({ id: this.id, behavior: options?.behavior }); return original.call(this, options); }; });
  await page.locator('#day-3-address').click(); await settle(page);
  const calls = await page.evaluate(() => window.__scrollCalls);
  assert.ok(calls.some(call => call.id === 'places'));
  assert.ok(calls.every(call => call.behavior !== 'smooth'));
  const geometry = await page.locator('#places h2').evaluate(el => ({ top: el.getBoundingClientRect().top, mast: document.querySelector('.topbar').getBoundingClientRect().bottom }));
  assert.ok(geometry.top >= geometry.mast - 2);
  return { calls, geometry };
}));
await run('07', '图集翻到末端与起点均保留dialog内焦点', () => withReader(async page => {
  await open(page, '#place-chaka');
  const total = await page.locator('[data-gallery-index]').count(); assert.ok(total >= 2, '茶卡须至少有两个真实视角');
  for (let i = 1; i < total; i++) await page.locator('[data-gallery-step="1"]').click();
  const end = await gallery(page); assert.equal(end.focusInside, true); assert.equal(await page.locator('[data-gallery-step="1"]').isDisabled(), true);
  for (let i = 1; i < total; i++) await page.locator('[data-gallery-step="-1"]').click();
  const start = await gallery(page); assert.equal(start.focusInside, true); assert.equal(await page.locator('[data-gallery-step="-1"]').isDisabled(), true);
  return { total, start, end };
}));
await run('08', '第二视角缩略图同步图像、图注、页号、背景和当前标记', () => withReader(async page => {
  await open(page, '#place-chaka'); const first = await gallery(page);
  const expected = await page.evaluate(() => { const d = JSON.parse(document.getElementById('itinerary-data').textContent); const m = JSON.parse(document.getElementById('media-data').textContent); const id = d.places.find(p => p.id === 'chaka').gallery[1]; return { id, alt: m.images.find(p => p.id === id).alt }; });
  await page.locator('[data-gallery-index="1"]').click(); await scene(page, expected.id);
  const second = await gallery(page);
  assert.notEqual(second.src, first.src); assert.notEqual(second.caption, first.caption); assert.equal(second.alt, expected.alt);
  assert.deepEqual(second.selected, [1]); assert.match(second.number, /^2\s*\//); assert.match(second.hash, /photo=1/); assert.equal(second.focusInside, true);
  return { first, second };
}));
await run('09', '图集Esc关闭回原查址筛选、滚动与入口焦点', () => withReader(async page => {
  await open(page, '#places'); const { trigger, origin, saved } = await openChaka(page);
  await page.locator('[data-gallery-index="1"]').click(); await page.keyboard.press('Escape'); await page.locator('#detail-dialog').waitFor({ state: 'hidden' });
  await page.waitForFunction(y => Math.abs(scrollY - y) < 14, origin.y);
  assert.deepEqual(await filters(page), saved); assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
  return { filters: saved, origin, focus: await active(page) };
}));
await run('10', '详情Back/Forward及第二视角深链保留图序', () => withReader(async page => {
  await open(page, '#places'); await openChaka(page); await page.locator('[data-gallery-index="1"]').click();
  const selected = await gallery(page); await page.goBack(); await page.locator('#detail-dialog').waitFor({ state: 'hidden' });
  await page.goForward(); await page.locator('#detail-dialog').waitFor({ state: 'visible' });
  const forward = await gallery(page); assert.equal(forward.alt, selected.alt); assert.deepEqual(forward.selected, [1]); assert.match(forward.number, /^2\s*\//);
  await page.goto('about:blank'); await open(page, '#place-chaka?photo=1');
  const deep = await gallery(page); assert.equal(deep.alt, selected.alt); assert.deepEqual(deep.selected, [1]);
  return { forward, deep };
}));
await run('11', '食单跨章Back/Forward后返回按钮仍回原菜入口', () => withReader(async page => {
  await open(page, '#food'); const trigger = page.locator('[data-cross-target]').first(); await trigger.scrollIntoViewIfNeeded(); await trigger.focus();
  await trigger.click(); await settle(page); const target = new URL(page.url()).hash;
  await page.goBack(); await settle(page); await page.goForward(); await settle(page);
  assert.equal(new URL(page.url()).hash, target); assert.equal(await page.locator('#cross-return').isVisible(), true);
  await page.locator('#cross-return').click(); await settle(page);
  assert.equal(new URL(page.url()).hash, '#food'); assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
  return { target, returned: new URL(page.url()).hash, focus: await active(page) };
}));
await run('12', '逐日查址跨章Back/Forward保留筛选及返回日入口', () => withReader(async page => {
  await open(page, '#day-6'); await page.locator('#day-6-address').click(); await settle(page); const saved = await filters(page);
  assert.equal(saved['place-day'], '6'); await page.goBack(); await settle(page); await page.goForward(); await settle(page);
  assert.deepEqual(await filters(page), saved); assert.equal(await page.locator('#cross-return').isVisible(), true);
  await page.locator('#cross-return').click(); await settle(page);
  assert.equal(new URL(page.url()).hash, '#day-6'); assert.equal((await active(page)).id, 'day-6-address');
  return { filters: saved, focus: await active(page) };
}));
await run('13', '跨章返回按钮不会在继续访问其他章节后语义失真', () => withReader(async page => {
  await open(page, '#food'); const trigger = page.locator('[data-cross-target]').first(); await trigger.click(); await chapter(page, 'budget');
  const visible = await page.locator('#cross-return').isVisible();
  if (visible) { await page.locator('#cross-return').click(); await settle(page); assert.equal(new URL(page.url()).hash, '#food', '若按钮仍称回食单，必须直接回食单'); }
  return { buttonVisibleInBudget: visible, resultingHash: new URL(page.url()).hash };
}));
await run('14', '查址选择独立于阅读日，详情关闭恢复查址背景', () => withReader(async page => {
  await open(page, '#places'); await page.locator('#clear-places').click(); await page.locator('#place-day').selectOption('6');
  const saved = await filters(page); await page.locator('#tab-2').click(); await waitDay(page, 2); assert.deepEqual(await filters(page), saved);
  await chapter(page, 'places'); const expected = await page.evaluate(() => JSON.parse(document.getElementById('reading-data').textContent).backgrounds.day_images[5]); await scene(page, expected);
  const trigger = page.locator('#place-chaka [data-place="chaka"]').first(); await trigger.click(); await page.locator('[data-gallery-index="1"]').click(); await page.keyboard.press('Escape'); await page.locator('#detail-dialog').waitFor({ state: 'hidden' }); await scene(page, expected);
  assert.deepEqual(await filters(page), saved); return { day: await currentDay(page), filters: saved, restoredScene: expected };
}));
await run('15', '人数、溢价、可选票与司机口径均刷新保存', () => withReader(async page => {
  await open(page, '#budget'); await page.locator('[data-people="5"]').click(); await setPremium(page, 35); await page.locator('#driver-included').check(); await page.locator('#option-train').check(); await page.locator('#option-riyue').check();
  const before = await budget(page); await reload(page); const after = await budget(page);
  assert.deepEqual(after, before); checkD7(await d7(page), 'riyue'); return { before, after };
}));
await run('16', '恢复预算回基础走法且保留行前勾选', () => withReader(async page => {
  await open(page, '#budget'); const initial = await budget(page); await page.locator('[data-task]').first().check(); await page.locator('[data-people="5"]').click(); await setPremium(page, 25); await page.locator('#driver-included').check(); await page.locator('#option-train').check(); await page.locator('#option-museum').check();
  const done = (await budget(page)).done; await page.locator('#reset-budget').click(); const reset = await budget(page);
  assert.equal(reset.people, 6); assert.equal(reset.premium, '0'); assert.equal(reset.driver, false); assert.deepEqual(reset.options, initial.options); assert.deepEqual(reset.done, done); checkD7(await d7(page), 'rest');
  await reload(page); assert.deepEqual(await budget(page), reset); return reset;
}));
await run('17', '清单刷新保存和清空不影响自定预算', () => withReader(async page => {
  await open(page, '#prepare'); await page.locator('[data-task]').nth(0).check(); await page.locator('[data-task]').nth(1).check(); await page.locator('[data-people="5"]').click(); await setPremium(page, 20);
  const before = await budget(page); await reload(page); assert.deepEqual((await budget(page)).done, before.done);
  await page.locator('#reset-checklist').click(); const cleared = await budget(page); assert.equal(cleared.done.length, 0); assert.equal(cleared.people, before.people); assert.equal(cleared.premium, before.premium);
  await reload(page); assert.deepEqual(await budget(page), cleared); return { before, cleared };
}));
await run('18', '新浏览器D7默认休息且不预选两种可选门票', () => withReader(async page => {
  await open(page, '#day-7'); const value = await d7(page); checkD7(value, 'rest');
  assert.equal(await page.locator('#d7-plan-summary').getAttribute('role'), 'status');
  assert.ok(value.agenda.some(a => /休息|休整/.test(a.title)), '实际时间线应包含休息安排'); return value;
}));
await run('19', 'D7三走法改变实际时间线并同步对应预算', () => withReader(async page => {
  await open(page, '#day-7'); const rest = await d7(page); const baseline = await budget(page);
  await setD7(page, 'museum'); const museum = await d7(page); checkD7(museum, 'museum'); const museumBudget = await budget(page);
  assert.notDeepEqual(museum.agenda, rest.agenda, '博物院走法应改变实际步骤，而非只改提示'); assert.ok(museum.agenda.some(a => /博物|藏博/.test(a.title)));
  const museumBreakfast = museum.agenda.find(item => item.id === 'd7-breakfast');
  assert.match(museumBreakfast.time, /07:00.*08:00/); assert.match(museumBreakfast.detail, /08:00/);
  await setD7(page, 'riyue'); const riyue = await d7(page); checkD7(riyue, 'riyue'); const riyueBudget = await budget(page);
  assert.notDeepEqual(riyue.agenda, museum.agenda); assert.ok(riyue.agenda.some(a => /日月山/.test(a.title)));
  const riyueBreakfast = riyue.agenda.find(item => item.id === 'd7-breakfast');
  assert.match(riyueBreakfast.time, /07:30.*08:30/); assert.match(riyueBreakfast.detail, /08:30/); assert.doesNotMatch(riyueBreakfast.detail, /直回西宁|直返西宁/, '山景版早餐不能沿用直接返城休息的旧文案');
  assert.ok(museumBudget.total > riyueBudget.total && riyueBudget.total > baseline.total, '60元博物院、50元日月山应各自增加预算');
  await setD7(page, 'rest'); checkD7(await d7(page), 'rest'); assert.equal((await budget(page)).total, baseline.total);
  return { rest: rest.agenda, museum: museum.agenda, riyue: riyue.agenda, totals: [baseline.total, museumBudget.total, riyueBudget.total] };
}));
await run('20', '预算勾选反向同步D7，互斥、取消和重载均一致', () => withReader(async page => {
  await open(page, '#budget'); await page.locator('#option-museum').check(); checkD7(await d7(page), 'museum');
  await page.locator('#option-riyue').check(); checkD7(await d7(page), 'riyue'); await reload(page); checkD7(await d7(page), 'riyue');
  await page.locator('#option-riyue').uncheck(); checkD7(await d7(page), 'rest'); await reload(page); const value = await d7(page); checkD7(value, 'rest'); return value;
}));
await run('21', '航司提前到场120/150使送机提前30分钟且不改落地接送', () => withReader(async page => {
  await open(page, '#return'); await page.locator('#return-flight').fill('13:00'); await page.locator('#return-landing').fill('15:00');
  await page.locator('#return-checkin').selectOption('120');
  const snapshot = () => page.evaluate(() => Object.fromEntries(['leave', 'airport', 'pickup', 'home'].map(id => [id, document.getElementById('return-' + id).textContent.trim()])));
  const normal = await snapshot(); assert.match(normal.leave, /09:30/); assert.match(normal.airport, /11:00/);
  await page.locator('#return-checkin').selectOption('150'); const early = await snapshot(); assert.match(early.leave, /09:00/); assert.match(early.airport, /10:30/); assert.equal(early.pickup, normal.pickup); assert.equal(early.home, normal.home);
  await page.locator('#reset-return').click(); assert.equal(await page.locator('#return-checkin').inputValue(), '120'); return { normal, early, reset: await snapshot() };
}));
await run('22', '送机计算缺值、跨日前夜和过晚回家仍明确告知', () => withReader(async page => {
  await open(page, '#return'); await page.locator('#return-flight').fill(''); assert.match(await page.locator('#return-risk').textContent(), /完整|填写|未填/); assert.equal((await page.locator('#return-leave').textContent()).trim(), '—');
  await page.locator('#return-flight').fill('01:00'); await page.locator('#return-landing').fill('03:00'); await page.locator('#return-checkin').selectOption('150');
  const overnight = { leave: await page.locator('#return-leave').textContent(), warning: await page.locator('#return-risk').textContent() }; assert.match(overnight.warning, /前一晚|前一天/);
  await page.locator('#return-flight').fill('20:00'); await page.locator('#return-landing').fill('23:30'); const late = await page.locator('#return-risk').textContent(); assert.match(late, /22:30|加住|早班|延长/); return { overnight, late };
}));
await run('23', '独立看图有独立历史，Back/Forward和Esc均恢复开场入口', () => withReader(async page => {
  await open(page, '#top');
  const trigger = page.locator('.image-credit[data-photo="hero"]');
  await trigger.scrollIntoViewIfNeeded(); await trigger.focus();
  const origin = await page.evaluate(() => ({ hash: location.hash, y: scrollY }));
  await trigger.click(); await page.locator('#detail-dialog').waitFor({ state: 'visible' });
  const picture = await gallery(page); assert.notEqual(picture.hash, origin.hash, '打开独立看图应有自己的历史项');
  await page.goBack(); await page.locator('#detail-dialog').waitFor({ state: 'hidden' }); await settle(page);
  assert.equal(new URL(page.url()).hash, origin.hash); assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
  await page.goForward(); await page.locator('#detail-dialog').waitFor({ state: 'visible' }); const forward = await gallery(page); assert.equal(forward.alt, picture.alt);
  await page.keyboard.press('Escape'); await page.locator('#detail-dialog').waitFor({ state: 'hidden' }); await settle(page);
  assert.equal(new URL(page.url()).hash, origin.hash); assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
  await page.waitForFunction(y => Math.abs(scrollY - y) < 14, origin.y);
  return { origin, picture, forward, restoredFocus: await active(page) };
}));

await browser.close();
await mkdir(output, { recursive: true });
const uniqueErrors = [...new Set(errors)];
const finalSourceHash = createHash('sha256').update(await readFile(file)).digest('hex');
if (only) {
  const previous = JSON.parse(await readFile(output + '/interaction-report.json', 'utf8'));
  assert.equal(previous.html_sha256, htmlHash, '局部重跑只能合并同一HTML快照；构建已变时应重跑全22项');
  const merged = [...previous.checks.filter(check => !only.has(check.id)), ...checks].sort((a, b) => a.id.localeCompare(b.id));
  checks.splice(0, checks.length, ...merged);
  uniqueErrors.push(...(previous.page_errors || []).filter(error => !uniqueErrors.includes(error)));
}
const report = { generated_at: new Date().toISOString(), html: file, html_sha256: htmlHash, snapshot: 'immutable in-memory HTML served at its original file URL', source_sha256_at_completion: finalSourceHash, source_unchanged_during_run: finalSourceHash === htmlHash, browser: 'Microsoft Edge / Playwright headless', scope: '2026-12-01 interaction refinement; excludes the existing content/visual suites', ...(only ? { rerun_ids: [...only] } : {}), passed: checks.filter(c => c.status === 'passed').length, failed: checks.filter(c => c.status === 'failed').length, page_errors: uniqueErrors, checks };
await writeFile(output + '/interaction-report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({ passed: report.passed, failed: report.failed, page_errors: uniqueErrors, report: output + '/interaction-report.json' }));
if (report.failed || uniqueErrors.length) process.exitCode = 1;
