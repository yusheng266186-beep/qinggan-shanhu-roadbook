# -*- coding: utf-8 -*-
"""Lightweight, dependency-free inline SVG for the mountain-and-lake roadbook.

Public functions return markup only.  Artwork is native vector code, and all
labels and caller-supplied attributes are escaped before insertion.
"""

from html import escape
from math import ceil, isfinite
from numbers import Real

__all__ = [
    "icon", "chapter_mark", "vehicle_illustration", "packing_illustration",
    "altitude_chart",
]

INK = "#153b4d"
GREEN = "#91c9c7"
RED = "#c2593d"


def _e(value):
    return escape(str(value), quote=True)


def _a11y(title):
    if title:
        return f'role="img" aria-label="{_e(title)}"', f"<title>{_e(title)}</title>"
    return 'aria-hidden="true"', ""


_ICONS = {
    "plane": '<path d="m21 3-6.2 8.1 3.1 6.3-1.6 1.6-4.5-4.5-4.2 3.3.6 2.4-1.2 1.2-2.1-3.3L1.6 16l1.2-1.2 2.4.6 3.3-4.2L4 6.7l1.6-1.6 6.3 3.1L20 2Z"/>',
    "bus": '<rect x="4" y="3" width="16" height="17" rx="3"/><path d="M4 11h16M8 3v8m8-8v8M4 15h16M7 20v2m10-2v2M2 7v4m20-4v4"/><circle cx="8" cy="17.4" r=".6" fill="currentColor"/><circle cx="16" cy="17.4" r=".6" fill="currentColor"/>',
    "bed": '<path d="M3 7v14m18-9v9M3 17h18M3 12h18V9a2 2 0 0 0-2-2H3"/><path d="M7 8v4m6-4v4M3 19h18"/>',
    "food": '<path d="M5 2v7a2.5 2.5 0 0 0 5 0V2M7.5 2v20M17 2c-2 3-3 7-2 11h4M19 2v20"/>',
    "temple": '<path d="M3 21h18M5 21v-8m14 8v-8M2 13h20M4 12l8-5 8 5M5 7h14M7 7l5-4 5 4M12 1v2m-4 0h8M9 21v-5h6v5"/>',
    "lake": '<path d="m2 10 5-6 5 6 4-4 6 6M2 15c2-2 3 2 5 0s3 2 5 0 3 2 5 0 3 2 5 0M2 20c2-2 3 2 5 0s3 2 5 0 3 2 5 0 3 2 5 0"/>',
    "salt": '<path d="m12 2 8 5v10l-8 5-8-5V7Z"/><path d="m4 7 8 5 8-5M12 12v10M8 4.5l8 5v10M16 4.5l-8 5v10"/>',
    "mountain": '<path d="m1.5 21 8-17 5.5 11 3-6 4.5 12Z"/><path d="m6.7 10 2.8 2 2.8-2M15.7 14l2.3 1.5 2.3-1.5"/>',
    "bag": '<rect x="5" y="5" width="14" height="15" rx="3"/><path d="M9 5V2h6v3M8 10h8v6H8Zm-1 4H5m14 0h-2M8 20v2m8-2v2"/>',
    "sun": '<circle cx="12" cy="12" r="4"/><path d="M12 1.5v2m0 17v2m10.5-10.5h-2m-17 0h-2M4.6 4.6 6 6m12 12 1.4 1.4M19.4 4.6 18 6M6 18l-1.4 1.4"/>',
    "camera": '<path d="m8 5 1.5-2h5L16 5h4a2 2 0 0 1 2 2v12H2V7a2 2 0 0 1 2-2Z"/><circle cx="12" cy="12" r="4"/><path d="M18 8h1"/>',
    "health": '<path d="M12 21C9 18.7 2 13.6 2 8.4 2 3.5 8.5 1.7 12 6c3.5-4.3 10-2.5 10 2.4 0 5.2-7 10.3-10 12.6Z"/><path d="M9 12h6m-3-3v6"/>',
    "weather": '<path d="M8 16H5a3 3 0 0 1-.4-6A4.8 4.8 0 0 1 14 9a3.5 3.5 0 0 1 3 7h-3M7 19l-1 2m6-2-1 2m6-2-1 2"/><path d="M17 2v1m4 3h1m-2.8-2.8.7-.7M15.5 4A3 3 0 0 1 20 8"/>',
    "ticket": '<path d="M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4Z"/><path d="M15 5v2m0 3v1m0 3v1m0 2v2M6 9h5m-5 6h5"/>',
    "map": '<path d="m2 5 6-3 8 3 6-3v17l-6 3-8-3-6 3ZM8 2v17m8-14v17"/><path d="m11 9 1.5 2L15 8"/>',
    "check": '<circle cx="12" cy="12" r="9"/><path d="m7.5 12 3 3 6-6"/>',
}


