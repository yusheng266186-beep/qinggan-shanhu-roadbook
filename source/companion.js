/* Deliberate daily progress and local arrangement notes; no implied reservations. */
(() => {
 'use strict';
 const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
 const data=JSON.parse($('#itinerary-data').textContent),reading=JSON.parse($('#reading-data').textContent),records=JSON.parse($('#arrangement-data').textContent),refinement=JSON.parse($('#refinement-data').textContent);
 const route=data.routes[0],api=window.__shanhu,escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const key='shanhu-companion-v1';let saved={},storageOK=true;
 try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{storageOK=false;}
 const labels={pending:'待落实',candidate:'候选',verify:'待复核',confirmed:'已确认·本人标记'};
 let day=Number.isInteger(saved.day)&&saved.day>=1&&saved.day<=8?saved.day:1,steps=saved.steps&&typeof saved.steps==='object'?saved.steps:{},states={},startDate='';
 for(const r of records)states[r.id]=Object.hasOwn(labels,saved.states?.[r.id])?saved.states[r.id]:r.state;
 function validDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+'T12:00:00+08:00');return !isNaN(d)&&d.toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'})===value;}
 if(validDate(saved.startDate||''))startDate=saved.startDate;
 function save(){try{localStorage.setItem(key,JSON.stringify({day,steps,states,startDate}));}catch{storageOK=false;}if(!storageOK)$('#companion-storage-note').textContent='当前浏览器无法保存；本次页面内仍可使用。';}
 function dateLabel(offset){if(!startDate)return '';const d=new Date(startDate+'T12:00:00+08:00');d.setUTCDate(d.getUTCDate()+offset);return d.toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'short',timeZone:'Asia/Shanghai'});}
 function itemsFor(n){
  const d=route.days[n-1];if(n!==7)return d.items;
  const mode=$('input[name="d7-plan"]:checked')?.value||'rest',plan=refinement.d7_variants?.[mode]||{};
  const result=d.items.map(it=>({...it,...(it.id==='d7-breakfast'?plan.breakfast:{}),...plan.overrides?.[it.id]}));
  const order=plan.item_order||d.items.map(it=>it.id);
  return order.map(id=>result.find(it=>it.id===id)).filter(it=>it&&(it.id!=='d7-museum'||mode==='museum'));
 }
 function placeLink(pid,label){const place=data.places.find(p=>p.id===pid);return place?`<a class="text-link" href="#place-${escape(pid)}" data-place="${escape(pid)}">${escape(label)}</a>`:'';}
 function renderToday(){
  const d=route.days[day-1],items=itemsFor(day);let chosen=items.findIndex(it=>it.id===steps[day]);if(chosen<0)chosen=0;const item=items[chosen];steps[day]=item.id;
  $('#today-day').value=day;$('#today-step').innerHTML=items.map(it=>`<option value="${it.id}">${escape(it.start)} · ${escape(it.title)}</option>`).join('');$('#today-step').value=item.id;
  $('#today-area').textContent=d.area;$('#today-focus').textContent=reading.days[day-1].action;$('#today-drive').textContent=d.drive;$('#today-altitude').textContent=d.altitude;
  $('#today-date').textContent=startDate?'D'+day+' · '+dateLabel(day-1):'日期未定 · 按D'+day+'预览';
  $('#today-time').textContent=item.start+'–'+item.end+' · 规划时段';$('#today-step-title').textContent=item.title;$('#today-step-note').textContent=item.detail;
  const pid=item.to_id||item.place_id||item.from_id,p=data.places.find(p=>p.id===pid);
  $('#today-place-actions').innerHTML=placeLink(pid,'看地点与入口')+(p?`<a class="text-link" href="${escape(p.links[0]?.url||'#places')}" data-amap-place="${escape(p.id)}" target="_blank" rel="noopener noreferrer">地图导航 ↗</a><button class="text-link" data-copy-address="${escape(pid)}">复制地址</button>`:'<a class="text-link" href="#places">查全程地点</a>');
  $('#today-prev').disabled=chosen===0;$('#today-next').disabled=chosen===items.length-1;$('#today-next').textContent=chosen===items.length-1?'已到当天末项':'下一步';$('#today-progress').textContent=(chosen+1)+' / '+items.length;
  const hotel=data.hotels.find(h=>h.pid===d.stay_id),stay=hotel?.pid;
  $('#today-stay-name').textContent=hotel?hotel.city+' · '+hotel.name:'回到自贡';$('#today-stay-link').innerHTML=hotel?`<span class="arrangement-badge" data-arrangement-badge="hotel-${stay}">${labels[states['hotel-'+stay]]}</span>`+placeLink(stay,'住宿资料'):'<span class="today-muted">按真实航班安排接送</span>';
  const meal=items.find(it=>it.kind==='meal'&&/(dinner|lunch)/.test(it.id))||items.find(it=>it.kind==='meal');$('#today-meal-name').textContent=meal?.title||'按当天交通安排';$('#today-meal-link').innerHTML=meal?placeLink(meal.place_id,'查用餐片区')+`<a class="text-link" href="#${meal.id}" data-reader-target="${meal.id}" data-reader-label="回到今日随行">看餐段与点法</a>`:'<a class="text-link" href="#food">打开食单</a>';
  const link=$('#today-itinerary');link.textContent='D'+day+'完整行程';link.href='#day-'+day;link.dataset.day=day;
  const image=reading.backgrounds?.day_images?.[day-1]||reading.days[day-1].image;
  api.renderPicture?.($('.today-visual'),image,'today-photo');
  $('#today').dataset.scene=image;const rect=$('#today').getBoundingClientRect();if(rect.top<innerHeight&&rect.bottom>100)api.changeScene(image);
  syncBadges();
 }
 function syncBadges(){for(const el of $$('[data-arrangement-badge]')){const state=states[el.dataset.arrangementBadge]||'pending';el.textContent=labels[state];el.dataset.state=state;}$('#arrangement-count').textContent=Object.values(states).filter(s=>s==='confirmed').length+' / '+records.length+' 已确认';}
 function summary(){
  const people=api.people,b=api.calcBudget(),mode=$('input[name="d7-plan"]:checked')?.value||'rest';
  const lines=['【山湖之间 · 自贡往返甘南青海】',startDate?`${startDate.slice(0,4)}年 ${dateLabel(0)} — ${dateLabel(7)} · 8天7晚`:'日期待定 · 8天7晚',`${people}人同行 · 每晚3间双床 · 车辆按游客＋司机和行李核实`,'',...route.days.map((d,i)=>`D${i+1} ${i===6?({rest:'黑马河 → 西宁，回城休息',museum:'黑马河早出发 → 藏文化博物院 → 西宁',riyue:'黑马河 → 日月山短停 → 西宁'}[mode]):d.area}`),'',`规划预算约 ¥${Math.round(b.per).toLocaleString('zh-CN')}/人，含10%机动，非报价。`,'7晚住宿：兰州1晚、夏河1晚、同仁1晚、西宁2晚、黑马河连住2晚。','',...records.map(r=>`${r.title}：${labels[states[r.id]]}`),'','确认状态是组织者在本浏览器的手动记录，不代表网站代订。航班、房态、天气和道路按真实日期核对。','完整攻略：https://yusheng266186-beep.github.io/qinggan-shanhu-roadbook/'];
  return lines.join('\n');
 }
 function updateSummary(){$('#team-summary-text').textContent=summary();$('#trip-date-range').textContent=startDate?dateLabel(0)+' — '+dateLabel(7)+' · 8天7晚':'日期待定 · 8天7晚';}
 $('#today-day').addEventListener('change',e=>{day=+e.target.value;renderToday();save();});
 $('#today-step').addEventListener('change',e=>{steps[day]=e.target.value;renderToday();save();});
 for(const [id,delta]of [['today-prev',-1],['today-next',1]])$('#'+id).addEventListener('click',()=>{const items=itemsFor(day),i=items.findIndex(it=>it.id===steps[day]);steps[day]=items[Math.max(0,Math.min(items.length-1,i+delta))].id;renderToday();save();});
 for(const select of $$('[data-arrangement]')){select.value=states[select.dataset.arrangement];select.addEventListener('change',()=>{states[select.dataset.arrangement]=select.value;save();syncBadges();updateSummary();});}
 $('#trip-start').value=startDate;$('#trip-start').addEventListener('change',e=>{if(e.target.value&&!validDate(e.target.value)){api.toast('请填入有效的出发日期');return;}startDate=e.target.value;save();renderToday();updateSummary();});
 $('#reset-arrangements').addEventListener('click',()=>{for(const r of records){states[r.id]=r.state;$(`[data-arrangement="${r.id}"]`).value=r.state;}save();syncBadges();updateSummary();api.toast('已恢复候选与待落实状态');});
 $('#copy-team-summary').addEventListener('click',e=>api.copy(summary(),e.currentTarget));
 if(navigator.share){$('#share-team-summary').hidden=false;$('#share-team-summary').addEventListener('click',async()=>{try{await navigator.share({title:'山湖之间 · 八日同行摘要',text:summary()});}catch(e){if(e.name!=='AbortError')api.toast('暂时无法分享，可使用复制摘要');}});}
 document.addEventListener('change',()=>queueMicrotask(()=>{if(day===7)renderToday();updateSummary();}));
 document.addEventListener('input',e=>{if(e.target.id==='premium')updateSummary();});
 document.addEventListener('click',e=>{if(e.target.closest('[data-people],#reset-budget'))queueMicrotask(updateSummary);});
 renderToday();updateSummary();if(!storageOK)save();
})();
