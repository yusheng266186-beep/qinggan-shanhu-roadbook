import { chromium } from './qa-runtime/node_modules/playwright-core/index.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

// Run only after the final geographic atlas is built:
// node source/qa-geographic-atlas.mjs [absolute offline HTML] --expect-sha=...
// Uses the existing Edge/Playwright installation; does not edit product files.
const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const file = resolve(args.find(value => !value.startsWith('--')) || root + '/山湖之间-自贡往返青甘八日.html');
const expected = args.find(value => value.startsWith('--expect-sha='))?.slice(13);
const onlyValue = args.find(value => value.startsWith('--only='))?.slice(7);
const only = onlyValue ? new Set(onlyValue.split(',')) : null;
const html = await readFile(file), hash = createHash('sha256').update(html).digest('hex');
if (expected) assert.equal(hash, expected, '输入必须匹配最终候选SHA');
const url = pathToFileURL(file).href, out = root + '/验收/真实地理地图';
const geoBytes = await readFile(root + '/source/map-data/geographic-routes.json');
const geo = JSON.parse(geoBytes);
const lake = JSON.parse(await readFile(root + '/source/map-data/qinghai-lake-natural-earth.geojson')).features[0].geometry.coordinates[0];
const bounds = { west: 98.4, south: 34.55, east: 104.35, north: 37.85 };
const ids = ['lanzhou', 'xiahe', 'ganjia', 'tongren', 'xining', 'erlangjian', 'heimahe', 'chaka'];
const routeIDs = ['lanzhou-xiahe', 'xiahe-ganjia', 'ganjia-tongren', 'tongren-xining', 'xining-erlangjian', 'erlangjian-heimahe', 'heimahe-chaka', 'chaka-heimahe', 'heimahe-xining'];
const mercator = latitude => Math.log(Math.tan(Math.PI / 4 + latitude * Math.PI / 360)) * 180 / Math.PI;
function project(point, mode) {
  const width = mode === 'wide' ? 1200 : 720, top = mode === 'wide' ? 34 : 32;
  const scale = width / (bounds.east - bounds.west);
  return [(point[0] - bounds.west) * scale, top + (mercator(bounds.north) - mercator(point[1])) * scale];
}
function pointsFromPath(d) {
  assert.ok(!/[CQSAHV]/i.test(d), '路线/湖岸不能使用手绘贝塞尔或重新缩放的代理形状');
  const numbers = d.match(/[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi)?.map(Number) || [];
  assert.equal(numbers.length % 2, 0);
  return Array.from({ length: numbers.length / 2 }, (_, index) => numbers.slice(index * 2, index * 2 + 2));
}
function separation(point, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length)) : 0;
  return Math.hypot(point[0] - a[0] - t * dx, point[1] - a[1] - t * dy);
}
function shapeError(source, path) {
  let maximum = 0;
  for (const point of source) {
    let nearest = Infinity;
    for (let index = 1; index < path.length; index++) nearest = Math.min(nearest, separation(point, path[index - 1], path[index]));
    maximum = Math.max(maximum, nearest);
  }
  return maximum;
}
function extents(points) { return [Math.min(...points.map(p => p[0])), Math.min(...points.map(p => p[1])), Math.max(...points.map(p => p[0])), Math.max(...points.map(p => p[1]))]; }
const checks = [], errors = [];
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
async function reader(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', offline: true, ...options });
  await ctx.route(url, route => route.fulfill({ body: html, contentType: 'text/html;charset=utf-8' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.setDefaultNavigationTimeout(30000);
  page.on('pageerror', error => errors.push(error.message)); return { ctx, page };
}
async function use(task, options = {}) { const r = await reader(options); try { return await task(r.page); } finally { await r.ctx.close(); } }
async function settle(page) { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); }
async function open(page) { await page.goto(url + '#route-atlas'); await page.waitForFunction(() => document.documentElement.classList.contains('js-enabled')); await page.evaluate(() => document.fonts.ready); await settle(page); }
function svg(page) { return page.locator('.atlas-wide:visible,.atlas-mobile:visible').first(); }
async function choose(page, id) { await svg(page).locator(`[data-map-stop="${id}"] rect.map-hit`).click(); await settle(page); }
async function waitScene(page, id) { await page.waitForFunction(id => document.body.dataset.scene === id && document.body.dataset.sceneReady === 'true', id); }
async function run(id, title, task) {
  if (only && !only.has(id)) return;
  const start = Date.now();
  try { const evidence = await task(); checks.push({ id, title, status: 'passed', evidence, duration_ms: Date.now() - start }); console.log('PASS', id, title); }
  catch (error) { checks.push({ id, title, status: 'failed', reason: error.message, stack: error.stack?.split('\n').slice(0, 5).join('\n'), duration_ms: Date.now() - start }); console.log('FAIL', id, title, error.message); }
}

await run('01', '两种SVG的8个圆心与WGS84源坐标及同一Mercator投影一致', () => use(async page => {
  await open(page); assert.deepEqual(Object.keys(geo.stops).sort(), [...ids].sort()); const evidence = [];
  for (const mode of ['wide', 'mobile']) {
    const nodes = await page.locator(`.atlas-${mode} [data-map-stop]`).evaluateAll(nodes => nodes.map(node => ({ id: node.dataset.mapStop, lon: +node.dataset.lon, lat: +node.dataset.lat, x: +node.querySelector('.map-pin').getAttribute('cx'), y: +node.querySelector('.map-pin').getAttribute('cy') })));
    assert.deepEqual(nodes.map(node => node.id).sort(), [...ids].sort());
    for (const node of nodes) { const coordinates = geo.stops[node.id].coordinates, expected = project(coordinates, mode); assert.deepEqual([node.lon, node.lat], coordinates); assert.ok(Math.hypot(node.x - expected[0], node.y - expected[1]) < .02, `${mode}/${node.id}圆心必须留在真实投影位置`); }
    evidence.push({ mode, nodes });
  }
  return { coordinate_system: geo.coordinate_system, bounds, source_sha256: createHash('sha256').update(geoBytes).digest('hex'), diagrams: evidence };
}));
await run('02', '青海湖沿用真实湖岸投影，未二次任意缩放或移位', () => use(async page => {
  await open(page); const evidence = [];
  for (const mode of ['wide', 'mobile']) {
    const path = page.locator(`.atlas-${mode} [data-geographic-feature="qinghai-lake"]`);
    assert.equal(await path.count(), 1); const actual = pointsFromPath(await path.getAttribute('d')), expected = lake.map(point => project(point, mode));
    const info = await path.evaluate(el => ({ ownTransform: el.getAttribute('transform'), ancestorTransforms: [...function* () { let node = el.parentElement; while (node && node.tagName.toLowerCase() !== 'svg') { if (node.hasAttribute('transform')) yield node.getAttribute('transform'); node = node.parentElement; } }()], artTransform: el.closest('svg').querySelector('.atlas-map-art').getAttribute('transform') }));
    assert.ok(!info.ownTransform && info.ancestorTransforms.length === 0, '湖岸不应再套独立移动或伸缩');
    const maximum = shapeError(expected, actual); assert.ok(maximum <= .45, `${mode}湖岸简化误差不能改变真实比例`);
    const a = extents(actual), b = extents(expected); a.forEach((value, index) => assert.ok(Math.abs(value - b[index]) <= .45));
    const transform = info.artTransform.match(/translate\(0\s+(\d+)\)\s*scale\(([^)]+)\)/); assert.ok(transform); assert.equal(+transform[1], mode === 'wide' ? 34 : 32); assert.equal(+transform[2], mode === 'wide' ? 1 : .6);
    evidence.push({ mode, source_vertices: lake.length, path_vertices: actual.length, max_deviation_svg_units: maximum, bounds: a, artTransform: info.artTransform });
  }
  return evidence;
}));
await run('03', '9段公路来自OSRM实线几何，牙同走廊含G0611/G0612', () => use(async page => {
  await open(page); assert.deepEqual(geo.features.map(feature => feature.properties.id).sort(), [...routeIDs].sort()); const evidence = [];
  const northbound = geo.features.find(feature => feature.properties.id === 'tongren-xining'); const refs = northbound.properties.road_refs_and_names.join(' '); assert.match(refs, /G0611/); assert.match(refs, /G0612/); assert.equal(northbound.properties.corridor_check.guide_direct_used, false);
  for (const mode of ['wide', 'mobile']) {
    const paths = await page.locator(`.atlas-${mode} [data-map-leg]`).evaluateAll(nodes => nodes.map(node => ({ id: node.dataset.mapLeg, d: node.getAttribute('d'), transform: node.getAttribute('transform') })));
    assert.deepEqual(paths.map(path => path.id).sort(), [...routeIDs].sort());
    for (const path of paths) {
      assert.ok(!path.transform); const feature = geo.features.find(feature => feature.properties.id === path.id), original = feature.geometry.coordinates.map(point => project(point, mode)), actual = pointsFromPath(path.d);
      assert.ok(actual.length >= 5, '路网应保留地理转折');
      assert.ok(Math.hypot(actual[0][0] - original[0][0], actual[0][1] - original[0][1]) < .02);
      assert.ok(Math.hypot(actual.at(-1)[0] - original.at(-1)[0], actual.at(-1)[1] - original.at(-1)[1]) < .02);
      for (const point of actual) assert.ok(original.some(source => Math.hypot(point[0] - source[0], point[1] - source[1]) < .02), '简化点必须来自原OSRM几何，不能补曲线控制点');
      const maximum = shapeError(original, actual); assert.ok(maximum <= .65, `${mode}/${path.id}不应拉直穿过山体`);
      evidence.push({ mode, id: path.id, original_vertices: original.length, rendered_vertices: actual.length, max_deviation_svg_units: maximum, source: feature.properties.query_url });
    }
  }
  return evidence;
}));
await run('04', '水彩底图离线只嵌入一次，Pages仓库子路径真实加载同图', async () => {
  const embeddedPaint = html.toString('utf8').match(/<image\b[^>]*\bid="atlas-map-paint"[^>]*\bhref="data:image\/webp;base64,([A-Za-z0-9+/=]+)"/);
  assert.ok(embeddedPaint, '完整离线HTML须在共享定义处包含位图');
  const paintHash = createHash('sha256').update(Buffer.from(embeddedPaint[1], 'base64')).digest('hex');
  const offline = await use(async page => {
    await open(page); const result = await page.locator('#atlas-map-paint').evaluate(async image => { const href = image.getAttribute('href'), test = new Image(); test.src = href; await test.decode(); return { embedded: href.startsWith('data:image/webp;base64,'), width: test.naturalWidth, height: test.naturalHeight, bytes: Math.round(href.length * .75), definitionCount: document.querySelectorAll('#atlas-map-paint').length, users: [...document.querySelectorAll('.atlas-map-art')].map(el => el.getAttribute('href')), logicalWidth: +image.getAttribute('width'), logicalHeight: +image.getAttribute('height') }; });
    assert.equal(result.embedded, true); assert.equal(result.definitionCount, 1); assert.deepEqual(result.users, ['#atlas-map-paint', '#atlas-map-paint']); assert.ok(result.width > 800 && result.height > 500);
    const ratio = (bounds.east - bounds.west) / (mercator(bounds.north) - mercator(bounds.south)); assert.ok(Math.abs(result.logicalWidth / result.logicalHeight - ratio) < .00001); return { ...result, sha256: paintHash };
  });
  const dist = root + '/dist', prefix = '/geographic-atlas-pages/'; const index = await readFile(dist + '/index.html'); const failures = [], served = new Map();
  const mime = { '.html': 'text/html;charset=utf-8', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.css': 'text/css', '.js': 'text/javascript' };
  const server = createServer(async (request, response) => { try { const path = decodeURIComponent(new URL(request.url, 'http://local').pathname); if (!path.startsWith(prefix)) throw Error(); const rel = path.slice(prefix.length) || 'index.html', absolute = resolve(dist, rel); if (!absolute.startsWith(dist + sep)) throw Error(); const content = rel === 'index.html' ? index : await readFile(absolute); served.set(rel, createHash('sha256').update(content).digest('hex')); response.writeHead(200, { 'content-type': mime[extname(absolute)] || 'application/octet-stream' }); response.end(content); } catch { response.writeHead(404); response.end(); } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); const base = `http://127.0.0.1:${server.address().port}${prefix}`; const r = await reader({ offline: false, viewport: { width: 390, height: 844 } });
  try {
    r.page.on('response', response => { if (response.status() >= 400) failures.push({ url: response.url(), status: response.status() }); });
    r.page.on('requestfailed', request => failures.push({ url: request.url(), error: request.failure()?.errorText }));
    await r.page.goto(base + '#route-atlas'); await r.page.waitForFunction(() => document.documentElement.classList.contains('js-enabled')); await r.page.evaluate(() => document.fonts.ready);
    const paint = await r.page.locator('#atlas-map-paint').evaluate(async image => { const href = image.getAttribute('href'), test = new Image(); test.src = href; await test.decode(); return { relative: href, absolute: test.currentSrc || test.src, width: test.naturalWidth }; });
    assert.ok(paint.relative.startsWith('assets/') && paint.absolute.startsWith(base)); assert.ok(paint.width > 800); assert.deepEqual(failures, []); assert.ok(served.has(paint.relative)); assert.equal(served.get(paint.relative), paintHash, 'Pages资源与离线共享底图须字节一致');
    return { offline, pages: { prefix, paint, index_sha256: createHash('sha256').update(index).digest('hex'), resources: [...served].map(([file, sha256]) => ({ file, sha256 })), failures } };
  } finally { await r.ctx.close(); await new Promise(resolve => server.close(resolve)); }
});
await run('05', '320与390手机矩形地名触点至少44px，点留白也选对站', async () => {
  const evidence = [];
  for (const width of [320, 390]) evidence.push(await use(async page => {
    await open(page); const result = [];
    for (const id of ids) {
      const rect = svg(page).locator(`[data-map-stop="${id}"] rect.map-hit`); await rect.scrollIntoViewIfNeeded(); const box = await rect.boundingBox(); assert.ok(box.width >= 43.5 && box.height >= 43.5, `${width}px/${id}只有${box.width}×${box.height}`);
      await rect.click({ position: { x: 6, y: 6 } }); await settle(page); assert.equal(await page.locator('#route-preview').getAttribute('data-stop'), id, '矩形留白应属于该站点');
      const selected = await svg(page).locator('[data-map-stop][aria-pressed="true"]').getAttribute('data-map-stop'); assert.equal(selected, id);
      result.push({ id, width: box.width, height: box.height, corner_selected: true });
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); return { width, targets: result };
  }, { viewport: { width, height: 844 }, isMobile: true, hasTouch: true }));
  return evidence;
});
await run('06', '放大缩小全图可用，原生横移和手机纵滚不被地图锁住', async () => {
  const desktop = await use(async page => {
    await open(page); const viewport = page.locator('#atlas-viewport'); const original = await viewport.evaluate(el => ({ width: el.clientWidth, scroll: el.scrollWidth }));
    assert.match(await page.locator('#map-zoom-status').textContent(), /100/); await page.locator('[data-map-zoom="in"]').click(); await page.locator('[data-map-zoom="in"]').click(); await settle(page);
    const zoomed = await viewport.evaluate(el => ({ width: el.clientWidth, scroll: el.scrollWidth, left: el.scrollLeft })); assert.ok(zoomed.scroll > zoomed.width + 30); assert.ok(parseInt(await page.locator('#map-zoom-status').textContent()) > 100);
    await viewport.evaluate(el => { el.scrollLeft = 0; el.scrollIntoView({ block: 'center', behavior: 'instant' }); }); const box = await viewport.boundingBox(); await page.mouse.move(box.x + box.width * .4, Math.max(120, Math.min(900, box.y + box.height * .5))); await page.mouse.wheel(160, 0); await page.waitForFunction(() => document.getElementById('atlas-viewport').scrollLeft > 5);
    const pan = await viewport.evaluate(el => el.scrollLeft); const before = parseInt(await page.locator('#map-zoom-status').textContent()); await page.locator('[data-map-zoom="out"]').click(); assert.ok(parseInt(await page.locator('#map-zoom-status').textContent()) < before);
    await page.locator('[data-map-zoom="reset"]').click(); await settle(page); const reset = await viewport.evaluate(el => ({ width: el.clientWidth, scroll: el.scrollWidth, left: el.scrollLeft, top: el.scrollTop })); assert.match(await page.locator('#map-zoom-status').textContent(), /100/); assert.ok(reset.scroll <= reset.width + 2 && reset.left < 2 && reset.top < 2); return { original, zoomed, pan, reset };
  });
  const mobile = await use(async page => {
    await open(page); const viewport = page.locator('#atlas-viewport'); await viewport.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' })); const cdp = await page.context().newCDPSession(page);
    async function swipe(horizontal) { const box = await viewport.boundingBox(), start = { x: box.x + box.width * .72, y: Math.max(170, Math.min(innerHeightFallback - 180, box.y + Math.min(box.height * .65, 360))) }; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] }); for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x - (horizontal ? i * 25 : 0), y: start.y - (horizontal ? 0 : i * 25) }] }); await page.waitForTimeout(25); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(220); }
    const innerHeightFallback = 844, before = await page.evaluate(() => scrollY); await swipe(false); const after = await page.evaluate(() => scrollY); assert.ok(after > before + 25, '全图状态应允许页面正常纵向触屏滚动');
    await page.locator('[data-map-zoom="in"]').click(); await page.locator('[data-map-zoom="in"]').click(); await viewport.evaluate(el => { el.scrollLeft = 0; el.scrollIntoView({ block: 'center', behavior: 'instant' }); }); await swipe(true); const left = await viewport.evaluate(el => el.scrollLeft); assert.ok(left > 10, '放大后应允许原生触屏横向平移'); return { emulation: 'Edge 390x844 touch + CDP events; not a physical-device claim', page_scroll_delta: after - before, zoomed_horizontal_pan: left };
  }, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  return { desktop, mobile };
});
await run('07', '键盘原位选择与减少动态有效，详情关闭恢复地图选择和焦点', () => use(async page => {
  await open(page); const node = svg(page).locator('[data-map-stop="chaka"]'); await node.focus(); const before = await page.evaluate(() => ({ hash: location.hash, y: scrollY })); await page.keyboard.press('Space'); await settle(page);
  assert.equal(await node.getAttribute('aria-pressed'), 'true'); assert.equal(await node.evaluate(el => el === document.activeElement), true); assert.equal(new URL(page.url()).hash, before.hash); assert.ok(Math.abs((await page.evaluate(() => scrollY)) - before.y) < 4, '键盘原位选择不能触发页面跳动'); await waitScene(page, 'chaka');
  const animations = await page.evaluate(() => document.getAnimations().filter(animation => animation.playState === 'running' && (document.getElementById('route-atlas').contains(animation.effect?.target) || animation.effect?.target?.closest?.('.immersion'))).length); assert.equal(animations, 0);
  const trigger = page.locator('#map-preview-place'); await trigger.scrollIntoViewIfNeeded(); await trigger.focus(); const origin = await page.evaluate(() => ({ y: scrollY, selected: document.getElementById('route-preview').dataset.stop })); await trigger.click(); await page.locator('#detail-dialog').waitFor({ state: 'visible' });
  await page.keyboard.press('Escape'); await page.locator('#detail-dialog').waitFor({ state: 'hidden' }); await settle(page); assert.equal(await trigger.evaluate(el => el === document.activeElement), true); assert.equal(await page.locator('#route-preview').getAttribute('data-stop'), origin.selected); await page.waitForFunction(y => Math.abs(scrollY - y) < 14, origin.y); await waitScene(page, 'chaka');
  return { before, origin, focusRestored: true, runningAnimations: animations };
}));
await run('08', '1440/390/320地图标注无碰撞并保存实际构图截图', async () => {
  const evidence = [];
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }, { width: 320, height: 844 }]) evidence.push(await use(async page => {
    await open(page); const map = svg(page); await map.scrollIntoViewIfNeeded();
    const labels = await map.locator('[data-map-stop]').evaluateAll(nodes => nodes.map(node => ({ id: node.dataset.mapStop, labels: [...node.querySelectorAll('text')].map(text => { const b = text.getBoundingClientRect(); return { text: text.textContent, x: b.x, y: b.y, right: b.right, bottom: b.bottom, visible: getComputedStyle(text).display !== 'none' && b.width > 0 && b.height > 0 }; }).filter(label => label.visible) })));
    const collisions = [];
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) if (labels[i].labels.some(a => labels[j].labels.some(b => Math.min(a.right, b.right) - Math.max(a.x, b.x) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > 1))) collisions.push([labels[i].id, labels[j].id]);
    const atlas = page.locator('#route-atlas'), screenshot = out + `/atlas-${viewport.width}.png`, mapScreenshot = out + `/map-${viewport.width}.png`; await atlas.screenshot({ path: screenshot }); await page.locator('.atlas-map-frame').screenshot({ path: mapScreenshot });
    assert.deepEqual(collisions, [], '不同站点的可见标注不能互相遮盖'); assert.ok(labels.every(label => label.labels.length)); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); return { viewport, labels, collisions, screenshot, mapScreenshot, manual_visual_review: 'pending independent image inspection after this script' };
  }, { viewport }));
  return evidence;
});

