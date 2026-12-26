# 住宅-11　枋湖、安兜、高崎、云顶、湖里大道、沙坡尾和金尚路

对照住宅-10 的 `1ec3c52`，七处街坊原有的 68 个连片轮廓细分为 635 个楼体，楼库从 33,937 增至 34,504 个模型。按屋顶边界和可辨的巷口补绘 245 段通道。合并重复的中心线后共 21,319.45 米，其中 6,698.47 米原先被楼体占据。新楼脚与碰撞均已避开巷面。保留现有道路导航。

## 定位复查

在站点根路径后添加下表参数，使用厦门当地 14 时 27 分的光照。近景加载后，可沿同一条巷子从高处看到街口，核对原有连片屋面和楼脚是否同时分开。长度单位为米。

| 街坊 | 定位参数 | 旧轮廓 → 模型 | 通道段数 | 中心线长度 | 原先被楼体覆盖 |
| --- | --- | ---: | ---: | ---: | ---: |
| 枋湖北二路西侧 | `?tour=island-home-fanghu-west&time=1427` | 9 → 207 | 76 | 5,860.52 | 2,445.90 |
| 安兜西侧 | `?tour=island-home-andou-west&time=1427` | 11 → 81 | 35 | 3,049.99 | 713.55 |
| 高崎铁路西侧 | `?tour=island-home-gaoqi-rail-west&time=1427` | 6 → 52 | 29 | 1,749.03 | 490.77 |
| 仙岳路南侧云顶街坊 | `?tour=island-home-xianyue-yunding&time=1427` | 9 → 82 | 39 | 3,016.58 | 953.33 |
| 湖里大道北侧 | `?tour=island-home-huli-north&time=1427` | 17 → 105 | 30 | 3,945.15 | 624.05 |
| 沙坡尾西北街坊 | `?tour=island-home-shapowei-west&time=1427` | 14 → 98 | 24 | 2,609.35 | 1,221.29 |
| 金尚路东侧排楼 | `?tour=island-home-jinshang-east-rows&time=1427` | 2 → 10 | 12 | 1,088.82 | 249.58 |

- 枋湖北二路西侧最大的旧轮廓占地约 41,719 平方米，现按东西两侧屋面方向和中间的斜巷分为 145 个楼体。安兜西侧保留停车空地，补齐沿街楼排后方的横巷，接回已有的安兜巷道。
- 高崎铁路西侧沿弯道分开两组楼房，避开已有的高崎专项模型。仙岳路南侧按屋顶转向分出几排小楼，留出北侧空地，重点复核跨街区分块处的巷道。
- 湖里大道北侧沿中央街巷逐排区分楼脚。沙坡尾西北街坊顺着斜街恢复巷道的转折，保留已经单独建模的邻楼。部分楼仍沿用旧模型的玻璃立面。
- 金尚路东侧的两个梳齿状轮廓分别分为四排、六排住宅。保留原有住宅档案及邻近的转角楼 `w559946209`。

## 实景依据及范围

[修订数据](../../src/residential/island-villages.json)记录原轮廓、分栋结果、屋面色组、巷道中心线与半宽。[来源记录](../../public/geo/credits.json)列出每处复核范围。项目原点位于东经 118.125°、北纬 24.48°，x 向东为正，z 向南为正，单位为米。每处查询中心、四角和四边中点，共 63 个样点。下表链接查询中心样点，影像服务换片后返回结果可能改变。

