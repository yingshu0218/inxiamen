# 住宅-09　仙岳路、云顶中路、高崎、沙坡尾和枋钟路

对照住宅-08 的提交 `87071c5`，按影像中可辨的屋顶边缘和巷口，将五处街坊的 27 个连片轮廓细分为 374 个楼体。楼库由 33,212 个模型增至 33,559 个。补绘的 150 段通道中，原先被楼身挡住的中心线共 4,515.78 米。

## 同机位复查

站点根路径加下表参数，在厦门当地 14 时 27 分的光照下等近景加载完毕。沿巷口向内看，核对屋顶间距、铺地和临水边界。

| 地点 | 参数 | 旧轮廓 → 模型 | 通道段数 | 中心线长度 | 原先被楼体覆盖 |
| --- | --- | ---: | ---: | ---: | ---: |
| 仙岳路南侧 | `?tour=island-home-xianyue-south&time=1427` | 5 → 61 | 24 | 1,836.30 米 | 743.44 米 |
| 云顶中路西侧 | `?tour=island-home-yunding-west&time=1427` | 6 → 78 | 27 | 2,095.33 米 | 713.31 米 |
| 高崎西北街坊 | `?tour=island-home-gaoqi-northwest&time=1427` | 7 → 75 | 32 | 2,112.76 米 | 1,103.86 米 |
| 沙坡尾避风坞北侧 | `?tour=island-home-shapowei-north&time=1427` | 8 → 138 | 55 | 3,331.76 米 | 1,627.68 米 |
| 枋钟路南侧 | `?tour=island-home-fangzhong-south&time=1427` | 1 → 22 | 12 | 580.13 米 | 327.48 米 |

- 仙岳路南侧沿斜向街巷分开住宅和相邻的其他建筑，30 个模型沿用 `use=1`，31 个沿用 `use=3`。原有一处附属碰撞随旧轮廓移除。
- 云顶中路西侧按屋间空隙分出两组相接的通道，保留南端连续的大屋顶。高崎西北街坊沿路分开几排小楼，东北角已有独立模型的平行长楼保持原状。
- 沙坡尾沿避风坞北岸分出 24 个小屋顶，并还原其背后的巷道和转角。99 个模型沿用 `use=1`，39 个沿用 `use=5`。旧城保护范围内只增补手绘步巷，避开已有建筑、道路、水面和栈道。复核框内未增种树木或添加花坛边石。
- 枋钟路南侧沿池边留出退距，保留北侧连续的长屋顶。东侧隔街的轮廓缺少可核实的分界，本次保留原状。该处与安兜共用地面分块，仅更新本次复核框内的地面。

## 实景依据及范围

[修订数据](../../src/residential/island-villages.json)记录原轮廓、修订楼脚、屋面色组、巷道中心线和半宽。下表给出地面复核框，坐标以项目原点东经 118.125°、北纬 24.48° 为基准，x 向东、z 向南，单位为米。每处在覆盖复核框的影像范围内核对中心、四角和四边中点，共 45 个样点。链接指向中心样点的元数据，服务更新后结果可能变化。

