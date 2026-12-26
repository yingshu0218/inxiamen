# 住宅-12　云顶北路、成功大道、湖滨中路、嘉禾路、高崎、前埔两处及环岛东路

相对住宅-11 的 `76c7389`，八处共调整 221 个旧轮廓。其中 72 个按屋面和楼间空隙重绘成 323 个模型，另有 149 个旧轮廓落在影像已显示为施工场地或空地的地方，移除后不再补楼。全景楼体从 34,504 个增至 34,606 个。数量按模型统计，无法据此推算实际楼栋数量或拆除户数。

共绘制 157 段通道，去掉重合的中心线后长 14,101.84 米，原先被旧楼体占据的部分长 4,360.97 米。按影像中可辨的车辆、路口、屋面间隙和施工痕迹区分路面。原有导航路网保持不变。

| 通道 | 段数 | 合计长度（米） | 估计全宽（米） | 地面处理 |
| --- | ---: | ---: | ---: | --- |
| 院内车道 | 27 | 2,960.90 | 3.06 至 5.20 | 沥青色，核对与既有车行道的衔接 |
| 楼间步巷 | 106 | 7,871.17 | 1.10 至 2.94 | 暖色铺石，保留街口和横巷 |
| 施工便道 | 24 | 3,269.77 | 3.04 至 6.08 | 土色，仅表达影像拍摄时的通道，不作为通行指引 |

## 定位复查

在站点根路径后添加下表的定位参数。时间为厦门当地 14 时 27 分。长度单位为米，段数按车道、步巷、施工便道排列。

| 街坊 | 定位参数 | 旧轮廓 → 模型 | 车 / 步 / 施工 | 中心线长度 | 原先被楼体覆盖 |
| --- | --- | ---: | ---: | ---: | ---: |
| 云顶北路西侧街坊 | `?tour=island-home-yunding-north-west&time=1427` | 6 → 124 | 9 / 32 / 0 | 3,822.61 | 1,283.49 |
| 成功大道西侧院落 | `?tour=island-home-chenggong-west&time=1427` | 9 → 36 | 5 / 17 / 0 | 1,585.84 | 379.84 |
| 湖滨中路南段街坊 | `?tour=island-home-hubin-middle-south&time=1427` | 11 → 38 | 3 / 17 / 0 | 1,963.89 | 270.95 |
| 嘉禾路两侧院落 | `?tour=island-home-jiahe-court&time=1427` | 4 → 31 | 3 / 17 / 0 | 1,421.76 | 220.67 |
| 高崎铁路东侧 | `?tour=island-home-gaoqi-rail-east&time=1427` | 6 → 22 | 7 / 16 / 0 | 1,396.64 | 411.57 |
| 莲前东路北侧前埔街坊 | `?tour=island-home-qianpu-north&time=1427` | 75 → 46 | 0 / 7 / 9 | 2,047.43 | 943.99 |
| 莲前东路与文兴东路之间 | `?tour=island-home-qianpu-south&time=1427` | 76 → 26 | 0 / 0 / 11 | 1,268.56 | 670.08 |
| 环岛东路西侧空地 | `?tour=island-home-huandao-clearing&time=1427` | 34 → 0 | 0 / 0 / 4 | 595.12 | 180.39 |

- 云顶北路西侧最大的旧轮廓约 1.99 万平方米，现分成 97 个模型。东侧弯道通到院内。围里旧巷尽头的楼角已向内退让，原巷面保持不变。
- 成功大道西侧保留南侧完整大屋面。中部棚顶按相邻两张影像对齐，车道沿棚南停车位绕行，棚北保留较窄的步巷。
- 湖滨中路南段按斜街两侧的院落分开楼排。嘉禾路两侧院落分别接入原有道路，东侧入口延长至沥青路面。高崎铁路东侧保留两排长楼，巷口避开铁路。
- 莲前东路北侧避开球场范围并保留可辨屋面，南侧施工通道随地形转弯。两处分别清除 53 和 62 个过时的轮廓。环岛东路西侧移除 34 个旧轮廓，保留中央草地和可见树丛。在三处施工范围内清理从旧宅院推算出的道路、院落铺装与花坛边石。独立树冠层仍有少数散树，未挡住便道。

## 影像与范围

本次可核实的最新时相取自 Esri World Imagery 第 0 图层的 Vantor Vivid Advanced 记录。每个复核框检查四角、四边中点和中心的 `SRC_DATE`，共 72 个采样点。下表链接对应中心点。坐标以东经 118.125°、北纬 24.48° 为原点，向东为 x 正方向，向南为 z 正方向，单位为米。修改范围以 [街坊文件](../../src/residential/island-villages.json) 中的具体轮廓、通道和场地边界为准。

