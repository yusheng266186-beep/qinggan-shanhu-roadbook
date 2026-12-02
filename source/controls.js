/* Progressive select-only comboboxes. Native fields remain the source of truth. */
(() => {
 'use strict';
 const records=[],bySelect=new Map(),reduce=matchMedia('(prefers-reduced-motion:reduce)');
 const popup=document.createElement('div');popup.className='rb-picker';popup.hidden=true;
 const topLayer=typeof popup.showPopover==='function';if(topLayer)popup.setAttribute('popover','manual');
 const head=document.createElement('div');head.className='rb-picker-head';head.setAttribute('aria-hidden','true');
 const title=document.createElement('span'),count=document.createElement('span');head.append(title,count);
 const list=document.createElement('div');list.className='rb-picker-list';list.id='rb-select-options';list.setAttribute('role','listbox');popup.append(head,list);document.body.append(popup);
 let active=null,index=-1,typeBuffer='',typeAt=0,serial=0,anchorTop=0;
 const choices=r=>[...r.select.options].map((o,i)=>({text:o.label||o.textContent,value:o.value,disabled:o.disabled||o.closest('optgroup')?.disabled,hidden:o.hidden,index:i}));
 function sync(r){
  const selected=r.select.selectedOptions[0];r.value.textContent=selected?.label||selected?.textContent||'';
  r.button.disabled=r.select.disabled;r.button.setAttribute('aria-disabled',String(r.select.disabled));
  r.button.title=r.value.textContent;
  if(active===r){if(r.select.disabled){close(false);return;}render();position();}
 }
 function syncAll(){for(const r of records)sync(r);for(const e of document.querySelectorAll('input[type=range]')){const min=+e.min||0,max=+e.max||100;e.style.setProperty('--range-fill',100*(+e.value-min)/(max-min)+'%');}}
 function close(focus=false){
  if(!active)return;const r=active;active=null;r.button.setAttribute('aria-expanded','false');r.button.removeAttribute('aria-activedescendant');
  if(topLayer&&popup.matches(':popover-open'))popup.hidePopover();popup.hidden=true;delete popup.dataset.motion;typeBuffer='';
  if(focus)r.button.focus({preventScroll:true});
 }
 function visibleRows(){return choices(active).filter(o=>!o.hidden);}
 function ensureVisible(){const option=list.querySelector(`[data-index="${index}"]`);if(!option)return;
  const y=option.offsetTop,h=option.offsetHeight;if(y<list.scrollTop)list.scrollTop=y;else if(y+h>list.scrollTop+list.clientHeight)list.scrollTop=y+h-list.clientHeight;
 }
 function highlight(next){
  if(!active)return;const enabled=visibleRows().filter(o=>!o.disabled);if(!enabled.length)return;
  index=enabled.find(o=>o.index===next)?.index??enabled[0].index;
  for(const node of list.children)node.classList.toggle('is-active',+node.dataset.index===index);
  active.button.setAttribute('aria-activedescendant',`rb-select-option-${index}`);ensureVisible();
 }
 function move(delta){const enabled=visibleRows().filter(o=>!o.disabled),i=enabled.findIndex(o=>o.index===index);highlight(enabled[Math.max(0,Math.min(enabled.length-1,i+delta))]?.index);}
 function render(){
  if(!active)return;const rows=visibleRows(),selected=active.select.selectedIndex;
  title.textContent=active.name;count.textContent=String(rows.findIndex(o=>o.index===selected)+1).padStart(2,'0')+' / '+String(rows.length).padStart(2,'0');
  list.replaceChildren();list.setAttribute('aria-label',active.name);
  for(const row of rows){const option=document.createElement('div');option.className='rb-picker-option';option.id='rb-select-option-'+row.index;option.dataset.index=row.index;option.setAttribute('role','option');option.setAttribute('aria-selected',String(row.index===selected));if(row.disabled)option.setAttribute('aria-disabled','true');option.textContent=row.text;list.append(option);}
  highlight(index>=0?index:selected);
 }
 function position(){
  if(!active)return;const rect=active.button.getBoundingClientRect(),view=window.visualViewport;
  const vw=view?.width||innerWidth,vh=view?.height||innerHeight,vx=view?.offsetLeft||0,vy=view?.offsetTop||0;
  const dock=document.querySelector('.mobile-dock')?.getBoundingClientRect(),mast=document.querySelector('.topbar')?.getBoundingClientRect();
  const low=vy+8+(mast&&mast.bottom>vy&&mast.top<=vy?mast.height:0),high=vy+vh-8-(dock&&dock.height&&dock.top<vy+vh?dock.height:0);
  const below=Math.max(0,high-rect.bottom-6),above=Math.max(0,rect.top-6-low),compact=Math.max(below,above)<160;
  const side=compact?'sheet':below>=Math.min(220,above)?'below':'above',available=compact?vh-24:side==='below'?below:above;
  const width=Math.min(vw-24,Math.max(rect.width,Math.min(300,vw-24)));
  popup.style.width=width+'px';popup.style.maxHeight=Math.min(380,available)+'px';popup.style.left=Math.min(vx+vw-width-12,Math.max(vx+12,rect.left))+'px';
  const height=popup.getBoundingClientRect().height;popup.dataset.side=side;
  popup.style.top=(compact?vy+(vh-height)/2:side==='below'?rect.bottom+6:rect.top-6-height)+'px';
  anchorTop=rect.top;
 }
 function open(r){
  if(r.select.disabled)return;if(active===r){close(true);return;}close(false);active=r;index=r.select.selectedIndex;typeBuffer='';
  r.button.setAttribute('aria-expanded','true');popup.hidden=false;popup.dataset.motion=reduce.matches?'off':'on';
  if(topLayer)popup.showPopover();render();position();ensureVisible();r.button.focus({preventScroll:true});
 }
 function commit(focus=true){
  if(!active)return;const r=active,opt=r.select.options[index];if(!opt||opt.disabled||opt.closest('optgroup')?.disabled)return;
  const changed=r.select.selectedIndex!==index;r.select.selectedIndex=index;close(focus);
  if(changed){r.select.dispatchEvent(new Event('input',{bubbles:true}));r.select.dispatchEvent(new Event('change',{bubbles:true}));}queueMicrotask(syncAll);
 }
 function keys(e,r){
  const key=e.key;if(r.select.disabled||e.isComposing)return;
  if(key==='Escape'&&active===r){e.preventDefault();e.stopImmediatePropagation();close(true);return;}
  if(key==='Tab'){if(active===r)commit(false);return;}
  if(['ArrowDown','ArrowUp','Home','End','PageDown','PageUp'].includes(key)){
   e.preventDefault();const wasOpen=active===r;if(!wasOpen)open(r);
   if(key==='Home')highlight(visibleRows().find(o=>!o.disabled)?.index);
   else if(key==='End')highlight(visibleRows().filter(o=>!o.disabled).at(-1)?.index);
   else if(wasOpen)move(key==='ArrowDown'?1:key==='ArrowUp'?-1:key==='PageDown'?5:-5);
   return;
  }
  if(key==='Enter'||key===' '){e.preventDefault();if(active===r)commit();else open(r);return;}
  if(key.length===1&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
   e.preventDefault();if(active!==r)open(r);const now=Date.now();typeBuffer=now-typeAt>900?key:typeBuffer+key;typeAt=now;
   const typed=typeBuffer.toLocaleLowerCase(),repeat=[...typed].every(c=>c===typed[0]),query=repeat?typed[0]:typed;
   const rows=visibleRows().filter(o=>!o.disabled),start=repeat?rows.findIndex(o=>o.index===index)+1:0;
   const ordered=rows.slice(start).concat(rows.slice(0,start)),match=ordered.find(o=>o.text.trim().toLocaleLowerCase().startsWith(query));if(match)highlight(match.index);
  }
 }
 const observer=new MutationObserver(changes=>{const changed=new Set();for(const c of changes){const select=c.target.closest?.('select')||c.target.parentElement?.closest('select');if(bySelect.has(select))changed.add(bySelect.get(select));}for(const r of changed)sync(r);});
 for(const select of document.querySelectorAll('select:not([multiple])')){
  if(select.size>1)continue;
  const parent=select.parentNode,wrapper=document.createElement('span');wrapper.className='rb-select';parent.insertBefore(wrapper,select);wrapper.append(select);
  const label=select.labels?.[0],clone=label?.cloneNode(true);clone?.querySelectorAll('select,.rb-select,small').forEach(e=>e.remove());
  const name=select.getAttribute('aria-label')||clone?.textContent.trim()||'选择';
  const id=select.id||'rb-field-'+(++serial);if(!select.id)select.id=id;
  const button=document.createElement('button');button.type='button';button.className='rb-select-trigger';button.id=id+'-trigger';button.setAttribute('role','combobox');button.setAttribute('aria-label',name);button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-controls',list.id);button.setAttribute('aria-expanded','false');
  const value=document.createElement('span');value.className='rb-select-value';const arrow=document.createElement('i');arrow.className='rb-select-arrow';arrow.setAttribute('aria-hidden','true');button.append(value,arrow);wrapper.append(button);
  select.classList.add('rb-native-select');select.tabIndex=-1;select.setAttribute('aria-hidden','true');
  const record={select,wrapper,button,value,name};records.push(record);bySelect.set(select,record);sync(record);
  button.addEventListener('click',()=>open(record));button.addEventListener('keydown',e=>keys(e,record));
  select.addEventListener('change',()=>queueMicrotask(syncAll));observer.observe(select,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['disabled','selected','hidden','label']});
  for(const label of select.labels||[])label.addEventListener('click',e=>{if(e.target.closest('.rb-select')||e.target.closest('a,button,input'))return;e.preventDefault();button.focus({preventScroll:true});});
 }
 popup.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')e.preventDefault();});
 popup.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;const node=e.target.closest('[data-index]');if(node&&node.getAttribute('aria-disabled')!=='true')highlight(+node.dataset.index);});
 popup.addEventListener('click',e=>{const option=e.target.closest('[data-index]');if(option&&option.getAttribute('aria-disabled')!=='true'){highlight(+option.dataset.index);commit();}});
 document.addEventListener('pointerdown',e=>{if(active&&!popup.contains(e.target)&&!active.wrapper.contains(e.target))close(false);},true);
 document.addEventListener('keydown',e=>{if(active&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close(true);}},true);
 document.addEventListener('focusin',e=>{if(active&&!popup.contains(e.target)&&!active.wrapper.contains(e.target))close(false);});
 document.addEventListener('click',()=>queueMicrotask(syncAll));document.addEventListener('change',()=>queueMicrotask(syncAll));document.addEventListener('input',e=>{if(e.target.matches('input[type=range]'))syncAll();});
 window.addEventListener('scroll',e=>{if(active&&!popup.contains(e.target)&&Math.abs(active.button.getBoundingClientRect().top-anchorTop)>2)close(false);},{capture:true,passive:true});
 window.addEventListener('resize',position);window.visualViewport?.addEventListener('resize',position);
 window.addEventListener('pagehide',()=>close(false));document.addEventListener('toggle',e=>{if(active&&e.target.tagName==='DIALOG'&&!e.target.open)close(false);},true);
 syncAll();
})();
