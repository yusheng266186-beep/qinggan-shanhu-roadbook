import { chromium } from './qa-runtime/node_modules/playwright-core/index.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

// Run: node source/qa-skill.mjs [absolute offline HTML path]
// This suite checks reader tasks and invariants against the delivered snapshot.
// It neither edits the site nor assumes a fixed number of finished media assets.
const root = resolve(import.meta.dirname, '..');
const filePath = resolve(process.argv[2] || root + '/山湖之间-自贡往返青甘八日.html');
const url = pathToFileURL(filePath).href;
const out = root + '/验收/新版skill';
await mkdir(out, { recursive: true });
const bookSource = JSON.parse(await readFile(root + '/source/placebook.json', 'utf8'));
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', offline: true });
const page = await context.newPage();
page.setDefaultTimeout(7000);
const errors = [], externalRequests = [], checks = [];
page.on('pageerror', e => errors.push(e.message));
page.on('request', request => { if (/^https?:/.test(request.url())) externalRequests.push(request.url()); });
class Skip extends Error {}
function skip(reason, evidence) { const e = new Skip(reason); e.evidence = evidence; throw e; }
function amount(text) { return Number(String(text).replace(/[^0-9.-]/g, '')); }
async function fresh(hash = '') {
  await page.goto('about:blank');
  await page.goto(url + hash, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.documentElement.classList.contains('js-enabled'));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
async function snapshot() { return page.evaluate(() => ({ data: JSON.parse(document.getElementById('itinerary-data').textContent), media: JSON.parse(document.getElementById('media-data').textContent) })); }
async function run(id, title, task) {
  const start = Date.now();
  try { const evidence = await task(); checks.push({ id, title, status: 'passed', evidence, duration_ms: Date.now() - start }); console.log('PASS', id, title); }
  catch (error) { const status = error instanceof Skip ? 'skipped' : 'failed'; checks.push({ id, title, status, reason: error.message, evidence: error.evidence, duration_ms: Date.now() - start }); console.log(status.toUpperCase(), id, title, error.message); }
}
async function openAndWait(selector) {
  const target = page.locator(selector).first();
  await target.scrollIntoViewIfNeeded();
  await target.click();
  await page.locator('#detail-dialog').waitFor({ state: 'visible' });
  return target;
}
async function closeBy(method) {
  if (method === 'escape') await page.keyboard.press('Escape');
  else if (method === 'button') await page.locator('#modal-close').click();
  else await page.goBack();
  await page.locator('#detail-dialog').waitFor({ state: 'hidden' });
}
async function filterChaka() {
  await page.locator('#clear-places').click();
  await page.locator('#place-search').fill('茶卡');
  await page.locator('#place-day').selectOption('6');
  await page.locator('#place-type').selectOption('sight');
}
async function filterValues() { return page.evaluate(() => Object.fromEntries(['place-search', 'place-day', 'place-type'].map(id => [id, document.getElementById(id).value]))); }
async function galleryReady(id = 'chaka', min = 2) {
  const { data, media } = await snapshot();
  const p = data.places.find(p => p.id === id);
  const known = new Set(media.images.map(m => m.id));
  if (!p || (p.gallery || []).length < min || p.gallery.some(id => !known.has(id))) skip(`地点${id}尚无${min}幅已完成图；待素材完成后重跑`, { gallery: p?.gallery || [], notice: p?.gallery_notice });
  return { place: p, media };
}
async function modalImage() { return page.locator('.local-gallery .modal-photo').getAttribute('alt'); }
async function checkRestored(trigger, before, filters) {
  assert.deepEqual(await filterValues(), filters, '查址筛选应保持');
  await page.waitForFunction(y => Math.abs(scrollY - y) < 12, before.y);
  assert.equal(await trigger.evaluate(el => el === document.activeElement), true, '焦点应回到打开详情的原入口');
}

await fresh();
const initial = await snapshot();
const data = initial.data, media = initial.media;
const places = new Map(data.places.map(p => [p.id, p]));
const items = new Map(data.routes[0].days.flatMap(day => day.items.map(item => [item.id, item])));
const pendingGalleries = data.places.filter(p => (p.gallery || []).length < 2).map(p => ({ id: p.id, name: p.name, actual_images: p.gallery || [], notice: p.gallery_notice }));

await run('01', '八天连续阅读，任一日均不被择日隐藏', async () => {
  assert.equal(data.routes[0].days.length, 8);
  assert.equal(await page.locator('.day-panel:visible').count(), 8);
  const bounds = await page.locator('.day-panel').evaluateAll(nodes => nodes.map(n => ({ id: n.id, top: n.offsetTop, height: n.offsetHeight })));
  assert.ok(bounds.every((b, i) => b.height > 100 && (!i || b.top > bounds[i-1].top)));
  for (let day = 1; day <= 8; day++) assert.ok(await page.locator(`#day-${day} .agenda-item time`).count() > 0);
  return { days: bounds.map(b => b.id), action_count: items.size };
});
await run('02', '日签定位到真实D6段落并保持其他七天可见', async () => {
  await fresh(); await page.locator('#tab-6').click();
  await page.waitForFunction(() => document.getElementById('tab-6').getAttribute('aria-current') === 'step');
  assert.match(page.url(), /#day-6$/);
  const b = await page.locator('#day-6').boundingBox(); assert.ok(b.y >= -5 && b.y < 220, 'D6标题应落在视口上部');
  assert.equal(await page.locator('.day-panel:visible').count(), 8);
  return { hash: new URL(page.url()).hash, top: b.y };
});
await run('03', '手工滚动到D3会更新当前日高亮', async () => {
  await fresh('#day-6');
  await page.locator('#day-3').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await page.waitForFunction(() => document.getElementById('tab-3').getAttribute('aria-current') === 'step');
  assert.equal(await page.locator('.daytab[aria-current="step"]').count(), 1);
  // Regression: a reader can interrupt a just-clicked day link with a scroll.
  await page.locator('#tab-6').click();
  await page.waitForTimeout(100);
  await page.locator('#day-3').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await page.waitForFunction(() => document.getElementById('tab-3').getAttribute('aria-current') === 'step');
  return { selected: await page.locator('.daytab[aria-current="step"]').getAttribute('id'), rapid_click_scroll: 'D6 clicked then D3 scrolled after 100ms' };
});
await run('04', '查址的自选天次、搜索与用途不跟随择日或手滚', async () => {
  await fresh('#places'); await filterChaka(); const saved = await filterValues();
  await page.locator('#tab-2').click();
  await page.waitForFunction(() => document.getElementById('tab-2').getAttribute('aria-current') === 'step');
  assert.deepEqual(await filterValues(), saved);
  await page.locator('#day-7').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  assert.deepEqual(await filterValues(), saved);
  assert.equal(await page.locator('.place-card:visible').count(), 1);
  assert.equal(await page.locator('.place-card:visible').getAttribute('id'), 'place-chaka');
  return saved;
});
await run('05', '16处可游览条目分属五城，住宿交通不混入游览计数', async () => {
  await fresh(); const sights = data.places.filter(p => p.category === 'sight');
  assert.equal(sights.length, 16); assert.equal(await page.locator('.city-explore:visible').count(), 5);
  assert.equal(await page.locator('.explore-card:visible').count(), sights.length);
  const ids = await page.locator('.explore-card').evaluateAll(cards => cards.map(c => c.querySelector('[data-place]')?.dataset.place));
  assert.deepEqual(new Set(ids), new Set(sights.map(p => p.id)));
  assert.ok(ids.every(id => places.get(id)?.category === 'sight'));
  return { cities: await page.locator('.city-heading h3').allTextContents(), sights: ids.length, all_places: data.places.length };
});
await run('06', '30处地点都有简介、入选理由、现场、地址与可追溯来源', async () => {
  assert.equal(data.places.length, 30);
  const missing = [];
  for (const p of data.places) {
    const d = p.description || {};
    for (const key of ['intro','why','onsite','entry']) if (!String(d[key] || '').trim()) missing.push(`${p.id}:${key}`);
    if (!String(p.address || '').trim()) missing.push(`${p.id}:address`);
    const links = [...(d.source_urls || []), ...(p.source_ids || []).map(id => data.sources.find(s => s.id === id)?.url).filter(Boolean)];
    if (!links.length && !d.source_note) missing.push(`${p.id}:source_urls/source_note`);
    if (links.some(link => !/^https?:\/\//.test(link))) missing.push(`${p.id}:invalid-source-url`);
  }
  assert.deepEqual(missing, [], '缺项地点：'+missing.join(', '));
  return { places: data.places.length, source_rule: '有资料URL；自定集合点可用明确source_note说明无外部出处' };
});
await run('07', '全部地点详情实际呈现四类说明、完整地址与对应资料', async () => {
  await fresh('#places'); await page.locator('#clear-places').click();
  const verified = [];
  for (const p of data.places) {
    await openAndWait(`#place-${p.id} .place-actions [data-place]`);
    assert.equal((await page.locator('#modal-content h2').textContent()).trim(), p.name);
    assert.equal((await page.locator('#modal-content .address').textContent()).trim(), p.address);
    const heads = await page.locator('.place-prose h3').allTextContents();
    for (const text of ['地点简介','为什么选这里','正确入口','现场提示']) assert.ok(heads.includes(text), `${p.id}缺${text}`);
    const urls = await page.locator('.detail-sources a').evaluateAll(nodes => nodes.map(n => n.href));
    for (const source of p.description?.source_urls || []) assert.ok(urls.includes(source), `${p.id}丢资料引用`);
    await closeBy('button'); verified.push(p.id);
  }
  return { verified };
});
await run('08', '图卡、步骤查址和食单都打开自己的同一地点详情', async () => {
  await fresh();
  const cases = [
    { selector: '.explore-card [data-place="chaka"]', id: 'chaka' },
    { selector: '#d6-chaka .stop-top [data-place="chaka"]', id: 'chaka' },
    { selector: '#d6-chaka .agenda-photo[data-place="chaka"]', id: 'chaka' },
  ];
  const dish = page.locator('.dish-card .dish-picture[data-place]').first();
  cases.push({ selector: '.dish-card .dish-picture[data-place]', id: await dish.getAttribute('data-place') });
  for (const entry of cases) {
    await openAndWait(entry.selector);
    assert.equal((await page.locator('#modal-content h2').textContent()).trim(), places.get(entry.id).name);
    assert.match(new URL(page.url()).hash, new RegExp('^#place-'+entry.id+'(?:\\?|$)'));
    await closeBy('escape');
  }
  return { entrances: cases };
});
await run('09', '完整地址实际复制，内容含地点名称和门牌', async () => {
  await fresh('#places'); await context.grantPermissions(['clipboard-read','clipboard-write']);
  await filterChaka(); await openAndWait('#place-chaka .place-actions [data-place]');
  await page.locator('#modal-content [data-copy-address="chaka"]').click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(copied, places.get('chaka').name+'\n'+places.get('chaka').address);
  assert.match(await page.locator('#toast').textContent(), /已复制/);
  return { text: copied };
});
await run('10', '茶卡图集只翻当前地点，到两端后不可越界', async () => {
  await fresh(); const { place: p, media } = await galleryReady();
  await openAndWait('#d6-chaka .stop-top [data-place]');
  const alts = new Map(media.images.map(m => [m.id, m.alt]));
  assert.equal(await modalImage(), alts.get(p.gallery[0]));
  assert.equal(await page.locator('[data-gallery-step="-1"]').isDisabled(), true);
  for (let i = 1; i < p.gallery.length; i++) {
    await page.keyboard.press('ArrowRight'); assert.equal(await modalImage(), alts.get(p.gallery[i]));
  }
  assert.equal(await page.locator('[data-gallery-step="1"]').isDisabled(), true);
  const last = await modalImage(); await page.keyboard.press('ArrowRight'); assert.equal(await modalImage(), last);
  assert.match(new URL(page.url()).hash, /^#place-chaka(?:\?|$)/);
  assert.equal(await page.locator('.modal-photo').evaluate(el => el.complete && el.naturalWidth > 0), true);
  return { gallery: p.gallery, last_alt: last };
});
for (const [id, method, title] of [['11','escape','Esc'],['12','button','关闭按钮'],['13','back','浏览器后退']]) {
  await run(id, `${title}还原位置筛选焦点，前进恢复原地点与图序`, async () => {
    await fresh('#places'); const { place: p, media } = await galleryReady(); await filterChaka();
    await page.locator('#place-chaka .place-more>summary').click();
    const trigger = page.locator('#place-chaka .place-actions [data-place]').first();
    await trigger.scrollIntoViewIfNeeded(); const before = await page.evaluate(() => ({ y: scrollY })), filters = await filterValues();
    await trigger.click(); await page.locator('#detail-dialog').waitFor({ state: 'visible' });
    await page.keyboard.press('ArrowRight');
    assert.equal(await modalImage(), media.images.find(m => m.id === p.gallery[1]).alt);
    await closeBy(method); await checkRestored(trigger, before, filters);
    assert.equal(await page.locator('#place-chaka .place-more').getAttribute('open'), '');
    await page.goForward(); await page.locator('#detail-dialog').waitFor({ state: 'visible' });
    assert.equal(await modalImage(), media.images.find(m => m.id === p.gallery[1]).alt);
    assert.deepEqual(await filterValues(), filters);
    return { closed_by: method, restored_photo: p.gallery[1], restored_scroll: before.y };
  });
}
await run('14', '#day-6深链重开和刷新仍定位到D6', async () => {
  await fresh('#day-6'); await page.reload();
  await page.waitForFunction(() => document.getElementById('tab-6').getAttribute('aria-current') === 'step');
  await page.waitForFunction(() => { const y = document.getElementById('day-6').getBoundingClientRect().top; return y >= -5 && y < 220; });
  const y = (await page.locator('#day-6').boundingBox()).y;
  assert.equal(await page.locator('.day-panel:visible').count(), 8);
  return { hash: new URL(page.url()).hash, top: y };
});
await run('15', '#place-chaka?photo=1深链重开和刷新保留第二视角', async () => {
  await fresh(); const { place: p, media } = await galleryReady();
  await fresh('#place-chaka?photo=1'); await page.locator('#detail-dialog').waitFor({ state: 'visible' });
  assert.equal(await modalImage(), media.images.find(m => m.id === p.gallery[1]).alt);
  await page.reload(); await page.locator('#detail-dialog').waitFor({ state: 'visible' });
  assert.equal(await modalImage(), media.images.find(m => m.id === p.gallery[1]).alt);
  await page.locator('#modal-close').click(); await page.locator('#detail-dialog').waitFor({ state: 'hidden' });
  return { gallery_index: 1, asset: p.gallery[1] };
});
await run('16', '12种菜与14城市呈现均接到合法餐段和用餐地点', async () => {
  await fresh(); const book = data.placebook, foods = new Map(book.foods.map(f => [f.id, f]));
  assert.equal(foods.size, 12); assert.equal(new Set(book.foods.map(f => f.title)).size, 12);
  assert.equal(book.food_groups.reduce((n, g) => n+g.food_ids.length, 0), 14);
  assert.equal(await page.locator('.dish-card').count(), 14);
  const missingAssets = [];
  for (const food of foods.values()) {
    assert.ok(items.has(food.meal_id) && places.has(food.place_id), food.id+'餐段或地点不存在');
    for (const key of ['title','intro','flavor','portion','alternative','source_url']) assert.ok(food[key], food.id+'缺'+key);
    for (const use of food.additional_uses || []) assert.ok(items.has(use.meal_id) && places.has(use.place_id), food.id+'替换用餐引用不存在');
    if (!media.images.some(m => m.id === food.image_asset)) missingAssets.push(food.image_asset);
  }
  return { unique_dishes: foods.size, city_placements: 14, pending_dish_images: missingAssets };
});
await run('17', '食单去具体餐段后可回刚才菜品、滚动和焦点', async () => {
  await fresh('#food');
  const trigger = page.locator('.dish-card [data-cross-target]').first();
  const target = await trigger.getAttribute('data-cross-target');
  await trigger.scrollIntoViewIfNeeded(); const y = await page.evaluate(() => scrollY);
  await trigger.click(); assert.match(new URL(page.url()).hash, new RegExp('^#'+target+'$'));
  const box = await page.locator('#'+target).boundingBox(); assert.ok(box.y >= -5 && box.y < 220);
  await page.locator('#cross-return').click();
  await page.waitForFunction(y => Math.abs(scrollY-y) < 12, y);
  await page.waitForFunction(id => document.activeElement?.id === id, await trigger.getAttribute('id'));
  assert.equal(await page.locator('#cross-return').isVisible(), false);
  return { meal: target, restored_y: y };
});
await run('18', '5/6人预算遵守3间房不变与共享车费分摊，明细可对账', async () => {
  await fresh('#budget'); await page.locator('#reset-budget').click();
  const six = { per: amount(await page.locator('#per-person').textContent()), total: amount(await page.locator('#budget-total').textContent()), hotel: await page.locator('#money-hotel').textContent(), car: await page.locator('#money-northwest-car').textContent() };
  await page.locator('[data-people="5"]').click();
  const five = { per: amount(await page.locator('#per-person').textContent()), total: amount(await page.locator('#budget-total').textContent()), hotel: await page.locator('#money-hotel').textContent(), car: await page.locator('#money-northwest-car').textContent() };
  assert.ok(five.per > six.per && five.total < six.total);
  assert.equal(five.hotel, six.hotel); assert.equal(five.car, six.car);
  assert.match(await page.locator('#budget-person-note').textContent(), /3间.*2\+2\+1/);
  const displayed = await page.locator('#cost-transit,#cost-stay,#cost-food,#cost-other,#cost-buffer').allTextContents();
  assert.ok(Math.abs(displayed.reduce((sum, value) => sum+amount(value), 0)-five.per) <= displayed.length, '分类与机动应可对账，允许逐项取整误差');
  await page.reload(); assert.equal(await page.locator('[data-people="5"]').getAttribute('aria-pressed'), 'true');
  return { six, five, components: displayed };
});
await run('19', '12项分组清单的勾选和总进度刷新后持久保存', async () => {
  await fresh('#prepare'); await page.locator('#reset-checklist').click();
  assert.equal(data.checklist.length, 12); assert.equal(await page.locator('.task input').count(), 12);
  const first = data.checklist[0]; const checkbox = page.locator(`[data-task="${first.id}"]`);
  await checkbox.check(); assert.equal(await page.locator('#task-count').textContent(), '1');
  await page.reload(); assert.equal(await page.locator(`[data-task="${first.id}"]`).isChecked(), true);
  assert.equal(await page.locator('#task-count').textContent(), '1');
  await page.locator('#reset-checklist').click(); assert.equal(await page.locator('#task-count').textContent(), '0');
  return { checked_and_restored: first.id, reset: true };
});
await run('20', '返程试算正确处理缺值、跨日、过晚和异常航程', async () => {
  await fresh('#return'); await page.locator('#reset-return').click();
  assert.equal(await page.locator('#return-leave').textContent(), '09:30'); assert.equal(await page.locator('#return-home').textContent(), '19:00');
  await page.locator('#return-flight').fill(''); assert.equal(await page.locator('#return-leave').textContent(), '—'); assert.match(await page.locator('#return-risk').textContent(), /完整填写/);
  await page.locator('#return-flight').fill('02:00'); await page.locator('#return-landing').fill('04:00'); assert.match(await page.locator('#return-leave').textContent(), /前一天/);
  await page.locator('#return-flight').fill('13:00'); await page.locator('#return-landing').fill('20:00'); assert.match(await page.locator('#return-home').textContent(), /次日 00:00/); assert.match(await page.locator('#return-risk').textContent(), /22:30/); assert.match(await page.locator('#return-risk').textContent(), /核对票面/);
  await page.locator('#reset-return').click(); return { default_leave: '09:30', default_home: '19:00', missing_cross_day_late: 'checked' };
});
await run('21', '无JS仍可读8天、16游览点、14菜卡、30地址与完整步骤', async () => {
  const nojs = await browser.newContext({ javaScriptEnabled: false, offline: true, viewport: { width: 390, height: 844 } });
  try {
    const p = await nojs.newPage(); await p.goto(url);
    assert.equal(await p.locator('.day-panel:visible').count(), 8); assert.equal(await p.locator('.city-explore:visible').count(), 5);
    assert.equal(await p.locator('.explore-card:visible').count(), 16); assert.equal(await p.locator('.dish-card:visible').count(), 14);
    assert.equal(await p.locator('.place-card:visible').count(), data.places.length); assert.equal(await p.locator('.task:visible').count(), 12);
    await p.locator('#d6-chaka .action-detail>summary').click(); assert.match(await p.locator('#d6-chaka .detail-body').innerText(), /11:45|折返/);
    await p.locator('#place-chaka .place-more>summary').click(); assert.ok((await p.locator('#place-chaka .place-more').innerText()).includes(places.get('chaka').address));
    return { days: 8, sights: 16, dishes: 14, addresses: data.places.length };
  } finally { await nojs.close(); }
});
await run('22', '离线脚本无异常；已提供图集均只引用存在的媒体', async () => {
  const missing = data.places.flatMap(p => (p.gallery || []).filter(id => !media.images.some(m => m.id === id)).map(id => p.id+':'+id));
  assert.deepEqual(missing, []); assert.deepEqual(errors, []); assert.deepEqual(externalRequests, []);
  return { actual_media: media.images.length, pending_galleries: pendingGalleries.length, external_requests: externalRequests.length };
});

await context.close(); await browser.close();
const totals = Object.fromEntries(['passed','failed','skipped'].map(status => [status, checks.filter(check => check.status === status).length]));
const report = { generated_at: new Date().toISOString(), user_date: '2026-11-24', browser: 'Microsoft Edge / Playwright chromium channel msedge headless', file: filePath, network: 'offline', viewport: '1440×1000; no-JS 390×844', totals, data_summary: { places: data.places.length, sights: data.places.filter(p => p.category === 'sight').length, unique_dishes: data.placebook?.foods?.length, actual_media: media.images.length }, pending_galleries: pendingGalleries, source_snapshot: { existing_details: bookSource.place_details.length, added_places: bookSource.extra_places.length }, checks, page_errors: errors, external_requests: externalRequests };
await writeFile(out + '/functional-report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...totals, report: out + '/functional-report.json' }));
if (totals.failed) process.exitCode = 1;
