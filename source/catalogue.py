# -*- coding: utf-8 -*-
"""Join the separately editable placebook and media audit into the itinerary."""
import copy
import hashlib
import json
from pathlib import Path
from urllib.parse import quote
from amap_links import search_link, normalize_url

def assemble(data, root):
    root = Path(root)
    result = copy.deepcopy(data)
    book_path = root/'placebook.json'
    book = json.loads(book_path.read_text()) if book_path.exists() else {'place_details': [], 'extra_places': [], 'foods': []}
    details = {p['place_id']: p for p in book['place_details']}
    for p in result['places']:
        if p['id'] in details:
            p['description'] = details[p['id']]
    for p in book.get('extra_places', []):
        result['places'].append(dict(id=p['id'],name=p['name'],category=p.get('category','sight'),area=p['group'],days=p['days'],address=p['address'],note=p['onsite'],description=p,optional=True,links=[dict(label='高德查找',url='https://uri.amap.com/search?keyword='+quote(p['name']+' '+p['address'])+'&callnative=0')]))
    result['placebook'] = book
    map_places=json.loads((root/'amap-places.json').read_text())
    for place in result['places']:
        if place['id'] not in map_places:
            raise ValueError('Missing AMap handoff metadata: '+place['id'])
        place['amap']=map_places[place['id']]
        place['links'][0]['url']=search_link(place['amap']['query'],place['amap']['city'])
    def normalize(value):
        if isinstance(value,dict):return {k:normalize(v) for k,v in value.items()}
        if isinstance(value,list):return [normalize(v) for v in value]
        return normalize_url(value) if isinstance(value,str) and value.startswith('https://') else value
    result=normalize(result)
    return result

def manifest_for(root, online_dir):
    root = Path(root)
    original = json.loads((root/'image-manifest.json').read_text())
    images = {m['id']:m for m in original['images']}
    for name in ['assets-batch-a.json','assets-batch-b.json','assets-batch-c.json','assets-batch-d.json']:
        file=root/name
        if file.exists():
            part=json.loads(file.read_text())
            for m in (part if isinstance(part,list) else part['images']):
                images[m['id']]={**images.get(m['id'],{}),**m}
    output=[]
    assets=Path(online_dir)/'assets';assets.mkdir(exist_ok=True,parents=True)
    for id,m in images.items():
        m={**m,'actual_subject':m.get('actual_subject') or m.get('generated_note') or m['title']}
        ref=m.get('reference')
        if ref and not (root/ref).exists() and (root/'assets'/ref).exists():
            m={**m,'reference':'assets/'+ref}
        file=root/m['file']
        if not file.exists():raise ValueError(f'Missing verified image: {file}')
        if not m.get('generated') or not m.get('verified') or not m.get('style'):
            raise ValueError(f'Image has not completed generated-style review: {id}')
        if ref and not (root/m['reference']).exists():
            raise ValueError(f'Missing original reference: {id} / {m["reference"]}')
        body=file.read_bytes(); digest=hashlib.sha256(body).hexdigest()
        if ref and hashlib.sha256((root/m['reference']).read_bytes()).hexdigest()==digest:
            raise ValueError(f'Original photograph was included as display image: {id}')
        target=f'{id}.{digest[:12]}.webp'
        (assets/target).write_bytes(body)
        output.append({**m,'url':'assets/'+target,'sha256':digest})
    responsive_path=root/'responsive-media.json'
    extra_retained=set()
    if responsive_path.exists():
        responsive=json.loads(responsive_path.read_text())['images']
        for m in output:
            variants=responsive.get(m['id'],{}).get('variants',[])
            m['responsive']=[]
            for v in variants:
                body=(root/v['file']).read_bytes();digest=hashlib.sha256(body).hexdigest()
                if digest!=v['sha256']:raise ValueError('Responsive image integrity mismatch')
                name=f'{m["id"]}-{v["width"]}.{digest[:12]}.webp';(assets/name).write_bytes(body);extra_retained.add(name)
                m['responsive'].append({**v,'url':'assets/'+name})
            if m['responsive']:
                m['srcset']=', '.join(v['url']+' '+str(v['width'])+'w' for v in m['responsive'])
    retained={Path(m['url']).name for m in output}|extra_retained
    for stale in assets.glob('*.webp'):
        if stale.name not in retained:stale.unlink()
    delivery={**original,'notice':f'{len(output)}幅生成图；图集按实际地点和独立实拍视角组织，原片仅留制作源，图注与来源随当前图更新。','images':output}
    (root/'delivery-media.json').write_text(json.dumps(delivery,ensure_ascii=False,indent=2))
    return delivery

