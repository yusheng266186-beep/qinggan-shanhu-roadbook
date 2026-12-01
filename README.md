# 山湖之间 · 自贡往返甘南青海八日

5–6人、8天7晚，从自贡出发并返回自贡的旅行路书。日期未定，按夏季规划；航班、酒店和费用均为参考，未预订。

[打开旅游攻略](https://yusheng266186-beep.github.io/qinggan-shanhu-roadbook/)

包含八日逐站安排、可点选路线地图、16处游览地点、分城食单、酒店候选、预算、行前清单、返程倒推及完整离线保存。地图为方位与顺序示意，手机使用独立构图；甘加停车点与实际道路仍须司机核实。

## 本地构建

```sh
python3 source/build.py
python3 -m http.server 8000 --directory dist
```

只需Python 3.9+标准库。`dist/index.html`为上线入口；根目录同时生成可以双击打开的完整离线HTML。线上“保存完整离线路书”会下载与本地生成文件一致的版本。

## 编辑

- `source/itinerary.json`：日程、酒店、预算和资料。
- `source/placebook.json`、`refinement-content.json`：地点、食单、摘要和D7三种互斥走法。
- `source/map-data/route-atlas.json`：地图节点与逐日路线；`atlas.py`、`atlas.css`：宽屏与手机构图。
- `source/app.js`：筛选、地图、图集、预算与保存。

GitHub Actions从源码构建并发布`dist/`，无需第三方地图密钥或运行时CDN。地图湖岸轮廓来自[公有领域Natural Earth数据](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_lakes.geojson)。

## 图片与资料说明

展示图是据对应实拍重新生成的水彩稿，图注标明实际主体并链接原图出处。公开仓库包含可重建的展示素材与资料链接；原始参考照片、PNG制作稿及本机文件路径留在本地编辑源，不在这里再分发。景观图不代表实时天气或开放，城市参考图不代表酒店房型，菜图不代表某店当天出品。

出行前按真实日期复核票种、房态、道路、天气和航司要求。预算是规划估算；冬季活动不作为未来夏季的承诺。
