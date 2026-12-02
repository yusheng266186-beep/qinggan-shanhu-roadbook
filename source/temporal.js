/* Custom date and time surfaces; native inputs only carry values and events. */
(() => {
 'use strict';
 const fields=[],panel=document.createElement('dialog');panel.id='temporal-dialog';panel.className='temporal-dialog';panel.setAttribute('aria-labelledby','temporal-title');
 panel.innerHTML='<header class="temporal-head"><h2 id="temporal-title"></h2><button type="button" data-temporal-close aria-label="关闭并回到原处">关闭</button></header><div id="temporal-content" class="temporal-content"></div><footer class="temporal-footer"><button type="button" id="temporal-clear">清空</button><span></span><button type="button" data-temporal-close>取消</button><button type="button" id="temporal-confirm" class="temporal-confirm">确定</button></footer>';
 document.body.append(panel);
 const content=panel.querySelector('#temporal-content'),confirm=panel.querySelector('#temporal-confirm');
 const weekdays=['一','二','三','四','五','六','日'],pad=n=>String(n).padStart(2,'0');
 let active=null,draft='',view='days',year=2026,month=0,yearPage=2020,origin=null;
 function date(y,m,d){const x=new Date(0);x.setUTCHours(12,0,0,0);x.setUTCFullYear(y,m,d);return x;}
 function iso(d){return String(d.getUTCFullYear()).padStart(4,'0')+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate());}
 function parse(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const [y,m,d]=s.split('-').map(Number),x=date(y,m-1,d);return y>=1&&iso(x)===s?x:null;}
 function today(){const now=new Date();return date(now.getFullYear(),now.getMonth(),now.getDate());}
 function pretty(s,type){if(!s)return type==='date'?'选择日期':'选择时间';if(type==='time')return s.slice(0,5);const d=parse(s);return d?d.getUTCFullYear()+'年'+(d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日':s;}
 function valid(value){if(!value)return true;const input=active.input;return(!input.min||value>=input.min)&&(!input.max||value<=input.max);}
 function sync(record){const value=record.input.value;record.text.textContent=pretty(value,record.input.type);record.button.dataset.empty=String(!value);record.button.disabled=record.input.disabled;record.button.setAttribute('aria-label',record.label+'，'+pretty(value,record.input.type));}
 function syncAll(){for(const r of fields)sync(r);}
 function close(){if(!active)return;const r=active,saved=origin;active=null;origin=null;r.button.setAttribute('aria-expanded','false');panel.close();if(saved)window.scrollTo(saved.x,saved.y);r.button.focus({preventScroll:true});}
 function commit(value){const r=active;if(!r||!valid(value))return;const changed=r.input.value!==value;r.input.value=value;close();if(changed){r.input.dispatchEvent(new Event('input',{bubbles:true}));r.input.dispatchEvent(new Event('change',{bubbles:true}));}queueMicrotask(syncAll);}
 function show(record){
  if(record.input.disabled)return;if(active)close();active=record;origin={x:scrollX,y:scrollY};record.button.setAttribute('aria-expanded','true');
  if(record.input.type==='date'){const d=parse(record.input.value)||today();draft=iso(d);year=d.getUTCFullYear();month=d.getUTCMonth();yearPage=year-5;view='days';}
  else{draft=record.input.value.slice(0,5)||record.input.defaultValue.slice(0,5)||'00:00';view='time';}
  panel.dataset.type=record.input.type;panel.querySelector('#temporal-title').textContent=record.label;
  render();panel.showModal();requestAnimationFrame(()=>{if(active!==record)return;if(view==='days')content.querySelector('[data-date="'+draft+'"]')?.focus({preventScroll:true});else content.querySelector('[data-time-part=hour]')?.focus({preventScroll:true});centerTimes();});
 }
 function moveMonth(amount,focusDay=false){const selected=parse(draft)||today(),next=date(year,month+amount,1);year=Math.min(9999,Math.max(1,next.getUTCFullYear()));month=next.getUTCMonth();if(focusDay)draft=iso(date(year,month,Math.min(selected.getUTCDate(),date(year,month+1,0).getUTCDate())));render();if(focusDay)content.querySelector('[data-date="'+draft+'"]')?.focus({preventScroll:true});}
 function dateView(){
  const chosen=parse(draft),first=date(year,month,1),start=date(year,month,1-(first.getUTCDay()+6)%7),todayISO=iso(today());
  let html='<div class="temporal-preview" aria-live="polite">'+pretty(draft,'date')+'</div><div class="calendar-nav"><button type="button" data-calendar-shift="-1" aria-label="上一月或上一组年份"><i class="temporal-chevron left"></i></button><div><button type="button" data-calendar-view="years" aria-expanded="'+(view==='years')+'">'+year+'年</button><button type="button" data-calendar-view="months" aria-expanded="'+(view==='months')+'">'+(month+1)+'月</button></div><button type="button" data-calendar-shift="1" aria-label="下一月或下一组年份"><i class="temporal-chevron"></i></button></div>';
  if(view==='years'){
   html+='<div class="period-title" aria-live="polite">'+yearPage+' — '+Math.min(9999,yearPage+11)+'</div><div class="calendar-periods" aria-label="选择年份">';
   for(let n=Math.max(1,yearPage);n<=Math.min(9999,yearPage+11);n++)html+='<button type="button" data-period-year="'+n+'" aria-pressed="'+(n===year)+'">'+n+'年</button>';
   html+='</div>';
  }else if(view==='months'){
   html+='<div class="calendar-periods" aria-label="选择月份">';for(let n=0;n<12;n++)html+='<button type="button" data-period-month="'+n+'" aria-pressed="'+(n===month)+'">'+(n+1)+'月</button>';html+='</div>';
  }else{
   html+='<table class="calendar-grid" role="grid" aria-label="'+year+'年'+(month+1)+'月"><thead><tr>'+weekdays.map(w=>'<th scope="col" abbr="周'+w+'">'+w+'</th>').join('')+'</tr></thead><tbody>';
   let focus=draft;if(chosen.getUTCMonth()!==month||chosen.getUTCFullYear()!==year)focus=iso(first);
   for(let row=0;row<6;row++){html+='<tr>';for(let col=0;col<7;col++){const d=date(start.getUTCFullYear(),start.getUTCMonth(),start.getUTCDate()+row*7+col),value=iso(d),allowed=d.getUTCFullYear()>=1&&d.getUTCFullYear()<=9999&&valid(value);html+='<td aria-selected="'+(value===draft)+'"><button type="button" class="calendar-day'+(d.getUTCMonth()!==month?' is-outside':'')+'" data-date="'+value+'" tabindex="'+(value===focus?'0':'-1')+'" aria-label="'+pretty(value,'date')+'"'+(value===todayISO?' aria-current="date"':'')+(allowed?'':' disabled')+'>'+d.getUTCDate()+'</button></td>';}html+='</tr>';}
   html+='</tbody></table>';
  }
  return html+'<div class="calendar-tools"><button type="button" data-calendar-today>今天</button><button type="button" data-calendar-view="days"'+(view==='days'?' hidden':'')+'>返回日期</button></div>';
 }
 function timeView(){const [hour,minute]=draft.split(':').map(Number);let html='<div class="temporal-preview time-preview" aria-live="polite">'+pad(hour)+'<span>:</span>'+pad(minute)+'</div><div class="time-columns">';for(const [part,label,total,selected]of [['hour','时',24,hour],['minute','分',60,minute]]){html+='<section><h3 id="temporal-'+part+'-label">'+label+'</h3><div class="time-list" role="listbox" tabindex="0" data-time-part="'+part+'" aria-labelledby="temporal-'+part+'-label" aria-activedescendant="temporal-'+part+'-'+selected+'">';for(let n=0;n<total;n++)html+='<div class="time-option" id="temporal-'+part+'-'+n+'" role="option" data-time-value="'+n+'" aria-selected="'+(n===selected)+'">'+pad(n)+'</div>';html+='</div></section>';}return html+'</div>';}
 function render(){content.innerHTML=view==='time'?timeView():dateView();confirm.disabled=!valid(draft);}
 function centerTimes(){if(view!=='time')return;for(const list of content.querySelectorAll('.time-list')){const option=list.querySelector('[aria-selected=true]');if(option)list.scrollTop=option.offsetTop-(list.clientHeight-option.offsetHeight)/2;}}
 function setTime(part,n){const [h,m]=draft.split(':').map(Number),scroll=[...content.querySelectorAll('.time-list')].map(e=>e.scrollTop);draft=(part==='hour'?pad(n)+':'+pad(m):pad(h)+':'+pad(n));render();const lists=[...content.querySelectorAll('.time-list')];lists.forEach((e,i)=>e.scrollTop=scroll[i]);lists.find(e=>e.dataset.timePart===part)?.focus({preventScroll:true});}
 content.addEventListener('click',e=>{
  const day=e.target.closest('[data-date]');if(day&&!day.disabled){draft=day.dataset.date;const d=parse(draft);year=d.getUTCFullYear();month=d.getUTCMonth();render();content.querySelector('[data-date="'+draft+'"]')?.focus({preventScroll:true});return;}
  const period=e.target.closest('[data-calendar-view]');if(period){view=period.dataset.calendarView;if(view==='years')yearPage=Math.max(1,year-5);render();content.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});return;}
  const shift=e.target.closest('[data-calendar-shift]');if(shift){const delta=+shift.dataset.calendarShift;if(view==='years'){yearPage=Math.max(1,Math.min(9988,yearPage+delta*12));render();}else if(view==='months'){year=Math.max(1,Math.min(9999,year+delta));render();}else moveMonth(delta);return;}
  const y=e.target.closest('[data-period-year]'),m=e.target.closest('[data-period-month]');if(y||m){if(y)year=+y.dataset.periodYear;if(m)month=+m.dataset.periodMonth;const selected=parse(draft);draft=iso(date(year,month,Math.min(selected.getUTCDate(),date(year,month+1,0).getUTCDate())));view='days';render();content.querySelector('[data-date="'+draft+'"]')?.focus({preventScroll:true});return;}
  if(e.target.closest('[data-calendar-today]')){const now=today();draft=iso(now);year=now.getUTCFullYear();month=now.getUTCMonth();view='days';render();content.querySelector('[data-date="'+draft+'"]')?.focus({preventScroll:true});return;}
  const option=e.target.closest('[data-time-value]');if(option)setTime(option.closest('[data-time-part]').dataset.timePart,+option.dataset.timeValue);
 });
 content.addEventListener('keydown',e=>{
  const day=e.target.closest('[data-date]');if(day){let d=parse(day.dataset.date),delta=0;if(e.key==='ArrowLeft')delta=-1;else if(e.key==='ArrowRight')delta=1;else if(e.key==='ArrowUp')delta=-7;else if(e.key==='ArrowDown')delta=7;else if(e.key==='Home')delta=-(d.getUTCDay()+6)%7;else if(e.key==='End')delta=6-(d.getUTCDay()+6)%7;else if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();draft=day.dataset.date;moveMonth((e.key==='PageUp'?-1:1)*(e.shiftKey?12:1),true);return;}else return;e.preventDefault();d=date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+delta);const value=iso(d);if(d.getUTCFullYear()<1||d.getUTCFullYear()>9999||!valid(value))return;draft=value;year=d.getUTCFullYear();month=d.getUTCMonth();render();content.querySelector('[data-date="'+draft+'"]')?.focus({preventScroll:true});return;}
  const list=e.target.closest('[data-time-part]');if(list){const part=list.dataset.timePart,max=part==='hour'?23:59,value=+draft.split(':')[part==='hour'?0:1];let next;if(e.key==='ArrowUp'||e.key==='ArrowLeft')next=Math.max(0,value-1);else if(e.key==='ArrowDown'||e.key==='ArrowRight')next=Math.min(max,value+1);else if(e.key==='Home')next=0;else if(e.key==='End')next=max;else if(e.key==='PageUp')next=Math.max(0,value-5);else if(e.key==='PageDown')next=Math.min(max,value+5);else if(e.key==='Enter'){e.preventDefault();commit(draft);return;}else return;e.preventDefault();setTime(part,next);const nextList=content.querySelector('[data-time-part='+part+']'),option=nextList.querySelector('[aria-selected=true]');if(option.offsetTop<nextList.scrollTop)nextList.scrollTop=option.offsetTop;else if(option.offsetTop+option.offsetHeight>nextList.scrollTop+nextList.clientHeight)nextList.scrollTop=option.offsetTop+option.offsetHeight-nextList.clientHeight;}
 });
 for(const input of document.querySelectorAll('input[type=date],input[type=time]')){
  const label=input.labels?.[0],clone=label?.cloneNode(true);clone?.querySelectorAll('input,small').forEach(e=>e.remove());const name=input.getAttribute('aria-label')||clone?.textContent.trim()||(input.type==='date'?'日期':'时间');
  const wrapper=document.createElement('span');wrapper.className='rb-temporal-field';input.parentNode.insertBefore(wrapper,input);wrapper.append(input);
  const button=document.createElement('button');button.type='button';button.id=input.id+'-picker';button.className='rb-temporal-trigger';button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls',panel.id);button.setAttribute('aria-expanded','false');
  button.innerHTML='<span class="rb-temporal-value"></span><svg viewBox="0 0 24 24" class="rb-temporal-icon" aria-hidden="true">'+(input.type==='date'?'<rect x="4" y="5" width="16" height="16" rx="1.5"/><path d="M4 10h16M8 3v5m8-5v5M8 14h2m4 0h2m-8 3h2"/>':'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>')+'</svg>';
  wrapper.append(button);input.classList.add('rb-temporal-native');input.tabIndex=-1;input.setAttribute('aria-hidden','true');
  const record={input,button,label:name,text:button.querySelector('.rb-temporal-value')};fields.push(record);sync(record);button.addEventListener('click',()=>show(record));new MutationObserver(()=>sync(record)).observe(input,{attributes:true,attributeFilter:['disabled','min','max','value']});
  for(const label of input.labels||[])label.addEventListener('click',e=>{if(e.target.closest('.rb-temporal-field,a,button'))return;e.preventDefault();button.focus({preventScroll:true});});
 }
 panel.querySelectorAll('[data-temporal-close]').forEach(e=>e.addEventListener('click',close));
 panel.querySelector('#temporal-clear').addEventListener('click',()=>commit(''));confirm.addEventListener('click',()=>commit(draft));
 panel.addEventListener('cancel',e=>{e.preventDefault();close();});panel.addEventListener('click',e=>{if(e.target!==panel)return;const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();});
 panel.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const items=[...panel.querySelectorAll('button:not(:disabled),[tabindex="0"]')].filter(el=>el.tabIndex>=0&&el.getClientRects().length),first=items[0],last=items.at(-1);if(!first)return;if(!panel.contains(document.activeElement)||(!e.shiftKey&&document.activeElement===last)){e.preventDefault();first.focus({preventScroll:true});}else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus({preventScroll:true});}});
 document.addEventListener('keydown',e=>{if(active&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}},true);
 for(const event of ['input','change','click'])document.addEventListener(event,()=>queueMicrotask(syncAll));
 window.addEventListener('pageshow',syncAll);syncAll();
})();
