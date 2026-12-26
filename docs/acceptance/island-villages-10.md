# 住宅-10　金尚路北段两侧、东渡路、吕岭路、高崎和莲前西路

以住宅-09 的 `7544d06` 为基准，六处街坊的 47 个连片轮廓细分为 425 个楼体，楼库从 33,559 增至 33,937 个模型。沿可辨的屋顶缝隙、转角和出入口绘制 181 段通道。按中心线几何并集计长 11,587.62 米，旧模型覆盖其中 3,848.99 米。本次重点是楼脚和步巷净空，未改动道路导航。

## 定位复查

站点根路径加下表参数，使用厦门当地 14 时 27 分的光照。等待近景加载完毕后，比较巷口宽度、屋顶错位以及模型切换前后的楼间空隙。

| 地点 | 参数 | 旧轮廓 → 模型 | 通道段数 | 中心线长度 | 原先被楼体覆盖 |
| --- | --- | ---: | ---: | ---: | ---: |
| 金尚路北段西侧 | `?tour=island-home-jinshang-northwest&time=1427` | 16 → 136 | 47 | 3,100.25 米 | 1,026.91 米 |
| 金尚路北段东侧 | `?tour=island-home-jinshang-northeast&time=1427` | 3 → 28 | 19 | 731.18 米 | 120.30 米 |
| 东渡路东侧 | `?tour=island-home-dongdu-east&time=1427` | 6 → 67 | 24 | 1,484.91 米 | 472.15 米 |
| 吕岭路北侧 | `?tour=island-home-lvling-north&time=1427` | 8 → 89 | 37 | 2,419.57 米 | 1,026.28 米 |
| 高崎池塘东侧 | `?tour=island-home-gaoqi-pond&time=1427` | 8 → 77 | 30 | 1,637.11 米 | 858.14 米 |
| 莲前西路南侧 | `?tour=island-home-lianqian-south&time=1427` | 6 → 28 | 24 | 2,214.61 米 | 345.22 米 |

- 金尚路北段两侧分别复核。西侧补上安兜北面、球场东侧的楼群，保留球场边连续长屋顶。东侧沿斜街拆分三角地块的几排住宅。西侧第 15 段的中心线止于院内铺地，端点离道路边线约 0.60 米。原车行铺地在巷道内与道路相接约 1.22 米，入口连续。
- 东渡路东侧按斜街和巷口分出楼栋，南侧沿街的连续长屋面保持完整。吕岭路北侧沿主街与内巷核对各排建筑，保留已有独立记录的邻楼。
- 高崎按池岸核对前后排楼脚和巷道，保留既有高崎专项测绘模型。莲前西路一带沿排楼之间的横巷分开长楼，南部顺着斜街区分小楼，保留连成折角的屋面。

## 实景依据及范围

[修订数据](../../src/residential/island-villages.json)含原轮廓、新楼脚、屋面色组、巷道中心线与半宽。下表给出地面复核框。坐标以项目原点东经 118.125°、北纬 24.48° 为基准，x 向东为正，z 向南为正，单位为米。每个框另核对中心、四角和四边中点，共 54 个元数据样点。下表链接查询中心样点，服务换片后结果可能改变。