| 地点 | x | z | 原始影像拍摄日与批次 |
| --- | ---: | ---: | --- |
| 仙岳路南侧 | −863 至 −625 | −2041 至 −1867 | [2025-08-06 · LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.11798557597312%2C24.49750675067507&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |
| 云顶中路西侧 | 2348 至 2548 | −2123 至 −1814 | [2025-08-06 · LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14925409998024%2C24.49772277227723&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |
| 高崎西北街坊 | −1761 至 −1376 | −7931 至 −7701 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.10963742343411%2C24.55056705670567&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |
| 沙坡尾避风坞北侧 | −4471 至 −4144 | 3929 至 4250 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.08246887966806%2C24.443231323132313&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |
| 枋钟路南侧 | 252 至 386 | −5475 至 −5319 | [2025-02-11 · LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.12840841730883%2C24.5285598559856&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |

本次可核实的影像来自 Esri World Imagery 的 Vantor Vivid Advanced，日期取自第 0 图层 `SRC_DATE`，标称像元尺寸 0.34 米、定位精度 8.47 米。工程只分发模型及地面数据。依据可见屋顶与间隙估绘，结合道路、原有楼脚与水面调整位置。楼高、基底和用途分类沿用原记录。模型数量不能直接当作实地栋数。巷宽和树冠、阴影下的连通关系仍有不确定性，未核实现场门禁、通行权或影像拍摄后的拆建。

## 验收

- 独立解码分块版本 `14a4c65d183b` 的近景、中景、初始远景和碰撞。304 个模型沿用住宅分类，70 个保留其他分类。36,952 个碰撞与楼体变动一致，复算的 523 个变更占用格与导出数据相符。其余 298 个分块保持不变。526 个既有入户轮廓的几何摘要一致。
- 中心线按几何并集计长 9,956.29 米，估绘巷宽 1.14 至 1.96 米。合并巷面后有 18 组通道，均接入既有道路或人行道。计入原道路后，表中五处的铺装覆盖率依次为 99.73%、99.69%、99.77%、99.76% 和 99.72%。近中远景楼脚与碰撞均已让出巷面。
- 云顶中路两栋、沙坡尾一栋邻楼的简化远景曾遮住巷口，远景已恢复原轮廓。沙坡尾两栋既有住宅的挑檐投影仍略覆巷边，合计约 0.12 平方米，离中心线最近 0.497 米，未压主路、人行道或栈道。
- 沙坡尾在 x = −4,320 米处有 12 个中心线交点，接缝两侧 17 个顶点及高程一致。楼脚和步巷离岸线分别至少 7.26 米和 9.52 米。新分块 `-5_3` 仅含步巷铺装。
- 枋钟路在 z = −5,400 米处有 8 个中心线交点，接缝两侧 13 个顶点及高程一致，跨格树距最小 6.52 米。楼脚和步巷离池边分别至少 1.66 米和 1.91 米，其他庭院铺地量化后最近约 1.49 米。安兜原有 501 栋楼的各档轮廓、碰撞及约 11,284.90 平方米步巷覆盖保持一致。
- 用 10 个相同机位对照调整前后的场景，另在本地生产构建检查 5 个定位入口及相关楼体、庭院和屋顶数据。浏览器测试采用无头 Chromium 和软件渲染，未测试实体手机帧率。

## 复算

按[验收环境](README.md)准备依赖，运行 `python3 tools/check-residential-alleys.py` 复查 15 个样区。`npm run test:regression` 包含巷道与住宅修订差异检查，`npm run test:surveys` 单独核对既有测绘结果。

从住宅-08 取六个旧地面包，另为沙坡尾原来缺少地面包的分块指定空底图。通过 `--village` 限定五处范围，避免重新生成同一分块中其他街坊的地面。复算后逐字节比对七个文件。

```bash
set -e
work=$(mktemp -d)
args=(--village-empty=-5_3)
for file in -1_-2-7b96691826cc 2_-2-32dcd23942be -2_-8-c1a8b789ed18 -4_3-1d0bd7702b74 0_-5-b2e2b5c9c17b 0_-6-ec55c5bfd0f0
do
  git show "87071c5:public/geo/residential-grounds/$file.json.gz" > "$work/$file.json.gz"
  args+=(--village-base "$work/$file.json.gz")
done
for sample in xianyue-south yunding-west gaoqi-northwest shapowei-north fangzhong-south
do
  args+=(--village "$sample")
done
node tools/check-island-footprints.mjs --city-block-source="$work/city.json" --authored-bodies="$work/authored.json"
node tools/export-residential-frontage-masks.mjs . "$work/masks.json"
node tools/export-residential-surfaces.mjs "$work/surfaces.json"
python3 tools/prepare-residential-grounds.py "$work/city.json" "$work/authored.json" "$work/masks.json" \
  "$work/surfaces.json" "${args[@]}" --dest "$work/patch"
files=("$work"/patch/*.json.gz)
test "${#files[@]}" -eq 7
for file in "${files[@]}"
do
  cmp "$file" "public/geo/residential-grounds/${file##*/}"
done
```
