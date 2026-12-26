# 住宅-08　湖里区三处住宅街坊和环岛东路辅路旁空地

对照住宅-07 的提交 `b0f3543`，按占地面积、边界曲折程度和影像可辨的屋顶空隙选择修订位置。三处街坊的 25 个连片轮廓细分为 324 个楼体，补绘 139 段巷道，中心线约 8.29 公里。另有一处空地按拍摄时的实景修订。四处合计 34 个旧轮廓改为 326 个楼体，楼库从 32,920 个模型增至 33,212 个。

## 同机位复查

站点根路径加上下列参数。等到街坊近景加载完毕，观察巷口、转角及相邻楼之间的净空。各机位采用厦门当地 14 时 27 分的光照。

| 地点 | 参数 | 旧轮廓 → 模型 | 通道段数 | 中心线长度 | 原先被楼体覆盖 |
| --- | --- | ---: | ---: | ---: | ---: |
| 嘉禾路西侧 | `?tour=island-home-jiahe-west&time=1427` | 14 → 177 | 81 | 4,304.02 米 | 1,482.66 米 |
| 枋湖北二路南侧 | `?tour=island-home-fanghu-north&time=1427` | 6 → 96 | 39 | 2,447.77 米 | 1,108.64 米 |
| 高崎北侧街坊 | `?tour=island-home-gaoqi-north&time=1427` | 5 → 51 | 19 | 1,541.91 米 | 676.67 米 |
| 环岛东路辅路东侧 | `?tour=island-home-huandao-east&time=1427` | 9 → 2 | 9 | 912.13 米 | 411.30 米 |

- 嘉禾路西侧沿街道分开东西两侧楼群。134 个楼体沿用住宅用途，中央 3 个地块分出的 43 个楼体保留原分类 `use=3`。在南端确认旧入户通道仍贴着原来的楼脚。巷道间共用的长路段仅保留一条中心线。
- 枋湖北二路南侧沿斜街核对巷口和纵深。看不清边界的屋檐、周边商业轮廓和已独立记录的楼体未一并拆分。
- 高崎北侧街坊的巷道跨越 `-1_-8` 和 `-1_-7` 两格，交界位于 z = −7,560 米。核对拼接处铺地、两侧树距和转角。南侧一处可辨的相连大屋顶保留完整折角。
- 环岛东路辅路东侧曾有一块约 13,706 平方米的住宅轮廓。影像中大部分为植被及便道，原占地附近能辨出两处小屋顶。收窄 2 个旧轮廓，移除 5 个住宅轮廓和 2 个未分类轮廓。同期移除 2 段由旧住宅推断的院内车道及入口铺地，改画穿过空地的便道、草地和散树。两处小屋顶沿用旧楼库分类，不据此判断现状用途。便道未接入车辆导航。

## 实景依据及范围

[修订数据](../../src/residential/island-villages.json)保留原轮廓、修订楼脚、屋面色组、巷道中心线与半宽。项目原点为东经 118.125°、北纬 24.48°，以米为单位，x 向东为正，z 向南为正。表内为地面修补的复核框。每处在覆盖该框的影像范围内，以中心、四角和四条边的中点分别检查 9 个位置。链接为中心样点查询，服务更新后结果可能变化。