| 街坊 | x | z | 原始影像拍摄日与批次 |
| --- | ---: | ---: | --- |
| 枋湖北二路西侧 | 1567 至 1957 | -5394 至 -4817 | [2025-02-11 · LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.1424076269512%2C24.525958595859585&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 安兜西侧 | 151 至 497 | -5138 至 -4737 | [2025-02-11 · LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.12820094842917%2C24.524446444644465&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 高崎铁路西侧 | -2007 至 -1815 | -7437 至 -7151 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.10612033195021%2C24.545652565256525&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 仙岳路南侧云顶街坊 | 2432 至 2781 | -2322 至 -2099 | [2025-08-06 · LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.15074590001976%2C24.49990099009901&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 湖里大道北侧 | -1703 至 -1422 | -4178 至 -3865 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.10955838767042%2C24.51620162016202&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 沙坡尾西北街坊 | -4631 至 -4344 | 3643 至 3858 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.08066093657379%2C24.446246624662468&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |
| 金尚路东侧排楼 | 1639 至 1804 | -1729 至 -1382 | [2025-08-06 · LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14200256866232%2C24.494005400540054&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=pjson) |

各处最后可核实的影像为 Esri World Imagery 的 Vantor Vivid Advanced，拍摄日取自第 0 图层 `SRC_DATE`。标称像元尺寸为 0.34 米，定位精度为 8.47 米。工程中只分发模型和地面数据。屋面与楼脚可能存在偏移，已按邻楼和既有路面修正。巷宽估计为 1.10 至 1.92 米，树下、挑檐和阴影中的走向有不确定性。建筑数量仅指模型，未逐栋实测高度、用途、出入口、通行权或核实影像拍摄后的拆建。

## 验收

- 独立解码数据版本 `b09719735b62` 的 8 个分块，核对近景、中景、远景、初始远景与碰撞。635 个楼体沿用原分类，其中 `use=1` 的住宅模型 274 个，`use=3`、`use=2`、`use=5` 和 `use=0` 分别为 181、99、76 和 5 个。楼高、基底和原分类均一致。原有 526 个入户点的楼脚轮廓摘要未变。
- 旧轮廓和 9 条附属碰撞退出，碰撞总量由 37,326 增至 37,884 条，其余碰撞记录不变。枋湖两栋和湖里大道一栋邻楼的远景简化轮廓随导出调整，近景、中景及碰撞不变。复算 1,369 个变更屋顶格及其周边，共 5,295 格与导出一致。
- 核对 16 个预制楼体包、8 个地面包及对应铺地网格。合并巷面后共有 17 组，各组均接入道路或人行道。计入已有道路后，各处铺装覆盖率约 99.7%。中心线上因网格取整出现的最长缺口约 1.67 厘米，符合 3 厘米容差。枋湖两栋、高崎一栋邻楼的原有坡屋檐略伸至巷边，投影约 0.31 平方米，距中心线最近约 0.49 米。
- 仙岳路南侧在 z = −2,160 米处的 8 个跨格交点高程一致，接缝两侧的巷面横截线重合约 14.97 米。安兜新旧巷道的中心线有两处交点，铺地覆盖约 25.79 平方米的交叠区。安兜、嘉禾、枋湖、云顶、沙坡尾、枋钟、金尚与吕岭的 8 处既有样区均未出现新楼脚阻断或超出容差的铺装缺口。
- 核对构建产物中的 7 个入口及定位坐标。以相同机位、光照离线渲染 7 组俯视及 7 组斜视对照，省略水面特效和游戏界面。云浏览器启动失败，未逐一在线试飞，未测实体手机性能。

## 复算

按[验收环境](README.md)准备依赖。运行 `python3 tools/check-residential-alleys.py` 复查 28 个样区。`npm run test:regression` 包含住宅开关差异和巷道检查，`npm run test:surveys` 核对既有测绘结果。

以下命令使用住宅-10 的 8 个旧地面包作为基线，限定七处样区复算，逐字节比对 8 个新包。仙岳路南侧跨两个分块，安兜西侧与早期安兜样区共用一个分块。

```bash
set -e
work=$(mktemp -d)
args=()
for file in -2_-4-a6cffa4202d3 -2_-7-899a4330f358 -5_3-861511ea2e1e 0_-5-2451f364b69c   1_-2-4e1bb9b31b48 1_-5-2c3f26a44cdc 2_-2-1ac8f8189f01 2_-3-ebc89ed5c60a
do
  git show "1ec3c52:public/geo/residential-grounds/$file.json.gz" > "$work/$file.json.gz"
  args+=(--village-base "$work/$file.json.gz")
done
for sample in fanghu-west andou-west gaoqi-rail-west xianyue-yunding huli-north shapowei-west jinshang-east-rows
do
  args+=(--village "$sample")
done
node tools/check-island-footprints.mjs --city-block-source="$work/city.json" --authored-bodies="$work/authored.json"
node tools/export-residential-frontage-masks.mjs . "$work/masks.json"
node tools/export-residential-surfaces.mjs "$work/surfaces.json"
python3 tools/prepare-residential-grounds.py "$work/city.json" "$work/authored.json" "$work/masks.json"   "$work/surfaces.json" "${args[@]}" --dest "$work/patch"
files=("$work"/patch/*.json.gz)
test "${#files[@]}" -eq 8
for file in "${files[@]}"
do
  cmp "$file" "public/geo/residential-grounds/${file##*/}"
done
```
