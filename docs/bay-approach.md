# 地表-03 与海沧-01

2026-12-27 复核。基线为第 21 版，GitHub 提交 `86dad105a2e6979647ba8ba5325a005fe03c71b7`，城市 `41de377ed8e9`。本轮城市 `f30061249a60`，313 个分块。保留原有高程、海岸距离场和厦门岛专用地块。

## 复查入口

[海湾进近](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=787&airline=xiamenair&time=1427) 从距 05 跑道入口 14.5 公里、约 700 米高度开始自动进近。沿东北方向看海沧港区和海沧湖。另可直接查看[查验棚](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-12103,307,2294,0.54333,-0.89938,0,54)、[体育中心](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-10084,319,878,0.4839,-0.90462,0,54)及[港区栈桥](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-8876,287,2509,0.73169,-0.95124,0,54)。

## 地表-03

主图 38 × 32 公里，外围进场地形的总范围为 84 × 67.5 公里，包含主图。以东为 X 正方向，南为 Z 正方向，原点 118.125°E、24.48°N。3D 场景的主图和外围都使用 `shadeGround`。2D 航线图保留原有带海岸透明度的地图。

- 主图材质控制图 4096 × 3450。按 2 倍采样合成 6,001 个分类面和 38,137 个落地建筑轮廓的院坪、基脚，再按面积降采样。分类面按瓦片计，跨片地块会分段。
- 海沧局部 2480 × 2667，约 3 米一格。沿外框用 58 米过渡区衔接，复用原先给低精度地类网格的采样器。CPU 仍用原网格处理地类查询。
- 外围 2240 × 1800。沿用海陆透明度，单独分类山林、低矮植被、开阔地、硬地与内陆水面。
- 三通道分别记录植被覆盖、同类表面明度和裸土覆盖。颜色取自场景材质。铺装接缝、碎石和树丛起伏按地面米制坐标生成，远景按像素覆盖面积衰减。未单独测绘的空地仍可能以连续硬地呈现。

## 海沧-01

检查窗 X 为 −14600 至 −7160 米，Z 为 −3400 至 4600 米。海湾进近起点约在 (−12365, 2773)。按大陆岸线裁切，保留专用桥体和场馆，排除离岸岛屿。

- 普通建筑新增 2,909 个体块，含 CMAB 2,865 个，OpenStreetMap 34 个，按原片重绘住宅楼排 10 个。撤下 11 个旧体块，其中 2 个拆分，其余 9 个用架空棚顶和 100 根柱脚替换。普通体块合计 38,156。碰撞索引中两座旧棚原先各含一片附加轮廓，一同撤下。
- 16 个地面网格。主次干道、匝道、支路、园区道路、步道均按矢量线位建面，与实际显示的地形三角面相切分，在路口合并路面后再绘路肩。保留既有道路并排除隧道。地表交通建模不区分全部立交层级。标线、跨水段高度、路幅和车道数为近似表达。
- 2,729 组港区货箱和 48,708 个树冠采样点。查验棚、海沧体育中心和码头东侧操场按参考图还原相对位置。标线、箱量、堆高和树木个体为示意。
- 2,325 条候选线按约半米或更密的间隔取 998,397 个样点。候选机动车线累计约 462.063 公里，含双向分离道路和既有线。约 404.20 公里落在本轮路面，约 57.75 公里落在既有铺装。约 113.2 米未覆盖，超出旧铺装边缘 0.5 米的约 75.2 米。另有约 6.76 公里候选步行线未铺，主要落在保守水岸范围。没有通过填海、移动未经确认的旧建筑或虚构支路来补齐统计值。

## 原始资料与适用范围

| 资料 | 时相及用途 |
| --- | --- |
| [Esri World Imagery / Vantor 元数据](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0) | 海沧东部 LG04，OBJECTID 5270018，2025-03-20 拍摄，覆盖检查窗 32.01% 及 723 个新增体块。西部 LG05，5270090，2025-09-16 拍摄，覆盖其余部分及 2,186 个新增体块。用于参考与地表判读，不随站点分发原片。 |
| [50RPN](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_50RPN_20261203_0_L2A) 和 [50RNN](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_50RNN_20261203_0_L2A) | 2026-12-03 的 Copernicus Sentinel-2 L2A 10 米真彩色覆盖主图，核查大范围拆建与植被变化。不能证明某一栋楼已竣工。外围依据仓库 `prepare-arrival-terrain.py` 的 2025-03-23 四景 40 米概览。Contains modified Copernicus Sentinel data 2025, 2026. |
| [CMAB V7](https://doi.org/10.6084/m9.figshare.27992417.v7) | Yecheng Zhang、Huimin Zhao、Ying Long，CC BY 4.0。厦门文件标记 20230318，单栋拍摄日未知。局部校准、筛选、拆分和裁边。屋顶可能有视差，Height 为估算。 |
| [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [OpenFreeMap](https://openfreemap.org/) · OpenMapTiles | ODbL。20261220_080001_pt 是矢量快照版本，非影像拍摄日。z14 共 270 片。道路、地类及部分屋面按地形、旧模型和影像修正，瓦片中合并对象的 id 不能当作独立道路编号。 |

## 复核与重建

Python 3.10+，NumPy 2、Shapely 2.1、Pillow、SciPy、rasterio、mapbox-vector-tile 2、pyshp。工程使用原有 Node 环境。离线验收只需仓库发布文件。

```sh
python tools/check-bay-approach.py
node tools/check-outer-streets.mjs
node tools/check-outer-buildings.mjs
node tools/check-regional.mjs --packed
npm run test:surveys
npm run test:regression
```

重建时使用单独工作目录，不把复核原片或下载缓存提交入库。`bay_data.py` 校对 `tools/data/bay-approach/tile-sha.json` 中的快照校验值。`bay-grade.mjs` 导出实际高程面、旧网格和水面约束。第一次 `bay_survey.py` 传入第 21 版的 `public/geo/city-blocks`，用于建筑筛选。`prepare-bay-buildings.py` 读入 CMAB，并合并 `adjustments.json` 中的人工校正。先在隔离工作树核对输出，再重建普通城市、启动包、近中景体积、天际线、屋面和住宅索引。

第二次 `bay_survey.py` 改用新城市的四层清单，随后依次运行 `prepare-bay-streets.py`、`prepare-bay-yards.py`、`prepare-bay-ground.py` 和 `prepare-ground-materials.py`。除 `bay_survey.py` 需要额外传入清单目录，工具的第一个参数均为工作目录。

所需本地输入为 `city.json` 城市导出、检查窗北向上 3720 × 4000 的 `sat.png` 判读参考、相同范围 744 × 800 的 `haicang.png` 核对图和上述 50RPN、50RNN 的 TCI GeoTIFF（`2026-12-03.tif`、`west.tif`）。原片授权及离线预处理由重建者自行核实。新时相需重新判断场地变化和校准量。