def icon(name, cls="", title=""):
    """Return a 24-unit line icon; size via CSS width/height (16–48px).

    With a title the icon is an accessible image. Without a title it is
    decorative, suitable beside an existing text label. Unknown names raise
    ValueError so a misspelt icon cannot silently disappear from a build.
    """
    if name not in _ICONS:
        raise ValueError(f"Unknown roadbook icon: {name!r}")
    attrs, heading = _a11y(title)
    classes = f"rb-icon rb-icon--{name}" + (f" {cls}" if cls else "")
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" '
        f'width="24" height="24" class="{_e(classes)}" {attrs} '
        'focusable="false" fill="none" stroke="currentColor" '
        'stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'
        f"{heading}{_ICONS[name]}</svg>"
    )


def chapter_mark(kind):
    """Return one decorative line engraving (wheel/lake/salt/contour).

    Aliases temple/prayer-wheel, waves/water, crystal and mountain/topography
    are accepted to keep the calling layout readable.
    """
    aliases = {
        "temple": "wheel", "prayer-wheel": "wheel", "prayer_wheel": "wheel",
        "waves": "lake", "water": "lake", "crystal": "salt",
        "mountain": "contour", "topography": "contour", "contours": "contour",
    }
    kind = aliases.get(kind, kind)
    patterns = {
        "wheel": (
            '<path d="M72 7v50M56 13h32M56 51h32"/>'
            '<path d="M58 17q14-5 28 0v27q-14 5-28 0Z"/>'
            '<path d="M58 22q14 5 28 0M58 39q14 5 28 0M64 25v11m8-10v11m8-12v11"/>'
            '<path d="M38 25h12m-16 7h16m-12 7h12m44-14h12m-12 7h16m-16 7h12"/>'
            '<circle cx="72" cy="7" r="2" fill="currentColor"/>'
        ),
        "lake": (
            '<path d="m39 23 18-16 19 16 14-10 17 15"/>'
            '<path d="M10 34q13-8 26 0t26 0 26 0 26 0 26 0"/>'
            '<path d="M21 43q13-8 26 0t26 0 26 0 26 0"/>'
            '<path d="M37 52q13-8 26 0t26 0 26 0"/>'
        ),
        "salt": (
            '<path d="m72 5 20 12v24L72 53 52 41V17Z"/>'
            '<path d="m52 17 20 12 20-12M72 29v24M62 11l20 12v24M82 11 62 23v24"/>'
            '<path d="m23 33 9-5 9 5v10l-9 5-9-5ZM32 38v10m-9-15 9 5 9-5"/>'
            '<path d="m105 25 8-5 8 5v10l-8 5-8-5ZM113 30v10m-8-15 8 5 8-5"/>'
        ),
        "contour": (
            '<path d="M5 46C-3 29 17 9 42 15S67-1 88 7s18 20 38 13 29 18 9 32"/>'
            '<path d="M13 46C6 32 21 18 42 23s27-18 44-9 18 19 37 13 18 15 7 24"/>'
            '<path d="M25 47c-8-13 7-20 21-17s26-14 38-8 21 20 37 13 11 10 5 13"/>'
            '<path d="M43 45c-3-9 15-7 26-15s22 8 30 11 19-3 21 5"/>'
            '<path d="M65 46c8-13 15-7 20-2s15 6 20 2"/>'
        ),
    }
    if kind not in patterns:
        raise ValueError(f"Unknown roadbook chapter mark: {kind!r}")
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 64" '
        f'width="144" height="64" class="rb-chapter-mark rb-chapter-mark--{kind}" '
        'aria-hidden="true" focusable="false" fill="none" stroke="currentColor" '
        'stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">'
        f"{patterns[kind]}</svg>"
    )