def attach_galleries(data, manifest, root):
    available={m['id']:m for m in manifest['images']}
    groups={
      'zhongshan':['lanzhou','lanzhou-second'], 'labrang':['labrang','temple-detail'],
      'ganjia':['ganjia','ganjia-second'],'longwu':['longwu','longwu-second'],
      'museum':['museum','museum-second'],'erlangjian':['hero','hero-second'],
      'heimahe':['heimahe','heimahe-second'],'chaka':['chaka','chaka-second'],
      'riyue':['riyue','riyue-second'],'xining-food':['niangpi','tianpei'],
      'lanzhou-stay':['lanzhou','lanzhou-second'],'xiahe-stay':['labrang','temple-detail'],
      'tongren-stay':['longwu','longwu-second'],'xining-stay':['xining','xining-second'],
      'nanguan':['noodles','handgrab'],'tibetan-food':['tibetan','juema'],
      'tongren-food':['mianpian','handgrab'],'chaka-food':['handgrab','mianpian'],
      'sangke-wetland':['sangke','sangke-second'],'heimahe-view':['heimahe','heimahe-second'],
      'tfu':['tfu-1','tfu-2'],'lhw':['lhw-1','lhw-2'],'xnn':['xnn-1','xnn-2'],
      'linxia':['linxia-1','linxia-2'],'baita-park':['baita-2','baita-1']
    }
    for p in data['places']:
        desc=p.get('description',{})
        planned=[m.get('asset_id') for m in desc.get('image_plan',[]) if m.get('asset_id') in available]
        keys=groups.get(p['id'],planned)
        p['gallery']=[id for id in keys if id in available]
        if p['gallery']:
            desc['image_plan']=[{
                'asset_id':id,'view':available[id].get('angle',''),
                'caption':available[id].get('caption',''),
                'actual_subject':available[id].get('actual_subject',''),
                'source_url':available[id].get('source_url'),
                'status':'generated_verified'
            } for id in p['gallery']]
        p['gallery_notice']=''
        if p['category']=='stay':p['gallery_notice']='以下是已核实的所在城市景观，非具体酒店外观或房型；设施请看酒店资料核对。'
        if p['category']=='food':p['gallery_notice']='以下为当地菜式或片区景观参考，不代表某店当天出品。'
        if p['id']=='baita-park':p['gallery_notice']='第1幅是低层牌楼；第2幅是较高处白塔的景观参考。本次短行只走低处台地，不要求登至塔旁。'
        if len(p['gallery'])<2:
            p['gallery_notice']+=' 本处尚未取得两幅可核验独立视角，保留准确文字与地图，不用别处图片冒充。'
    report={
      'image_count':len(available),
      'places':[{'id':p['id'],'name':p['name'],'category':p['category'],'gallery':p['gallery'],'notice':p['gallery_notice']} for p in data['places']],
      'same_reference_warnings':[]
    }
    for p in data['places']:
        seen=set()
        for id in p['gallery']:
            ref=available[id].get('reference')
            if ref and ref in seen:report['same_reference_warnings'].append({'place':p['id'],'media':id,'reference':ref})
            seen.add(ref)
    (Path(root)/'media-coverage.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    return data
