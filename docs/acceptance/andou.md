# 住宅-06　安兜社至林后社的楼栋和巷道

在站点根路径后加上 `/?tour=island-home-andou&time=1427`，等近景载入。沿右侧原来连成一片的灰顶区域看楼间巷和转角。换到 `/?tour=island-home-linhou&time=1427`，从北侧看巷口怎样接到街上。拉高、降低视角，观察楼群分界是否保留。

## 影像和范围

湖里区安兜社至林后社局部。以项目原点东经 118.125°、北纬 24.48° 计算，复核框向东 275 至 835 米，向北 4760 至 5380 米。只修订其中的 26 块旧轮廓和相邻的巷道。已有独立测绘记录的楼栋保持原样。

[Esri World Imagery 元数据示例](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.131194428%2C24.525724572&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=pjson) 指向 Vantor Vivid Advanced LG01。本轮可核实的最新原始影像拍摄日为 **2025 年 2 月 11 日**。在向东 275、455、627、835 米与向北 4760、4950、5080、5230、5380 米相交的 20 处取样，均得到相同的拍摄日。标称像元 0.34 米，定位精度 8.47 米。

对照可见屋顶边缘、朝向与巷隙，剔除重复标记并为墙脚及街巷留出间距。[楼栋和巷道数据](../../src/residential/andou.json)保留原轮廓，以便精确匹配。高度、基底和用途沿用原始体块的记录，两处沿街商业地块继续使用商业分类。屋顶颜色用于区分相邻模型。仓库和站点不分发原始影像。

受楼体投影、挑檐、树冠和阴影影响，轮廓、栋数、巷宽和遮挡处的连接为估绘。未实测逐栋高度，未核实此后改建、拆除、门牌或实际通行权。巷道用于飞行场景的地面显示，未接入车流或导航。

## 与住宅-05 对照

| 检查项 | 调整前 | 调整后 |
| --- | ---: | ---: |
| 所选楼体数量 | 26 | 501 |
| 最大单块占地 | 41,336 ㎡ | 802 ㎡ |
| 所选楼体总占地 | 106,231 ㎡ | 79,751 ㎡ |
| 所选楼体压入既有街道和人行道的面积 | 1,488 ㎡ | 0 ㎡ |
| 被楼体挡住的巷道中心线长度 | 3,259.6 米 | 0 米 |

25 个旧轮廓拆分为多栋，另一个重描边界。最大一块拆成 190 个模型。501 个模型中 391 个沿用住宅分类，110 个沿用商业分类。模型之间的最小净距约 0.79 米。

78 段巷道中心线去重后合计约 6,839.3 米。按估绘宽度 1.18 至 1.96 米展开后形成 17 组相连的巷道，每一组都与既有街道或人行道相接。巷道铺装和既有道路合计覆盖约 99.77% 的通道面积。中心线检查允许 3 厘米的网格取整误差。

## 独立验收

- 楼体与碰撞通过。复核原始分块与预制近景、中景、远景的实际几何，501 个模型在各档均可定位。原格其余 386 个楼体记录保持不变。移除的 30 个碰撞形状均位于旧轮廓内，含 4 个附属形状。全城 35,838 个碰撞形状均未侵入这批巷道。
- 铺地与绿化通过。地面预制包的 61,495 个铺地顶点和 61,135 个铺地三角面与源数据一致。复算局部地面得到相同文件。巷道内未发现树木或花坛边缘。按未作容差处理的网格计算，中心线在铺地接缝处共约 8 厘米未被覆盖。
- 周边回归通过。对比其余 304 格的预制远景，位置、颜色、索引和高程均一致。屋面图集重新排布，纹理采样位置可能有细微变化。小东山社专项复验通过。
- 核实范围限于影像、场景数据及浏览器渲染，未实地测绘或在实体手机上测试性能。

## 复查

在仓库根目录使用[验收环境](README.md)。`python3 tools/check-residential-alleys.py` 同时核对小东山社和安兜社至林后社。检查近、中、远景及碰撞包中的每个轮廓，确保原体块已移除、相邻楼无重叠、巷内无楼体、绿化不挡路。`npm run test:regression` 还检查关闭住宅修订时的对照导出、楼高和用途继承、屋面及分块切换。

局部地面复算使用上一版 `0_-5` 格的地面包。以下命令将候选文件写入临时目录，再与本轮发布文件逐字节比较。

```bash
work=$(mktemp -d)
git show 2bc922b:public/geo/residential-grounds/0_-5-5d291d5701be.json.gz > "$work/previous.json.gz"
node tools/check-island-footprints.mjs --city-block-source="$work/city.json" --authored-bodies="$work/authored.json"
node tools/export-residential-frontage-masks.mjs . "$work/masks.json"
node tools/export-residential-surfaces.mjs "$work/surfaces.json"
python3 tools/prepare-residential-grounds.py "$work/city.json" "$work/authored.json" "$work/masks.json" "$work/surfaces.json" \
  --village-base "$work/previous.json.gz" --dest "$work/patch"
cmp "$work"/patch/0_-5-*.json.gz public/geo/residential-grounds/0_-5-b2e2b5c9c17b.json.gz
```

`--village-base` 从旧包读取格号，按该格复核框裁切三角面、树木和花坛边缘，保留框外原地面。`tools/data/residential-revision.json` 仍对应 526 个既有入户轮廓，逐个按几何内容匹配并验证摘要，其中 407 个索引相对原始入户数据发生了变化。
