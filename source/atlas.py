# -*- coding: utf-8 -*-
"""Draw a self-contained route atlas with separate wide and mobile compositions."""
import html
import json
from pathlib import Path

def atlas_html(root, picture):
    root=Path(root)
    atlas=json.loads((root/'map-data/route-atlas.json').read_text())
    lake=json.loads((root/'map-data/qinghai-lake-natural-earth.geojson').read_text())['features'][0]['geometry']['coordinates'][0]
    e=lambda value:html.escape(str(value),quote=True)

    def lake_path(mode):
        # Natural Earth shoreline; fit into each intentionally schematic composition.
        minx,maxx=min(p[0] for p in lake),max(p[0] for p in lake)
        miny,maxy=min(p[1] for p in lake),max(p[1] for p in lake)
        left,top,width,height=(169,48,211,127) if mode=='wide' else (100,23,184,126)
        points=[(left+(x-minx)/(maxx-minx)*width,top+(maxy-y)/(maxy-miny)*height) for x,y,*_ in lake]
        # Preserve the outline while avoiding thousands of subpixel vertices.
        clean=[]
        for p in points:
            if not clean or (p[0]-clean[-1][0])**2+(p[1]-clean[-1][1])**2>.8:clean.append(p)
        return 'M'+'L'.join(f'{x:.1f},{y:.1f}' for x,y in clean)+'Z'

    def diagram(mode):
        wide=mode=='wide';width,height=(860,540) if wide else (480,560)
        prefix='atlas-'+mode
        legs={
          'wide':{
            'lanzhou-xiahe':'M766 262C791 334 697 438 617 462',
            'xiahe-ganjia':'M617 462C637 426 627 393 600 369',
            'ganjia-tongren':'M600 369C558 348 528 349 486 359',
            'tongren-xining':'M486 359C446 298 443 219 477 163',
            'xining-erlangjian':'M477 163C422 182 359 192 302 219',
            'erlangjian-heimahe':'M302 219C259 227 216 211 181 183',
            'heimahe-chaka':'M181 183C150 163 104 169 77 202',
            'chaka-heimahe':'M77 202C109 231 153 220 181 183',
            'heimahe-xining':'M181 183C246 296 391 290 477 163'},
          'mobile':{
            'lanzhou-xiahe':'M407 240C454 301 456 429 397 478',
            'xiahe-ganjia':'M397 478C421 450 418 411 391 391',
            'ganjia-tongren':'M391 391C353 371 307 359 266 371',
            'tongren-xining':'M266 371C227 282 278 180 331 113',
            'xining-erlangjian':'M331 113C315 154 278 178 231 190',
            'erlangjian-heimahe':'M231 190C195 208 157 198 121 171',
            'heimahe-chaka':'M121 171C66 180 46 230 58 277',
            'chaka-heimahe':'M58 277C116 267 143 225 121 171',
            'heimahe-xining':'M121 171C167 291 292 254 331 113'}
        }[mode]
        labels={
          'wide':{'lanzhou':(754,224,'end'),'xiahe':(642,485,'start'),'ganjia':(624,353,'start'),'tongren':(458,389,'end'),'xining':(493,126,'start'),'erlangjian':(310,253,'start'),'heimahe':(171,149,'end'),'chaka':(45,243,'start')},
          'mobile':{'lanzhou':(442,195,'end'),'xiahe':(433,520,'end'),'ganjia':(424,343,'end'),'tongren':(238,402,'end'),'xining':(375,67,'end'),'erlangjian':(236,229,'start'),'heimahe':(94,139,'end'),'chaka':(31,323,'start')}
        }[mode]
        terrain=('M20 94Q85 29 137 72T243 36T366 56T499 46T634 87T829 66 M35 109Q88 64 143 101T274 68T402 88T520 74T653 120T838 104 M39 441Q94 385 148 429T274 409T399 444 M37 458Q111 417 170 453T297 438T411 465 M533 277Q582 227 645 259T741 209 M548 293Q608 256 658 285T756 238') if wide else ('M23 60Q61 17 111 55T213 24T318 46T449 27 M21 79Q71 38 119 77T231 52T341 74T455 49 M44 433Q96 386 151 423T253 438 M49 450Q118 417 176 451T279 464 M308 290Q349 267 383 289T453 276')
        lake_label=(275,112) if wide else (191,91)
        nodes=[]
        for stop in atlas['stops']:
            x,y=stop[mode];tx,ty,anchor=labels[stop['id']]
            nodes.append(f'''<a href="#day-{stop['days'][0]}" class="route-stop atlas-stop" role="button" data-map-stop="{stop['id']}" data-map-days="{' '.join(map(str,stop['days']))}" aria-pressed="{'true' if stop['id']=='lanzhou' else 'false'}" aria-label="{e(stop['label'])}，查看路线与停留"><circle class="map-hit" cx="{x}" cy="{y}" r="33"/><circle class="map-halo" cx="{x}" cy="{y}" r="17"/><circle class="map-pin" cx="{x}" cy="{y}" r="6"/><text class="map-place-label" x="{tx}" y="{ty}" text-anchor="{anchor}">{e(stop['label'])}</text><text class="map-stop-note" x="{tx}" y="{ty+22}" text-anchor="{anchor}">{e(stop['sub'])}</text></a>''')
        paths=''.join(f'<path class="atlas-leg {"is-return" if key in {"chaka-heimahe","heimahe-xining"} else ""}" data-map-leg="{key}" d="{path}"/>' for key,path in legs.items())
        north=f'<g class="atlas-north" transform="translate({width-44},31)"><text text-anchor="middle" y="-4">N</text><path d="M0 5-4 19 0 16 4 19Z"/></g>'
        return f'''<svg class="atlas-svg atlas-{mode}" viewBox="0 0 {width} {height}" role="group" aria-label="甘南青海路线图，点击八处地点查看对应日程；示意图未按比例。">
          <defs><pattern id="{prefix}-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#7fa29a" stroke-width=".55" opacity=".2"/></pattern><linearGradient id="{prefix}-water" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b9d9d5"/><stop offset="1" stop-color="#7eafb3"/></linearGradient></defs>
          <rect width="{width}" height="{height}" fill="#edf3e7"/><rect width="{width}" height="{height}" fill="url(#{prefix}-grid)"/>
          <path class="atlas-relief" d="{terrain}"/>
          <path class="atlas-lake-shore" d="{lake_path(mode)}" fill="url(#{prefix}-water)"/>
          <text class="atlas-lake-label" x="{lake_label[0]}" y="{lake_label[1]}" text-anchor="middle">青海湖</text><text class="atlas-water-note" x="{lake_label[0]}" y="{lake_label[1]+22}" text-anchor="middle">QINGHAI LAKE</text>
          <text class="atlas-region" x="{380 if wide else 205}" y="{329 if wide else 344}" text-anchor="middle">青 海</text><text class="atlas-region" x="{723 if wide else 414}" y="{410 if wide else 318}" text-anchor="middle">甘 肃</text>
          <g class="atlas-road-casing">{''.join(f'<path d="{path}"/>' for path in legs.values())}</g><g class="atlas-routes">{paths}</g>
          {''.join(nodes)}{north}
          <g class="atlas-air-label" transform="translate({657 if wide else 318},{152 if wide else 269})"><path d="m0 8 22-6-10 13-3-6Z"/><text x="29" y="12">兰州进</text></g>
          <g class="atlas-air-label" transform="translate({381 if wide else 238},{104 if wide else 37})"><path d="m0 8 22-6-10 13-3-6Z"/><text x="29" y="12">西宁出</text></g>
          <g class="atlas-loop-note" transform="translate({45 if wide else 28},{304 if wide else 363})"><path d="M0 0h51"/><text y="25">茶卡当天往返</text><text y="46">黑马河连住两晚</text></g>
          <text class="atlas-scale-note" x="{width-25}" y="{height-20}" text-anchor="end">方位与顺序示意 · 未按比例</text>
        </svg>'''

    tabs=''.join(f'<button type="button" role="tab" id="map-tab-{day["day"]}" data-map-day="{day["day"]}" aria-controls="route-preview" aria-selected="{str(day["day"]==1).lower()}" aria-pressed="{str(day["day"]==1).lower()}" tabindex="{0 if day["day"]==1 else -1}"><span>D{day["day"]}</span><small>{e(day["title"].split("，")[0].replace("去拉卜楞的慢时光","拉卜楞").replace("隆务寺之后","同仁").replace("二郎剑看湖","青海湖").replace("带着湖色返回西宁","返西宁").replace("从西宁","回自贡").replace("甘加草原","甘加").replace("茶卡当天往返","茶卡往返"))}</small></button>' for day in atlas['days'])
    options=''.join(f'<option value="{d["day"]}">D{d["day"]} · {e(d["title"])}</option>' for d in atlas['days'])
    return f'''<section class="route-atlas" id="route-atlas" aria-labelledby="atlas-title"><div class="atlas-heading"><div><span class="kicker">ROUTE ATLAS · 一路向西</span><h3 id="atlas-title">把八天，落在地图上。</h3></div><span class="atlas-direction">兰州进 · 西宁出</span></div><div class="atlas-controls"><div class="map-day-tabs" role="tablist" aria-label="在地图预览旅行天次">{tabs}</div><label class="map-day-select" for="map-day"><span>看哪一天</span><select id="map-day">{options}</select></label></div><div class="atlas-canvas">{diagram('wide')}{diagram('mobile')}</div><div class="atlas-legend"><span><i></i>主线</span><span><i class="return"></i>返回 / 往返</span><small>点地点看停留，点日期看走法</small></div><article class="atlas-preview" id="route-preview" role="tabpanel" aria-labelledby="map-tab-1"><div class="map-preview-image">{picture('lanzhou')}</div><div class="map-preview-copy"><span id="map-preview-day" class="kicker">D1 · 接机入城</span><h4 id="map-preview-title" role="status">兰州落脚</h4><p id="map-preview-summary">自贡到天府，飞抵兰州。先入住，再看黄河边的晚风。</p><div class="map-preview-actions"><a class="text-link" id="map-preview-place" href="#place-zhongshan" data-place="zhongshan">看地点与入口</a><a class="text-link" id="map-preview-itinerary" href="#day-1" data-day="1">看D1完整行程</a></div></div></article><details class="atlas-notes"><summary>地图说明与实际导航</summary><p>这是路线顺序与大致方位的旅行示意，曲线不代表实际道路。甘加停车点和每日行车路线由司机前晚核实；查看地点详情中的外部地图进行实际导航。青海湖轮廓据 Natural Earth 公共领域数据绘制，画幅作了示意适配。</p><a href="{e(atlas['lake_source'])}" target="_blank" rel="noopener noreferrer">湖岸轮廓数据出处</a></details></section>'''