| 地点 | x | z | 原始影像拍摄日与批次 |
| --- | ---: | ---: | --- |
| 嘉禾路西侧 | −1478 至 −1075 | −3595 至 −3301 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.11265066192452%2C24.51114311431143&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |
| 枋湖北二路南侧 | 1860 至 2157 | −4767 至 −4515 | [2025-02-11 · LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14495653032998%2C24.52149414941494&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |
| 高崎北侧街坊 | −914 至 −721 | −7680 至 −7477 | [2025-03-20 · LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.11680003951788%2C24.54822682268227&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |
| 环岛东路辅路东侧 | 5775 至 6040 | −4305 至 −4075 | [2025-01-19 · LG02](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.18309128630706%2C24.51762376237624&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) |

影像来自 Esri World Imagery 的 Vantor Vivid Advanced。拍摄日采用第 0 图层 `SRC_DATE`，标称像元尺寸为 0.34 米，定位精度为 8.47 米。工程只分发模型及地面数据。依据可见屋顶边缘与空隙估绘，结合楼脚、道路和保留建筑调整退距。楼高、用途及高度来源沿用原记录。未逐栋实测楼高、实际栋数、巷宽和底层出入口。阴影和树冠遮挡处的连通关系仍有不确定性。未核实影像拍摄后的拆建、门牌、土地性质或通行权。

## 验收

- 以分块版本 `2aad39b272a9` 独立解码复验，逐一核对近景、中景、初始远景和碰撞。326 个楼体中 283 个沿用 `use=1`，43 个沿用 `use=3`。嘉禾原建筑内另有一处附属碰撞随旧轮廓移除，碰撞总数从 36,315 变为 36,606。重算 577 个变动的屋顶占用网格，结果一致。
- 四处按中心线几何并集计长 9,205.84 米，原先楼体遮挡的 3,679.27 米已让出。估绘通道宽 1.10 至 1.96 米，合并巷面后形成 7 组通道，均接入既有街道或人行道。计入原道路后，表中四处的铺装覆盖率依次为 99.75%、99.77%、99.79% 和 99.66%。中心线按 3 厘米量化误差检查，全部通过。嘉禾三栋既有邻楼挑檐投影略覆巷边，离中心线最近约 0.40 米。楼脚和碰撞不占巷面。
- 嘉禾和高崎各两栋既有邻楼曾因远景轮廓简化而压到巷面，合计约 7.23 平方米。导出时对照已核实的通道范围保留原轮廓。小东山另有一栋远景恢复原楼脚，原有转角裁切面积不变。其余 299 格远景未改动。
- 高崎 4 次跨越分块边界，铺地接缝 10 个顶点及其高程一致，最近的跨格树距约 4.76 米。环岛东路空地内保留 21 处树木落点，已去除原先推断的院内车道和花坛边石。
- 沿用原有 526 个入户轮廓，几何摘要一致。用 8 个相同机位对照调整前后的场景，另在本地生产构建检查 4 个定位入口。浏览器测试采用无头 Chromium 和软件渲染，未测试实体手机帧率。

## 复算

在[验收环境](README.md)中，运行 `python3 tools/check-residential-alleys.py` 复查十个样区。`npm run test:regression` 包含巷道检查和开关住宅修订前后的差异检查，`npm run test:surveys` 另查已测绘建筑及分块。

地面只修补复核框内部。下面从住宅-07 取五个旧地面包，故意颠倒高崎两格的输入顺序，复算后逐字节比对。

```bash
set -e
work=$(mktemp -d)
args=()
for file in -2_-4-0f606cadb976 1_-5-064c364e06da -1_-7-51c68bde32c1 -1_-8-c4f2e9c5df51 5_-4-0848df9bb765
do
  git show "b0f3543:public/geo/residential-grounds/$file.json.gz" > "$work/$file.json.gz"
  args+=(--village-base "$work/$file.json.gz")
done
node tools/check-island-footprints.mjs --city-block-source="$work/city.json" --authored-bodies="$work/authored.json"
node tools/export-residential-frontage-masks.mjs . "$work/masks.json"
node tools/export-residential-surfaces.mjs "$work/surfaces.json"
python3 tools/prepare-residential-grounds.py "$work/city.json" "$work/authored.json" "$work/masks.json" \
  "$work/surfaces.json" "${args[@]}" --dest "$work/patch"
for file in -2_-4-a6cffa4202d3 1_-5-2c3f26a44cdc -1_-8-db01dab2457f -1_-7-d7d840423712 5_-4-e6d9016c5407
do
  cmp "$work/patch/$file.json.gz" "public/geo/residential-grounds/$file.json.gz"
done
```