def _seat(x, y, state):
    """One top-view seat: padded back, curved cushion and armrests."""
    color = RED if state == "driver" else GREEN
    fill = color if state != "empty" else "none"
    opacity = '.65' if state != "empty" else '1'
    person = (
        f'<circle cx="{x + 21}" cy="{y + 20}" r="5.5" fill="{INK}" stroke="none"/>'
        f'<path d="M{x + 12} {y + 33}q9-13 18 0" stroke="{INK}"/>'
        if state != "empty" else ""
    )
    return (
        f'<g transform="translate(0 0)" data-seat="{state}">'
        f'<rect x="{x + 3}" y="{y + 4}" width="36" height="34" rx="11" '
        f'fill="{fill}" fill-opacity="{opacity}" stroke="{INK}" stroke-width="1.7"/>'
        f'<rect x="{x + 30}" y="{y + 2}" width="11" height="38" rx="5.5" '
        f'fill="{color if state != "empty" else "none"}" stroke="{INK}" stroke-width="1.7"/>'
        f'<path d="M{x + 14} {y + 2}h21m-21 38h21" stroke="{INK}" stroke-width="2.5"/>'
        f'{person}</g>'
    )


def _case(x, y, wide=False):
    w = 37 if wide else 30
    h = 52 if wide else 44
    return (
        '<g class="rb-case">'
        f'<path d="M{x + w * .32:g} {y}v-7h{w * .36:g}v7" fill="none" stroke="{INK}"/>'
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" '
        f'fill="{GREEN}" fill-opacity=".35" stroke="{INK}" stroke-width="1.7"/>'
        f'<path d="M{x + 10} {y + 10}v{h - 20}m{w - 20} 0v-{h - 20}" '
        f'fill="none" stroke="{INK}" stroke-opacity=".45"/>'
        f'<circle cx="{x + 7}" cy="{y + h + 3}" r="2.5" fill="{INK}"/>'
        f'<circle cx="{x + w - 7}" cy="{y + h + 3}" r="2.5" fill="{INK}"/>'
        '</g>'
    )


