# 真实地理与路网核查 · 2026-12-01

`geographic-routes.json` 是 GeoJSON FeatureCollection，9个 Feature 的 `properties.id` 与现有 `data-map-leg` 一致；顶层 `stops` 保留8站WGS84坐标、来源和位置用途。坐标次序始终为 `[经度,纬度]`，没有引入高德GCJ02或百度BD09。父级固定画幅为 west=98.4、south=34.55、east=104.35、north=37.85，适合北朝上的Mercator投影。

## 八站坐标与证据

| id | 采用位置 | WGS84 经度,纬度 | 证据与边界 |
|---|---|---|---|
| lanzhou | 兰州中山桥 | 103.814518,36.064846 | [Wikidata原始坐标项](https://www.wikidata.org/wiki/Q197892)。桥体位置，车辆轨迹吸附南滨河东路；不允许据此开车上桥。 |
| xiahe | 夏河拉卜楞寺 | 102.50704,35.19391 | [OSM way 403020658](https://www.openstreetmap.org/way/403020658)、[OSM数据核对页面](https://mapcarta.com/W403020658)、[Wikidata交叉核查](https://www.wikidata.org/wiki/Q1799533)。寺院范围代表点，非已确认售票门。 |
| ganjia | 甘加镇道路区域参考 | 102.5164,35.40124 | [OSM node 6010058115](https://www.openstreetmap.org/node/6010058115)、[核对页面](https://mapcarta.com/15967088)。采用镇区代表点，路网吸附X403，停车位置和草场许可未确认。 |
| tongren | 同仁隆务寺 | 102.00882,35.50901 | [OSM node 11548841919](https://www.openstreetmap.org/node/11548841919)、[核对页面](https://mapcarta.com/N11548841919)。寺院代表点，车辆吸附德合隆南路。 |
| xining | 西宁大十字 | 101.78161,36.62056 | [OSM node 7549226636](https://www.openstreetmap.org/node/7549226636)、[核对页面](https://mapcarta.com/N7549226636)。市区锚点，不表示具体酒店或集合点。 |
| erlangjian | 二郎剑151主景区接待片区 | 100.49493,36.57999 | [OSM node 7867081285](https://www.openstreetmap.org/node/7867081285)、[核对页面](https://mapcarta.com/N7867081285)、[共和县接待片区规划](https://www.gonghe.gov.cn/zwgk/fdzdgknr/ghxx/content_400019765)。精确游客中心单体建筑和落客门尚未独立核实，不能标为已确认中心入口。 |
| heimahe | 黑马河镇 | 99.7774,36.72969 | [OSM node 627734415](https://www.openstreetmap.org/node/627734415)、[核对页面](https://mapcarta.com/14907786)。镇区住宿片区，不是日出观景点或已订酒店。 |
| chaka | 茶卡盐湖游客集散中心 | 99.11044,36.78202 | [OSM way 1011840138](https://www.openstreetmap.org/way/1011840138)、[核对页面](https://mapcarta.com/W1011840138)。原对象为tourism=information/building=yes，未拿湖面中心或天空壹号代替。 |

拉卜楞寺的Wikidata坐标与OSM寺院代表点相距约190米，属于同一大寺院范围的不同代表点，不能混作精确入口。二郎剑的县级规划确认151片区承担游客接待/集散功能，但没有给出可直接核验的游客中心单体坐标，所以精度明确降为接待片区。

甘加没有使用八角城内道路当停车点。[八角城OSM对象](https://www.openstreetmap.org/way/446641365)的[核对页面](https://mapcarta.com/W446641365)给出102.57397,35.39843，在镇区东侧约5公里，仅保留为辨识参考。二郎剑排除了西北约9公里的同名“二郎剑天河湖景区”。

## 九段真实路网轨迹

取自OSRM公共route服务的driving路网，请求参数为 `overview=full&geometries=geojson&steps=true`。完整保存返回的LineString，没有自行补画直线。每段的 `query_url` 可重放请求；`snapped_waypoints` 记录路网端点及与输入地点的吸附距离。

| leg id | 路网公里 | 点数 | 主要道路字段（OSM原样） |
|---|---:|---:|---|
| lanzhou-xiahe | 209.575 | 2605 | G75、G1816、S38、G316等 |
| xiahe-ganjia | 32.864 | 437 | G316、X403 |
| ganjia-tongren | 73.776 | 1070 | X403、G316、G213、同仁市区道路 |
| tongren-xining | 159.320 | 1347 | G0611、G0612、城市短接道路 |
| xining-erlangjian | 145.827 | 819 | G6、G109/G214及湖区道路 |
| erlangjian-heimahe | 67.990 | 172 | 湖南岸道路，原始字段GZ25 |
| heimahe-chaka | 77.180 | 442 | S206、GZ25、G109/G572 |
| chaka-heimahe | 78.630 | 455 | G109/G572、GZ25、镇区道路 |
| heimahe-xining | 214.900 | 1098 | 湖南岸道路、G109/G214、G6等 |

共8445个真实路网顶点。返回与去程分别查询，茶卡往返没有把一条装饰线镜像。中山桥吸附到南滨河东路约151米，隆务寺吸附德合隆南路约119米，代表车行路网与景点锚点的差异，不是车辆能驶入桥体或寺院。

九段合计约1060.1公里，只覆盖这些景点/镇区代表点起止，含茶卡有方向的两程。没有计入接送机、酒店绕行、市内就餐、临时停车和所有当地接驳，因此不能替换原路书约1250–1450公里的当地包车询价口径。没有采用OSRM duration缩短原行程的保守门到门时段。

OSM部分道路仍保留GZ25等历史编号，原样记录仅作来源字段；绘图使用轨迹，页面文字应使用司机核实的在营道路名称，不据此声称实时官方编号。

## 同仁至西宁主线检查

本次API轨迹为德合隆路短接→G0611→G0612→西宁市区，实际返回道路字段含G0611与G0612。轨迹经度范围101.781611–102.090531，没有向西经过贵德方向的G669直连。

- [青海省交通运输厅2025-05-18国省干线路况](https://jtyst.qinghai.gov.cn/jtyst/2025-05/18/article_2025051808412849774.html)写明旧G213隆务峡相关管制时，同仁往尖扎车辆绕行G0611牙同段。这用于选择既有主线，不能用2025公告证明未来旅行日开放。
- [省厅G0611项目资料](https://jtyst.qinghai.gov.cn/jtyst/2021-12/13/article_2022121715562648222.html)说明同仁端衔接已建牙什尕至同仁段。没有将同仁以南仍分段建设的同赛项目全线当作已通车。
- [省厅2026-09-11同仁至贵德G669改造调研](https://jtyst.qinghai.gov.cn/jtyst/2026-09/11/article_2026091116353215657.html)记载该直连的前期设计工作。本图未使用它，也不据此断言整条既有路绝对封闭。

## 获取障碍和未核实事项

OSRM经curl查询九段均成功，没有需要虚构替代线的失败段。Python标准库直连部分HTTPS接口出现TLS握手失败；OSM原始API/Nominatim也发生TLS异常，Overpass主端点返回406，两个镜像超时。地点核查因此保留原始OSM对象URL，同时明确通过OSM数据镜像核对坐标与名称，未声称成功下载原始OSM编辑数据；镜像只是核查载体，数据归属仍为OSM。

尚未独立确认：二郎剑游客中心单体建筑坐标、甘加当日合法停车位、各景区当天落客门、未来道路开放和施工。数据中位置是区域/POI地理锚点，不能当停车承诺。路网参考不等于实时导航，司机须按出发日期复核官方路况。

## 许可和绘制建议

路网及OSM地点层注明[© OpenStreetMap contributors / ODbL](https://www.openstreetmap.org/copyright)，并提供[ODbL许可](https://opendatacommons.org/licenses/odbl/)。[OSRM官方API文档](https://project-osrm.org/docs/v5.24.0/api/#route-service)明确坐标次序及GeoJSON/full overview支持。本次获取日期为2026-12-01；捕获响应没有可用的底层OSM提取日期，获取日期不等于数据快照日期。

水彩底图与路网层分开，湖岸、省界、河流与站点使用一致WGS84投影，固定真实方位。可以做屏幕尺度的轨迹简化，保留重要弯道与汇合点；不要重新拉直成均匀装饰线。黄河、湟水及省界未在本次两个文件中追加，优先完成核心九段数据。
