# 住宅-05　小东山社楼栋和巷道

从站点根路径打开 小东山社机位 `/?tour=island-home-xiaodongshan&time=1427`，等近景载入。沿西南至东北的主巷看两侧屋檐和外墙，再往西侧大路下方看第二排房屋。拉高看楼群，在中景转回近景时观察巷口是否合拢。

## 复核范围

- 湖里区小东山社，[OSM 地块 911522099](https://www.openstreetmap.org/way/911522099) 附近。局部坐标以项目原点东经 118.125°、北纬 24.48° 为准，向东为 x 正方向，向南为 z 正方向。复核框 x −280 至 12 米，z −4155 至 −3908 米。
- [Esri World Imagery 影像元数据](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.123824343%2C24.516183618&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) 在中心与四角均指向 Vantor Vivid Advanced LG04。此次能核实的最新原始拍摄日为 **2025 年 3 月 20 日**，像元约 0.34 米，元数据标称定位精度 8.47 米。交付只含场景几何与材质。
- 人工对照屋顶转角和楼间空隙，按屋檐退距及巷道宽度估绘。高楼投影、树冠和阴影会遮挡底层。屋顶、栋数、巷宽和连通关系均有不确定性。高度与来源继承旧体块，未逐栋重测。没有核实此后改建、拆除、门牌及实际通行权。巷道用于飞行场景显示，未接入车辆路网。
- 相邻楼仅在轮廓可辨处调整。其余街坊、金尚小区和奔马新村不在本次修订范围内。

## 对照结果

以 `c6b0c07` 的楼库 `b8f8d5f2714e` 为基准，当前楼库为 `93c0b4425b45`。[原始匹配及独立轮廓](../../src/residential/xiaodongshan.json) 用完整几何匹配 22 条输入。其中一条此前已分为 3 片，故画面中对应 24 个体块。当前共 99 个独立楼体，包含拆分及单栋形状校正。

| 复核项 | 调整前 | 调整后 |
| --- | ---: | ---: |
| 选区内本次处理的楼体 | 24 | 99 |
| 同一批巷道中心线与楼体相交长度 | 420.24 米 | 0 米 |
| 模型与巷道理论铺装范围相交面积 | 749.32 平方米 | 0.0084 平方米 |

原有 3 条中心线和新增 25 段合计约 1,583 米。两处转角的理论缓冲边缘触及原有邻楼，实际铺装按楼脚裁切。巷道中心线全程有路面，步行铺地和临街入口合计覆盖估绘巷面约 99.69%。移除街坊 `block-174` 中与新楼相交的 3 段自动生成车道，保留入口。碰撞、屋面阴影、远景初始包、近中景模型和院落铺地均随楼体更新。

运行 `python3 tools/check-residential-alleys.py` 可同时复查此处与[安兜社至林后社](andou.md)。在小东山社，99 个轮廓在近、中、远景及碰撞数据中各出现一次，原轮廓消失，中心线和扣除 10 厘米边缘的通道无楼体遮挡，树木和花坛边缘不压楼或巷道。`npm run test:regression` 包含这项检查和住宅原始输入差分。`npm run test:surveys` 另查当前导出与分块清单。

## 独立验收

- 通过。逐层对比新旧分块的图形集合，近、中、远景及碰撞均移除 24 个体块、加入 99 个模型，其余楼体未变。复核 99 个模型沿用的高度、基底、用途和来源字段。
- 通过。另行解码站点使用的近、中景模型和初始远景包，核对墙线和全城 35,367 个碰撞形状，巷道中心线与入口无阻挡。
- 通过。复核后将地面局部合成步骤加入下方命令。用上一版地面复算后与发布包逐字节相同，预制院落的 56,512 个地面顶点和 54,940 个地面三角面与源数据一致。
- 证据限于场景数据、浏览器渲染和可查影像，未开展实地测量或真机性能测试。

## 复算本次局部地面

在仓库根目录使用[验收环境](README.md)。保留旧地面包可避免整格重排范围外的绿化。以下命令使用住宅-04 的地面作为底板，只生成一个候选文件，不改索引。

```bash
work=$(mktemp -d)
git show c6b0c07:public/geo/residential-grounds/-1_-4-51ca9a8ba7a7.json.gz > "$work/previous.json.gz"
node tools/check-island-footprints.mjs --city-block-source="$work/city.json" --authored-bodies="$work/authored.json"
node tools/export-residential-frontage-masks.mjs . "$work/masks.json"
node tools/export-residential-surfaces.mjs "$work/surfaces.json"
python3 tools/prepare-residential-grounds.py "$work/city.json" "$work/authored.json" "$work/masks.json" "$work/surfaces.json" \
  --village-base "$work/previous.json.gz" --dest "$work/patch"
cmp "$work"/patch/-1_-4-*.json.gz public/geo/residential-grounds/-1_-4-701c8558be34.json.gz
```

`--village-base` 只替换 `-1_-4` 格内的复核区域，在框边裁切三角面和花坛边缘。东邻 `0_-4` 原有铺地、树木均未侵入新楼，保持旧包。`tools/data/residential-revision.json` 按原有轮廓复核 526 处入户记录，355 处索引发生变化，原始轮廓摘要不变。后续修改楼脚时先校验原始匹配与入户映射，再更新地面索引、`tools/pack-courts.mjs` 和建筑分块。
