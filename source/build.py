# -*- coding: utf-8 -*-
"""Build the portable HTML and the hosted static site from one itinerary snapshot."""
import base64, hashlib, html, json, re, shutil, sys, copy
from pathlib import Path
P=Path(__file__).resolve().parent
OUT=P.parent/'dist'; OUT.mkdir(exist_ok=True)
d=json.loads((P/'itinerary.json').read_text())
from catalogue import assemble, manifest_for, attach_galleries
manifest=manifest_for(P,OUT)
d=attach_galleries(assemble(d,P),manifest,P)
images={i['id']:i for i in manifest['images']}
places={i['id']:i for i in d['places']}; sources={s['id']:s for s in d['sources']}
r=d['routes'][0]; days=r['days']; used=set()
sys.path.insert(0,str(P/'roadbook_runtime'))
from model import Validator
from exports import export_markdown, budget_csv
errors=Validator().validate(d,P)
if errors:raise ValueError('\n'.join(errors))
labels=dict(planned='计划',estimated='估算',observed='查询参考',pending='待核验',booked='已订',paid='已付',arrive_by='最晚抵达',overnight='住宿',alternative='备选',replaces='替换',fallback_where='替代地点',fallback_decision='判断节点',fallback_resume='接回原行程',budget='基础预算（不含可选项与应急金）',subtotal='基础小计',tasks='行前任务',places='地点索引',tips='实用提醒',sources='资料来源')
md=export_markdown(d,places,labels)
md+='\n## 可选保守变体\n\n'+ '\n\n'.join(day['conservative'] for day in days if day.get('conservative'))
md+='\n\n## 真实酒店候选（均未预订）\n\n'+'\n'.join(f"- {h['nights']}：[{h['name']}]({h['url']})，{h['address']}；每间每晚{h['price']}元估算。{h['note']}" for h in d['hotels'])
md+='\n\n## 当地餐饮\n\n'+'\n'.join(f"- {f['tag']} · {f['name']}：{f['description']} {f['where']} {f['price']}。" for f in d['foods'])
md+='\n\n## 地点介绍与入选理由\n\n'+'\n\n'.join('### '+p['name']+'\n\n'+p.get('description',{}).get('intro','')+'\n\n'+p.get('description',{}).get('why','')+'\n\n'+p.get('description',{}).get('onsite',p.get('note','')) for p in d['places'])
md+='\n\n## 分城地方食单\n\n'+'\n\n'.join('### '+f['group']+' · '+f['title']+'\n\n'+f['intro']+'\n\n'+f['portion']+'\n\n'+f['when']+' · '+f['where']+'\n\n备选：'+f['alternative']+'\n\n资料：'+f['source_url'] for f in d.get('placebook',{}).get('foods',[]))
md+='\n\n## 可选预算与机动\n\n基础预算之外，博物院南馆约60元/人、日月山约50元/人、茶卡小火车单程约50元/人，按实际选择计入；再为核心合计预留10%。全部金额为行前估算，非指定日期报价。网页可切换5/6人重算，编辑源另附基础预算CSV；当前所选项目以网页为准。\n'
(P/'exports').mkdir(exist_ok=True)
(P/'exports/roadbook.md').write_text(md)
(P/'exports/budget.csv').write_text(budget_csv(d).replace('\r\n','\n'))
from render_site import render
offline, used = render(d,manifest,P,offline=True)
online, _ = render(d,manifest,P,offline=False)
(OUT/'index.html').write_text(online)
(P.parent/'山湖之间-自贡往返青甘八日.html').write_text(offline)
responsive=json.loads((P/'responsive-media.json').read_text())['images']
lite_manifest=copy.deepcopy(manifest)
for item in lite_manifest['images']:
    variant=responsive[item['id']]['lite'];item.update(variant)
lite, _ = render(d,lite_manifest,P,offline=True)
lite=lite.replace('data-page-mode="offline"','data-page-mode="offline" data-edition="lite"',1)
(P.parent/'山湖之间-轻量随行版.html').write_text(lite)

legacy=OUT/'山湖之间-离线路书.html'
if legacy.exists():legacy.unlink()
download_dir=OUT/'offline';download_dir.mkdir(exist_ok=True)
parts=[];body=offline.encode('utf-8');chunk_size=8*1024*1024
for n,start in enumerate(range(0,len(body),chunk_size),1):
    chunk=body[start:start+chunk_size];digest=hashlib.sha256(chunk).hexdigest()
    filename=f'part-{n:02d}.{digest[:12]}.bin';(download_dir/filename).write_bytes(chunk)
    parts.append({'url':'offline/'+filename,'bytes':len(chunk),'sha256':digest})
retained={Path(part['url']).name for part in parts}
for stale in download_dir.glob('*.bin'):
    if stale.name not in retained:stale.unlink()
(download_dir/'manifest.json').write_text(json.dumps({'filename':'山湖之间-自贡往返青甘八日.html','bytes':len(body),'sha256':hashlib.sha256(body).hexdigest(),'parts':parts},ensure_ascii=False))
lite_dir=OUT/'offline-lite';lite_dir.mkdir(exist_ok=True);lite_body=lite.encode('utf-8');lite_parts=[]
for n,start in enumerate(range(0,len(lite_body),chunk_size),1):
    chunk=lite_body[start:start+chunk_size];digest=hashlib.sha256(chunk).hexdigest();filename=f'part-{n:02d}.{digest[:12]}.bin'
    (lite_dir/filename).write_bytes(chunk);lite_parts.append({'url':'offline-lite/'+filename,'bytes':len(chunk),'sha256':digest})
keep={Path(p['url']).name for p in lite_parts}
for stale in lite_dir.glob('*.bin'):
    if stale.name not in keep:stale.unlink()
(lite_dir/'manifest.json').write_text(json.dumps({'filename':'山湖之间-轻量随行版.html','bytes':len(lite_body),'sha256':hashlib.sha256(lite_body).hexdigest(),'parts':lite_parts},ensure_ascii=False))

snapshot=json.dumps(d,ensure_ascii=False,indent=2)
(OUT/'itinerary.json').write_text(snapshot)
(P/'exports/itinerary.json').write_text(snapshot)
for name in ['roadbook.md','budget.csv']:
    shutil.copy2(P/'exports'/name,OUT/name)
print(f'Lite edition {len(lite_body):,} bytes; full edition {len(body):,} bytes')
print(f'Built online {len(online.encode()):,} bytes; offline {len(offline.encode()):,} bytes; {len(manifest["images"])} image assets; {len(days)} days')
