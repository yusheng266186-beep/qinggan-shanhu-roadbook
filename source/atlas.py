# -*- coding: utf-8 -*-
"""Georeferenced watercolor atlas. Geometry is WGS84, displayed in Mercator."""
import base64
import hashlib
import html
import json
import math
from pathlib import Path

BOUNDS = (98.4, 34.55, 104.35, 37.85)
MERC = lambda lat: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))
ASPECT = (BOUNDS[2] - BOUNDS[0]) / (MERC(BOUNDS[3]) - MERC(BOUNDS[1]))


def project(coordinates, mode='wide'):
    """One uniform Mercator scale; labels alone may move between compositions."""
    lon, lat = coordinates[:2]
    left, top, width = (0, 34, 1200) if mode == 'wide' else (0, 32, 720)
    scale = width / (BOUNDS[2] - BOUNDS[0])
    return left + (lon - BOUNDS[0]) * scale, top + (MERC(BOUNDS[3]) - MERC(lat)) * scale


def simplify(points, tolerance=.65):
    if len(points) <= 2:
        return points
    a, b = points[0], points[-1]
    dx, dy = b[0]-a[0], b[1]-a[1]
    denom = dx*dx + dy*dy
    maximum, index = 0, 0
    for i, p in enumerate(points[1:-1], 1):
        t = max(0, min(1, ((p[0]-a[0])*dx + (p[1]-a[1])*dy)/denom)) if denom else 0
        distance = (p[0]-a[0]-t*dx)**2 + (p[1]-a[1]-t*dy)**2
        if distance > maximum:
            maximum, index = distance, i
    if maximum > tolerance*tolerance:
        return simplify(points[:index+1], tolerance)[:-1] + simplify(points[index:], tolerance)
    return [a, b]


def path_for(coordinates, mode, close=False):
    points = simplify([project(p, mode) for p in coordinates], .4 if close else .6)
    return 'M' + 'L'.join(f'{x:.2f},{y:.2f}' for x, y in points) + ('Z' if close else '')


