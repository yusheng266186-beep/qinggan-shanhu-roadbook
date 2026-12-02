/* App / web / WeChat handoff, informed by the user's Deyang guide.
   Official contracts: developer.amap.com/api/amap-mobile/guide/{android,ios}/search */
(() => {
 'use strict';
 const $=s=>document.querySelector(s),data=JSON.parse($('#itinerary-data').textContent),panel=$('#amap-dialog');
 const ua=navigator.userAgent,ios=/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1),android=/Android/i.test(ua),wechat=/MicroMessenger/i.test(ua),mobile=ios||android||/HarmonyOS|OpenHarmony/i.test(ua);
 const hosts=new Set(['uri.amap.com','www.amap.com','ditu.amap.com','amap.com']),paths=new Set(['/search','/marker','/navigation','/poidetail']),source='qinggan-shanhu-roadbook';
 let context=null,origin=null;
 function mapURL(raw,launch=true){
  let u;try{u=new URL(raw,location.href);}catch{return null;}
  if(u.protocol!=='https:'||!hosts.has(u.hostname)||u.username||u.password||u.port)return null;
  const poi=u.pathname.match(/^\/place\/([A-Za-z0-9]+)$/);
  if(poi){u=new URL('https://uri.amap.com/marker');u.searchParams.set('poiid',poi[1]);}
  else if(u.hostname!=='uri.amap.com'||!paths.has(u.pathname.replace(/\/$/,'')))return null;
  u.searchParams.set('src',source);u.searchParams.set('callnative',launch?'1':'0');return u;
 }
 function detail(raw,trigger){
  const u=mapURL(raw);if(!u)return null;
  const id=trigger?.dataset.amapPlace,place=data.places.find(p=>p.id===id)||data.places.find(p=>mapURL(p.links[0].url)?.href===u.href);
  const keyword=u.searchParams.get('keyword'),name=place?.name||keyword||u.searchParams.get('name')||u.searchParams.get('to')?.split(',').slice(2).join(',')||'高德地图地点';
  const query=place?.amap.query||keyword||name,city=place?.amap.city||u.searchParams.get('city')||'';
  return{u,place,name,query,city,directSearch:u.pathname==='/search',address:place?.address||'',web:mapURL(u.href,false).href};
 }
 function appURI(d){
  const name=[d.city,d.query].filter(Boolean).join(' '),params=new URLSearchParams({sourceApplication:source,[ios?'name':'keywords']:name,dev:'0'});
  return `${ios?'iosamap':'androidamap'}://poi?${params}`;
 }
 function browserURL(d){const u=new URL(location.href);u.searchParams.set('amap_open',d.u.href);return u;}
 function clearPending(){const u=new URL(location.href);if(u.searchParams.has('amap_open')){u.searchParams.delete('amap_open');history.replaceState(history.state,'',u);}}
 async function copy(value,message){
  const field=$('#amap-copy-field'),status=$('#amap-status');
  try{await navigator.clipboard.writeText(value);status.textContent=message;}
  catch{field.hidden=false;field.value=value;field.focus();field.select();let ok=false;try{ok=document.execCommand('copy');}catch{}status.textContent=ok?message:'请长按上方内容复制。';}
 }
 function close(){if(panel.open){clearPending();panel.close();}}
 function show(d,trigger){
  context=d;origin={trigger:trigger||document.activeElement,x:scrollX,y:scrollY,detailY:$('#detail-dialog')?.scrollTop||0};
  $('#amap-destination').textContent=d.name;$('#amap-address').textContent=d.address;$('#amap-address').hidden=!d.address;
  $('#amap-area-note').hidden=!d.place?.amap.area_only;
  const native=$('#amap-open'),compat=$('#amap-compatible'),web=$('#amap-web'),bridge=$('#amap-copy-browser'),steps=$('#amap-wechat-guide'),note=$('#amap-note');
  native.hidden=!mobile||wechat;compat.hidden=!android||wechat||!d.directSearch;bridge.hidden=!wechat;steps.hidden=!wechat;
  // Keep the user's gesture in this browsing context. An HTTP Intent fallback
  // can introduce an intermediate map page instead of the native-app prompt.
  for(const link of [native,compat,web])link.target='_self';
  web.href=d.web;web.className=mobile?'text-link':'btn';
  native.href=!d.directSearch?d.u.href:ios?appURI(d):android?`intent://poi?${new URL(appURI(d)).searchParams}#Intent;scheme=androidamap;package=com.autonavi.minimap;end`:d.u.href;
  compat.href=appURI(d);
  note.textContent=wechat?'从微信右上角选择「在浏览器打开」，再点高德 App。':mobile?'已安装高德时，允许浏览器打开 App；未打开可用网页版。':'在高德网页版查看；手机打开本攻略可前往高德 App。';
  if(wechat)history.replaceState(history.state,'',browserURL(d));
  $('#amap-status').textContent='';$('#amap-copy-field').hidden=true;$('#amap-more').open=false;
  if(!panel.open)panel.showModal();
  requestAnimationFrame(()=>{(wechat?$('#amap-title'):mobile?native:web).focus({preventScroll:true});});
 }
 document.addEventListener('click',e=>{
  const a=e.target.closest('a[href]');if(!a||panel.contains(a)||e.defaultPrevented||e.button>0||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;
  const d=detail(a.href,a);if(!d)return;a.target='_self';e.preventDefault();show(d,a);
 },true);
 $('#amap-close').addEventListener('click',close);
 panel.addEventListener('cancel',e=>{e.preventDefault();close();});
 panel.addEventListener('close',()=>{
  if(panel.open)return;
  clearPending();const restore=origin;origin=null;context=null;
  if(restore){window.scrollTo(restore.x,restore.y);if($('#detail-dialog').open)$('#detail-dialog').scrollTop=restore.detailY;if(restore.trigger?.isConnected)restore.trigger.focus({preventScroll:true});}
 });
 panel.addEventListener('click',e=>{if(e.target!==panel)return;const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();});
 $('#amap-copy-browser').addEventListener('click',()=>{if(context)copy(browserURL(context).href,'链接已复制，请粘贴到手机浏览器打开。');});
 $('#amap-copy-address').addEventListener('click',()=>{if(context)copy([context.name,context.address].filter(Boolean).join('\n'),'地点与地址已复制。');});
 $('#amap-open').addEventListener('click',()=>{$('#amap-status').textContent='返回攻略后，可继续查看当前地点。';});
 $('#amap-compatible').addEventListener('click',()=>{$('#amap-status').textContent='若未打开，请选择高德网页版，或复制地点与地址。';});
 const pending=new URL(location.href).searchParams.get('amap_open');
 if(pending){const d=pending.length<=4000?detail(pending,null):null;if(d)requestAnimationFrame(()=>show(d,null));else clearPending();}
})();
