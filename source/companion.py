"""Compact travel companion and explicit, locally managed arrangement states."""
import html,json
from pathlib import Path

def companion_html(data, picture):
    e=lambda s:html.escape(str(s),quote=True)
    days=data['routes'][0]['days']
    options=''.join(f'<option value="{n}">D{n} · {e(d["area"])}</option>' for n,d in enumerate(days,1))
    return f'''<section class="section companion-section" id="today" data-scene="lanzhou" aria-labelledby="today-title"><div class="wrap"><div class="companion-heading"><div><span class="kicker">ON THE ROAD · 今日随行</span><h2 id="today-title">这一天，放在手边。</h2><p>手动选择旅行天次，出发、吃饭、落脚一处看。</p></div><label class="today-select" for="today-day">旅行天次<select id="today-day">{options}</select></label></div>
    <div class="companion-layout"><div class="today-visual">{picture('lanzhou')}<span id="today-date">日期未定 · 按D1预览</span></div><div class="today-board"><div class="today-topline"><span id="today-area">自贡 · 天府机场 · 兰州</span><span class="arrangement-badge">规划参考</span></div><p class="today-focus" id="today-focus">先入住，再按落地时间决定黄河散步。</p><label class="today-step-label" for="today-step">当前步骤 <small>手动记录，不按演示时刻自动推进</small></label><select id="today-step" aria-label="选择当前步骤"><option>自贡出发，整车到天府机场</option></select><div class="today-current"><span id="today-time">参考时段</span><h3 id="today-step-title">自贡出发，整车到天府机场</h3><p id="today-step-note">时刻按实际票面核对。</p><div id="today-place-actions" class="today-actions"></div></div><div class="today-step-controls"><button type="button" id="today-prev" class="text-link">上一步</button><span id="today-progress">1 / 6</span><button type="button" id="today-next" class="btn">下一步</button></div></div></div>
    <div class="today-practical"><article><span class="kicker">路上</span><strong id="today-drive">—</strong><small id="today-altitude"></small></article><article><span class="kicker">今晚</span><strong id="today-stay-name">住宿候选</strong><div id="today-stay-link"></div></article><article><span class="kicker">吃什么</span><strong id="today-meal-name">当天食单</strong><div id="today-meal-link"></div></article></div><div class="today-footer"><a class="text-link" id="today-itinerary" href="#day-1" data-day="1">D1完整行程</a><a class="text-link" href="#arrangements">核对旅行安排</a><span id="companion-storage-note">天次和步骤仅保存在当前浏览器。</span></div><noscript><p>今日随行的切换与记录需要脚本；下方仍可阅读完整八天行程。</p></noscript></div></section>'''

def arrangement_records(data):
    records=[{'id':'flight-out','title':'去程航班','detail':'成都天府TFU → 兰州LHW；按真实票面核对航站楼。','state':'pending'},
      {'id':'flight-back','title':'返程航班','detail':'西宁XNN → 成都天府TFU；落地后整车回自贡。','state':'pending'},
      {'id':'car-sichuan','title':'四川两端接送','detail':'自贡往返天府机场；实际航班、行李和车型须对表。','state':'pending'},
      {'id':'car-northwest','title':'西北用车','detail':'5–6位游客＋司机；确认车型、行李、司机食宿和异地费用。','state':'pending'}]
    records += [{'id':'hotel-'+h['pid'],'title':h['city']+' · '+h['nights'],'detail':h['name']+'；3间双床，房态与退改另核。','state':'candidate','pid':h['pid']} for h in data['hotels']]
    records += [{'id':'roads','title':'道路与停车点','detail':'D3甘加许可停车与当日通行由司机核实；路线图不含实时管制。','state':'verify'}, {'id':'weather','title':'天气与景区开放','detail':'临行及当天查看官方预警和景区公告。','state':'verify'}]
    return records

def arrangements_html(data):
    e=lambda s:html.escape(str(s),quote=True)
    states=[('pending','待落实'),('candidate','候选'),('verify','待复核'),('confirmed','已确认·本人标记')]
    records=arrangement_records(data)
    cards=''.join(f'''<article class="arrangement-row"><div><h3>{e(r['title'])}</h3><p>{e(r['detail'])}</p></div><label><span class="sr-only">{e(r['title'])}状态</span><select data-arrangement="{r['id']}" aria-label="{e(r['title'])}状态">{''.join(f'<option value="{v}" {"selected" if v==r["state"] else ""}>{label}</option>' for v,label in states)}</select></label></article>''' for r in records)
    return f'''<section class="section arrangement-section" id="arrangements" data-scene="xining" aria-labelledby="arrangements-title"><div class="wrap"><div class="companion-heading"><div><span class="kicker">MAKE IT REAL · 旅行安排</span><h2 id="arrangements-title">准备到哪，一眼清楚。</h2><p>路线方案已定。机票、酒店和车辆目前均未代订。</p></div><span class="arrangement-badge design-fixed">路线方案 · 已确定</span></div><div class="arrangement-meta"><label for="trip-start">出发日期 <input id="trip-start" type="date"><small>未确定时留空，继续使用D1–D8。</small></label><p id="trip-date-range">日期待定 · 8天7晚</p></div><details class="arrangement-details"><summary>核对机票、酒店与车辆 <span id="arrangement-count">0 / 11 已确认</span></summary><div class="arrangement-list">{cards}</div><p class="arrangement-boundary">“已确认”由你核对订单或书面约定后手动标记，仅存本机，不代表网站代订。道路与天气仍须临行和当天复核。</p><button class="text-link" type="button" id="reset-arrangements">恢复候选与待落实状态</button></details><div class="team-summary"><div><h3>一份摘要，发给同行的人。</h3><p>包含日期、八天主线、人数预算、D7走法及当前确认状态。</p></div><div class="summary-actions"><button class="btn" id="copy-team-summary" type="button">复制群聊摘要</button><button class="btn ghost" id="share-team-summary" type="button" hidden>系统分享</button></div><details><summary>先看摘要内容</summary><pre id="team-summary-text"></pre></details></div></div></section>'''
