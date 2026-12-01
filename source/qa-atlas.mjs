import { chromium } from './qa-runtime/node_modules/playwright-core/index.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

// Run only after the atlas build is declared ready:
// node source/qa-atlas.mjs [absolute offline HTML] [--expect-sha=...] [--only=01,02]
// The optional partial rerun merges only reports for the same immutable HTML.
const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const file = resolve(args.find(arg => !arg.startsWith('--')) || root + '/山湖之间-自贡往返青甘八日.html');
const expected = args.find(arg => arg.startsWith('--expect-sha='))?.slice(13);
const selectedIDs = args.find(arg => arg.startsWith('--only='))?.slice(7).split(',');
const only = selectedIDs ? new Set(selectedIDs) : null;
const url = pathToFileURL(file).href;
const bytes = await readFile(file);
const hash = createHash('sha256').update(bytes).digest('hex');
if (expected) assert.equal(hash, expected, '地图测试输入必须匹配候选SHA');
const out = root + '/验收/地图改版';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const checks = [], errors = [];
const stops = ['lanzhou', 'xiahe', 'ganjia', 'tongren', 'xining', 'erlangjian', 'heimahe', 'chaka'];
const stopNames = { lanzhou: /兰州/, xiahe: /夏河|拉卜楞/, ganjia: /甘加/, tongren: /同仁|隆务|热贡/, xining: /西宁/, erlangjian: /二郎剑|青海湖/, heimahe: /黑马河/, chaka: /茶卡/ };

