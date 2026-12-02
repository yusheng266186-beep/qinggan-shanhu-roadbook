# -*- coding: utf-8 -*-
"""A photograph-led, progressively enhanced travel journal."""
import base64
import html
import json
import re
from pathlib import Path
from visuals import icon, chapter_mark, vehicle_illustration, packing_illustration, altitude_chart
from atlas import atlas_html
from companion import companion_html, arrangements_html, arrangement_records


def render(data, manifest, root, offline=True):
    root = Path(root)
    reading = json.loads((root/'reading.json').read_text())
    reading['route_atlas']=json.loads((root/'map-data/route-atlas.json').read_text())
    refinement_file=root/'refinement-content.json'
    refinement=json.loads(refinement_file.read_text()) if refinement_file.exists() else {}
    day_briefs={int(b.get('day',i)):b for i,b in enumerate(refinement.get('day_briefs',[]),1)}
    images = {m['id']: m for m in manifest['images']}
    places = {p['id']: p for p in data['places']}
    sources = {s['id']: s for s in data['sources']}
    route = data['routes'][0]
    public_media_keys={'id','title','alt','url','caption','angle','actual_subject','generated_note','source_url','author','sha256','generated','verified','style','width','height','srcset'}
    public_media={'notice':manifest.get('notice',''),'images':[{k:v for k,v in m.items() if k in public_media_keys} for m in manifest['images']]}
    used = set()
    e = lambda s: html.escape(str(s), quote=True)
    j = lambda s: json.dumps(s, ensure_ascii=False).replace('</', '<\\/')
    city = ['兰州落脚','拉卜楞寺','甘加同仁','西宁休整','青海湖畔','茶卡往返','西宁归来','返回自贡']
    fallback_ids = {id(a): f'fallback-{i}-{k}' for i, day in enumerate(route['days'], 1) for k, a in enumerate(day['alternatives'], 1)}
    decision_links = {}
    for day in route['days']:
        for a in day['alternatives']:
            decision_links.setdefault(a.get('decision_item_id'), []).append(a)

    def picture(id, cls='', focal='50% 50%', hidden=False):
        if id not in images:
            raise ValueError(f"Missing referenced scene asset: {id}")
        used.add(id)
        if not offline:
            eager='hero-photo' in cls
            variants=images[id].get('responsive',[])
            initial=next((v['url'] for v in variants if v['width']>=960),images[id]['url'])
            sizes='(max-aspect-ratio: 1/1) 160vh, 100vw' if eager else '(max-width:760px) calc(100vw - 46px), (max-width:1100px) 46vw, 560px'
            responsive=f' srcset="{e(images[id]["srcset"])}" sizes="{sizes}"' if images[id].get('srcset') else ''
            shape=f'width="{images[id]["width"]}" height="{images[id]["height"]}"' if images[id].get('width') and images[id].get('height') else ''
            return f'<img class="picture {cls}" data-image="{id}" src="{e(initial)}"{responsive} alt="{e(images[id]["alt"])}" loading="{"eager" if eager else "lazy"}" decoding="async" {shape} {"fetchpriority=high" if eager else ""} style="--focal:{focal}">'
        return f'<div class="picture {cls}" data-image="{id}" role="img" aria-label="{e(images[id]["alt"])}" style="--image:var(--photo-{id});--focal:{focal}" {"aria-hidden=true" if hidden else ""}></div>'

    def photo(id, cls='', label=None):
        associated=next((p for p in data['places'] if p['category']=='sight' and id in p.get('gallery',[])),None)
        action=f'data-place="{associated["id"]}" data-place-photo="{associated["gallery"].index(id)}"' if associated else f'data-photo="{id}"'
        return f'<button class="photo-button {cls}" {action} aria-label="{e(label or (("看地点："+associated["name"]) if associated else ("看大图："+images.get(id,{}).get("title",id))))}">{picture(id)}</button>'

    def loc(pid, label='查入口'):
        return f'<a class="text-link" href="#place-{pid}" data-place="{pid}">{icon("map")}{e(label)}</a>'

    def refs(ids):
        return ' '.join(f'<a class="text-link source-link" target="_blank" rel="noopener noreferrer" href="{e(sources[s]["url"])}">{e(sources[s]["title"])}</a>' for s in ids if s in sources)

    def agenda(it, n):
        kind = it['kind']
        symbol = {'transport':'bus','meal':'food','visit':'camera','rest':'sun','stay':'bed'}.get(kind,'check')
        if 'flight' in it['id']: symbol = 'plane'
        task_label = {'transport':'上车与接驳','meal':'看看怎么点','visit':'入园与走法','rest':'休息安排','stay':'入住与核验'}.get(kind,'操作细节')
        target = it.get('to_id') or it.get('place_id')
        chip = reading['item_chips'].get(it['id'], '')
        duration = f'<span>{it["start"]}</span><small>–{it["end"]}</small>'
        kind_label={'transport':'在路上','meal':'一餐一味','visit':'沿途看见','rest':'歇一歇','stay':'今晚落脚'}.get(kind,'旅行安排')
        steps = ''.join(f'<li><strong>{e(s["label"])}</strong><p>{e(s["detail"])}</p></li>' for s in it.get('steps', []))
        address = loc(target, '查址') if target else ''
        def alternative_label(a):
            title=a['title']
            if '日月山直接跳过' in title:return '日月山可跳过'
            if '想去博物院' in title:return '想去博物院时'
            if '落地晚' in title:return '航班晚到时'
            if '延误' in title:return '航班有变时'
            if '大风' in title and '不适' in title:return '风大或不适时'
            if any(word in title for word in ['不适','身体','症状']):return '身体不适时'
            if any(word in title for word in ['风雨','天气','雷雨','大风','下雨','雨雾','雨风']):return '天气有变时'
            if any(word in title for word in ['道路','封闭','封路']):return '道路有变时'
            if any(word in title for word in ['博物院','预约','闭馆','不开放']):return '参观有变时'
            return '备用走法'
        related = ''.join(f'<a class="inline-alternative" aria-label="{e(a["title"])}" href="#{fallback_ids[id(a)]}">{icon("weather")}{alternative_label(a)}</a>' for a in decision_links.get(it['id'], []))
        if it['id'] in {'d2-labrang','d3-grass','d4-longwu','d5-lake','d6-chaka'}:
            asset = reading['place_images'].get(it.get('place_id'))
            visual = photo(asset,'agenda-photo') if asset else ''
            visit_note=refinement.get('sight_summaries',{}).get(it.get('place_id'),it['detail'].split('。')[0]+'。')
            visual += f'<p class="stop-visit-note">{e(visit_note)}</p>'
            appearance = 'main-stop'
        else:
            visual = ''
            appearance = 'transfer-stop' if kind=='transport' else 'small-stop'
        endpoints = ''
        if kind=='transport' and (it.get('from_id') or it.get('from_label')) and (it.get('to_id') or it.get('to_label')):
            short = {'zigong':'自贡市区','tfu':'成都TFU','lhw':'兰州LHW','lanzhou-stay':'兰州市区','labrang':'夏河','ganjia':'甘加','tongren-stay':'同仁','longwu':'隆务寺','xining-stay':'西宁市区','erlangjian':'二郎剑','heimahe':'黑马河','chaka':'茶卡盐湖','chaka-food':'茶卡镇','xnn':'西宁XNN'}
            def endpoint(which):
                pid=it.get(which+'_id')
                return it.get(which+'_label') or short.get(pid,places.get(pid,{}).get('area',''))
            endpoints = f'<div class="transfer-route"><span>{e(endpoint("from"))}</span><i></i>{icon(symbol)}<i></i><span>{e(endpoint("to"))}</span></div>'
        from_link = loc(it['from_id'],'出发地点') if it.get('from_id') and it['from_id']!=target else ''
        hard = f'<strong class="hard-boundary">{e(it["arrive_label"])} · {e(it["arrive_by"])}</strong>' if it.get('arrive_by') else ''
        arrangement_id = 'flight-out' if it['id']=='d1-flight' else 'flight-back' if it['id']=='d8-flight' else 'car-sichuan' if it['id']=='d1-pickup' else 'car-northwest' if it['id']=='d2-drive' else None
        arrangement_badge=f'<span class="arrangement-badge" data-arrangement-badge="{arrangement_id}">待落实</span>' if arrangement_id else ''
        return f'''<article class="agenda-item {appearance}" id="{it['id']}">
          <div class="stop-marker">{icon(symbol)}</div><div class="stop-body">
          <div class="stop-top"><time>{duration}</time><span class="step-kind">{icon(symbol)}{kind_label}</span>{address}</div><h4 tabindex="-1">{e(it['title'])}</h4>{arrangement_badge}{endpoints}
          {f'<p class="action-chip">{e(chip)}</p>' if chip else ''}{hard}
          <div class="stop-visual-row">{visual}<details class="action-detail"><summary>{task_label}</summary><div class="detail-body"><p class="full-summary">{e(it['detail'])}</p><ol>{steps}</ol><div class="detail-links">{from_link}{refs(it.get('source_ids',[]))}</div></div></details></div>{related}
          </div></article>'''

    def alternative(a):
        medical = any(w in a['title'] for w in ['不适','上升','高原'])
        sym = 'health' if medical else 'weather'
        return f'''<details class="fallback {'medical-fallback' if medical else ''}" id="{fallback_ids[id(a)]}"><summary><span class="fallback-icon">{icon(sym)}</span><span><strong>{e(a['title'])}</strong><small>{e(a['trigger'])}</small></span><b class="plus" aria-hidden="true"></b></summary><div class="detail-body"><p>{e(a['detail'])}</p><p class="cost">{e(a.get('cost_note',''))}</p>{loc(a['place_id'],'查替代地点') if a.get('place_id') else ''}</div></details>'''

    def day_panel(n, day):
        view = reading['days'][n-1]
        stay_city=next((h['city'] for h in data['hotels'] if h['pid']==day.get('stay_id')),'今晚住宿')
        stay = loc(day['stay_id'],'住在'+stay_city) if day.get('stay_id') else '<strong>回到自贡</strong>'
        return_action = '<a href="#return">重算</a>' if n==8 else ''
        high = f'<div class="day-essential {"health-essential" if n in [2,5] else ""}">{icon("health" if n in [2,5] else "plane" if n==8 else "weather" if n==6 else "check")}<span class="essential-label">这天记住</span><p>{e(view["action"])}</p>{return_action}</div>'
        conservative = f'<details class="day-alert"><summary>首次上高原，查看临夏过夜变体</summary><div class="detail-body"><p>{e(day["conservative"])}</p>{loc("linxia","临夏住宿片区")}</div></details>' if day.get('conservative') else ''
        day_title = f'<div class="day-title"><span class="day-no"><small>DAY</small>{n:02d}</span><div><span class="kicker">{e(view["label"])}</span><h3 id="day-title-{n}">{e(day["title"])}</h3></div></div>'
        extras=[p for p in data['places'] if p.get('optional') and n in p.get('days',[])]
        choices='<div class="day-choices"><h4>有余裕时，或换一种走法</h4>'+''.join(f'<a href="#place-{p["id"]}" data-place="{p["id"]}"><span>{e(p["description"].get("visit_duration","短停"))}</span>{e(p["name"])}</a>' for p in extras)+'</div>' if extras else ''
        background=reading.get('backgrounds',{}).get('day_images',[v['image'] for v in reading['days']])[n-1]
        milestones=[]
        for it in day['items']:
            if it['kind'] in {'visit','stay'} or (it['kind']=='transport' and it.get('arrive_by')):
                short=places.get(it.get('place_id') or it.get('to_id'),{}).get('description',{}).get('short_name') or it['title'].split('，')[0]
                milestones.append(f'<a href="#{it["id"]}" data-stop-target="{it["id"]}"><time>{it["start"]}</time><span>{e(short)}</span></a>')
        stopline='<nav class="day-stopline" aria-label="当天重点站点">'+''.join(milestones[:4])+'</nav>'
        meal_links=[]
        for gi,group in enumerate(data.get('placebook',{}).get('food_groups',[])):
            for f in data.get('placebook',{}).get('foods',[]):
                if f['id'] not in group['food_ids']:continue
                uses=[f]+f.get('additional_uses',[])
                if any(u.get('meal_id') in {it['id'] for it in day['items']} and (u.get('group') or f['group'])==group['group'] for u in uses):
                    meal_links.append(f'<a class="text-link" href="#dish-{gi}-{f["id"]}" data-reader-target="dish-{gi}-{f["id"]}" data-reader-label="回到刚才的行程">当天食单</a>');break
            if meal_links:break
        quicklinks=''.join(meal_links)
        if day.get('stay_id'):
            hn=next((i for i,h in enumerate(data['hotels']) if h['pid']==day['stay_id']),0)
            quicklinks+=f'<a class="text-link" href="#hotel-panel-{hn}" data-reader-target="hotel-panel-{hn}" data-reader-hotel="{hn}" data-reader-label="回到刚才的行程">住宿候选</a>'
        next_day=f'<a class="text-link" href="#day-{n+1}" data-day="{n+1}">下一天 · {city[n]}</a>' if n<8 else '<a class="text-link" href="#return">返程倒推</a>'
        companion=['lanzhou-second','temple-detail','ganjia-second','longwu-second','hero-second','heimahe','xining-second','xnn-2'][n-1]
        return f'''<article class="day-panel tone-{view['tone']}" id="day-{n}" data-scene="{background}" aria-labelledby="day-title-{n}">
          <header class="day-scene"><div class="scene-copy">{day_title}<p class="day-route-line">{e(day['area'])}</p><p class="day-opening">{e(view['short'])}</p><span class="day-page-mark">山湖之间 / 八日旅行手记</span></div><figure class="day-watercolor">{photo(view['image'],'day-photo')}<figcaption><span>{e(view['label'])}</span><small>据实拍重绘 · 景观参考</small></figcaption></figure></header>
          <div class="day-brief"><div class="day-stats"><div class="day-fact">{icon('bus')}<span><small>路上时间</small><strong>{e(day['drive'])}</strong></span></div><div class="day-fact">{icon('mountain')}<span><small>海拔参考</small><strong>{e(day['altitude'])}</strong></span></div><div class="day-fact">{icon('bed')}<span><small>今晚落脚</small>{stay}</span></div><a class="text-link day-address" id="day-{n}-address" href="#places" data-address-day="{n}">{icon('map')}当天地址</a></div>{high}{stopline}</div>
          {d7_choices() if n==7 else ''}
          <div class="day-layout"><div class="day-agenda"><div class="day-all"><span><b>今日节奏</b><small>时段为规划参考</small></span><button data-expand-day="{n}">展开当天步骤</button></div>{''.join(agenda(it,n) for it in day['items'])}</div>
          <aside class="day-companion" aria-label="D{n}随行小笺"><div class="day-margin-title"><span>FIELD NOTES</span><h4>随行小笺</h4></div><div class="day-postcard">{photo(companion)}<div><span class="kicker">换个角度，看这一程</span><p>{e(day['story'].split('。')[0]+'。')}</p>{chapter_mark('wheel' if n in [2,4] else 'salt' if n==6 else 'lake' if n==5 else 'contour')}</div></div>{conservative}{choices}<details class="day-notes"><summary>当天提醒与完整路程</summary><div class="detail-body"><p>{e(day['focus'])}</p><p>{e(day['km'])}（估算）</p><p class="serif">{e(day['story'])}</p></div></details><div class="fallback-heading">{icon('weather')}情况有变时</div>{''.join(alternative(a) for a in day['alternatives'])}</aside></div>
          <div class="day-utility"><div>{quicklinks}</div>{next_day}</div></article>'''

    def d7_choices():
        return '''<section class="day-plan-choice" aria-labelledby="d7-plan-title"><div><span class="kicker">D6晚确认 · D7只选一种</span><h4 id="d7-plan-title">回城这天，按体力做取舍。</h4></div><div class="d7-tabs" role="radiogroup" aria-label="D7行程走法"><label><input type="radio" name="d7-plan" value="rest" checked><span>回城休息<small>主线 · 不加票</small></span></label><label><input type="radio" name="d7-plan" value="museum"><span>藏文化博物院<small>早返城 · 另计门票</small></span></label><label><input type="radio" name="d7-plan" value="riyue"><span>日月山短停<small>天气允许 · 可取消</small></span></label></div><p id="d7-plan-summary" role="status">08:30离开黑马河，直回西宁，下午整理与休息。</p></section>'''

    def hotel(h,n):
        return f'''<article class="hotel-panel" id="hotel-panel-{n}" data-scene="{reading['hotel_images'][n]}" aria-labelledby="hotel-tab-{n}"><div class="hotel-scene">{picture(reading['hotel_images'][n])}<span class="hotel-city">{e(h['city'])}<small>{e(h['nights'])}</small></span><span class="scene-credit">城市景观参考 · 非酒店房型</span></div><div class="hotel-ticket"><span class="kicker">{e(reading['hotel_keys'][n])}</span><span class="arrangement-badge" data-arrangement-badge="hotel-{h['pid']}">候选</span><h3>{e(h['name'])}</h3><p class="hotel-address">{icon('map')}{e(h['address'])}</p><div class="hotel-price"><strong>¥{h['price']}</strong><span>每间每晚 · 规划估算</span></div><div class="hotel-actions">{loc(h['pid'],'查址与接驳')}<a class="text-link" href="{e(h['url'])}" target="_blank" rel="noopener noreferrer">酒店资料</a></div><details class="hotel-note"><summary>这家为什么合适，订前看什么</summary><div class="detail-body"><p>{e(h['note'])}</p><p>{e(h['alt'])}；需要3间双床，司机房餐另列。价格和房态按出行日期核实。</p></div></details></div></article>'''

    def food(f,n):
        asset=['noodles','tibetan','yogurt','handgrab'][n]
        return f'''<article class="food-card"><div class="food-image">{photo(asset)}<span class="food-stamp">{e(f['tag'])}</span></div><div class="food-copy"><h3>{e(f['name'])}</h3><div class="food-chips">{''.join(f'<span>{e(c)}</span>' for c in reading['food_chips'][n])}</div><p class="food-price">{e(f['price'])} · 预算</p><details class="food-detail"><summary>点单与候选店</summary><div class="detail-body"><p>{e(f['description'])}</p><p>{e(f['where'])}</p></div></details><div class="food-actions"><a class="text-link" data-day="{f['day']}" href="#day-{f['day']}">看当天</a>{loc(f['pid'],'哪里吃')}</div></div></article>'''

    categories={'sight':'景点','transport':'交通','stay':'住宿','food':'餐饮','other':'其他'}
    def region(p):
        text=p.get('area','')+' '+p.get('description',{}).get('group','')
        if any(s in text for s in ['兰州']):return '兰州'
        if any(s in text for s in ['夏河','甘加','桑科']):return '夏河'
        if any(s in text for s in ['同仁','黄南','热贡']):return '同仁'
        if any(s in text for s in ['茶卡','乌兰','黑马河','青海湖','共和','湟源','日月']):return '湖与盐'
        return '西宁'

    def detail_prose(p):
        desc=p.get('description',{})
        fields=[('地点简介',desc.get('intro','')),('为什么选这里',desc.get('why','')),('正确入口',desc.get('entry',p['address'])),('现场提示',desc.get('onsite',p.get('note','')))]
        text=''.join(f'<section><h4>{title}</h4><p>{e(value)}</p></section>' for title,value in fields if value)
        use=desc.get('route_use')
        if use:
            text+='<section class="optional-plan"><h4>怎样接回原行程</h4>'
            for label,key in [('先决定','decision_deadline'),('交通','transfer'),('时间与费用','cost_note')]:
                if use.get(key):text+=f'<p><strong>{label}</strong> · {e(use[key])}</p>'
            for step in use.get('steps',[]):text+=f'<p>{e(step if isinstance(step,str) else step.get("detail",str(step)))}</p>'
            text+='</section>'
        citations=''.join(f'<a class="text-link" href="{e(url)}" target="_blank" rel="noopener noreferrer">地点资料出处</a>' for url in desc.get('source_urls',[]))
        text+=f'<details class="detail-sources"><summary>资料出处</summary><p>{e(desc.get("source_note",""))}</p>{citations}</details>'
        return text

    def explorer_card(p):
        gallery=p.get('gallery',[])
        image=picture(gallery[0]) if gallery else '<div class="place-symbol">'+icon('map')+chapter_mark('contour')+'</div>'
        desc=p.get('description',{})
        role=desc.get('role','')
        badge=('雨天替换' if '雨天' in role else '早到可换' if '早到' in role or '早班' in role else '顺路选择' if p['id'] in {'shuijingxiang','heimahe-view'} else '主线替换') if p.get('optional') else '当天主线'
        short=refinement.get('sight_summaries',{}).get(p['id']) or desc.get('intro','').split('。')[0]+'。'
        count=len(gallery)
        return f'<article class="explore-card"><button data-place="{p["id"]}" class="explore-picture" aria-label="打开{e(p["name"])}详情">{image}<span>{badge}</span><small class="gallery-count">{count}个视角</small></button><div><span class="kicker">{e(desc.get("visit_duration","以当天安排为准"))} · {" / ".join("D"+str(n) for n in p["days"])}</span><h3><a href="#place-{p["id"]}" data-place="{p["id"]}">{e(desc.get("short_name",p["name"]))}</a></h3><p>{e(short)}</p><a class="text-link" data-place="{p["id"]}" href="#place-{p["id"]}">图集与走法</a></div></article>'

    def explorer():
        sights=[p for p in data['places'] if p['category']=='sight']
        sections=[]
        for name in ['兰州','夏河','同仁','西宁','湖与盐']:
            records=[p for p in sights if region(p)==name]
            if not records:continue
            background=reading.get('backgrounds',{}).get('city_images',{}).get(name,(records[0].get('gallery') or ['hero'])[0])
            intro=refinement.get('city_intros',{}).get(name,'')
            sections.append(f'<section class="city-explore" id="explore-{name}" data-scene="{background}"><div class="city-heading"><h3>{name}</h3><span>{len(records)}处可游览 · 先看主线，再看替换</span></div><p class="city-intro">{e(intro)}</p><div class="explore-grid">'+''.join(explorer_card(p) for p in records)+'</div></section>')
        return ''.join(sections)

    def foodbook():
        records=data.get('placebook',{}).get('foods',[])
        if not records:return ''.join(food(f,n) for n,f in enumerate(data['foods']))
        items={item['id']:(n,item) for n,day in enumerate(route['days'],1) for item in day['items']}
        sections=[]
        grouping=data.get('placebook',{}).get('food_groups') or [dict(group=g,food_ids=[f['id'] for f in records if f['group']==g]) for g in dict.fromkeys(f['group'] for f in records)]
        for gi,group_info in enumerate(grouping):
            group=group_info['group']
            cards=[]
            for original in [f for f in records if f['id'] in group_info['food_ids']]:
                f=dict(original)
                use=next((u for u in original.get('additional_uses',[]) if u['group']==group),None) if original['group']!=group else None
                if use:f={**f,'meal_id':use['meal_id'],'place_id':use['place_id']}
                image=f.get('image_asset')
                visual=picture(image) if image in images else '<div class="place-symbol">'+icon('food')+'</div>'
                n,it=items.get(f['meal_id'],(1,{}))
                meal_label=refinement.get('meal_labels',{}).get(f['meal_id']) or ('早餐' if 'breakfast' in f['meal_id'] else '午餐' if 'lunch' in f['meal_id'] else '晚餐')
                meal_label=re.sub(r'^D\d+\s*[·/：:]?\s*','',meal_label)
                cards.append(f'<article class="dish-card" id="dish-{gi}-{f["id"]}" tabindex="-1"><button class="dish-picture" data-place="{f["place_id"]}" aria-label="查{e(f["title"])}用餐地点">{visual}</button><div class="dish-copy"><span class="kicker">D{n} · {e(meal_label)}</span><h3>{e(f["title"])}</h3><p class="dish-flavor">{e(f["flavor"])}</p><details><summary>五六个人怎么点</summary><div class="detail-body"><p>{e(f["intro"])}</p><p>{e(f["portion"])}</p><p><strong>换一种吃法</strong> · {e(f["alternative"])}</p><a class="text-link" href="{e(f["source_url"])}" target="_blank" rel="noopener noreferrer">地方特色资料</a></div></details><div class="food-actions">{loc(f["place_id"],"查用餐片区")}<a class="text-link" href="#{f["meal_id"]}" data-cross-target="{f["meal_id"]}">去当天餐段</a></div></div></article>')
            background=reading.get('backgrounds',{}).get('city_images',{}).get(group,'hero' if '湖' in group else 'xining')
            sections.append(f'<section class="food-city" data-scene="{background}"><h3>{e(group)}</h3><p class="food-city-note">{e(group_info.get("note",""))}</p><div class="dish-grid">'+''.join(cards)+'</div></section>')
        return ''.join(sections)

    def place_card(p):
        asset=(p.get('gallery') or [reading['place_images'].get(p['id'])])[0]
        visual=picture(asset) if asset else f'<div class="place-symbol">{icon({"transport":"plane","stay":"bed","food":"food","sight":"temple"}.get(p["category"],"map"))}{chapter_mark("contour")}</div>'
        return f'''<article class="place-card" id="place-{p['id']}" data-category="{p['category']}"><div class="place-visual">{visual}</div><div class="place-copy"><span class="place-area">{e(p['area'])} · {categories[p['category']]}</span><h3>{e(p['name'])}</h3><details class="place-more"><summary>完整地址与地点资料</summary><div class="detail-body"><p>{e(p['address'])}</p>{detail_prose(p)}<p class="gallery-coverage">{e(p.get('gallery_notice',''))}</p><a href="{e(p['links'][0]['url'])}" data-amap-place="{p['id']}" class="text-link" target="_blank" rel="noopener noreferrer">高德地图查找</a></div></details><div class="place-actions">{loc(p['id'],'地点详情')}<button class="text-link" data-copy-address="{p['id']}">复制地址</button></div></div></article>'''

    def task(t):
        return f'''<article class="task"><label><input type="checkbox" data-task="{t['id']}"><span><strong>{e(t['label'])}</strong><small>{e(t['when'])}</small></span></label><details><summary>核对要点</summary><div class="detail-body"><p>{e(t['detail'])}</p></div></details></article>'''

    task_by_id={t['id']:t for t in data['checklist']}
    def task_group(g):
        return f'<div class="task-group" role="tabpanel" id="task-group-{g["id"]}" aria-labelledby="task-tab-{g["id"]}"><div class="task-group-title">{icon(g["icon"])}<h3>{g["label"]}，先完成这{len(g["ids"])}项。</h3></div>{"".join(task(task_by_id[id]) for id in g["ids"])}</div>'

    def budget_row(b):
        unit='全团1项' if b['basis']=='group' else '每人×人数' if b['basis']=='per_person' else f'{b["quantity"]}间夜'
        mid=(float(b['amount'])+float(b['amount_max']))/2
        total=mid*(1 if b['basis']=='group' else 6 if b['basis']=='per_person' else b['quantity'])
        return f'<tr id="budget-row-{b["id"]}"><td><strong>{e(b["label"])}</strong><span class="budget-unit">{unit}</span><details><summary>怎么算</summary><p>{e(b["note"])}</p></details></td><td class="money" id="money-{b["id"]}">¥{total:,.0f}</td></tr>'

    hotels=data['hotels']
    base_low=sum(float(b['amount'])*(1 if b['basis']=='group' else 6 if b['basis']=='per_person' else b['quantity']) for b in route['budget'])+sum(o['amount']*6 for o in data['budget_options'] if o['checked'])
    base_high=sum(float(b['amount_max'])*(1 if b['basis']=='group' else 6 if b['basis']=='per_person' else b['quantity']) for b in route['budget'])+sum(o['amount']*6 for o in data['budget_options'] if o['checked'])
    base_mid=(base_low+base_high)/2
    number=lambda n:format(int(n+.5),',')
    nights=[('D1','兰州',0),('D2','夏河',1),('D3','同仁',2),('D4','西宁',3),('D5–D6','黑马河·连住',4),('D7','西宁',3)]
    navnames={'today':'随行','explore':'图册','places':'查址','budget':'预算','prepare':'行前'}
    iconnames={'today':'ticket','explore':'camera','places':'map','budget':'check','prepare':'bag'}
    substitutions={
      'HERO_IMAGE':picture('hero','hero-photo'),
      'HERO_SMALL_ONE':picture('temple-detail' if 'temple-detail' in images else 'labrang'),
      'HERO_SMALL_TWO':picture('chaka'),
      'COMPANION':companion_html(data,picture),'ARRANGEMENTS':arrangements_html(data),
      'ARRANGEMENT_DATA':j(arrangement_records(data)),
      'ROUTE_MAP':atlas_html(root,picture,offline=offline),
      'WHEEL':chapter_mark('wheel'),'LAKE':chapter_mark('lake'),'SALT':chapter_mark('salt'),'CONTOUR':chapter_mark('contour'),
      'ROUTE_DAYS':''.join(f'<a href="#day-{i}" data-day="{i}"><span>D{i:02d}</span><div><strong>{e(c)}</strong><small>{e(day_briefs.get(i,{}).get("summary",reading["days"][i-1]["short"]))}</small></div></a>' for i,c in enumerate(city,1)),
      'LANDSCAPE_ONE':photo('ganjia'),'LANDSCAPE_TWO':photo('labrang'),'LANDSCAPE_THREE':photo('chaka'),
      'DAY_TABS':''.join(f'<a class="daytab" id="tab-{i}" aria-current="{"step" if i==1 else "false"}" href="#day-{i}" data-day="{i}"><span><b>D{i:02d}</b>{e(c)}</span></a>' for i,c in enumerate(city,1)),
      'DAYS':''.join(day_panel(i,day) for i,day in enumerate(route['days'],1)),
      'HOTEL_NIGHTS':''.join(f'<button id="hotel-tab-{n}{"-return" if day=="D7" else ""}" data-hotel="{n}" aria-controls="hotel-panel-{n}" aria-pressed="false"><span>{day}</span><strong>{e(name)}</strong></button>' for day,name,n in nights),
      'HOTELS':''.join(hotel(h,n) for n,h in enumerate(hotels)),
      'TICKET_ICON':icon('ticket'),'ROOM_ICON':icon('bed'),'BUS_ICON':icon('bus'),'PLANE_ICON':icon('plane'),'MAP_ICON':icon('map'),'BAG_ICON':icon('bag'),'FOOD_ICON':icon('food'),'CHECK_ICON':icon('check'),'HEALTH_ICON':icon('health'),'SUN_ICON':icon('sun'),'WEATHER_ICON':icon('weather'),
      'VEHICLE':vehicle_illustration(),'PACKING_ART':packing_illustration(),
      'ALTITUDE':altitude_chart([1500,2950,2500,2260,3200,3200,2260,350],['兰州','夏河','同仁','西宁','黑马河','黑马河','西宁','自贡']),
      'CONTRACT':e(data['transport_contract']),
      'FOOD_CARDS':foodbook(),
      'EXPLORER':explorer(),
      'SIGHT_COUNT':str(sum(p['category']=='sight' for p in data['places'])),
      'PLACE_COUNT':str(len(data['places'])),
      'BUDGET_PER':number(base_mid*1.1/6),'BUDGET_TOTAL':number(base_mid*1.1),
      'BUDGET_LOW':number(base_low*1.1/6),'BUDGET_HIGH':number(base_high*1.1/6),'BUDGET_BUFFER':number(base_mid*.1/6),
      'BUDGET_OPTIONS_TOTAL':number(sum(o['amount']*6 for o in data['budget_options'] if o['checked'])),
      'PLACE_DAYS':''.join(f'<option value="{i}">D{i:02d} · {c}</option>' for i,c in enumerate(city,1)),
      'PLACE_TYPES':''.join(f'<option value="{key}">{value}</option>' for key,value in categories.items()),
      'PLACE_CARDS':''.join(place_card(p) for p in data['places']),
      'BUDGET_ROWS':''.join(budget_row(b) for b in route['budget']),
      'BUDGET_OPTIONS':''.join(f'<label class="checkline"><input id="option-{o["id"]}" type="checkbox" {"checked" if o["checked"] else ""}><span>{e(o["label"])}<b>¥{o["amount"]}/人</b></span></label>' for o in data['budget_options']),
      'TASK_TABS':''.join(f'<button id="task-tab-{g["id"]}" role="tab" data-task-group="{g["id"]}" aria-controls="task-group-{g["id"]}" aria-selected="false">{icon(g["icon"])}{g["label"]}<span data-group-count="{g["id"]}">0/{len(g["ids"])}</span></button>' for g in reading['task_groups']),
      'TASK_GROUPS':''.join(task_group(g) for g in reading['task_groups']),
      'PACKING_IMAGE':picture('packing'),
      'ROAD_IMAGE':picture('travel-detail' if 'travel-detail' in images else 'hero'),
      'RETURN_IMAGE':picture('xining' if 'xining' in images else 'hero'),
      'BUDGET_IMAGE':picture('heimahe' if 'heimahe' in images else 'hero'),
      'SOURCES':''.join(f'<div class="source-item"><a href="{e(s["url"])}" target="_blank" rel="noopener noreferrer">{e(s["title"])}</a><small>{e(s["note"])}</small></div>' for s in data['sources']),
      'IMAGE_CREDITS':''.join(f'<p><strong>{e(m["title"])}</strong> · {e(m["caption"])} · '+(f'<a href="{e(m["source_url"])}" target="_blank" rel="noopener noreferrer">{e(m["author"])} · 实拍出处</a>' if m.get('source_url') else '原创概念静物')+'</p>' for m in manifest['images']),
      'MEDICAL_SOURCES':refs(['health-cn','health']),
      'WEATHER_SOURCES':refs(['weather','roads-now']),
      'MOBILE_DOCK':''.join(f'<a href="#{key}">{icon(iconnames[key])}<span>{label}</span></a>' for key,label in navnames.items()),
      'DATA':j(data),'MEDIA':j(public_media),'READING':j(reading),'MARKDOWN':j((root/'exports/roadbook.md').read_text()),
      'REFINEMENT':j({k:v for k,v in refinement.items() if k in {'checked_at','day_briefs','d7_variants','sight_summaries','meal_labels','city_intros'}}),
      'JS':(root/'app.js').read_text()+'\n'+(root/'companion.js').read_text()+'\n'+(root/'controls.js').read_text()+'\n'+(root/'amap.js').read_text()+'\n'+(root/'temporal.js').read_text(),
      'FONT_LICENSE':(root/'fonts/OFL-NotoSerifSC.txt').read_text().replace('--','—'),
    }
    if 'pattern-wheel' in images:
        substitutions['WHEEL']=picture('pattern-wheel','motif-picture')
    css=(root/'style.css').read_text()+'\n'+((root/'refinement.css').read_text() if (root/'refinement.css').exists() else '')+'\n'+(root/'atlas.css').read_text()+'\n'+(root/'spacing.css').read_text()+'\n'+(root/'polish.css').read_text()+'\n'+(root/'journal.css').read_text()+'\n'+(root/'mobile.css').read_text()+'\n'+(root/'material.css').read_text()
    css+='\n'+(root/'amap.css').read_text()
    css+='\n'+(root/'temporal.css').read_text()+'\n'+(root/'surfaces.css').read_text()
    for token, name in [('@@font_songti@@','songti.woff2'),('@@font_songti_semibold@@','songti-semibold.woff2')]:
        body=(root/'fonts'/name).read_bytes()
        if offline:
            value='data:font/woff2;base64,'+base64.b64encode(body).decode()
        else:
            import hashlib
            value='assets/'+name[:-6]+'.'+hashlib.sha256(body).hexdigest()[:12]+'.woff2'
            (root.parent/'dist'/value).write_bytes(body)
        css=css.replace(token,value)
    photo_css=(':root{'+''.join(f'--photo-{m["id"]}:url("data:image/webp;base64,{base64.b64encode((root/m["file"]).read_bytes()).decode()}");' for m in manifest['images'])+'}') if offline else ''
    substitutions['PAGE_MODE']='offline' if offline else 'online'
    substitutions['PRELOAD']=f'<link rel="preload" as="image" href="{e(images["hero"]["url"])}" imagesrcset="{e(images["hero"].get("srcset",""))}" imagesizes="(max-aspect-ratio: 1/1) 160vh, 100vw" fetchpriority="high">' if not offline else ''
    substitutions['CSS']=css+photo_css
    template=(root/'presentation/site.html').read_text()
    result=re.sub(r'@@([A-Z_]+)@@',lambda m:substitutions[m[1]],template)
    result=re.sub(r'\n[ \t]+\n','\n\n',result)
    from amap_links import normalize_html_links
    result=normalize_html_links(result)
    if re.search(r'@@[A-Z_]+@@',result):raise ValueError('Unresolved presentation placeholder')
    font_manifest=json.loads((root/'fonts/songti-manifest.json').read_text())
    supported=set(font_manifest['covered_codepoints'])
    missing_han=sorted({ord(c) for c in re.findall(r'[\u3400-\u9fff]',result)}-supported)
    if missing_han:raise ValueError('Rebuild Songti font subset for new characters: '+''.join(map(chr,missing_han)))
    return result,used