| 街坊 | x 范围 | z 范围 | 中心影像拍摄日期与批次 |
| --- | ---: | ---: | --- |
| 云顶北路西侧街坊 | 1723 至 2009 | -6094 至 -5669 | [2025-02-11 · LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14343509187907%2C24.532943294329435&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 成功大道西侧院落 | 469 至 710 | -4265 至 -3967 | [2025-02-11 · LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.13081900810117%2C24.517047704770476&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 湖滨中路南段街坊 | -2891 至 -2598 | 1298 至 1577 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.09788085358625%2C24.467065706570658&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 嘉禾路两侧院落 | -1117 至 -855 | -3579 至 -3334 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.11525884212607%2C24.511116111611162&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 高崎铁路东侧 | -1652 至 -1379 | -7388 至 -7175 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.11002272278206%2C24.545544554455446&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 莲前东路北侧前埔街坊 | 4619 至 5115 | 448 至 821 | [2025-08-06 · LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.17308338273068%2C24.474293429342936&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 莲前东路与文兴东路之间 | 4595 至 4915 | 852 至 1187 | [2025-08-06 · LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.17197688203912%2C24.470828082808282&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 环岛东路西侧空地 | 6054 至 6462 | -4248 至 -3922 | [2025-01-19 · LG02](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.18682572614108%2C24.516768676867688&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |

- 云顶北路西侧街坊东南角的 [(2009, -5669)](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14484785615491%2C24.531026102610262&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) 对应 [2025-01-19 · LG02](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14484785615491%2C24.531026102610262&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson)。
- 环岛东路西侧空地南缘的 [(6054, -3922)](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.18481031416717%2C24.515301530153017&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson)、[(6258, -3922)](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.18682572614108%2C24.515301530153017&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) 对应 [2025-08-06 · LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.18481031416717%2C24.515301530153017&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson)。

标称像元尺寸为 0.34 米，标称定位精度为 8.47 米。屋面与楼脚可能存在投影偏移，已参考相邻建筑和原有道路调整。楼高、用途及基底沿用旧模型，未实测巷宽和遮挡处的走向。施工进度、拍摄后的拆建、道路通行权和出入口状态未经现场核实。仓库及站点不附带原始卫星影像。

## 验收

- 数据版本 `40350e8f571f`。复查 9 个城市分块的近、中、远景、初始远景和碰撞。323 个楼体中 189 个沿用住宅标记，126 个沿用 `use=2`，2 个沿用 `use=3`，6 个保留未分类标记。原有 526 个入户点按原序绑定的楼脚轮廓摘要未变。
- 旧轮廓对应的 230 条碰撞记录退出，新增 323 条。碰撞总量由 37,884 变为 37,977。湖滨中路有一栋相邻建筑的远景改用完整轮廓，避开简化时和新楼重合的约 2.92 平方米。复核 2,203 个变化的屋顶占用格及周边，共 6,148 格。
- 核对 18 个预制楼体包、9 个地面包及对应铺地网格。合并相连的通道后共有 18 组，全部接上已有道路或步道。其中 9 组车道均与原车行道相接。计入已有道路，八处铺面覆盖率约 99.77% 至 99.89%，按 3 厘米容差检查各层中心线均无断点。嘉禾路 4 处、莲前东路南侧 5 处跨块点高程一致。
- 对照上版 28 个样区，云顶北路与围里、嘉禾路两侧院落与嘉禾西的接口没有新增阻断。修正后的楼角距围里旧巷边约 0.53 米，距云顶北路西侧新巷边约 0.17 米。这两项是模型净距，未做现场测量。小东山、嘉禾西和高崎铁路西侧原有的局部屋檐投影保持不变。环岛东路东南侧仍有两个越出复核范围的旧轮廓边角与场地范围相交，未占用便道，留待相邻地块复核。
- 用同一批机位和光照离线渲染 8 组俯视和 8 组斜视对照，省略水面特效和游戏界面。核对成功大道的屋顶配色后，将一处大跨度棚顶调为浅灰，另两处棚顶调为蓝灰。核验构建产物及 8 个入口的名称与坐标。云浏览器启动失败，未逐个在线试飞，未测实体手机性能。

## 复算

按[验收环境](README.md)准备依赖。`python3 tools/check-residential-alleys.py` 复查 36 个样区。`npm run test:regression` 包含楼栋、道路网络、住宅开关差异和巷道检查，`npm run test:surveys` 核对既有测绘结果。

以下命令使用住宅-11 的旧地面包，限定八处街坊重新生成 9 个地面分块并逐字节比对。嘉禾路与莲前东路南侧各跨一个分块边界，前埔两处共用 `4_0`。

```bash
set -e
work=$(mktemp -d)
args=()
for file in -1_-4-701c8558be34 -2_-4-3270242af602 -2_-7-474cba3af7ef -3_1-98969382c230 \
  0_-4-f1a2a5be17db 1_-6-7888772ba750 4_0-2c529e1e8b08 4_1-5578ccd0d3af 5_-4-e6d9016c5407
do
  git show "76c7389:public/geo/residential-grounds/$file.json.gz" > "$work/$file.json.gz"
  args+=(--village-base "$work/$file.json.gz")
done
for sample in yunding-north-west chenggong-west hubin-middle-south jiahe-court gaoqi-rail-east qianpu-north qianpu-south huandao-clearing
do
  args+=(--village "$sample")
done
node tools/check-island-footprints.mjs --city-block-source="$work/city.json" --authored-bodies="$work/authored.json"
node tools/export-residential-frontage-masks.mjs . "$work/masks.json"
node tools/export-residential-surfaces.mjs "$work/surfaces.json"
python3 tools/prepare-residential-grounds.py "$work/city.json" "$work/authored.json" "$work/masks.json" \
  "$work/surfaces.json" "${args[@]}" --dest "$work/patch"
files=("$work"/patch/*.json.gz)
test "${#files[@]}" -eq 9
for file in "${files[@]}"
do
  cmp "$file" "public/geo/residential-grounds/${file##*/}"
done
```
