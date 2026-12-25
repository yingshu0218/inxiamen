# 住宅-07　厦门本岛四处街坊

本轮在厦门本岛按连续占地、边界曲折程度和屋顶间的可见空隙筛查住宅，选取 4 处街坊的 32 个连片轮廓。与住宅-06 的提交 `dbf5d36` 对比，这批轮廓被替换成 512 个楼体模型，其中 483 个沿用住宅用途、29 个沿用商业用途。楼库净增 480 个模型。按照楼间空隙补绘了 117 段巷道。

## 同机位复查

把表内参数加到站点根路径，等近景加载完毕。先看主街两侧的巷口，再切换高度检查楼间距和转角。所有机位均固定为厦门当地 14 时 27 分。

| 街坊 | 机位参数 | 原轮廓 → 模型 | 巷道段数 | 中心线长度 | 旧楼挡住的长度 |
| --- | --- | ---: | ---: | ---: | ---: |
| 思明区 · 曾厝垵西侧 | `?tour=island-home-zengcuoan&time=1427` | 11 → 157 | 41 | 2,614.8 米 | 1,343.9 米 |
| 湖里区 · 湖里大道西段以南 | `?tour=island-home-xinglong-west&time=1427` | 2 → 80 | 15 | 1,466.2 米 | 583.4 米 |
| 湖里区 · 围里社北段 | `?tour=island-home-weili&time=1427` | 5 → 88 | 27 | 1,946.4 米 | 656.1 米 |
| 湖里区 · 金湖路南侧 | `?tour=island-home-jinhu&time=1427` | 14 → 187 | 34 | 3,998.9 米 | 1,308.4 米 |

- 曾厝垵西侧原来最大的一块约 25,245 平方米，拆成 114 个模型。检查穿过街坊的道路是否重新显露，西侧支巷能否接到路上。
- 湖里大道西段以南的原轮廓跨过街道，检查斜街两侧的独立外墙，以及通往东侧球场方向的小巷。
- 围里社北段有两块原始商业轮廓，拆分后的 29 个模型沿用商业分类。周边仍有标记为公共服务或商业的连片地块，本轮未改动其轮廓。
- 金湖路南侧查验树丛两侧的小路，以及花坛边石是否挤占路面。北侧围绕停车场的连廊形建筑维持原状。

## 影像来源与边界

以项目原点东经 118.125°、北纬 24.48° 为基准，x 向东为正，z 向南为正，单位为米。表内日期取自本轮可核实的 Esri World Imagery 第 0 图层 `SRC_DATE`，均为 Vantor Vivid Advanced 原始影像拍摄日。标称像元尺寸为 0.34 米，定位精度为 8.47 米。日期链接可查对应样点的元数据。服务后续更新可能改变查询结果。