def vehicle_illustration():
    """Return a wide nine-seat vehicle and six-suitcase schematic.

    The drawing intentionally avoids a particular make or an asserted real
    seat layout; visible text and the accessible description retain that limit.
    """
    seats = []
    for row, x in enumerate((142, 242, 342)):
        for col, y in enumerate((84, 136, 188)):
            i = row * 3 + col
            state = "driver" if i == 0 else ("guest" if i <= 6 else "empty")
            seats.append(_seat(x, y, state))
    cases = ''.join(
        _case(x, y, wide=(i % 2 == 0))
        for i, (x, y) in enumerate(((510, 99), (560, 107), (607, 99),
                                  (510, 192), (560, 184), (607, 192)))
    )
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 320" width="700" height="320" class="rb-vehicle-illustration" style="width:100%;height:auto;display:block" role="img" aria-label="9座车与6件行李示意，座椅排布及实际装载需以实车确认" focusable="false">
<title>9座车与6件行李示意</title><desc>图中九个座位包括一位司机、六位游客和两个空位；右侧单列六件行李。仅表达人数与核验箱量的需求，座位排布和后备厢容量不代表具体车型。</desc>
<g fill="none" stroke="{INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<path d="M90 60h330q30 0 30 32v139q0 24-30 24H90q-58 0-58-45V105q0-45 58-45Z" fill="{GREEN}" fill-opacity=".10"/>
<path d="M93 69q-49 0-49 38v101q0 34 49 38"/>
<path d="M104 72v170m-29-159q-21 6-21 24v99q0 19 21 25Z" fill="{GREEN}" fill-opacity=".4"/>
<path d="M113 67h281m-281 181h281M420 72v171" stroke-opacity=".25"/>
<path d="M104 75v-17h23m-23 181v17h23"/>
<rect x="127" y="49" width="49" height="13" rx="5" fill="{INK}"/>
<rect x="342" y="49" width="49" height="13" rx="5" fill="{INK}"/>
<rect x="127" y="253" width="49" height="13" rx="5" fill="{INK}"/>
<rect x="342" y="253" width="49" height="13" rx="5" fill="{INK}"/>
<circle cx="122" cy="104" r="10"/><path d="M112 104h20m-10 0v10"/>
{''.join(seats)}
<path d="M467 76v185" stroke-dasharray="3 7" stroke-opacity=".4"/>
{cases}
</g>
<g fill="{INK}" font-family="inherit" text-anchor="middle">
<text x="242" y="30" font-size="25">6 位旅伴 + 1 位司机</text>
<text x="575" y="46" font-size="25">6 件行李</text>
<text x="345" y="305" font-size="22">仅作示意 · 排布与装载量以实车为准</text>
</g></svg>'''


def packing_illustration():
    """Return three groups of useful objects: layers, ID and sun protection."""
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 240" width="600" height="240" class="rb-packing-illustration" style="width:100%;height:auto;display:block" role="img" aria-label="行李图解：分层衣物、身份证件和防晒遮阳" focusable="false">
<title>把需要的东西放进包里</title><desc>防风外套搭配内层衣物，身份证件与票据，宽檐太阳帽、墨镜与防晒用品。示意图不替代行前清单。</desc>
<g stroke="{INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<path d="m72 59-27 14-18 67 25 8 13-42-6 74h91l-6-74 14 42 25-8-19-67-27-14-20 13H92Z" fill="{GREEN}" fill-opacity=".35"/>
<path d="m72 59 17 35 16-15 16 15 16-35M105 79v101m-33-38 17-4m32 0 17 4M63 170h85" fill="none"/>
<path d="m83 52 9-12h26l9 12-14 16H97Z" fill="{RED}" fill-opacity=".3"/>
<path d="M48 92 36 135m125-43 13 43" fill="none" stroke-opacity=".4"/>
<g transform="rotate(-7 288 113)">
<rect x="237" y="50" width="101" height="135" rx="9" fill="{GREEN}" fill-opacity=".15"/>
<rect x="245" y="57" width="85" height="121" rx="4" fill="none"/>
<path d="M258 149h58m-58 11h42" fill="none" stroke-opacity=".4"/>
</g>
<g transform="rotate(6 300 129)">
<rect x="251" y="84" width="112" height="75" rx="8" fill="{GREEN}"/>
<circle cx="278" cy="109" r="9" fill="none"/><path d="M264 138q14-27 28 0m13-34h43m-43 13h35m-35 13h39m-80 16h79" fill="none"/>
<path d="m264 95 3-2" fill="none" stroke="{RED}" stroke-width="4"/>
</g>
<path d="M446 112q0-63 43-63t43 63" fill="{GREEN}" fill-opacity=".3"/>
<ellipse cx="489" cy="113" rx="68" ry="20" fill="{GREEN}" fill-opacity=".4"/>
<path d="M446 98q42 13 86 0" fill="none" stroke="{RED}" stroke-width="6"/>
<path d="m456 152 6 20h22l6-20m3 0 6 20h22l6-20m-37 5h5m-39-5h71" fill="none"/>
<rect x="542" y="137" width="24" height="43" rx="5" fill="{RED}" fill-opacity=".3"/>
<path d="M548 137v-8h12v8m-12 18h12m-6-5v10" fill="none"/>
</g>
<g fill="{INK}" font-size="25" font-family="inherit" text-anchor="middle">
<text x="105" y="222">分层衣物</text><text x="299" y="222">身份证件</text><text x="494" y="222">防晒遮阳</text>
</g></svg>'''


def _wrap_label(label, width=3):
    """Wrap short CJK place labels predictably, without omitting any text."""
    words = str(label).splitlines() or [""]
    lines = []
    for word in words:
        # Latin words get a little more room than full-width Chinese names.
        limit = width * 2 if word.isascii() else width
        lines.extend(word[i:i + limit] for i in range(0, len(word), limit))
        if not word:
            lines.append("")
    return lines


