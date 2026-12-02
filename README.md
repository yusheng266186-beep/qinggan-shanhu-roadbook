# 山湖之间 · 自贡往返甘南青海八日

5–6人、8天7晚，从自贡出发并返回自贡的旅行路书。日期未定，按夏季规划；航班、酒店和费用均为参考，未预订。

[打开旅游攻略](https://yusheng266186-beep.github.io/qinggan-shanhu-roadbook/)

包含今日随行、手动安排确认、群聊摘要、轻量/高清双离线版、八日逐站安排、真实地理水彩地图、16处游览地点、分城食单、酒店候选、预算、行前清单、返程倒推及完整离线保存。地图使用真实经纬度、统一Mercator投影、真实高程参考和公开公路轨迹；可点天次、地点或放大滑动。手机用引线分开近邻标注，保持真实点位。路网参考不含实时路况；甘加具体许可停车点仍须司机核实。

## 本地构建

```sh
python3 source/build.py
python3 -m http.server 8000 --directory dist
```

只需Python 3.9+标准库。`dist/index.html`为上线入口；根目录同时生成可以双击打开的完整离线HTML。线上“保存完整离线路书”会下载与本地生成文件一致的版本。

## 编辑

- `source/itinerary.json`：日程、酒店、预算和资料。
- `source/placebook.json`、`refinement-content.json`：地点、食单、摘要和D7三种互斥走法。
- `source/map-data/route-atlas.json`：地图节点与逐日路线；`geographic-routes.json`：8站WGS84、9段OSRM公路轨迹及出处；`atlas.py`、`atlas.css`：统一投影与宽窄屏标注。
- `source/map-data/geographic-reference.png`：真实DEM参考；`terrain-provenance.json`、`atlas-generation-prompt.txt`：高程来源与水彩底画生成记录。底图为艺术重绘，地名、真实湖岸和路网由代码独立叠加。
- `source/app.js`：筛选、地图、图集、预算与保存。

GitHub Actions从源码构建并发布`dist/`，无需第三方地图密钥或运行时CDN。地图[路网与地点 © OpenStreetMap contributors（ODbL）](https://www.openstreetmap.org/copyright)，高程来自[Mapzen / AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)，湖岸来自[公有领域Natural Earth数据](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_lakes.geojson)。

## 每日行程版式

八天连续阅读采用浅纸色手记：日期、标题和路线放在图外，水彩图版独立呈现；时间索引与行动分列，重点游览图卡和随行小笺各有层次。手机单列，大字号时将时间移回正文上方。样式集中在`source/journal.css`，沿用全部行程锚点和原有交互。

## 今日随行与旅行安排

封面和手机底部“随行”进入短面板，手动选D1–D8和当前步骤；完整行程、地图与查址保持独立。出发日期和确认状态在“旅行安排”管理，只存当前浏览器。“已确认”须由你核对订单后手动标记，不代表网站代订。群聊摘要跟随人数、预算、D7走法与状态更新，使用前可先预览。

线上响应图片按设备选择480/960/1440宽度，图集保留原图；高清地图接近视口才加载。网页提供约15MB轻量版与约43MB高清版，两版均包含完整57图、字体、8天和工具。普通构建仍只用Python标准库。更换图片后，安装Pillow并执行`python3 source/optimize_media.py`可重新准备响应素材。

编辑`source/companion.py`中的安排条目，交互见`companion.js`，阅读和手机细节见`polish.css`。`qa-six.mjs`为新增功能检查，需自行准备Playwright与Edge。

## 全站宋体与手机尺寸

标题、正文、英文、数字、表单、SVG地图、弹窗和打印共用内嵌宋体；不依赖设备安装字体。字库为[Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc)的400/600字重子集，按SIL Open Font License 1.1以“Shanhu Songti”命名，许可与字形覆盖清单在`source/fonts/`。高清和轻量离线版使用相同字库。

统一规则在最后载入的`source/mobile.css`：覆盖各章按钮、表单、导航、卡片、图集、酒店和清单标签、地图、费用表与返程计算。手机按钮通常44px高、14px字，阅读正文16px；收紧视觉尺寸并保留触控区域。320px小屏、横屏、200%字号另有重排。

普通构建不需字体工具。新增汉字若不在子集中，构建会提示；从上述官方来源下载`NotoSerifSC[wght].ttf`到`source/fonts/masters/NotoSerifSC-wght.ttf`，安装`fonttools[woff]`后运行`python3 source/prepare_songti.py`，再构建并复验。`qa-mobile.mjs`包括逐元素字体、实际渲染字库、七档屏宽、全部折叠和30处弹窗等12项检查。

## 透景卡片和全站控件

`source/material.css`在手机规则后载入，统一章节底面、嵌套卡片、日期时间、搜索、勾选、单选、滑块和焦点。透景与宋体共用所有天次、地点和动态状态；减少透明偏好改用实色纸面。

八日行程将速览与提醒/重点索引收在同一组，减少各层重复留白。所有17处下拉由`source/controls.js`渐进增强为可滚动的纸色选项菜单，支持触屏、箭头、首尾键、文字定位、Enter/Tab确认与Esc取消；原生字段继续保存真实值。短屏或200%字号空间不足时，菜单居中显示。没有脚本时保留原表单。日期和时间保留系统选择能力，外框和状态与网页统一。

`qa-material.mjs`逐项复验密度、透明层级、17菜单与其他控件、动态状态、触屏/键盘和两份下载；改前几何基线在`source/qa-fixtures/material-before.json`。

## 高德地图 App 打开

30处地点由`source/amap-places.json`维护搜索名、城市和片区边界。`amap_links.py`统一生成允许唤起的HTTPS查址链接，并规范化全部静态入口；`amap.js`统一接管详情、随行及其他高德入口。

点击地址先在攻略原页弹出选项，再由真实点击直接唤起Android Intent、兼容协议或iOS协议。所有高德入口统一使用当前标签页，Android不附带自动跳转网页的Intent后备地址；网页版由用户主动选择，也在当前标签页打开。微信按右上角“在浏览器打开”继续，复制的攻略链接通过经校验的`amap_open`参数保留目的地。取消后回到原详情、图序与位置，没有延时强制跳页。无脚本仍可使用允许唤起的HTTPS链接。

参考[德阳攻略](https://github.com/yusheng266186-beep/deyang-trek-guide/blob/main/wechat-map.js)的打开方式与微信接续设计。App能否实际打开取决于手机已安装高德、浏览器授权及客户端限制；自动检查覆盖平台分流、真实点击产生的协议和返回行为，不冒充实体手机App实测。`qa-amap.mjs`包括30处地点逐一核验与12项专项。

## 自绘日期时间与统一透明纸面

出发日期和两处航班时间由`source/temporal.js`统一增强。点击后展开真正的年月日历或时分列表，支持确认、取消、清空、触屏滚动和键盘；原生输入只承载值与兼容事件，不接收用户点击。关闭回到原入口，日期摘要、保存与返程计算仍使用原数据。无脚本时保留原表单。

样式见`source/temporal.css`。`source/surfaces.css`统一正文16处纸面的64%不透明度，内层卡片不再重复叠底；浮层共用94%纸面。封面下沿复用已加载的主图，夏季提示和页尾加入背景范围，保持景色连续；照片、地图和文字自身不降低透明度。减少透明偏好使用实色底。

`qa-temporal.mjs`包含三处实际选择器、闰年与跨月、计算与保存、触屏键盘、全站纸面与大字号/断网/打印等14项专项。测试为浏览器视口与触屏模拟。

## 图片与资料说明

展示图是据对应实拍重新生成的水彩稿，图注标明实际主体并链接原图出处。公开仓库包含可重建的展示素材与资料链接；原始参考照片、PNG制作稿及本机文件路径留在本地编辑源，不在这里再分发。景观图不代表实时天气或开放，城市参考图不代表酒店房型，菜图不代表某店当天出品。

出行前按真实日期复核票种、房态、道路、天气和航司要求。预算是规划估算；冬季活动不作为未来夏季的承诺。
