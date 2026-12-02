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

线上响应图片按设备选择480/960/1440宽度，图集保留原图；高清地图接近视口才加载。网页提供约13.8MB轻量版与约42.3MB高清版，两版均包含完整57图、字体、8天和工具。普通构建仍只用Python标准库。更换图片后，安装Pillow并执行`python3 source/optimize_media.py`可重新准备响应素材。

编辑`source/companion.py`中的安排条目，交互见`companion.js`，阅读和手机细节见`polish.css`。`qa-six.mjs`为新增功能检查，需自行准备Playwright与Edge。

## 图片与资料说明

展示图是据对应实拍重新生成的水彩稿，图注标明实际主体并链接原图出处。公开仓库包含可重建的展示素材与资料链接；原始参考照片、PNG制作稿及本机文件路径留在本地编辑源，不在这里再分发。景观图不代表实时天气或开放，城市参考图不代表酒店房型，菜图不代表某店当天出品。

出行前按真实日期复核票种、房态、道路、天气和航司要求。预算是规划估算；冬季活动不作为未来夏季的承诺。