def altitude_chart(values, labels):
    """Return a data-driven overnight altitude chart, never a road profile.

    ``values`` are finite, non-negative metres. ``labels`` are the associated
    overnight city names. Eight entries are used for this trip, but any
    non-empty, equally sized inputs work. The plot uses straight segments so
    no invented terrain or gradual acclimatisation is implied between nights.
    """
    values, labels = list(values), list(labels)
    if not values or len(values) != len(labels):
        raise ValueError("Altitude values and labels must be non-empty and equally sized")
    if any(isinstance(v, bool) or not isinstance(v, Real) or not isfinite(v) or v < 0
           for v in values):
        raise ValueError("Altitude values must be finite, non-negative numbers in metres")

    count = len(values)
    width = max(680, 80 * (count - 1) + 124)
    left, right, top, bottom = 62, width - 62, 82, 244
    upper = max(500, int(ceil(max(values) / 500)) * 500)
    label_lines = [_wrap_label(label) for label in labels]
    height = 318 + max(len(lines) for lines in label_lines) * 27

    def xy(i, v):
        x = (left + right) / 2 if count == 1 else left + (right - left) * i / (count - 1)
        return x, bottom - (bottom - top) * v / upper

    def number(v):
        return f"{v:,.0f}" if float(v).is_integer() else f"{v:,.1f}"

    points = [xy(i, v) for i, v in enumerate(values)]
    line = "M" + " L".join(f"{x:.2f} {y:.2f}" for x, y in points)
    area = f"{line} L{points[-1][0]:.2f} {bottom} L{points[0][0]:.2f} {bottom} Z"
    ticks = sorted({0, upper // 2, upper})
    grid = []
    for v in ticks:
        y = xy(0, v)[1]
        tick_label = (
            f'<text x="{left - 12}" y="{y + 6:.2f}" text-anchor="end" '
            f'font-size="18" fill="{INK}" fill-opacity=".65">{number(v)}</text>'
            if v in (0, upper) else ""
        )
        grid.append(
            f'<path d="M{left} {y:.2f}H{right}" stroke="{INK}" '
            'stroke-opacity=".13" stroke-dasharray="3 6"/>'
            f'{tick_label}'
        )
    cities = []
    for i, (v, label, (x, y), lines) in enumerate(zip(values, labels, points, label_lines)):
        high = v == max(values)
        city = ''.join(
            f'<tspan x="{x:.2f}" dy="{0 if j == 0 else 27}">{_e(part)}</tspan>'
            for j, part in enumerate(lines)
        )
        cities.append(
            f'<g class="rb-altitude-point" data-altitude="{v:g}" data-night="{i + 1}">'
            f'<title>D{i + 1} {_e(label)}：{number(v)}米</title>'
            f'<path d="M{x:.2f} {y + 9:.2f}V{bottom}" stroke="{INK}" stroke-opacity=".12"/>'
            f'<circle cx="{x:.2f}" cy="{y:.2f}" r="{7 if high else 6}" '
            f'fill="{RED if high else GREEN}" stroke="{INK}" stroke-width="1.7"/>'
            f'<text x="{x:.2f}" y="{y - 16:.2f}" text-anchor="middle" '
            f'font-size="26" fill="{INK}" font-weight="600">{number(v)}</text>'
            f'<text x="{x:.2f}" y="{bottom + 31}" text-anchor="middle" '
            f'font-size="18" fill="{INK}" fill-opacity=".6">D{i + 1:02d}</text>'
            f'<text x="{x:.2f}" y="{bottom + 61}" text-anchor="middle" '
            f'font-size="26" fill="{INK}">{city}</text></g>'
        )
    details = "；".join(f"D{i + 1}{label}{number(v)}米" for i, (label, v) in enumerate(zip(labels, values)))
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}" class="rb-altitude-chart" '
        'style="width:100%;height:auto;display:block" role="img" '
        'aria-label="各日住宿海拔示意，单位米；不代表实际行驶路线或山口海拔" focusable="false">'
        f'<title>住宿海拔：{_e(details)}</title>'
        '<desc>折线只连接每日住宿或最终返回地的海拔，数值为规划近似值，不代表沿路高点、道路剖面或实际导航。'
        '相邻两晚之间的连线不表示海拔逐渐变化，也不表示已充分适应高原。</desc>'
        '<g font-family="inherit">'
        f'<text x="{left}" y="32" font-size="25" fill="{INK}">每天睡在哪里</text>'
        f'<text x="{right}" y="32" text-anchor="end" font-size="22" fill="{INK}">海拔 · 米</text>'
        f'{"".join(grid)}<path d="{area}" fill="{GREEN}" fill-opacity=".18"/>'
        f'<path d="{line}" fill="none" stroke="{INK}" stroke-width="3" '
        'stroke-linejoin="round" stroke-linecap="round"/>'
        f'{"".join(cities)}</g></svg>'
    )