async function context(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', offline: true, ...options });
  await ctx.route(url, route => route.fulfill({ contentType: 'text/html;charset=utf-8', body: bytes }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(7000); page.setDefaultNavigationTimeout(30000);
  page.on('pageerror', error => errors.push(error.message));
  return { ctx, page };
}
async function use(task, options = {}) { const r = await context(options); try { return await task(r.page); } finally { await r.ctx.close(); } }
async function settle(page) { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); }
async function open(page, hash = '#overview', js = true) {
  await page.goto(url + hash, { waitUntil: 'load' });
  if (js) { await page.waitForFunction(() => document.documentElement.classList.contains('js-enabled')); await page.evaluate(() => document.fonts.ready); await settle(page); }
}
function map(page) { return page.locator('.atlas-wide:visible, .atlas-mobile:visible').first(); }
async function chooseStop(page, id) { await map(page).locator(`[data-map-stop="${id}"]`).click(); await settle(page); }
async function chooseDay(page, day) {
  if (await page.locator('#map-day').isVisible()) await page.locator('#map-day').selectOption(String(day));
  else await page.locator(`button[data-map-day="${day}"]`).click();
  await settle(page);
}
async function atlas(page) { return page.evaluate(() => JSON.parse(document.getElementById('reading-data').textContent).route_atlas); }
async function preview(page) {
  return page.locator('#route-preview').evaluate(el => {
    const picture = el.querySelector('.picture[data-image],img[data-image]');
    const src = picture?.currentSrc || picture?.src || '';
    return { title: el.querySelector('#map-preview-title')?.textContent.trim(), summary: el.querySelector('#map-preview-summary')?.textContent.trim(), dayText: el.querySelector('#map-preview-day')?.textContent.trim(), place: el.querySelector('#map-preview-place')?.dataset.place, day: +(el.querySelector('#map-preview-itinerary')?.dataset.day || 0), selectedDay: +el.dataset.day, stop: el.dataset.stop, image: picture?.dataset.image, src: src.startsWith('data:') ? `embedded:${src.length}:${src.slice(-40)}` : src, scene: document.body.dataset.scene };
  });
}
async function state(page) {
  return page.evaluate(() => ({ hash: location.hash, y: scrollY, historyLength: history.length, focus: document.activeElement.id, day: document.querySelector('.daytab[aria-current="step"]')?.dataset.day, filters: Object.fromEntries(['place-search', 'place-day', 'place-type'].map(id => [id, document.getElementById(id).value])) }));
}
async function pressed(page) { return map(page).locator('[data-map-stop][aria-pressed="true"]').evaluateAll(nodes => nodes.map(n => n.dataset.mapStop)); }
async function activeLegs(page) {
  return map(page).locator('[data-map-leg].is-active').evaluateAll(nodes => nodes.map(n => n.dataset.mapLeg));
}
async function waitScene(page, id) { await page.waitForFunction(id => document.body.dataset.scene === id && document.body.dataset.sceneReady === 'true', id); }
async function run(id, title, task) {
  if (only && !only.has(id)) return;
  const start = Date.now();
  try { const evidence = await task(); checks.push({ id, title, status: 'passed', evidence, duration_ms: Date.now() - start }); console.log('PASS', id, title); }
  catch (error) { checks.push({ id, title, status: 'failed', reason: error.message, stack: error.stack?.split('\n').slice(0, 5).join('\n'), duration_ms: Date.now() - start }); console.log('FAIL', id, title, error.message); }
}

await run('01', '桌面与手机各显示一幅地图，均有8个独立真实站点', async () => {
  const evidence = [];
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) evidence.push(await use(async page => {
    await open(page); assert.equal(await page.locator('.atlas-wide').count(), 1); assert.equal(await page.locator('.atlas-mobile').count(), 1);
    assert.equal(await page.locator('.atlas-wide:visible,.atlas-mobile:visible').count(), 1);
    for (const selector of ['.atlas-wide', '.atlas-mobile']) {
      const ids = await page.locator(selector + ' [data-map-stop]').evaluateAll(nodes => nodes.map(n => n.dataset.mapStop));
      assert.deepEqual([...ids].sort(), [...stops].sort()); assert.equal(new Set(ids).size, 8);
    }
    const positions = await map(page).locator('[data-map-stop]').evaluateAll(nodes => nodes.map(n => { const dot = n.querySelector('circle.map-hit'); const b = (dot || n).getBoundingClientRect(); return { id: n.dataset.mapStop, x: b.x + b.width / 2, y: b.y + b.height / 2 }; }));
    for (let i = 0; i < positions.length; i++) for (let j = i + 1; j < positions.length; j++) assert.ok(Math.hypot(positions[i].x - positions[j].x, positions[i].y - positions[j].y) > 8, '不同站点不能叠成一个点');
    return { viewport, positions };
  }, { viewport }));
  return evidence;
});
await run('02', '8站选择只更新原位预览，不改页面位置、历史或阅读日', () => use(async page => {
  await open(page); await map(page).scrollIntoViewIfNeeded(); const before = await state(page); const evidence = [];
  for (const id of stops) {
    await chooseStop(page, id); const value = await preview(page), after = await state(page);
    assert.deepEqual(await pressed(page), [id]); assert.match(value.title, stopNames[id]); assert.ok(value.place && value.day >= 1 && value.day <= 8 && value.image, '预览须有明确地点、天次和图片');
    assert.equal(after.hash, before.hash); assert.equal(after.historyLength, before.historyLength); assert.equal(after.day, before.day); assert.ok(Math.abs(after.y - before.y) < 4, '选择站点不能跳页或滚动预览');
    evidence.push({ id, ...value });
  }
  return evidence;
}));
await run('03', 'D1–D8预览与当天行程链接一致，行驶路径随日变化', () => use(async page => {
  await open(page); const evidence = [], model = await atlas(page);
  assert.equal(await page.locator('button[data-map-day]').count(), 8);
  for (let day = 1; day <= 8; day++) {
    await chooseDay(page, day); const value = await preview(page), legs = await activeLegs(page);
    const expected = model.days.find(plan => plan.day === day);
    assert.equal(value.day, day); assert.ok(value.dayText.includes(String(day)), '预览天次标签应与选择一致');
    assert.equal(value.selectedDay, day); assert.equal(value.title, expected.title); assert.equal(value.summary, expected.summary); assert.equal(value.place, expected.pid); assert.equal(value.image, expected.image); assert.equal(value.stop, expected.stop); assert.deepEqual([...legs].sort(), [...expected.legs].sort(), '高亮必须与当天实际路线段一致');
    assert.equal(await page.locator(`button[data-map-day="${day}"]`).getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('button[data-map-day][aria-pressed="true"]').count(), 1, '日预览只能有一个当前天次');
    assert.equal((await pressed(page)).length, 1); if (day >= 2 && day <= 7) assert.ok(legs.length > 0, '有公路行程的天次应突出实际路径');
    evidence.push({ day, preview: value, legs });
  }
  assert.ok(new Set(evidence.filter(e => e.day >= 2 && e.day <= 7).map(e => e.legs.join(','))).size >= 3, '各天不能全部点亮同一条装饰线');
  return evidence;
}));
await run('04', '手机旅行天次选择框可选8天，并同步站点和日预览', () => use(async page => {
  await open(page); assert.equal(await page.locator('#map-day').isVisible(), true); const evidence = [];
  assert.ok(await page.locator('#map-day').evaluate(el => (el.getAttribute('aria-label') || [...el.labels || []].map(label => label.textContent).join('')).trim()), '手机天次选择须有可读标签');
  const original = await state(page);
  const days = await page.locator('#map-day option').evaluateAll(nodes => nodes.map(n => +n.value).filter(n => n >= 1 && n <= 8)); assert.deepEqual(days, [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const day of [3, 6, 8, 2]) { await chooseDay(page, day); const value = await preview(page), current = await state(page); assert.equal(value.day, day); assert.equal((await pressed(page)).length, 1); assert.equal(current.day, original.day); assert.deepEqual(current.filters, original.filters); assert.equal(current.hash, original.hash); evidence.push(value); }
  const selected = await pressed(page); await page.setViewportSize({ width: 1440, height: 1000 }); await settle(page); assert.deepEqual(await pressed(page), selected); assert.equal((await preview(page)).day, 2);
  await chooseStop(page, 'heimahe'); const desktop = await preview(page); await page.setViewportSize({ width: 390, height: 844 }); await settle(page); assert.deepEqual(await pressed(page), ['heimahe']); assert.equal((await preview(page)).day, desktop.day); assert.equal(await page.locator('#map-day').inputValue(), String(desktop.day));
  return { mobileDays: evidence, resizedPreview: desktop };
}, { viewport: { width: 390, height: 844 } }));
await run('05', '320和390手机无横向溢出，8站标注不互相重叠', async () => {
  const evidence = [];
  for (const width of [320, 390]) evidence.push(await use(async page => {
    await open(page); const result = await map(page).evaluate(el => {
      const r = el.getBoundingClientRect();
      const labels = [...el.querySelectorAll('[data-map-stop]')].map(n => { const texts = [...n.querySelectorAll('text')].map(t => t.getBoundingClientRect()).filter(b => b.width && b.height); return { id: n.dataset.mapStop, boxes: texts.map(b => ({ x: b.x, y: b.y, right: b.right, bottom: b.bottom })) }; });
      const collisions = [];
      for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) if (labels[i].boxes.some(a => labels[j].boxes.some(b => Math.min(a.right, b.right) - Math.max(a.x, b.x) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > 1))) collisions.push([labels[i].id, labels[j].id]);
      return { width: innerWidth, documentWidth: document.documentElement.scrollWidth, map: { x: r.x, right: r.right }, labels, collisions };
    });
    assert.ok(result.documentWidth <= width + 1); assert.ok(result.map.x >= -1 && result.map.right <= width + 1); assert.deepEqual(result.collisions, []);
    assert.ok(result.labels.every(label => label.boxes.length > 0), '8个站点均应有真实文字标注'); return result;
  }, { viewport: { width, height: 844 } }));
  return evidence;
});
await run('06', '手机节点和预览操作具有至少44px触点', async () => {
  const evidence = [];
  for (const width of [320, 390]) evidence.push(await use(async page => {
    await open(page); await map(page).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' })); await settle(page);
    const targets = await map(page).locator('[data-map-stop]').evaluateAll(nodes => nodes.map(n => {
      const dot = n.querySelector('circle.map-hit')?.getBoundingClientRect(), b = dot || n.getBoundingClientRect();
      const hitTests = dot ? [[21, 0], [-21, 0], [0, 21], [0, -21]].map(([dx, dy]) => document.elementFromPoint(dot.x + dot.width / 2 + dx, dot.y + dot.height / 2 + dy)?.closest('[data-map-stop]') === n) : [];
      return { id: n.dataset.mapStop, width: b.width, height: b.height, hitTests };
    }));
    targets.push(...await page.locator('#map-day,#route-preview [data-place],#route-preview [data-day]').evaluateAll(nodes => nodes.map(n => { const b = n.getBoundingClientRect(); return { id: n.id || n.textContent.trim(), width: b.width, height: b.height }; })));
    for (const target of targets) { assert.ok(target.width >= 43.5 && target.height >= 43.5, `${width}px下${target.id}触点只有${target.width}×${target.height}`); if (target.hitTests?.length) assert.ok(target.hitTests.every(Boolean), `${target.id}可点范围不能只是小圆点和细文字`); }
    return { width, targets };
  }, { viewport: { width, height: 844 } }));
  return evidence;
});
await run('07', '地图地点详情关闭后保留选择、预览和原入口', () => use(async page => {
  await open(page); await chooseStop(page, 'chaka'); await waitScene(page, (await preview(page)).image); const before = await preview(page); const trigger = page.locator('#route-preview [data-place]'); await trigger.focus(); const origin = await state(page); await trigger.click(); await page.locator('#detail-dialog').waitFor({ state: 'visible' });
  assert.match(new URL(page.url()).hash, new RegExp('^#place-' + before.place + '(?:$|\\?)'));
  await page.keyboard.press('Escape'); await page.locator('#detail-dialog').waitFor({ state: 'hidden' }); await settle(page);
  assert.deepEqual(await pressed(page), ['chaka']); assert.deepEqual(await preview(page), before); assert.equal(await trigger.evaluate(el => el === document.activeElement), true); assert.ok(Math.abs((await state(page)).y - origin.y) < 14); return before;
}));
await run('08', '预览看当天行程定位真实天次，地图不跟随主日签', () => use(async page => {
  await open(page); await chooseDay(page, 6); const before = await preview(page); await page.locator('#route-preview [data-day]').click(); await page.waitForFunction(() => document.getElementById('tab-6').getAttribute('aria-current') === 'step');
  assert.match(new URL(page.url()).hash, /#day-6$/); const position = await page.locator('#day-title-6').evaluate(el => ({ top: el.getBoundingClientRect().top, rail: document.querySelector('.daytabs').getBoundingClientRect().bottom })); assert.ok(position.top >= position.rail - 2);
  await page.locator('#tab-2').click(); await settle(page); assert.deepEqual(await preview(page), { ...before, scene: (await preview(page)).scene });
  return { preview: before, position };
}));
await run('09', '地图、日签和查址三套选择保持独立', () => use(async page => {
  await open(page, '#places'); await page.locator('#clear-places').click(); await page.locator('#place-search').fill('茶卡'); await page.locator('#place-day').selectOption('6'); await page.locator('#place-type').selectOption('sight');
  await page.locator('#tab-2').click(); await settle(page); const before = await state(page);
  await page.locator('#overview').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' })); await chooseDay(page, 3); await chooseStop(page, 'tongren');
  const after = await state(page); assert.equal(after.day, before.day); assert.deepEqual(after.filters, before.filters); assert.equal((await pressed(page))[0], 'tongren'); return { before, after, preview: await preview(page) };
}));
await run('10', '地图选中图作为当前背景，详情关闭恢复地图场景', () => use(async page => {
  await open(page); await chooseStop(page, 'chaka'); const selected = await preview(page); await waitScene(page, selected.image);
  await page.evaluate(() => scrollBy({ top: 16, behavior: 'instant' })); await settle(page); await page.waitForTimeout(150);
  assert.equal(await page.locator('body').getAttribute('data-scene'), selected.image, '在路线章节轻微滚动不能用固定章节图覆盖地图选中图');
  await page.locator('#route-preview [data-place]').click(); await page.locator('#detail-dialog').waitFor({ state: 'visible' });
  if (await page.locator('[data-gallery-index="1"]').count()) await page.locator('[data-gallery-index="1"]').click();
  await page.keyboard.press('Escape'); await page.locator('#detail-dialog').waitFor({ state: 'hidden' }); await waitScene(page, selected.image); return { restoredImage: selected.image, preview: await preview(page) };
}));
await run('11', '节点支持键盘Enter与Space原位选择且保留焦点', () => use(async page => {
  await open(page); await map(page).scrollIntoViewIfNeeded();
  assert.equal(await map(page).locator('a[data-map-stop][role="button"]').count(), 8, '原位选择节点须以button语义向读屏器说明');
  const xiahe = map(page).locator('[data-map-stop="xiahe"]'); await xiahe.focus(); await page.keyboard.press('Enter'); await settle(page); assert.deepEqual(await pressed(page), ['xiahe']); assert.equal(await xiahe.evaluate(el => el === document.activeElement), true);
  const chaka = map(page).locator('[data-map-stop="chaka"]'); await chaka.focus(); const before = await state(page); await page.keyboard.press('Space'); await settle(page); const after = await state(page); assert.deepEqual(await pressed(page), ['chaka']); assert.equal(after.hash, before.hash); assert.ok(Math.abs(after.y - before.y) < 4); assert.equal(await chaka.evaluate(el => el === document.activeElement), true);
  return { focus: after.focus, preview: await preview(page) };
}));
await run('12', '减少动态时地图选择没有平滑滚动或运行中的入场动画', () => use(async page => {
  await open(page); await map(page).scrollIntoViewIfNeeded(); await page.evaluate(() => { window.__atlasScrollCalls = []; const original = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function (options) { window.__atlasScrollCalls.push(options?.behavior || 'auto'); return original.call(this, options); }; });
  await chooseStop(page, 'heimahe'); await chooseDay(page, 6);
  const value = await page.evaluate(() => ({ reduce: matchMedia('(prefers-reduced-motion:reduce)').matches, calls: window.__atlasScrollCalls, animations: document.getAnimations().filter(a => a.playState === 'running' && (document.getElementById('overview').contains(a.effect?.target) || a.effect?.target?.closest?.('.immersion'))).length }));
  assert.equal(value.reduce, true); assert.ok(value.calls.every(behavior => behavior !== 'smooth')); assert.equal(value.animations, 0); return value;
}));
await run('13', '本地离线图像可用，无JS仍可读取8站与完整行程', async () => {
  const onlineRequests = [];
  const fileEvidence = await use(async page => {
    page.on('request', request => { if (/^https?:/.test(request.url())) onlineRequests.push(request.url()); }); await open(page);
    const images = [];
    for (const id of stops) { await chooseStop(page, id); const result = await page.locator('#route-preview .picture[data-image],#route-preview img[data-image]').evaluate(async el => { if (el.tagName === 'IMG') { try { await el.decode(); } catch {} return { id: el.dataset.image, ready: el.naturalWidth > 0 }; } return { id: el.dataset.image, ready: getComputedStyle(el).backgroundImage.includes('data:image') }; }); assert.equal(result.ready, true, id + '预览图必须离线可读'); images.push(result); }
    assert.deepEqual(onlineRequests, []); return images;
  });
  const noScript = await use(async page => { await open(page, '#overview', false); const labels = await map(page).locator('[data-map-stop]').allTextContents(); assert.equal(labels.length, 8); assert.equal(await page.locator('.day-panel:visible').count(), 8); assert.ok(labels.every(label => label.trim().length > 0)); const links = await map(page).locator('[data-map-stop]').evaluateAll(nodes => nodes.map(n => n.getAttribute('href'))); assert.ok(links.every(href => /^#day-[1-8]$/.test(href)), '无JS节点仍应能进入实际日程'); return { labels, links }; }, { javaScriptEnabled: false });
  return { images: fileEvidence, noScriptLabels: noScript, externalRequests: onlineRequests };
});
await run('14', 'GitHub Pages子路径资源和地图预览可独立加载', async () => {
  const dist = root + '/dist', prefix = '/atlas-pages-subpath/';
  const index = await readFile(dist + '/index.html');
  const badResponses = [], served = new Map(), requested = [];
  const mime = { '.html': 'text/html;charset=utf-8', '.css': 'text/css;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.json': 'application/json;charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://local').pathname);
      if (!pathname.startsWith(prefix)) { response.writeHead(404); response.end('outside configured Pages prefix'); return; }
      const rel = pathname.slice(prefix.length) || 'index.html', full = resolve(dist, rel);
      if (full !== dist && !full.startsWith(dist + sep)) { response.writeHead(403); response.end(); return; }
      const content = rel === 'index.html' ? index : await readFile(full); served.set(rel, createHash('sha256').update(content).digest('hex'));
      response.writeHead(200, { 'content-type': mime[extname(full)] || 'application/octet-stream' }); response.end(content);
    } catch { response.writeHead(404); response.end('missing asset'); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}${prefix}`;
  const r = await context({ offline: false, viewport: { width: 390, height: 844 } });
  try {
    r.page.on('response', response => { if (response.status() >= 400) badResponses.push({ url: response.url(), status: response.status() }); });
    r.page.on('requestfailed', request => badResponses.push({ url: request.url(), failure: request.failure()?.errorText }));
    r.page.on('request', request => { if (/^https?:/.test(request.url())) requested.push(request.url()); });
    await r.page.goto(base + '#overview'); await r.page.waitForFunction(() => document.documentElement.classList.contains('js-enabled')); await r.page.evaluate(() => document.fonts.ready); await settle(r.page);
    for (const id of ['xiahe', 'tongren', 'chaka']) { await chooseStop(r.page, id); const image = r.page.locator('#route-preview img'); await image.evaluate(async el => el.decode()); assert.ok(await image.evaluate(el => el.naturalWidth > 0)); }
    await chooseDay(r.page, 6); assert.equal((await preview(r.page)).day, 6); await r.page.locator('#route-preview [data-place]').click(); await r.page.locator('#detail-dialog').waitFor({ state: 'visible' }); await r.page.keyboard.press('Escape'); await r.page.locator('#detail-dialog').waitFor({ state: 'hidden' }); assert.equal(new URL(r.page.url()).pathname, prefix);
    assert.deepEqual(badResponses, []); assert.ok(requested.every(request => request.startsWith(base)), '所有构建资源须留在Pages仓库子路径'); assert.ok(served.size > 1, '必须实际验证外部图片/字体资源');
    return { prefix, index_sha256: createHash('sha256').update(index).digest('hex'), resource_count: served.size, resources: [...served].map(([path, sha256]) => ({ path, sha256 })), badResponses };
  } finally { await r.ctx.close(); await new Promise(resolve => server.close(resolve)); }
});

await browser.close(); await mkdir(out, { recursive: true });
const uniqueErrors = [...new Set(errors)];
if (only) { const previous = JSON.parse(await readFile(out + '/atlas-report.json', 'utf8')); assert.equal(previous.html_sha256, hash, '局部重跑仅允许同一HTML快照'); const merged = [...previous.checks.filter(check => !only.has(check.id)), ...checks].sort((a, b) => a.id.localeCompare(b.id)); checks.splice(0, checks.length, ...merged); uniqueErrors.push(...(previous.page_errors || []).filter(error => !uniqueErrors.includes(error))); }
const finalHash = createHash('sha256').update(await readFile(file)).digest('hex');
const report = { generated_at: new Date().toISOString(), html: file, html_sha256: hash, snapshot: 'immutable in-memory HTML at original file URL', source_sha256_at_completion: finalHash, source_unchanged_during_run: finalHash === hash, browser: 'Microsoft Edge / Playwright headless', ...(only ? { rerun_ids: [...only] } : {}), passed: checks.filter(check => check.status === 'passed').length, failed: checks.filter(check => check.status === 'failed').length, page_errors: uniqueErrors, checks };
await writeFile(out + '/atlas-report.json', JSON.stringify(report, null, 2)); console.log(JSON.stringify({ passed: report.passed, failed: report.failed, page_errors: uniqueErrors, report: out + '/atlas-report.json' })); if (report.failed || uniqueErrors.length) process.exitCode = 1;