def atlas_html(root, picture, offline=True):
    root = Path(root)
    atlas = json.loads((root/'map-data/route-atlas.json').read_text())
    geo = json.loads((root/'map-data/geographic-routes.json').read_text())
    features = geo['features']
    coordinates = {key: value['coordinates'] for key, value in geo['stops'].items()}
    lake = json.loads((root/'map-data/qinghai-lake-natural-earth.geojson').read_text())['features'][0]['geometry']['coordinates'][0]
    e = lambda value: html.escape(str(value), quote=True)

    def asset(name):
        source = root/'map-data'/name
        content = source.read_bytes()
        if offline:
            return 'data:image/webp;base64,'+base64.b64encode(content).decode()
        path = 'assets/'+source.stem+'.'+hashlib.sha256(content).hexdigest()[:12]+'.webp'
        (root.parent/'dist'/path).write_bytes(content)
        return path

    art = asset('atlas-watercolor.webp')
    preview = art if offline else asset('atlas-preview.webp')
    deferred = '' if offline else ' data-src="'+e(art)+'"'
    # A shared image definition avoids duplicating the embedded bitmap on mobile.
    definitions = f'<svg class="atlas-definitions" width="0" height="0" aria-hidden="true"><defs><image id="atlas-map-paint" width="1200" height="{1200/ASPECT:.3f}" href="{e(preview)}"{deferred} preserveAspectRatio="none"/></defs></svg>'
    labels = {
        'wide': {'lanzhou': (1065, 427), 'xiahe': (925, 765), 'ganjia': (1000, 620), 'tongren': (640, 680), 'xining': (760, 291), 'erlangjian': (488, 453), 'heimahe': (270, 420), 'chaka': (105, 382)},
        'mobile': {'lanzhou': (610, 225), 'xiahe': (508, 665), 'ganjia': (610, 485), 'tongren': (252, 548), 'xining': (418, 95), 'erlangjian': (304, 350), 'heimahe': (129, 90), 'chaka': (100, 390)}
    }
    phone_notes = {'lanzhou':'D1 · 黄河岸','xiahe':'D2 · 拉卜楞','ganjia':'D3 · 草原','tongren':'D3–4 · 热贡','xining':'D4 / 7–8','erlangjian':'D5 · 湖畔','heimahe':'D5–6 · 连住','chaka':'D6 · 当天往返'}

    def diagram(mode):
        mobile = mode == 'mobile'
        width, height = (720, 670) if mobile else (1200, 875)
        prefix = 'atlas-'+mode
        nodes, routes, casings = [], [], []
        for feature in features:
            key = feature['properties']['id']
            geometry = feature['geometry']
            if geometry['type'] != 'LineString':
                raise ValueError('Road geometry must be a georeferenced LineString')
            d = path_for(geometry['coordinates'], mode)
            returning = key in {'chaka-heimahe', 'heimahe-xining'}
            routes.append(f'<path class="atlas-leg {"is-return" if returning else ""}" data-map-leg="{e(key)}" d="{d}"/>')
            casings.append(f'<path d="{d}"/>')
        for stop in atlas['stops']:
            key = stop['id']
            lon, lat = coordinates[key]
            x, y = project([lon, lat], mode)
            tx, ty = labels[mode][key]
            if mobile:
                ty -= {'lanzhou':25,'xiahe':75,'ganjia':35,'tongren':48,'xining':15,'erlangjian':20,'heimahe':20,'chaka':30}[key]
            # The pin stays at its projected coordinate. A leader separates close labels.
            delta_x, delta_y = x-tx, y-ty
            norm = max(abs(delta_x)/(100 if mobile else 83), abs(delta_y)/(56 if mobile else 39), 1)
            end_x, end_y = tx+delta_x/norm, ty+delta_y/norm
            sw, sh = (200, 112) if mobile else (166, 78)
            subtitle = 'D'+(' / '.join(map(str,stop['days'])))+' · '+stop['sub']
            if mobile:
                subtitle = phone_notes[key]
            nodes.append(f'''<a href="#day-{stop['days'][0]}" class="atlas-stop" role="button" data-map-stop="{key}" data-map-days="{' '.join(map(str,stop['days']))}" data-lon="{lon}" data-lat="{lat}" aria-pressed="{'true' if key=='lanzhou' else 'false'}" aria-label="{e(stop['label'])}，查看路线与停留">
              <path class="map-leader" d="M{x:.2f},{y:.2f}L{end_x:.2f},{end_y:.2f}"/>
              <circle class="map-halo" cx="{x:.2f}" cy="{y:.2f}" r="{11 if mobile else 10}"/><circle class="map-pin" cx="{x:.2f}" cy="{y:.2f}" r="{4 if mobile else 3.6}"/>
              <g class="map-callout"><rect class="map-hit" x="{tx-sw/2}" y="{ty-sh/2}" width="{sw}" height="{sh}" rx="3"/>
              <text class="map-place-label" x="{tx}" y="{ty+5}" text-anchor="middle">{e(stop['label'])}</text>
              <text class="map-stop-note" x="{tx}" y="{ty+(38 if mobile else 29)}" text-anchor="middle">{e(subtitle)}</text></g>
            </a>''')
        lake_d = path_for(lake, mode, close=True)
        qx, qy = project([100.14, 36.98], mode)
        # Grid and scale use the same projection as roads and stops.
        grid = []
        for lon in [99, 100, 101, 102, 103, 104]:
            x, top = project([lon, BOUNDS[3]], mode)
            _, bottom = project([lon, BOUNDS[1]], mode)
            grid.append(f'<path d="M{x:.2f},{top:.2f}V{bottom:.2f}"/>')
        for lat in [35, 36, 37]:
            left, y = project([BOUNDS[0],lat], mode)
            right, _ = project([BOUNDS[2],lat], mode)
            grid.append(f'<path d="M{left:.2f},{y:.2f}H{right:.2f}"/>')
        north_x, north_y = (664, 44) if mobile else (1120, 98)
        scale_km = 100 if mobile else 50
        scale_width = scale_km/111.32/math.cos(math.radians(36.2))*width/(BOUNDS[2]-BOUNDS[0])
        sx, sy = (35, 626) if mobile else (50, 810)
        tx, ty = project([100.80,37.50],mode)
        return f'''<svg class="atlas-svg atlas-{mode}" viewBox="0 0 {width} {height}" role="group" data-projection="EPSG:3857" aria-label="真实地理绘制的甘南青海路线地图，北朝上，点击地点或天次查看行程。">
          <defs><linearGradient id="{prefix}-water" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#a9d5d4" stop-opacity=".18"/><stop offset="1" stop-color="#3d929c" stop-opacity=".38"/></linearGradient><clipPath id="{prefix}-lake"><path d="{lake_d}"/></clipPath></defs>
          <rect class="atlas-paper" width="{width}" height="{height}"/>
          <use class="atlas-map-art" href="#atlas-map-paint" transform="translate(0 {32 if mobile else 34}) scale({.6 if mobile else 1})"/>
          <g class="atlas-graticule">{''.join(grid)}</g>
          <path class="atlas-lake-shore" data-geographic-feature="qinghai-lake" d="{lake_d}" fill="url(#{prefix}-water)"/>
          <text class="atlas-lake-label" x="{qx:.2f}" y="{qy:.2f}" text-anchor="middle">青海湖</text><text class="atlas-water-note" x="{qx:.2f}" y="{qy+(22 if mobile else 24):.2f}" text-anchor="middle">QINGHAI LAKE</text>
          <text class="atlas-mountain-label" x="{tx:.2f}" y="{ty:.2f}" transform="rotate(-12 {tx:.2f} {ty:.2f})">祁 连 山 脉</text>
          <g class="atlas-road-casing">{''.join(casings)}</g><g class="atlas-routes">{''.join(routes)}</g>
          {''.join(nodes)}
          <g class="atlas-north" transform="translate({north_x} {north_y})"><text text-anchor="middle" y="-13">N</text><path class="north-light" d="M0-3 10 23 0 17Z"/><path d="M0-3-10 23 0 17Z"/><circle cy="11" r="24"/></g>
          <g class="atlas-scale" transform="translate({sx} {sy})"><path d="M0-5V0H{scale_width:.2f}V-5M{scale_width/2:.2f} 0v-4"/><text y="24">0</text><text x="{scale_width:.2f}" y="24" text-anchor="end">{scale_km} km</text></g>
          <text class="atlas-coordinate-note" x="{width-38}" y="{height-21}" text-anchor="end">{ '北朝上 · 真实地理' if mobile else '98°24′E — 104°21′E  /  34°33′N — 37°51′N'}</text>
        </svg>'''

    short_titles=['兰州','拉卜楞','甘加同仁','回西宁','青海湖','茶卡往返','返西宁','回自贡']
    tabs=''.join(f'<button type="button" role="tab" id="map-tab-{d["day"]}" data-map-day="{d["day"]}" aria-controls="route-preview" aria-selected="{str(d["day"]==1).lower()}" aria-pressed="{str(d["day"]==1).lower()}" tabindex="{0 if d["day"]==1 else -1}"><span>D{d["day"]}</span><small>{short_titles[d["day"]-1]}</small></button>' for d in atlas['days'])
    options=''.join(f'<option value="{d["day"]}">D{d["day"]} · {e(d["title"])}</option>' for d in atlas['days'])
    return f'''<section class="route-atlas" id="route-atlas" aria-labelledby="atlas-title">{definitions}
      <div class="atlas-heading"><div><span class="kicker">A WATERCOLOR ATLAS · 山湖之间</span><h3 id="atlas-title">沿着山脉，走向湖蓝。</h3></div><span class="atlas-direction">兰州进 <i>→</i> 西宁出<span>甘南 · 青海 · 八日</span></span></div>
      <div class="atlas-controls"><div class="map-day-tabs" role="tablist" aria-label="在地图预览旅行天次">{tabs}</div><label class="map-day-select" for="map-day"><span>旅行天次</span><select id="map-day">{options}</select></label></div>
      <div class="atlas-map-frame"><div id="atlas-viewport" class="atlas-viewport" tabindex="0" role="region" aria-label="路线地图，可用放大按钮查看细节"><div class="atlas-canvas">{diagram('wide')}{diagram('mobile')}</div></div><div class="atlas-zoom" aria-label="地图缩放"><button type="button" data-map-zoom="in" aria-label="放大地图">＋</button><button type="button" data-map-zoom="out" aria-label="缩小地图" disabled>−</button><button type="button" data-map-zoom="reset" aria-label="还原全图">全图</button><output id="map-zoom-status" aria-live="polite">100%</output></div><span class="atlas-pan-hint">放大后可滑动地图查看</span></div>
      <div class="atlas-legend"><span><i></i>当天行程</span><span><i class="return"></i>返回 / 往返</span><small>点地名看停留 · 线路依据公开公路路网</small></div>
      <article class="atlas-preview" id="route-preview" role="tabpanel" aria-labelledby="map-tab-1"><div class="map-preview-image">{picture('lanzhou')}</div><div class="map-preview-copy"><span id="map-preview-day" class="kicker">D1 · 接机入城</span><h4 id="map-preview-title" role="status">兰州落脚</h4><p id="map-preview-summary">自贡到天府，飞抵兰州。先入住，再看黄河边的晚风。</p><div class="map-preview-actions"><a class="text-link" id="map-preview-place" href="#place-zhongshan" data-place="zhongshan">看地点与入口</a><a class="text-link" id="map-preview-itinerary" href="#day-1" data-day="1">看D1完整行程</a></div></div></article>
      <details class="atlas-notes"><summary>地图依据与实际导航</summary><div class="atlas-source-body"><p>地点按真实经纬度绘制，南北朝向与比例一致；近邻地点用引线分开标注。地形以真实高程为底稿作水彩重绘，湖岸据 Natural Earth 数据叠加。线路采用 OpenStreetMap / OSRM 公路路网参考，不含实时路况、施工与临时管制；甘加标注代表公共道路区域，具体许可停车点仍由司机确认。</p><p class="atlas-attribution">路网 © OpenStreetMap contributors（ODbL） · 地形 Mapzen / AWS，底层 SRTM、GMTED2010 · 湖岸 Natural Earth（公共领域）</p><div class="atlas-source-links"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">路网与地点</a><a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener noreferrer">高程数据</a><a href="{e(atlas['lake_source'])}" target="_blank" rel="noopener noreferrer">湖岸数据</a></div></div></details>
    </section>'''