await browser.close(); const currentHash = createHash('sha256').update(await readFile(file)).digest('hex'); const uniqueErrors = [...new Set(errors)];
if (only) { const previous = JSON.parse(await readFile(out + '/geographic-atlas-report.json', 'utf8')); assert.equal(previous.html_sha256, hash, '局部重跑只允许合并同一HTML快照'); const merged = [...previous.checks.filter(check => !only.has(check.id)), ...checks].sort((a, b) => a.id.localeCompare(b.id)); checks.splice(0, checks.length, ...merged); uniqueErrors.push(...(previous.page_errors || []).filter(error => !uniqueErrors.includes(error))); }
const report = { generated_at: new Date().toISOString(), html: file, html_sha256: hash, snapshot: 'immutable in-memory HTML at its original file URL', source_sha256_at_completion: currentHash, source_unchanged: currentHash === hash, ...(only ? { rerun_ids: [...only] } : {}), browser: 'Microsoft Edge / Playwright headless', scope: 'geographic projection, road geometry, shared artwork, mobile hit targets, zoom/pan/touch, reduced motion and map composition; existing preview tests remain separate', passed: checks.filter(check => check.status === 'passed').length, failed: checks.filter(check => check.status === 'failed').length, page_errors: uniqueErrors, checks };
await writeFile(out + '/geographic-atlas-report.json', JSON.stringify(report, null, 2)); console.log(JSON.stringify({ passed: report.passed, failed: report.failed, page_errors: uniqueErrors, report: out + '/geographic-atlas-report.json' })); if (report.failed || uniqueErrors.length) process.exitCode = 1;
