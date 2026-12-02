(() => {
  'use strict';
  const data = JSON.parse(document.getElementById('itinerary-data').textContent);
  const media = JSON.parse(document.getElementById('media-data').textContent);
  const reading = JSON.parse(document.getElementById('reading-data').textContent);
  const refinement = JSON.parse(document.getElementById('refinement-data')?.textContent||'{}');
  const route = data.routes[0];
  const atlas=reading.route_atlas;
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const money = n => Math.round(n).toLocaleString('zh-CN');
  const escape = s => String(s ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const storeKey = 'shanhu-zigong-eight-days-v1';
  let persisted = {}, storageOK = true;
  try { persisted = JSON.parse(localStorage.getItem(storeKey) || '{}') || {}; } catch { storageOK = false; }
  let day = 1;
  let people = persisted.people === 5 ? 5 : 6;
  const done = new Set(Array.isArray(persisted.done) ? persisted.done : []);
  let toastTimer, opener, photoIndex = 0;
  let followDayPlaces = true, selectedHotel = 0, selectedTaskGroup = 'booking';
  let selectedPlace=null, galleryIDs=[], modalOrigin=null, navigating=false, navigationTarget=null, navigationTimer, currentScene='hero', requestedScene=null, sceneToken=0, sceneTimer;
  let selectedMapDay=1,selectedMapStop='lanzhou',mapActive=false,mapScene='lanzhou',mapZoom=1;
  const dialog = $('#detail-dialog');
  const photoURL = id => document.body.dataset.pageMode==='online'?media.images.find(m=>m.id===id)?.url:getComputedStyle(document.documentElement).getPropertyValue('--photo-'+id).trim().replace(/^url\(["']?/, '').replace(/["']?\)$/, '');
  const dayScene=n=>reading.backgrounds?.day_images?.[n-1]||reading.days[n-1].image;
  const coverPhoto=$('.hero-photo');
  function syncCoverAmbient(){if(coverPhoto?.tagName==='IMG'){const src=coverPhoto.currentSrc;if(src)document.documentElement.style.setProperty('--cover-ambient',`url("${src}")`);}else document.documentElement.style.setProperty('--cover-ambient','var(--photo-hero)');}
  syncCoverAmbient();if(coverPhoto?.tagName==='IMG')coverPhoto.addEventListener('load',syncCoverAmbient);
  function clearScene(){
    if(document.body.dataset.sceneReady==='false'&&!requestedScene)return;
    ++sceneToken;clearTimeout(sceneTimer);requestedScene=null;currentScene='hero';
    document.body.dataset.sceneReady='false';document.body.dataset.scene='hero';
    $('#scene-a').style.backgroundImage='none';$('#scene-b').style.backgroundImage='none';$('#scene-b').classList.remove('visible');
  }
  async function changeScene(id){
    if(!media.images.some(m=>m.id===id))return;
    if(requestedScene===id||(currentScene===id&&document.body.dataset.sceneReady==='true'))return;
    requestedScene=id;const token=++sceneToken;
    const im=new Image();im.src=photoURL(id);try{await im.decode();}catch{if(token===sceneToken)requestedScene=null;return;}
    if(token!==sceneToken)return;
    clearTimeout(sceneTimer);requestedScene=null;currentScene=id;
    const next=$('#scene-b'),base=$('#scene-a'),position=reading.backgrounds?.positions?.[id]||'50% 50%';
    next.style.backgroundPosition=position;next.style.backgroundImage=`url("${im.src}")`;
    document.body.dataset.scene=id;document.body.dataset.sceneReady='true';
    if(matchMedia('(prefers-reduced-motion: reduce)').matches||base.style.backgroundImage==='none'||!base.style.backgroundImage){base.style.backgroundImage=next.style.backgroundImage;base.style.backgroundPosition=position;next.classList.remove('visible');}
    else{next.classList.add('visible');sceneTimer=setTimeout(()=>{if(token===sceneToken){base.style.backgroundImage=next.style.backgroundImage;base.style.backgroundPosition=position;next.classList.remove('visible');}},640);}
  }
  function save() {
    try { localStorage.setItem(storeKey, JSON.stringify({people, done:[...done],budget:{premium:+$('#premium').value,driverIncluded:$('#driver-included').checked,options:Object.fromEntries(data.budget_options.map(o=>[o.id,$('#option-'+o.id).checked]))}})); }
    catch { storageOK = false; }
    if (!storageOK) $('#storage-note').textContent = '当前浏览器无法持久保存，清单在本次页面内仍可使用。';
  }
  function toast(text) {
    const t = $('#toast'); t.textContent = text; t.classList.add('visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('visible'), 2600);
  }
  async function copy(text, button) {
    let copied = false;
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(text); copied = true; } catch {}
    }
    if (!copied) {
      const area = document.createElement('textarea'); area.value = text;
      area.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:.01';
      (dialog.open ? dialog : document.body).append(area); area.select();
      try { copied = document.execCommand('copy'); } catch {}
      area.remove();
    }
    if (copied) {
      toast('已复制，可粘贴到地图或群聊');
      if (button) { const old = button.textContent; button.textContent = '已复制'; setTimeout(() => { if(button.isConnected)button.textContent = old; },1800); button.focus({preventScroll:true}); }
    } else {
      toast('请长按下方完整地址手动复制');
      if (dialog.open) $('.address', dialog)?.setAttribute('tabindex','0');
    }
  }
  function getHashDay() { const m = location.hash.match(/^#day-(\d+)(?:$|[?&])/); return m ? Math.min(8,Math.max(1,+m[1])) : null; }
  function setDay(n, {scroll=false, historyMode='none'} = {}) {
    day = Math.min(8, Math.max(1, n));
    $$('.daytab').forEach((tab, i) => {tab.setAttribute('aria-current', i+1===day?'step':'false');});
    const current = $('#day-'+day);
    if (historyMode !== 'none') {
      try { history[historyMode+'State']({day},'', '#day-'+day); } catch { location.hash='day-'+day; }
    }
    if (scroll) {
      navigating=true;navigationTarget=current;clearTimeout(navigationTimer);
      const instant=matchMedia('(prefers-reduced-motion: reduce)').matches;
      current.scrollIntoView({block:'start',behavior:instant?'instant':'smooth'});
      if(instant)requestAnimationFrame(finishNavigation);else navigationTimer=setTimeout(finishNavigation,1800);
      changeScene(dayScene(day));
    }
    const tab = $('.daytab[aria-current=step]');
    if (tab && $('.daytabs').scrollWidth > $('.daytabs').clientWidth) {
      const rail = $('.daytabs');
      const target=tab.getBoundingClientRect().left-rail.getBoundingClientRect().left+rail.scrollLeft-(rail.clientWidth-tab.clientWidth)/2;
      rail.scrollTo({left:target,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  }
  function focusTarget(target){
    const node=target.matches('article,section')?(target.querySelector('h2,h3,h4')||target):target;
    if(!node.matches('a,button,input,select,textarea'))node.setAttribute('tabindex','-1');
    node.focus({preventScroll:true});
  }
  function jumpAcross(target,trigger,label){
    if(!target)return;
    if(!trigger.id)trigger.id='from-'+(trigger.closest('[id]')?.id||'reader')+'-'+(trigger.dataset.readerTarget||trigger.dataset.crossTarget||'link');
    const origin={scrollY,focus:trigger.id,hash:location.hash,returnLabel:label};
    history.replaceState({...history.state,crossOrigin:origin},'');history.pushState({crossReturn:origin},'','#'+target.id);
    target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    requestAnimationFrame(()=>focusTarget(target));syncCrossReturn();
  }
  function syncCrossReturn(){const origin=history.state?.crossReturn;$('#cross-return').hidden=!origin;if(origin)$('#cross-return').textContent=origin.returnLabel||'回到刚才的食单';}
  function zoomMap(action){
    const viewport=$('#atlas-viewport'),canvas=$('.atlas-canvas'),host=$('#route-atlas');
    if(!viewport||!canvas)return;
    const levels=[1,1.5,2,3],index=levels.indexOf(mapZoom);
    const visible=$$('.atlas-svg').find(svg=>svg.getBoundingClientRect().width>0);
    const target=visible?.querySelector('[data-map-stop="'+selectedMapStop+'"] .map-hit');
    const area=canvas.getBoundingClientRect(),point=target?.getBoundingClientRect();
    const rx=point?(point.left+point.width/2-area.left)/area.width:.5;
    const ry=point?(point.top+point.height/2-area.top)/area.height:.5;
    mapZoom=action==='reset'?1:levels[Math.max(0,Math.min(levels.length-1,index+(action==='in'?1:-1)))];
    host.classList.toggle('is-map-zoomed',mapZoom>1);host.dataset.mapZoom=mapZoom;
    canvas.style.width=(mapZoom*100)+'%';
    $('[data-map-zoom="out"]').disabled=mapZoom===1;
    $('[data-map-zoom="in"]').disabled=mapZoom===3;
    $('#map-zoom-status').textContent=Math.round(mapZoom*100)+'%';
    requestAnimationFrame(()=>viewport.scrollTo({left:mapZoom===1?0:rx*canvas.getBoundingClientRect().width-viewport.clientWidth/2,top:mapZoom===1?0:ry*canvas.getBoundingClientRect().height-viewport.clientHeight/2,behavior:'instant'}));
  }
  function selectMap(dayNumber,stopId,{background=true,focus=false}={}){
    if(!atlas)return;
    const plan=atlas.days.find(d=>d.day===+dayNumber)||atlas.days[0];
    const stop=atlas.stops.find(s=>s.id===(stopId||plan.stop))||atlas.stops[0];
    selectedMapDay=plan.day;selectedMapStop=stop.id;
    const primary=stop.id===plan.stop,pid=primary?plan.pid:stop.pid;
    const place=data.places.find(p=>p.id===pid);mapScene=primary?plan.image:stop.image;
    $$('[data-map-day]').forEach(button=>{const active=+button.dataset.mapDay===plan.day;button.setAttribute('aria-selected',String(active));button.setAttribute('aria-pressed',String(active));button.tabIndex=active?0:-1;});
    $('#map-day').value=String(plan.day);
    $$('[data-map-stop]').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.mapStop===stop.id)));
    $$('[data-map-leg]').forEach(leg=>leg.classList.toggle('is-active',plan.legs.includes(leg.dataset.mapLeg)));
    const preview=$('#route-preview');preview.setAttribute('aria-labelledby','map-tab-'+plan.day);preview.dataset.day=plan.day;preview.dataset.stop=stop.id;
    $('#map-preview-day').textContent='D'+plan.day+' · '+(primary?plan.pace:stop.sub);
    $('#map-preview-title').textContent=primary?plan.title:stop.label+' · '+stop.sub;
    $('#map-preview-summary').textContent=primary?plan.summary:(place?.description?.intro||plan.summary).split('。')[0]+'。';
    const im=media.images.find(i=>i.id===mapScene),host=$('.map-preview-image');
    if(im&&host.dataset.image!==im.id){host.dataset.image=im.id;host.innerHTML=document.body.dataset.pageMode==='online'?`<img class="picture" data-image="${im.id}" src="${photoURL(im.id)}" alt="${escape(im.alt)}" decoding="async">`:`<div class="picture" role="img" data-image="${im.id}" aria-label="${escape(im.alt)}" style="--image:var(--photo-${im.id})"></div>`;}
    const link=$('#map-preview-place');link.href='#place-'+pid;link.dataset.place=pid;
    const itinerary=$('#map-preview-itinerary');itinerary.href='#day-'+plan.day;itinerary.dataset.day=plan.day;itinerary.textContent='看D'+plan.day+'完整行程';
    if(background){mapActive=true;changeScene(mapScene);preview.classList.remove('is-changing');requestAnimationFrame(()=>preview.classList.add('is-changing'));}
    if(focus)$('[data-map-day="'+plan.day+'"]').focus({preventScroll:true});
  }
  document.addEventListener('click', e => {
    const zoom=e.target.closest('[data-map-zoom]');
    if(zoom){zoomMap(zoom.dataset.mapZoom);return;}
    const mapStop=e.target.closest('[data-map-stop]');
    if(mapStop){e.preventDefault();const stop=atlas.stops.find(s=>s.id===mapStop.dataset.mapStop);if(stop)selectMap(stop.days.includes(selectedMapDay)?selectedMapDay:stop.days[0],stop.id);return;}
    const mapDay=e.target.closest('[data-map-day]');
    if(mapDay){selectMap(+mapDay.dataset.mapDay);return;}
    const stop=e.target.closest('[data-stop-target]');
    if(stop){e.preventDefault();const target=document.getElementById(stop.dataset.stopTarget);if(target){history.pushState({},'','#'+target.id);target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});focusTarget(target);syncCrossReturn();}return;}
    const reader=e.target.closest('[data-reader-target]');
    if(reader){e.preventDefault();if(reader.dataset.readerHotel)setHotel(+reader.dataset.readerHotel);jumpAcross(document.getElementById(reader.dataset.readerTarget),reader,reader.dataset.readerLabel||'回到刚才的行程');return;}
    const addressDay=e.target.closest('[data-address-day]');
    if(addressDay){e.preventDefault();$('#place-day').value=addressDay.dataset.addressDay;$('#place-type').value='';$('#place-search').value='';filterPlaces();jumpAcross($('#places'),addressDay,'回到刚才的行程');return;}
    const cross=e.target.closest('[data-cross-target]');
    if(cross){e.preventDefault();if(!cross.id)cross.id='from-'+cross.closest('.dish-card').id;jumpAcross(document.getElementById(cross.dataset.crossTarget),cross,'回到刚才的食单');return;}
    const alternativeLink=e.target.closest('a.inline-alternative');
    if(alternativeLink){const target=$(alternativeLink.getAttribute('href'));if(target){target.open=true;target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});e.preventDefault();}return;}
    const hotelLink=e.target.closest('[data-hotel]');
    if(hotelLink){setHotel(+hotelLink.dataset.hotel,hotelLink);changeScene(reading.hotel_images[+hotelLink.dataset.hotel]);return;}
    const groupLink=e.target.closest('[data-task-group]');
    if(groupLink){setTaskGroup(groupLink.dataset.taskGroup);return;}
    const scope=e.target.closest('[data-place-scope]');
    if(scope){followDayPlaces=scope.dataset.placeScope==='day';$('#place-day').value=followDayPlaces?String(day):'';$('#place-search').value='';filterPlaces();return;}
    const dayLink = e.target.closest('a[data-day],button[data-day]');
    if (dayLink) { e.preventDefault(); setDay(+dayLink.dataset.day,{scroll:true,historyMode:'push'});closeMenu();syncCrossReturn();return; }
    const placeLink = e.target.closest('[data-place]');
    if (placeLink) { e.preventDefault(); openPlace(placeLink.dataset.place,placeLink,{index:+(placeLink.dataset.placePhoto||0)}); return; }
    const photoLink = e.target.closest('[data-photo]');
    if (photoLink) { e.preventDefault();openStandalonePhoto(photoLink.dataset.photo,photoLink);return; }
    const copyBtn = e.target.closest('[data-copy-address]');
    if (copyBtn) { const p = data.places.find(x=>x.id===copyBtn.dataset.copyAddress); if(p)copy(p.name+'\n'+p.address,copyBtn); return; }
    const personBtn = e.target.closest('[data-people]');
    if (personBtn) { people=+personBtn.dataset.people;updateBudget();save();return; }
    const expand = e.target.closest('[data-expand-day]');
    if (expand) { const panel = $('#day-'+expand.dataset.expandDay); const items=$$('.action-detail',panel);const open=items.some(d=>!d.open);items.forEach(d=>d.open=open);expand.textContent=open?'收起当天步骤':'展开当天步骤';return; }
    const anchor = e.target.closest('.topnav a,.mobile-dock a');
    if(anchor){closeMenu();requestAnimationFrame(()=>{const target=document.getElementById(anchor.hash.slice(1));if(target)focusTarget(target);syncCrossReturn();});}
  });
  $$('.daytab').forEach(tab=>tab.addEventListener('keydown',e=>{
    let next;const focused=+tab.dataset.day;
    if(e.key==='ArrowRight')next=focused===8?1:focused+1;
    if(e.key==='ArrowLeft')next=focused===1?8:focused-1;
    if(e.key==='Home')next=1;if(e.key==='End')next=8;
    if(next){e.preventDefault();setDay(next,{scroll:true,historyMode:'push'});$('.daytab[aria-current=step]').focus({preventScroll:true});}
  }));
  $('#map-day').addEventListener('change',e=>selectMap(+e.target.value));
  $$('[data-map-day]').forEach(button=>button.addEventListener('keydown',e=>{let next,n=+button.dataset.mapDay;if(e.key==='ArrowRight')next=n===8?1:n+1;else if(e.key==='ArrowLeft')next=n===1?8:n-1;else if(e.key==='Home')next=1;else if(e.key==='End')next=8;if(next){e.preventDefault();selectMap(next,null,{focus:true});}}));
  $$('[data-map-stop]').forEach(node=>node.addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();node.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));}}));
  window.addEventListener('popstate',()=>routeHash(true));
  window.addEventListener('hashchange',()=>routeHash(false));
  function closeMenu(restore=false){const wasOpen=$('.topnav').classList.contains('open');$('.topnav').classList.remove('open');$('#menu-button').setAttribute('aria-expanded','false');if(restore&&wasOpen)$('#menu-button').focus({preventScroll:true});}
  function setHotel(n,trigger){
    selectedHotel=n;$$('.hotel-panel').forEach((p,i)=>{p.hidden=i!==n;p.classList.toggle('entering',i===n);});
    const selected=trigger||$('[data-hotel="'+n+'"]');
    $$('[data-hotel]').forEach(b=>b.setAttribute('aria-pressed',String(b===selected)));
    if(selected)$('#hotel-panel-'+n).setAttribute('aria-labelledby',selected.id);
  }
  function setTaskGroup(id){
    selectedTaskGroup=id;$$('.task-group').forEach(g=>g.hidden=g.id!=='task-group-'+id);
    $$('[data-task-group]').forEach(b=>{b.setAttribute('aria-selected',String(b.dataset.taskGroup===id));b.tabIndex=b.dataset.taskGroup===id?0:-1;});
  }
  $$('[data-task-group]').forEach(b=>b.addEventListener('keydown',e=>{
    const ids=reading.task_groups.map(g=>g.id);let i=ids.indexOf(selectedTaskGroup);
    if(e.key==='ArrowRight')i=(i+1)%ids.length;else if(e.key==='ArrowLeft')i=(i-1+ids.length)%ids.length;else if(e.key==='Home')i=0;else if(e.key==='End')i=ids.length-1;else return;
    e.preventDefault();setTaskGroup(ids[i]);$('[data-task-group="'+ids[i]+'"]').focus();
  }));
  $('#menu-button').addEventListener('click',()=>{const open=$('.topnav').classList.toggle('open');$('#menu-button').setAttribute('aria-expanded',String(open));if(open)($('.topnav a[aria-current=location]')||$('.topnav a')).focus({preventScroll:true});});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open)closeMenu(true);if(e.key==='Tab'&&$('.topnav').classList.contains('open')){const items=[$('#menu-button'),...$$('.topnav a')],i=items.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();items.at(-1).focus();}else if(!e.shiftKey&&i===items.length-1){e.preventDefault();items[0].focus();}}});
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.topbar'))closeMenu();});

  function showDialog(content, trigger, title) {
    if(!dialog.open){opener=trigger||document.activeElement;modalOrigin={y:scrollY,x:scrollX,scene:requestedScene||currentScene};}
    $('#modal-content').innerHTML=content;$('#modal-title').textContent=title;
    if(!dialog.open)dialog.showModal();$('#modal-close').focus({preventScroll:true});
  }
  function closeDialogUI(){
    if(!dialog.open)return;dialog.close();selectedPlace=null;
    if(modalOrigin){window.scrollTo(modalOrigin.x,modalOrigin.y);if(modalOrigin.scene==='hero')clearScene();else changeScene(modalOrigin.scene);}
    if(opener?.isConnected)opener.focus({preventScroll:true});
  }
  dialog.addEventListener('close',()=>{if(opener?.isConnected)opener.focus({preventScroll:true});if(modalOrigin)window.scrollTo(modalOrigin.x,modalOrigin.y);});
  function requestClose(){if(history.state?.placeModal||history.state?.photoModal){history.back();}else{closeDialogUI();if(location.hash.startsWith('#place-'))history.replaceState({},'', '#places');else if(location.hash.startsWith('#photo-'))history.replaceState({},'', '#top');}}
  $('#modal-close').addEventListener('click',requestClose);
  dialog.addEventListener('cancel',e=>{e.preventDefault();requestClose();});
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)requestClose();}});
  function galleryHTML(){
    const id=galleryIDs[photoIndex];const m=media.images.find(m=>m.id===id);if(!m)return '';
    const thumbs=galleryIDs.length>1?`<div class="gallery-thumbs" role="group" aria-label="选择地点视角">${galleryIDs.map((key,i)=>{const im=media.images.find(x=>x.id===key);return `<button data-gallery-index="${i}" aria-pressed="${i===photoIndex}" aria-label="视角${i+1}：${escape(im.angle||im.title)}"><img src="${photoURL(key)}" alt="" decoding="async" loading="lazy" draggable="false"><span>${i+1}</span></button>`;}).join('')}</div>`:'';
    return `<div class="local-gallery"><figure><div class="gallery-frame"><img class="modal-photo" src="${photoURL(id)}" alt="${escape(m.alt)}" decoding="async" draggable="false"></div><figcaption><strong>${escape(m.title)}</strong><span>${escape(m.angle||m.caption)}</span><details class="photo-provenance"><summary>图像主体与出处</summary><small>${m.source_url?'据实拍重绘':'原创生成示意'} · ${escape(m.actual_subject||m.generated_note||'景观或菜式参考')}</small>${m.source_url?`<a href="${escape(m.source_url)}" target="_blank" rel="noopener noreferrer">查看实拍出处</a>`:''}</details></figcaption></figure><div class="photo-nav"><button data-gallery-step="-1" ${photoIndex===0?'disabled':''}>上一视角</button><span tabindex="-1" role="status" aria-live="polite">${photoIndex+1} / ${galleryIDs.length}</span><button data-gallery-step="1" ${photoIndex===galleryIDs.length-1?'disabled':''}>下一视角</button></div>${thumbs}</div>`;
  }
  function placeContent(p){
    const desc=p.description||{};const refs=[...(desc.source_urls||[])];
    const prose=[['地点简介',desc.intro],['为什么选这里',desc.why],['正确入口',desc.entry||p.address],['现场提示',desc.onsite||p.note]].filter(x=>x[1]);
    const plan=desc.route_use;let add='';
    if(plan)add='<details class="optional-route"><summary>加站或替换，怎么接回原行程</summary>'+['decision_deadline','transfer','cost_note'].filter(k=>plan[k]).map(k=>`<p>${escape(plan[k])}</p>`).join('')+(plan.steps||[]).map(t=>`<p>${escape(typeof t==='string'?t:t.detail||JSON.stringify(t))}</p>`).join('')+'</details>';
    return `${galleryHTML()}<div class="place-detail-heading"><span class="kicker">${escape(p.area)} · ${p.optional?'顺路加站 / 可替换':'原计划停留'}</span><h2>${escape(p.name)}</h2></div><div class="address-block"><p class="address">${escape(p.address)}</p><div class="modal-actions"><button class="btn" data-copy-address="${escape(p.id)}">复制地址</button><a class="text-link" href="${escape(p.links[0].url)}" data-amap-place="${escape(p.id)}" target="_self" rel="noopener noreferrer">高德地图</a></div></div><div class="place-prose">${prose.map(([h,v])=>`<section><h3>${h}</h3><p>${escape(v)}</p></section>`).join('')}</div>${add}<p class="gallery-notice">${escape(p.gallery_notice||'')}</p><details class="detail-sources"><summary>资料出处</summary>${desc.source_note?`<p>${escape(desc.source_note)}</p>`:''}${refs.map(url=>`<a class="text-link" href="${escape(url)}" target="${/^https:\/\/(?:uri\.|ditu\.|www\.)?amap\.com(?:\/|$)/i.test(url)?'_self':'_blank'}" rel="noopener noreferrer">查看地点资料</a>`).join('')}</details>`;
  }
  function openPlace(id,trigger,{fromRoute=false,index=0}={}){
    const p=data.places.find(x=>x.id===id);if(!p)return;
    if(fromRoute&&!dialog.open&&!history.state?.placeModal&&!modalOrigin){
      $('#place-day').value='';$('#place-type').value='';$('#place-search').value='';filterPlaces();
      const card=document.getElementById('place-'+id);card?.scrollIntoView({block:'start'});trigger=card?.querySelector('[data-place]');
    }
    selectedPlace=id;galleryIDs=p.gallery||[];photoIndex=Math.min(Math.max(0,index),Math.max(0,galleryIDs.length-1));
    if(!fromRoute&&!dialog.open){history.pushState({placeModal:true,place:id,photo:photoIndex},'', '#place-'+id+(photoIndex?'?photo='+photoIndex:''));}
    showDialog(placeContent(p),trigger,'地点详情 · 关闭回到刚才');
    if(galleryIDs[photoIndex])changeScene(galleryIDs[photoIndex]);
  }
  function openStandalonePhoto(id,trigger,{fromRoute=false}={}){if(!media.images.some(m=>m.id===id))return;if(!fromRoute&&!dialog.open)history.pushState({photoModal:true,photo:id},'','#photo-'+id);selectedPlace=null;galleryIDs=[id];photoIndex=0;showDialog(galleryHTML(),trigger,'看图 · 关闭回到刚才');changeScene(id);}
  function stepGallery(step){const next=Math.min(galleryIDs.length-1,Math.max(0,photoIndex+step));if(next===photoIndex)return;photoIndex=next;
    const block=$('.local-gallery',dialog);const keep=dialog.scrollTop;block.outerHTML=galleryHTML();dialog.scrollTop=keep;
    if(selectedPlace){history.replaceState({...history.state,photo:photoIndex},'', '#place-'+selectedPlace+'?photo='+photoIndex);changeScene(galleryIDs[photoIndex]);}
    const button=$('[data-gallery-step="'+step+'"]',dialog);if(button&&!button.disabled)button.focus({preventScroll:true});else $('.photo-nav>span',dialog).focus({preventScroll:true});
    animateGallery();
  }
  function animateGallery(){const photo=$('.modal-photo',dialog);if(photo&&!matchMedia('(prefers-reduced-motion: reduce)').matches)photo.animate([{opacity:.35,transform:'scale(1.012)'},{opacity:1,transform:'scale(1)'}],{duration:260,easing:'ease-out'});}
  dialog.addEventListener('click',e=>{const button=e.target.closest('[data-gallery-step]');if(button)stepGallery(+button.dataset.galleryStep);const thumb=e.target.closest('[data-gallery-index]');if(thumb){stepGallery(+thumb.dataset.galleryIndex-photoIndex);$('[data-gallery-index="'+photoIndex+'"]',dialog)?.focus({preventScroll:true});}});
  dialog.addEventListener('keydown',e=>{if(!galleryIDs.length)return;if(e.key==='ArrowRight'){e.preventDefault();stepGallery(1);}if(e.key==='ArrowLeft'){e.preventDefault();stepGallery(-1);}});
  let swipeX=null;dialog.addEventListener('pointerdown',e=>{swipeX=e.target.closest('.modal-photo')?e.clientX:null;});dialog.addEventListener('pointercancel',()=>swipeX=null);dialog.addEventListener('pointerup',e=>{if(swipeX!==null){const dx=e.clientX-swipeX;swipeX=null;if(Math.abs(dx)>50)stepGallery(dx<0?1:-1);}});
  function routeHash(fromPop=false){
    syncCrossReturn();
    if(location.hash==='#top'&&!dialog.open){navigating=false;navigationTarget=null;clearTimeout(navigationTimer);clearScene();return;}
    const match=location.hash.match(/^#place-([^?]+)(?:\?photo=(\d+))?/);
    if(match){openPlace(decodeURIComponent(match[1]),null,{fromRoute:true,index:+(match[2]||0)});return;}
    const photo=location.hash.match(/^#photo-([^?]+)$/);if(photo){openStandalonePhoto(decodeURIComponent(photo[1]),null,{fromRoute:true});return;}
    const wasDialog=dialog.open;if(wasDialog){closeDialogUI();return;}
    const n=getHashDay();if(n){setDay(n);if(fromPop)document.getElementById('day-'+n).scrollIntoView({block:'start'});changeScene(dayScene(n));}
    if(fromPop&&history.state?.crossOrigin){
      const origin=history.state.crossOrigin;
      $('#cross-return').hidden=true;
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        window.scrollTo(0,origin.scrollY);
        document.getElementById(origin.focus)?.focus({preventScroll:true});
      }));
    }
    requestAnimationFrame(syncReadingPosition);
  }
  $('#cross-return')?.addEventListener('click',()=>history.back());

  function filterPlaces(){
    const text=$('#place-search').value.trim().toLocaleLowerCase();const chosenDay=+$('#place-day').value;const category=$('#place-type').value;let count=0;
    data.places.forEach(p=>{const show=(!chosenDay||p.days.includes(chosenDay))&&(!category||p.category===category)&&(!text||(p.name+p.area+p.address+p.note).toLocaleLowerCase().includes(text));$('#place-'+p.id).hidden=!show;if(show)count++;});
    $('#place-count').textContent=`找到 ${count} / ${data.places.length} 个地点`;
    $('#place-empty').hidden=count>0;
    $('#place-day-label').textContent=chosenDay?'D'+String(chosenDay).padStart(2,'0'):'全程';
    $$('[data-place-scope]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.placeScope===(chosenDay?'day':'all'))));
    const sequence=$('#place-sequence');sequence.innerHTML='';
    if(chosenDay && !text && !category){
      const stops=[];const visit=route.days[chosenDay-1];
      const record=(id,time,meaning)=>{
        if(!id)return;let s=stops.at(-1);
        if(s?.id!==id){s={id,time,meaning};stops.push(s);}
        if(meaning==='出发')s.departure=time;
      };
      for(const item of visit.items){
        if(item.kind==='transport'){
          record(item.from_id||item.place_id,item.start,'出发');
          record(item.to_id,item.end,'抵达');
        }else record(item.place_id,item.start,item.id==='d6-sunrise'?'可选日出':'停留');
      }
      const seen=new Set();const rank=new Map();
      stops.forEach((s,i)=>{const p=data.places.find(p=>p.id===s.id);if(!p)return;if(!rank.has(p.id))rank.set(p.id,i);const short=p.name.replace(/住宿片区|游客中心|接待入口|公共道路许可停车点/g,'').replace(/（.*?）/g,'');const returned=seen.has(p.id);seen.add(p.id);const moment=`${s.time} ${s.meaning}`+(s.departure&&s.departure!==s.time?` / ${s.departure}出发`:'');sequence.insertAdjacentHTML('beforeend',`<li><button data-place="${escape(p.id)}" class="${returned?'return-stop':''}"><b>${String(i+1).padStart(2,'0')}</b><span><small>${escape(moment)}</small>${escape(short)}${returned?' · 返回':''}</span></button></li>`);});
      data.places.forEach(p=>$('#place-'+p.id).style.order=rank.has(p.id)?rank.get(p.id):99);
    }else data.places.forEach(p=>$('#place-'+p.id).style.order='');
    if($('#places').getBoundingClientRect().top<innerHeight&&$('#places').getBoundingClientRect().bottom>180&&!dialog.open)changeScene(placesScene());
  }
  function placesScene(){
    const shown=data.places.filter(p=>!$('#place-'+p.id).hidden);
    if(shown.length===1&&shown[0].gallery?.length)return shown[0].gallery[0];
    const chosen=+$('#place-day').value;
    return chosen?dayScene(chosen):dayScene(day);
  }
  ['place-search','place-day','place-type'].forEach(id=>$('#'+id).addEventListener(id==='place-search'?'input':'change',()=>{if(id==='place-search'&&$('#place-search').value.trim()){$('#place-day').value='';followDayPlaces=false;}if(id==='place-day')followDayPlaces=false;filterPlaces();}));
  $('#clear-places').addEventListener('click',()=>{followDayPlaces=false;$('#place-search').value='';$('#place-day').value='';$('#place-type').value='';filterPlaces();$('#place-search').focus();});
  function calcBudget(){
    const premium=+$('#premium').value/100;const included=$('#driver-included').checked;
    const rows=route.budget.map(b=>{
      const unit=b.basis==='group'?1:b.basis==='per_person'?people:b.quantity;
      const mult=(b.id==='flight'||b.id==='hotel')?1+premium:1;
      const zero=b.id==='driver'&&included;
      const low=zero?0:+b.amount*unit*mult;const high=zero?0:+b.amount_max*unit*mult;
      return {...b,low,high,mid:(low+high)/2};
    });
    const extras=data.budget_options.reduce((sum,o)=>sum+($('#option-'+o.id).checked?o.amount*people:0),0);
    const low=rows.reduce((a,b)=>a+b.low,0)+extras,high=rows.reduce((a,b)=>a+b.high,0)+extras;
    const mid=(low+high)/2;return {rows,low,high,mid,extras,total:mid*1.1,per:mid*1.1/people};
  }
  function updateBudget(){
    const b=calcBudget();
    $$('[data-people]').forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.dataset.people===people)));
    $('#per-person').textContent=money(b.per);$('#budget-range').textContent=`参考范围 ¥${money(b.low*1.1/people)}–${money(b.high*1.1/people)} / 人，已留10%机动`;
    $('#budget-total').textContent='¥'+money(b.total);$('#budget-count').textContent=people;
    $('#premium-value').textContent=$('#premium').value+'%';
    b.rows.forEach(r=>{$('#money-'+r.id).textContent='¥'+money(r.mid);if(r.id==='driver')$('#budget-row-driver').style.opacity=r.mid===0?'.5':'1';});
    $('#money-options').textContent='¥'+money(b.extras);$('#money-buffer').textContent='¥'+money(b.mid*.1);
    $('#budget-person-note').textContent=people===5?'5人仍住3间双床（2+2+1），房费全团均摊；单住补差可内部另约。':'6人住3间双床，每间2人；司机食宿不占游客房。';
    const transit=b.rows.filter(r=>['flight','sichuan-car','northwest-car','driver'].includes(r.id)).reduce((a,r)=>a+r.mid,0);
    const stay=b.rows.find(r=>r.id==='hotel').mid;const food=b.rows.find(r=>r.id==='meals').mid;const other=b.mid-transit-stay-food;
    [transit,stay,food,other].forEach((v,i)=>$('#bar-'+i).style.width=(v/b.mid*100)+'%');
    [transit,stay,food,other].forEach((v,i)=>$('#cost-'+['transit','stay','food','other'][i]).textContent='¥'+money(v/people));
    $('#cost-buffer').textContent='¥'+money(b.mid*.1/people);
  }
  const d7Original=Object.fromEntries(route.days[6].items.map(it=>[it.id,JSON.parse(JSON.stringify(it))]));
  function applyD7Plan(mode){
    if(!['rest','museum','riyue'].includes(mode))mode='rest';
    const plan=refinement.d7_variants?.[mode];
    $$('input[name="d7-plan"]').forEach(i=>i.checked=i.value===mode);
    const summaries={rest:'08:30直返西宁，午餐后入住休息；不加山景或赶馆。',museum:'07:00早餐，08:00出发；13:30入馆为目标，取消日月山。',riyue:'08:30出发，日月山近处短停；天气不佳直接返城。'};
    $('#d7-plan-summary').textContent=(plan?.summary||summaries[mode])+' '+(plan?.decision||'D6晚确认，遇风雨或身体不适调整。');
    const overrides=plan?.overrides||{};
    for(const [id,original]of Object.entries(d7Original)){
      const item={...original,...(id==='d7-breakfast'?plan?.breakfast:{}),...overrides[id]},article=document.getElementById(id);
      if(!article)continue;
      $('time',article).innerHTML='<span>'+escape(item.start)+'</span><small>–'+escape(item.end)+'</small>';$('h4',article).textContent=item.title;
      $('.full-summary',article).textContent=item.detail;
      const list=$('.detail-body>ol',article);if(list)list.innerHTML=(item.steps||[]).map(s=>`<li><strong>${escape(s.label)}</strong><p>${escape(s.detail)}</p></li>`).join('');
      const link=$('.stop-top [data-place]',article),pid=item.to_id||item.place_id;
      if(link&&pid){link.dataset.place=pid;link.href='#place-'+pid;}
      const routeLine=$('.transfer-route',article);if(routeLine)routeLine.hidden=mode==='riyue';
    }
    $('#day-7').dataset.plan=mode;
    const order=plan?.item_order||Object.keys(d7Original),agenda=$('#day-7 .day-agenda');
    order.forEach(id=>{const item=document.getElementById(id);if(item)agenda.append(item);});
    const stopline=$('#day-7 .day-stopline');
    if(stopline){const stops=mode==='museum'?[['d7-mountain','08:00','直返西宁'],['d7-museum','13:30','藏文化博物院'],['d7-city','17:00','酒店入住']]:mode==='riyue'?[['d7-mountain','11:00','日月山短停'],['d7-city','15:00','酒店入住']]:[['d7-mountain','08:30','直返西宁'],['d7-city','14:30','酒店入住']];stopline.innerHTML=stops.map(([id,time,label])=>`<a href="#${id}" data-stop-target="${id}"><time>${time}</time><span>${label}</span></a>`).join('');}
  }
  function planFromBudget(){return $('#option-museum').checked?'museum':$('#option-riyue').checked?'riyue':'rest';}
  $$('input[name="d7-plan"]').forEach(input=>input.addEventListener('change',()=>{if(!input.checked)return;$('#option-museum').checked=input.value==='museum';$('#option-riyue').checked=input.value==='riyue';applyD7Plan(input.value);updateBudget();save();}));
  ['premium','driver-included',...data.budget_options.map(o=>'option-'+o.id)].forEach(id=>$('#'+id).addEventListener(id==='premium'?'input':'change',()=>{
    if(id==='option-museum' && $('#option-museum').checked && $('#option-riyue').checked){$('#option-riyue').checked=false;toast('博物院需D7早返城，已取消日月山预算');}
    if(id==='option-riyue' && $('#option-riyue').checked && $('#option-museum').checked){$('#option-museum').checked=false;toast('D7保留日月山，已取消博物院预算');}
    applyD7Plan(planFromBudget());updateBudget();save();
  }));
  $('#reset-budget').addEventListener('click',()=>{people=6;$('#premium').value='0';$('#driver-included').checked=false;data.budget_options.forEach(o=>$('#option-'+o.id).checked=o.checked);applyD7Plan(planFromBudget());updateBudget();save();toast('已恢复6人基础预算');});
  function updateChecklist(){
    $$('.task input').forEach(i=>i.checked=done.has(i.dataset.task));
    const count=data.checklist.filter(t=>done.has(t.id)).length;
    $('#task-count').textContent=count;$('#task-progress').style.width=(count/data.checklist.length*100)+'%';
    $('#check-progressbar').setAttribute('aria-valuenow',count);
    $('#check-progressbar').setAttribute('aria-valuetext',`${count}项已完成，共${data.checklist.length}项`);
    $('#task-status').textContent=count===data.checklist.length?'行前清单全部完成':'按优先级逐项准备';
    reading.task_groups.forEach(g=>{const n=g.ids.filter(id=>done.has(id)).length;$('[data-group-count="'+g.id+'"]').textContent=n+'/'+g.ids.length;});
  }
  $$('.task input').forEach(i=>i.addEventListener('change',()=>{if(i.checked)done.add(i.dataset.task);else done.delete(i.dataset.task);updateChecklist();save();if(done.size===data.checklist.length)toast('准备齐了，祝一路平安');}));
  $('#reset-checklist').addEventListener('click',()=>{done.clear();updateChecklist();save();toast('已清空此浏览器中的行前勾选');});

  function minutes(v){if(!/^\d{2}:\d{2}$/.test(v))return null;const [h,m]=v.split(':').map(Number);return h<24&&m<60?h*60+m:null;}
  function clock(v){const offset=Math.floor(v/1440);const n=((v%1440)+1440)%1440;return(offset<0?'前一天 ':offset>0?'次日 ':'')+String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
  function updateReturn(){
    const departure=minutes($('#return-flight').value),landing=minutes($('#return-landing').value);
    if(departure===null||landing===null){$('#return-risk').textContent='请完整填写票面起飞和落地时间；未填前不能计算。';['leave','airport','pickup','home'].forEach(id=>$('#return-'+id).textContent='—');return;}
    let arrival=landing;if(arrival<departure)arrival+=1440;
    const checkin=+$('#return-checkin').value===150?150:120;
    const leave=departure-90-checkin,airport=departure-checkin,pickup=arrival+60,home=pickup+180;
    $('#return-leave').textContent=clock(leave);$('#return-airport').textContent=clock(airport);$('#return-pickup').textContent=clock(pickup);$('#return-home').textContent=clock(home);
    const risks=[];if(leave<0)risks.push('需前一晚离开酒店，应换较晚航班或另评机场住宿。');else if(leave<360)risks.push('需清晨出发，提前确认早餐打包与司机休息。');
    if(home>1350)risks.push('预计超过22:30回自贡，优先换早班；延误过晚可机场附近加住，行程会延长。');
    if(arrival-departure<60||arrival-departure>240)risks.push('输入的飞行时长不符合本线常见直飞范围，请核对票面日期、机场和是否转机。');
    $('#return-risk').textContent=risks.length?risks.join(' '):'当前输入可按当日回自贡规划；遇航班延误要以实际到达重算。以上是接驳倒推，不查询或保证航班。';
  }
  ['return-flight','return-landing','return-checkin'].forEach(id=>$('#'+id).addEventListener(id==='return-checkin'?'change':'input',updateReturn));
  $('#reset-return').addEventListener('click',()=>{$('#return-flight').value='13:00';$('#return-landing').value='15:00';$('#return-checkin').value='120';updateReturn();toast('已恢复13:00起飞的演示');});
  function download(name,text,type='text/plain;charset=utf-8'){
    const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('已生成下载文件');
  }
  async function saveOffline(e,lite=false){
    if(document.body.dataset.pageMode==='online'){
      const button=e.currentTarget,label=button.textContent;button.disabled=true;button.textContent='正在准备离线版…';
      try{
        const response=await fetch((lite?'offline-lite':'offline')+'/manifest.json');if(!response.ok)throw Error('download');const manifest=await response.json();
        let completed=0;
        const chunks=await Promise.all(manifest.parts.map(async part=>{const r=await fetch(part.url);if(!r.ok)throw Error('download');const bytes=await r.arrayBuffer();if(bytes.byteLength!==part.bytes)throw Error('size');if(crypto.subtle){const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');if(hash!==part.sha256)throw Error('hash');}completed++;button.textContent=`正在准备 ${completed}/${manifest.parts.length}`;return bytes;}));
        const blob=new Blob(chunks,{type:'text/html;charset=utf-8'});if(blob.size!==manifest.bytes)throw Error('size');
        download(manifest.filename,blob,'text/html;charset=utf-8');toast(lite?'轻量随行版已准备好':'完整离线版已准备好');
      }catch{toast('暂时无法保存，请联网后再试');}
      finally{button.disabled=false;button.textContent=label;}
      return;
    }
    try{
      if(!window.__originalHTML){const r=await fetch(location.href.split('#')[0]);if(!r.ok)throw Error();window.__originalHTML=await r.text();}
      download('山湖之间-自贡往返青甘八日.html',window.__originalHTML,'text/html;charset=utf-8');
    }catch{
      const clone=document.documentElement.cloneNode(true);clone.classList.remove('js-enabled');clone.querySelectorAll('.day-panel,.place-card,.hotel-panel,.task-group').forEach(n=>n.removeAttribute('hidden'));clone.querySelectorAll('.reveal').forEach(n=>n.classList.remove('pending'));clone.querySelector('#detail-dialog')?.removeAttribute('open');
      clone.querySelectorAll('.task input').forEach(i=>{i.removeAttribute('checked');});
      clone.querySelector('#toast')?.classList.remove('visible');
      clone.querySelector('.topnav')?.classList.remove('open');
      clone.querySelectorAll('#scene-a,#scene-b').forEach(node=>{node.removeAttribute('style');node.classList.remove('visible');});
      const body=clone.querySelector('body');body.dataset.sceneReady='false';body.dataset.scene='hero';
      const modal=clone.querySelector('#modal-content');if(modal)modal.innerHTML='';
      download('山湖之间-自贡往返青甘八日.html','<!DOCTYPE html>\n'+clone.outerHTML,'text/html;charset=utf-8');
    }
  }
  $('#download-html').addEventListener('click',e=>saveOffline(e));
  $('#download-lite').addEventListener('click',e=>saveOffline(e,true));
  $('#print-plan').addEventListener('click',()=>window.print());
  $('#copy-contract').addEventListener('click',e=>copy(data.transport_contract,e.currentTarget));
  let printOpen=[];
  window.addEventListener('beforeprint',()=>{if(printOpen.length)return;printOpen=$$('details').map(d=>[d,d.open]);printOpen.forEach(([d])=>d.open=true);});
  window.addEventListener('afterprint',()=>{printOpen.forEach(([d,v])=>d.open=v);printOpen=[];});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if('IntersectionObserver' in window && !reduce.matches){
    const observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){e.target.classList.remove('pending');e.target.classList.add('shown');observer.unobserve(e.target);}},{threshold:.06});
    $$('.reveal').forEach(el=>{if(el.getBoundingClientRect().top>innerHeight){el.classList.add('pending');observer.observe(el);}});
  }
  let scrollTick=false;
  function finishNavigation(){clearTimeout(navigationTimer);navigating=false;navigationTarget=null;syncReadingPosition();}
  function arrivedAtDay(){return navigationTarget&&Math.abs(navigationTarget.getBoundingClientRect().top-parseFloat(getComputedStyle(navigationTarget).scrollMarginTop))<4;}
  function syncReadingPosition(){
    $('.topbar').classList.toggle('is-scrolled',scrollY>Math.min(180,$('#top').offsetHeight*.3));
    const total=document.documentElement.scrollHeight-innerHeight;
    $('#reading-progress').style.transform='scaleX('+(total>0?Math.min(1,Math.max(0,scrollY/total)):0)+')';
    if(dialog.open||navigating)return;
    const probe=Math.min(innerHeight*.45,parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mast-height'))+parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--day-rail-height'))+25);
    const sections=$$('main>section,main>.season,body>.footer');const contains=el=>{const b=el.getBoundingClientRect();return b.top<=probe&&b.bottom>probe;};
    const current=sections.find(contains);
    if(current)$$('.topnav a,.mobile-dock a').forEach(a=>{const active=a.hash==='#'+current.id;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});
    if(current?.id==='top'){clearScene();return;}
    if(!current)return;
    let scene=current.dataset.scene||reading.backgrounds?.section_images?.[current.id]||(current.classList.contains('season')?'hero':current.classList.contains('footer')?'xining':null);
    if(current.id==='overview'&&mapActive){const rect=$('#route-atlas').getBoundingClientRect();if(rect.bottom>probe&&rect.top<innerHeight)scene=mapScene;}
    if(current.id==='itinerary'){
      const panel=$$('.day-panel').find(contains);if(panel){if(+panel.id.slice(4)!==day)setDay(+panel.id.slice(4));scene=panel.dataset.scene;}else scene=dayScene(day);
    }else if(current.id==='explore'||current.id==='food'){
      const groups=$$(current.id==='explore'?'.city-explore':'.food-city',current);
      const group=groups.find(contains)||groups.filter(el=>el.getBoundingClientRect().top<=probe).at(-1)||groups[0];
      if(group){scene=group.dataset.scene;if(current.id==='explore')$$('.city-index a').forEach(a=>{if(a.getAttribute('href')==='#'+group.id)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});}
    }else if(current.id==='stay')scene=$('.hotel-panel:not([hidden])')?.dataset.scene;
    else if(current.id==='places')scene=placesScene();
    if(scene)changeScene(scene);
  }
  window.addEventListener('scroll',()=>{if(scrollTick)return;scrollTick=true;requestAnimationFrame(()=>{scrollTick=false;if(navigating&&arrivedAtDay())finishNavigation();else syncReadingPosition();});},{passive:true});
  window.addEventListener('scrollend',()=>{if(navigating&&arrivedAtDay())finishNavigation();},{passive:true});
  for(const event of ['wheel','touchstart'])window.addEventListener(event,()=>{navigating=false;navigationTarget=null;clearTimeout(navigationTimer);},{passive:true});
  document.documentElement.classList.add('js-enabled');
  function measureNavigation(){document.body.classList.toggle('large-text',parseFloat(getComputedStyle(document.documentElement).fontSize)>=24);document.documentElement.style.setProperty('--dock-height',$('.mobile-dock').getBoundingClientRect().height+'px');document.documentElement.style.setProperty('--mast-height',$('.topbar').getBoundingClientRect().height+'px');document.documentElement.style.setProperty('--day-rail-height',$('.daytabs').getBoundingClientRect().height+'px');}
  if('ResizeObserver'in window){const observer=new ResizeObserver(()=>{measureNavigation();});observer.observe($('.topbar'));observer.observe($('.daytabs'));observer.observe($('.mobile-dock'));}else window.addEventListener('resize',measureNavigation);
  measureNavigation();
  const budgetSaved=persisted.budget;
  if(budgetSaved&&typeof budgetSaved==='object'){
    $('#premium').value=String(Math.min(50,Math.max(0,Math.round((+budgetSaved.premium||0)/5)*5)));
    $('#driver-included').checked=budgetSaved.driverIncluded===true;
    data.budget_options.forEach(o=>{if(typeof budgetSaved.options?.[o.id]==='boolean')$('#option-'+o.id).checked=budgetSaved.options[o.id];});
    if($('#option-museum').checked&&$('#option-riyue').checked)$('#option-riyue').checked=false;
  }
  $('#place-day').value=String(getHashDay()||1);
  setDay(getHashDay() || 1);setHotel(0);setTaskGroup('booking');filterPlaces();applyD7Plan(planFromBudget());updateBudget();updateChecklist();updateReturn();save();
  selectMap(getHashDay()||1,null,{background:false});
  if(location.hash.startsWith('#place-')||location.hash.startsWith('#photo-'))routeHash();else if(getHashDay())requestAnimationFrame(()=>{$('#day-'+day).scrollIntoView({block:'start'});changeScene(dayScene(day));});else requestAnimationFrame(syncReadingPosition);
  const mapPaint=$('#atlas-map-paint');
  if(mapPaint?.dataset.src){
    const loadMap=()=>{if(!mapPaint.dataset.src)return;mapPaint.setAttribute('href',mapPaint.dataset.src);delete mapPaint.dataset.src;mapPaint.dataset.loaded='true';};
    if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){loadMap();observer.disconnect();}},{rootMargin:'180px'});observer.observe($('#atlas-viewport'));}else loadMap();
  }
  window.__shanhu={get day(){return day;},get people(){return people;},calcBudget,copy,toast,changeScene,renderPicture:(host,id,cls)=>{let pic=host.querySelector('.picture');if(pic?.dataset.image===id)return;const m=media.images.find(m=>m.id===id);if(!m)return;if(document.body.dataset.pageMode==='online'){if(!pic||pic.tagName!=='IMG'){pic=document.createElement('img');host.prepend(pic);}pic.className='picture '+cls;pic.dataset.image=id;pic.alt=m.alt;pic.decoding='async';pic.src=m.url;if(m.srcset){pic.srcset=m.srcset;pic.sizes='(max-width:760px) 100vw, 420px';}}else{if(!pic){pic=document.createElement('div');host.prepend(pic);}pic.className='picture '+cls;pic.dataset.image=id;pic.setAttribute('role','img');pic.setAttribute('aria-label',m.alt);pic.style.setProperty('--image','var(--photo-'+id+')');}}};
})();
