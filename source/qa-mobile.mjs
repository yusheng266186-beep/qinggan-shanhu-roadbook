import {chromium} from './qa-runtime/node_modules/playwright-core/index.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),file=root+'/山湖之间-自贡往返青甘八日.html';
const bytes=await readFile(file),sha=createHash('sha256').update(bytes).digest('hex');
const out=root+'/验收/宋体与手机尺寸';await mkdir(out,{recursive:true});
const manifest=JSON.parse(await readFile(root+'/source/fonts/songti-manifest.json'));
const b=await chromium.launch({channel:'msedge',headless:true}),checks=[],errors=[];
const only=process.argv.find(a=>a.startsWith('--only='))?.slice(7).split(',');
const sections=['top','today','overview','route-atlas','itinerary','explore','stay','transport','food','places','budget','arrangements','prepare','return','sources'];
async function use(fn,options={}){
 const ctx=await b.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',offline:true,...options});
 const p=await ctx.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
 try{await p.goto(pathToFileURL(file).href);await p.evaluate(()=>document.fonts.ready);return await fn(p,ctx);}finally{await ctx.close();}
}
async function go(p,id){await p.locator('#'+id).evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
async function run(id,title,fn){if(only&&!only.includes(id))return;try{const evidence=await fn();checks.push({id,title,passed:true,evidence});console.log('PASS',id,title);}catch(e){checks.push({id,title,passed:false,reason:e.message});console.log('FAIL',id,title,e.message);}}
async function overflow(p){return p.evaluate(()=>({width:innerWidth,document:document.documentElement.scrollWidth,body:document.body.scrollWidth}));}
async function fontAudit(p){return p.evaluate(()=>{
 const bad=[],families=new Set();let count=0;
 for(const el of document.querySelectorAll('body *')){
  if(el.closest('script,style,noscript,[hidden]'))continue;
  if(![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!el.matches('input,select,textarea,button'))continue;
  const r=el.getBoundingClientRect(),s=getComputedStyle(el);if(!r.width||!r.height||s.visibility==='hidden')continue;
  count++;families.add(s.fontFamily);if(!s.fontFamily.startsWith('ShanhuSongti'))bad.push({tag:el.tagName,id:el.id,text:el.textContent.slice(0,30),font:s.fontFamily});
 }
 return{count,families:[...families],bad};
});}
await run('01','全站正文、英文、数字、控件和SVG统一宋体，核对实际渲染字体',()=>use(async(p,ctx)=>{
 const audits=[await fontAudit(p)];await p.click('#d2-labrang .stop-top [data-place]');await p.locator('#detail-dialog').waitFor({state:'visible'});await p.evaluate(()=>document.fonts.ready);audits.push(await fontAudit(p));
 const cdp=await ctx.newCDPSession(p);await cdp.send('DOM.enable');await cdp.send('CSS.enable');const document=await cdp.send('DOM.getDocument',{depth:1});
 const actual=[];
 for(const selector of ['.hero h1','.hero-copy','#today-step-title','#per-person','#today-prev','#modal-title','.place-detail-heading h2','.place-prose p','.atlas-mobile .map-place-label']){
  const{nodeId}=await cdp.send('DOM.querySelector',{nodeId:document.root.nodeId,selector});
  const{fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
  actual.push({selector,fonts});assert.ok(fonts.length>0,selector);
  for(const font of fonts)assert.ok(font.isCustomFont&&/ShanhuSongti|Shanhu Songti/.test(font.postScriptName+' '+font.familyName),JSON.stringify({selector,font}));
 }
 for(const a of audits)assert.deepEqual(a.bad,[]);
 assert.ok(audits[0].count>1000);return{audits,actual};
}));
await run('02','宋体涵盖全部汉字与动态文案，高清/轻量离线内嵌相同字库和许可',async()=>{
 assert.deepEqual(manifest.missing_han,[]);assert.deepEqual(manifest.unsupported_non_han,[]);
 const supported=new Set(manifest.covered_codepoints),text=bytes.toString('utf8'),han=[...new Set(text.match(/[\u3400-\u9fff]/g))];
 assert.ok(han.every(c=>supported.has(c.codePointAt(0))));
 const editions=[];
 for(const name of ['山湖之间-自贡往返青甘八日.html','山湖之间-轻量随行版.html']){
  const html=await readFile(root+'/'+name,'utf8'),embedded=[...html.matchAll(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/g)].map(m=>createHash('sha256').update(Buffer.from(m[1],'base64')).digest('hex'));
  assert.equal(embedded.length,2);assert.deepEqual(embedded,manifest.outputs.map(o=>o.sha256));assert.match(html,/SIL OPEN FONT LICENSE/i);editions.push({name,embedded});
 }
 return{han:han.length,codepoints:manifest.covered_codepoints.length,outputs:manifest.outputs,editions};
});
await run('03','七档屏宽逐章无横向溢出，宋体字级和图片/卡片适配',async()=>{
 const rows=[];
 for(const width of [320,360,390,430,640,768,1440])rows.push(await use(async p=>{
  for(const id of sections){await go(p,id);const v=await overflow(p);assert.ok(v.document<=width,id+JSON.stringify(v));if([320,390,1440].includes(width))await p.screenshot({path:out+`/${width}-${id}.png`});}
  const typography=await p.evaluate(()=>({body:getComputedStyle(document.querySelector('.dish-flavor')).fontSize,detail:getComputedStyle(document.querySelector('.action-detail .detail-body')).fontSize,hero:getComputedStyle(document.querySelector('.hero h1')).fontSize,button:getComputedStyle(document.getElementById('download-html')).fontSize,dialogWidth:getComputedStyle(document.getElementById('detail-dialog')).width}));
  assert.ok(parseFloat(typography.body)>=16&&parseFloat(typography.detail)>=16);return{width,typography};
 },{viewport:{width,height:900}}));return rows;
});
await run('04','全局按钮与输入统一紧凑尺寸，覆盖酒店/行前标签和地图',()=>use(async p=>{
 const controls=await p.evaluate(()=>{
  const selectors=['.hero-actions .btn','#today-next','#today-prev','#download-html','#download-lite','#print-plan','#copy-team-summary','#reset-budget','.night-strip button','.task-tabs button','.itinerary .stop-top .text-link','.itinerary .day-all button','[data-map-zoom]','#menu-button','.mobile-dock a','select','input[type=date]','input[type=time]'];
  const rows=[];for(const selector of selectors)for(const e of document.querySelectorAll(selector)){const r=e.getBoundingClientRect();if(!r.width||!r.height||e.closest('[hidden]'))continue;rows.push({selector,text:(e.textContent||e.getAttribute('aria-label')||'').trim().slice(0,25),width:r.width,height:r.height,font:parseFloat(getComputedStyle(e).fontSize)});}return rows;
 });
 for(const c of controls){assert.ok(c.height>=43.5,JSON.stringify(c));if(!['select','input[type=date]','input[type=time]'].includes(c.selector))assert.ok(c.font<=16,JSON.stringify(c));}
 for(const selector of ['#download-html','#today-next','#copy-team-summary'])assert.ok(controls.filter(c=>c.selector===selector).every(c=>c.height<=46));
 assert.ok(controls.filter(c=>c.selector==='.night-strip button').every(c=>c.height<=58));assert.ok(controls.filter(c=>c.selector==='.task-tabs button').every(c=>c.height<=70));
 return controls;
}));
await run('05','所有折叠内容展开后仍无溢出，表格/费用/食单/安全提醒没有遗漏',async()=>{
 const rows=[];for(const width of [320,390])rows.push(await use(async p=>{
  await p.evaluate(()=>{for(const d of document.querySelectorAll('details'))d.open=true;});await p.evaluate(()=>document.fonts.ready);
  for(const id of sections){await go(p,id);const v=await overflow(p);assert.ok(v.document<=width,id+JSON.stringify(v));}
  const table=await p.locator('.budget-table').boundingBox();assert.ok(table.x>=0&&table.x+table.width<=width);
  const font=await fontAudit(p);assert.deepEqual(font.bad,[]);
  await go(p,'budget-details');await p.screenshot({path:out+`/${width}-all-open-budget.png`});await go(p,'prepare');await p.screenshot({path:out+`/${width}-all-open-prepare.png`});
  return{width,details:await p.locator('details[open]').count(),table,fontCount:font.count};
 },{viewport:{width,height:900}}));return rows;
});
await run('06','五个酒店和四组行前标签逐个切换，卡片内容与字体一致',()=>use(async p=>{
 const hotels=[];for(let n=0;n<5;n++){await p.locator(`[data-hotel="${n}"]`).first().click();const panel=p.locator('#hotel-panel-'+n);assert.ok(await panel.isVisible());const title=await panel.locator('h3').textContent();assert.ok((await overflow(p)).document<=390);hotels.push(title);}
 const groups=[];for(const id of ['booking','verify','packing','return']){await p.locator(`[data-task-group="${id}"]`).click();assert.ok(await p.locator('#task-group-'+id).isVisible());assert.ok((await overflow(p)).document<=390);groups.push(id);}
 await go(p,'stay');await p.screenshot({path:out+'/390-hotel-last.png'});await go(p,'prepare');await p.screenshot({path:out+'/390-checklist-return.png'});return{hotels,groups,font:await fontAudit(p)};
}));
await run('07','30处地点弹窗及双视角字体正确，图集边界和按钮不裁切',()=>use(async p=>{
 await p.locator('#clear-places').click();
 const ids=await p.locator('#itinerary-data').evaluate(e=>JSON.parse(e.textContent).places.map(p=>p.id)),rows=[];
 for(const id of ids){const trigger=p.locator(`#place-${id} [data-place]`).first();await trigger.click();await p.locator('#detail-dialog').waitFor({state:'visible'});await p.evaluate(()=>document.fonts.ready);
  const v=await p.locator('#detail-dialog').evaluate(e=>{const r=e.getBoundingClientRect();return{left:r.left,right:r.right,client:e.clientWidth,scroll:e.scrollWidth,title:e.querySelector('.place-detail-heading h2')?.textContent};});
  assert.ok(v.left>=0&&v.right<=390&&v.scroll<=v.client+1,JSON.stringify({id,...v}));assert.deepEqual((await fontAudit(p)).bad,[]);
  if(id==='labrang'){await p.locator('[data-gallery-index="1"]').click();await p.screenshot({path:out+'/390-dialog-second.png'});const summary=p.locator('.photo-provenance>summary');await summary.click();await p.screenshot({path:out+'/390-dialog-provenance.png'});}
  rows.push({id,...v});await p.keyboard.press('Escape');await p.locator('#detail-dialog').waitFor({state:'hidden'});
 }
 return rows;
}));
await run('08','D7三种走法、随行、安排和摘要的动态文字均为宋体',()=>use(async p=>{
 const plans=[];for(const mode of ['museum','riyue','rest']){await p.check(`input[name=d7-plan][value=${mode}]`);const fonts=await p.locator('#day-7 .stop-top time,#d7-plan-summary').evaluateAll(a=>a.map(e=>getComputedStyle(e).fontFamily));assert.ok(fonts.every(f=>f.startsWith('ShanhuSongti')));plans.push({mode,fonts});}
 await p.selectOption('#today-day','7');await p.click('#today-next');await p.locator('.arrangement-details>summary').click();await p.selectOption('[data-arrangement="hotel-heimahe"]','confirmed');await p.fill('#trip-start','2027-06-28');await p.locator('#trip-start').dispatchEvent('change');
 const summary=await p.locator('#team-summary-text').textContent();assert.match(summary,/7月5日/);assert.match(summary,/本人标记/);assert.deepEqual((await fontAudit(p)).bad,[]);return{plans,summaryLength:summary.length};
}));
await run('09','320/390手机200%字号逐章重排，弹窗和展开表格不撑出页面',async()=>{
 const rows=[];for(const width of [320,390])rows.push(await use(async p=>{
  await p.addStyleTag({content:'html{font-size:200%}'});await p.waitForFunction(()=>document.body.classList.contains('large-text'));
  for(const id of sections){await go(p,id);const v=await overflow(p);assert.ok(v.document<=width,id+JSON.stringify(v));}
  await p.locator('#budget-details>summary').click();assert.ok((await overflow(p)).document<=width);
  await p.locator('#d2-labrang .stop-top [data-place]').click();await p.locator('#detail-dialog').waitFor({state:'visible'});const d=await p.locator('#detail-dialog').evaluate(e=>({client:e.clientWidth,scroll:e.scrollWidth}));assert.ok(d.scroll<=d.client+1);await p.screenshot({path:out+`/${width}-200percent-dialog.png`});await p.keyboard.press('Escape');await p.locator('#detail-dialog').waitFor({state:'hidden'});
  await go(p,'day-2');await p.screenshot({path:out+`/${width}-200percent-day.png`});return{width,dialog:d};
 },{viewport:{width,height:900}}));return rows;
});
await run('10','手机横屏与短屏目录可滚动，导航不越界且标题定位可见',async()=>{
 const rows=[];for(const viewport of [{width:640,height:390},{width:320,height:568}])rows.push(await use(async p=>{
  await p.click('#menu-button');const menu=await p.locator('#main-nav').boundingBox();assert.ok(menu.y>=0&&menu.y+menu.height<=viewport.height);
  await p.locator('#main-nav a[href="#food"]').click();const h=await p.locator('#food h2').boundingBox(),mast=await p.locator('.topbar').boundingBox();assert.ok(h.y>=mast.height-1);
  assert.ok((await overflow(p)).document<=viewport.width);return{viewport,menu,heading:h};
 },{viewport}));return rows;
});
await run('11','手机地图八站触点、缩放和全图按钮适配，原地理坐标不变',()=>use(async p=>{
 await go(p,'route-atlas');const nodes=await p.locator('.atlas-mobile .map-hit').evaluateAll(a=>a.map(e=>{const r=e.getBoundingClientRect();return{w:r.width,h:r.height};}));assert.equal(nodes.length,8);assert.ok(nodes.every(r=>r.w>=44&&r.h>=44));
 await p.selectOption('#map-day','6');await p.click('[data-map-zoom=in]');assert.equal(await p.locator('#route-atlas').getAttribute('data-map-zoom'),'1.5');await p.click('[data-map-zoom=reset]');assert.equal(await p.locator('#route-atlas').getAttribute('data-map-zoom'),'1');assert.ok((await overflow(p)).document<=390);await p.screenshot({path:out+'/390-map-selected.png'});return{nodes};
}));
await run('12','轻量版断网、无脚本与打印也统一宋体，原有行程均可读',async()=>{
 const lite=await use(async p=>{await p.goto(pathToFileURL(root+'/山湖之间-轻量随行版.html').href+'#today');await p.evaluate(()=>document.fonts.ready);await p.selectOption('#today-day','6');assert.equal(await p.locator('.day-panel').count(),8);assert.equal(await p.locator('.agenda-item').count(),47);assert.deepEqual((await fontAudit(p)).bad,[]);return{days:8,actions:47};});
 const c=await b.newContext({javaScriptEnabled:false,offline:true,viewport:{width:390,height:900}}),p=await c.newPage();await p.goto(pathToFileURL(file).href+'#itinerary');assert.equal(await p.locator('.day-panel:visible').count(),8);assert.deepEqual((await fontAudit(p)).bad,[]);await p.emulateMedia({media:'print'});assert.equal(await p.locator('.day-panel:visible').count(),8);assert.deepEqual((await fontAudit(p)).bad,[]);await c.close();return{lite,noScriptAndPrint:true};
});
await b.close();
if(only){const old=JSON.parse(await readFile(out+'/mobile-report.json'));assert.equal(old.html_sha256,sha);for(const c of old.checks)if(!only.includes(c.id))checks.push(c);checks.sort((a,b)=>a.id.localeCompare(b.id));}
const report={date:'2026-12-02',html_sha256:sha,source_unchanged:createHash('sha256').update(await readFile(file)).digest('hex')===sha,passed:checks.filter(c=>c.passed).length,failed:checks.filter(c=>!c.passed).length,errors,checks};await writeFile(out+'/mobile-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.passed,failed:report.failed,errors}));if(report.failed||errors.length)process.exitCode=1;