| 地点 | x | z | 原始影像拍摄日与批次 |
| --- | ---: | ---: | --- |
| 金尚路北段西侧 | 493 至 860 | −5664 至 −5349 | [2025-02-11 · LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.13167852203122%2C24.52956795679568&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 金尚路北段东侧 | 814 至 969 | −5692 至 −5508 | [2025-02-11 · LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.1338026081802%2C24.53040504050405&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 东渡路东侧 | −3679 至 −3454 | −3269 至 −3136 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.0897599288678%2C24.508829882988298&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 吕岭路北侧 | 1331 至 1606 | −1710 至 −1443 | [2025-08-06 · LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.13950306263584%2C24.494194419441946&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 高崎池塘东侧 | −2028 至 −1753 | −7911 至 −7710 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.10631792135942%2C24.55030603060306&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 莲前西路南侧 | −70 至 156 | 416 至 793 | [2025-08-06 · LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.1254248172298%2C24.474563456345635&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |

影像取自 Esri World Imagery 的 Vantor Vivid Advanced，日期采用第 0 图层 `SRC_DATE`，标称像元尺寸 0.34 米、定位精度 8.47 米。工程只分发模型及地面数据。屋顶边缘与空隙用于估绘楼脚和巷道，位置再按既有道路、独立建筑与水面修正。巷宽估计为 1.10 至 1.92 米，阴影、树冠和挑檐下的连通关系仍有不确定性。未逐栋实测楼高、栋数、出入口、通行权，也未核实影像拍摄后发生的拆建。

## 验收

- 独立解码数据版本 `bc83bc68afc0`，对照近景、中景、初始远景和碰撞。317 个楼体沿用 `use=1`，另有 29 个 `use=0`、15 个 `use=2` 和 64 个 `use=3`。楼高、基底与原分类一致。4 处旧附属碰撞随轮廓移除，碰撞总数由 36,952 变为 37,326。复算的 761 个变更占用格与导出数据一致。526 个既有入户轮廓的几何摘要一致。
- 合并巷面后形成 12 组通道，均接入既有道路或人行道。计入原道路后，六处的铺装覆盖率依次为 99.72%、99.75%、99.70%、99.71%、99.79% 和 99.73%。各档楼脚及碰撞均未占用巷面。金尚路西侧三栋、东侧一栋、吕岭路两栋既有邻楼的挑檐投影略覆巷边，合计约 0.49 平方米，离中心线最近 0.35 米，未压主路。
- 金尚路西侧在 z = −5,400 米处有 3 个跨格交点，东渡路在 z = −3,240 米处有 5 个，莲前西路在 x = 0 米处有 6 个。逐格检查中心线与铺地，均符合 3 厘米网格误差要求。莲前西路 z = 539.00 至 539.06 米的巷边沿接缝过渡到人行道。
- 增加内陆水面净距检查，新楼脚和估绘巷面须避让项目中原有的 1.5 米保护带。高崎新楼脚距水面最近约 1.71 米，步巷铺地距水面最近约 12.74 米。其他庭院铺地量化后个别边缘距水面约 1.49 米。
- 安兜 501 栋、高崎西北街坊 75 栋、枋钟路 22 栋和湖里大道 80 栋的四档记录不变。安兜原步巷覆盖面积仍为 11,284.896 平方米。高崎两轮复核框交叠约 8 × 201 米，交界处庭院和绿化有更新。旧巷内步巷层因边缘裁切减少约 0.015 平方米，中心线连通性不变。
- 核对构建中的六个入口与场景坐标。使用相同相机和光照离线渲染 6 组俯视和 6 组斜视对照，省略水面特效和游戏界面。托管预览连接超时，未通过该预览逐个打开入口，未测实体手机性能。

## 复算

按[验收环境](README.md)准备依赖。运行 `python3 tools/check-residential-alleys.py` 复查 21 个样区。`npm run test:regression` 包含住宅开关差异和巷道检查，`npm run test:surveys` 单独核对既有测绘结果。

从住宅-09 取 8 个旧地面包，限定本轮 6 处范围复算。金尚路两侧共用分块，须同时传入。下面逐字节比对 8 个新包。

```bash
set -e
work=$(mktemp -d)
args=()
for file in -1_0-2a0d3dfee7ec -2_-8-23e709daf5a6 -4_-3-16101fa0e6f2 -4_-4-54d517dde2ad \
  0_-5-a6ad8d4edbeb 0_-6-cc7825ce420b 0_0-7b46f203d5ba 1_-2-08624061ac1f
do
  git show "7544d06:public/geo/residential-grounds/$file.json.gz" > "$work/$file.json.gz"
  args+=(--village-base "$work/$file.json.gz")
done
for sample in jinshang-northwest jinshang-northeast dongdu-east lvling-north gaoqi-pond lianqian-south
do
  args+=(--village "$sample")
done
node tools/check-island-footprints.mjs --city-block-source="$work/city.json" --authored-bodies="$work/authored.json"
node tools/export-residential-frontage-masks.mjs . "$work/masks.json"
node tools/export-residential-surfaces.mjs "$work/surfaces.json"
python3 tools/prepare-residential-grounds.py "$work/city.json" "$work/authored.json" "$work/masks.json" \
  "$work/surfaces.json" "${args[@]}" --dest "$work/patch"
files=("$work"/patch/*.json.gz)
test "${#files[@]}" -eq 8
for file in "${files[@]}"
do
  cmp "$file" "public/geo/residential-grounds/${file##*/}"
done
```
