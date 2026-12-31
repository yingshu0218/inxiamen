# 全岛-14　厦门岛高楼与天际线

本轮从第 42 版 `0e1c6cc5` 出发。把厦门岛边界内普通楼库中高度字段达到 60 米的体量全部列入复查。这个阈值用于筛选，数量按体量统计。同一座建筑可能拆为多个体量，世茂双塔、绿发等独立地标另计。第 42 版有 236 个达到阈值的体量，本轮有 287 个。52 个旧低楼体量在修订后达到阈值，撤掉的 8 个旧体量中有 1 个曾达到阈值。

## 低空复查

| 入口 | 看哪里 |
| --- | --- |
| [高林](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=gaolin-towers&time=1518&weather=clear) | 沿仙岳路看住宅正面、内凹阳台、竖向分隔、屋顶内院和机房 |
| [筼筜湖](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=yuandang-towers&time=0951&weather=clear) | 从湖上看南岸六栋塔楼，横屏和竖屏均对准沿湖楼列 |
| [嘉禾路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=jiahe-towers&time=1430&weather=clear) | 吕厝路口前后两排楼的高差、退台和楼间空隙 |
| [莲花路口](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=lianhua-towers&time=1433&weather=clear) | 观察两侧楼列。沿街旧通道 `xm-034-047` 仍由原模型提供 |
| [枋钟路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=gaoqi-homes&time=1409&weather=clear) | 高架与运动场之间，北排六栋、南排四栋 |
| [五通](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=wutong-towers&time=1518&weather=clear) | 长立面上的深浅开间和转折，远近切换时的楼顶高度 |

## 改动与依据

[逐体量清单](island-14.csv) 记录 303 行。两个序号是前后两次 `check-island-footprints.mjs` 导出的 `bodies` 数组下标，从 0 开始，仅在对应版本内有效。`id` 优先用于跨版本查找。`x_m` 向东、`z_m` 向南，原点为东经 118.125°、北纬 24.48°。`top_m` 是相对建筑基准面的顶部标高，有 `base` 的上层体量需要扣除底标高才是自身高度。影像日期按楼体锚点所在图幅登记。

| 处理 | 数量 | 内容 |
| --- | ---: | --- |
| `reheight` | 50 | 保留楼脚，按同景高差估绘。吕厝 12、嘉禾路南段 6、莲花路口 7、莲坂 8、仙岳路附近 7、枋钟路 10 |
| `retrace` | 6 | 筼筜湖南岸独立塔顶按可见墙身和岸线回推落地位置。第一栋经校核向南再移 2.4 米，最近邻净距约 2.32 米 |
| `retire` | 8 | 枋钟路 7 个偏移体量，湖岸院内 1 个误占体量。仅表示撤回旧模型 |
| `deck` | 118 | 沿用原高度和轮廓，在原高度内建露台、内圈矮墙与电梯机房，并重做立面 |
| `bays` | 12 | 洪文等已有屋面，细化立面。含同组 4 栋 51 至 55 米楼 |
| `rails` | 25 | 湖滨四里等原有专用住宅模型，栏板加玻璃面，顶层止于檐口，细化机房收边 |
| `preserve` | 84 | 保留已有坡顶、定制塔冠、分段上层和其他既有体量 |

近景共更新 211 个体量，含 203 个达到 60 米的体量以及 8 个同组较矮体量。主楼按墙段排开间，短边或凹角不足以容纳阳台时保留平窗。阳台向内凹 0.76 或 0.94 米。中景保留竖向分格、机房和女儿墙，省去逐层栏板。远景沿用简化轮廓与总高。机房顶部、女儿墙、屋面分别有碰撞面，栏杆和凹窗不额外增加飞行碰撞体。绘制使用既有住宅着色和夜景灯光。

## 实景时相和精度

- 2026 年 12 月 31 日核对 [Esri World Imagery 的源影像覆盖记录](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.052%2C24.416%2C118.22%2C24.58&geometryType=esriGeometryEnvelope&inSR=4326&outFields=OBJECTID%2CSRC_DATE%2CSRC_DESC%2CSRC_ACC&returnGeometry=false&f=json)，结合项目的 17 级底图和局部 19 级影像。Vantor LG02 摄于 2025-01-19，覆盖岛北及部分东北部，达到筛选阈值的有 37 个。LG04 摄于 2025-03-20，覆盖湖岸和岛西 46 个。LG03 摄于 2025-08-06，覆盖岛中和东部 204 个。七个修订组的 `src/ordinary-surveys/xm-043-*.json` 保存逐组查询入口和边界。
- 核对 [OpenStreetMap](https://www.openstreetmap.org/copyright) 项目缓存的楼脚、层数及用途。岛北两排对应 [581443084](https://www.openstreetmap.org/way/581443084) 至 [581443093](https://www.openstreetmap.org/way/581443093)。尊重已标定的高度和独立地标。例如国贸中心原图点落在裙房，保留已有的北翼塔楼。
- [Sentinel-2 L2A 50RPN，2026-12-03](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_50RPN_20261203_0_L2A) 的 10 米真彩色影像用于核对上述七处及高林、五通、蔡塘、洪文共十一处街区。查过 12 月 8、13、18、20、23、28 日的场景分类，并对照 8 日、23 日局部真彩色。后续各期均有云遮，无法在全部样区看清街区。
- 56 栋调整项的高度来源均为 `heightSource=1`。按屋面、可见墙身、相邻楼相对高差和同组重复关系估绘，保留未确认的架空通道。斜视投影、遮挡和影像配准均有误差，不能据此确认真实层数、门牌、精确楼距、竣工状态或后续逐栋变化。阳台、栏板、腰线和机房细部为表现性建模。

## 复核

城市版本 `a38f90ff13e1` 共 315 格，更新 25 格的楼体记录。全场普通楼体 39,068 个，碰撞面 42,263 个。岛内 31,536 个落地体量分别与行车面、路肩、辅路和近中景巷道三角网检查。与第 42 版对比，独立地标导出保持一致，地形和道路网没有改动。

```sh
node tools/check-island-highrises.mjs
node tools/check-city-blocks.mjs
node tools/check-residential-blocks.mjs
node tools/check-residential-roofs.mjs
node tools/check-city-night-lighting.mjs
node tools/check-air-traffic-clearance.mjs
work=$(mktemp -d)
node tools/check-island-footprints.mjs --before-ordinary-surveys --city-block-source="$work/pre.json"
node tools/check-island-footprints.mjs --city-block-source="$work/city.json" --authored-bodies="$work/authored.json" --service-bodies="$work/profiles.json"
python3 tools/check-ordinary-building-surveys.py "$work/pre.json" "$work/city.json" --baked
node tools/check-island-footprints.mjs --before-home-profiles --service-bodies="$work/old-profiles.json"
python3 tools/check-island-residential-profiles.py "$work/old-profiles.json" "$work/profiles.json" --authored "$work/authored.json"
for part in drive shoulder service
do
  python3 tools/audit-island-clearance.py "$work/city.json" --surface "$part" --ledger "$work/$part.csv"
done
python3 tools/audit-island-alleys.py "$work/city.json" "$work/alleys.csv"
```