| 范围 | x | z | 拍摄日及影像批次 |
| --- | ---: | ---: | --- |
| 曾厝垵西侧 | −687 至 −338 | 5500 至 5780 | [2025-08-06 · LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.1201096621221%2C24.429369936993698&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |
| 湖里大道西段以南 | −3585 至 −3276 | −3480 至 −3278 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.09111341632088%2C24.510513051305132&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |
| 围里社北段 | 1632 至 1865 | −5985 至 −5688 | [2025-02-11 · LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14223967595336%2C24.532475247524754&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |
| 金湖路南侧 | 2545 至 2992 | −3725 至 −3400 | [2025-01-19 · LG02](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.15261311993677%2C24.51199819981998&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson)，西南角局部为 [2025-08-06 · LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.15024204702628%2C24.511557155715572&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |

前三处分别检查周边与中心的九个位置。金湖路南侧在交界处加密取样，局部坐标 (2555, −3506) 和 (2580, −3506) 分别对应八月与一月，不能给交界线上的屋顶逐一定年。

[修订记录](../../src/residential/island-villages.json)保留原始轮廓、估绘楼脚、屋顶色组和巷道中心线。对照可见屋顶转角、方向和相邻屋檐间的空隙，修正挑檐退距、道路入口和楼间距。保留原有用途、高度来源、基底和已独立测绘的建筑。仅分发模型和地面数据。

复核框限定局部铺地修补范围，按原轮廓精确匹配表中选定的楼体。分块时对一栋相邻楼取消了远景简化，详见下方验收记录。屋顶受透视、树冠和阴影遮挡，实际栋数、屋顶颜色、楼高、底层出入口、巷宽和遮挡处的连通关系未经逐栋实测。没有核实影像拍摄后发生的拆建、门牌或通行权。小巷用于飞行场景显示，未接入车辆导航。

## 独立验收与复验

- 楼体通过。按层解码近景、中景、初始远景和碰撞包。四处分块均移除了原轮廓，每个新模型各出现一次。相邻新楼的最小净距约 0.79 米。总占地从约 119,711 平方米降至约 85,557 平方米，原先压在既有道路或人行道上的约 1,277 平方米已退让。
- 巷道通过。估绘宽度为 1.14 至 1.96 米。中心线按几何并集计长 10,026.3 米，其中旧轮廓遮挡的 3,891.8 米已全部避开。按铺装宽度合并后形成 13 组通道，每组均接入既有街道或人行道。中心线铺地检查允许 3 厘米量化误差。表内四处按顺序计算，铺装和既有街道合计覆盖 99.77%、99.76%、99.82%、99.77% 的通道面积。
- 绿化复验通过。初验发现金湖路南侧两段花坛边石展开后最深进入理论巷面约 3.5 厘米。重新生成地面时移除了两段边石，并将 27 厘米实际宽度纳入检查。复验四个预制包的边石三角面和树木落点，均未侵入巷道或新楼。
- 周边通过。曾厝垵一栋邻楼在远景恢复原轮廓，防止简化边界与新楼相交。该楼的近景和碰撞保持原样。另有 3 个旧楼内的附属碰撞形状随旧楼移除。其余 301 格的远景位置、颜色、索引与高程一致。小东山、安兜两处旧样区复验通过。
- 验收依据为同机位场景、影像元数据及实际分块，不含现场勘查和实体手机性能测试。

## 复算地面

在[验收环境](README.md)运行 `python3 tools/check-residential-alleys.py` 可检查六个样区。`npm run test:regression` 包含该专项和住宅开关前后导出的差异检查。`npm run test:surveys` 另查已测绘建筑与分块。

地面只重算复核框内部。以下命令读取住宅-06 的四份底板，复算后与本版文件按字节比较。

```bash
set -e
work=$(mktemp -d)
for file in -1_5-12c76df27e8f -4_-4-98d2a0bea7c5 1_-6-8b692709ddd9 2_-4-5e899ce85bbe
do
  git show "dbf5d36:public/geo/residential-grounds/$file.json.gz" > "$work/$file.json.gz"
done
node tools/check-island-footprints.mjs --city-block-source="$work/city.json" --authored-bodies="$work/authored.json"
node tools/export-residential-frontage-masks.mjs . "$work/masks.json"
node tools/export-residential-surfaces.mjs "$work/surfaces.json"
python3 tools/prepare-residential-grounds.py "$work/city.json" "$work/authored.json" "$work/masks.json" "$work/surfaces.json" \
  --village-base "$work/-1_5-12c76df27e8f.json.gz" \
  --village-base "$work/-4_-4-98d2a0bea7c5.json.gz" \
  --village-base "$work/1_-6-8b692709ddd9.json.gz" \
  --village-base "$work/2_-4-5e899ce85bbe.json.gz" --dest "$work/patch"
for file in -1_5-c4ffd50ddfd4 -4_-4-54d517dde2ad 1_-6-7888772ba750 2_-4-6f9ee0cc6706
do
  cmp "$work/patch/$file.json.gz" "public/geo/residential-grounds/$file.json.gz"
done
```

`tools/data/residential-revision.json` 仍对应 526 个已有入户轮廓，按几何匹配后摘要一致。其中 448 个索引相对原始入户数据发生变化。
