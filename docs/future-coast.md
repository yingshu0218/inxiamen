# 未来海岸排屋与海沧湖九处工地

厦门时间 2026-12-28 核查。基准为第 25 版 [547fc597](https://github.com/yingshu0218/inxiamen/commit/547fc5971ec7d1bfddc434c628f0b67242fcd43d)。沿用场景米制 X、Z，东为正 X，南为正 Z。

## 海沧-06　未来海岸

先看[沿大道向西](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-8973,140,2048,-1.8314,-0.45005,0,54)，再看[北段转角](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-9260,68,2014,-0.89994,-0.62476,0,56)、[内院](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-9224,40,2112,-1.15257,-0.43457,0,54)和[南端](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-9209,89,2312,-0.42225,-0.81958,0,60)。

- 范围为 X −9422 至 −9020、Z 1862 至 2350 米。按连续屋脊、排间开口与转角重做 72 组、141 个排屋单元。上版 104 个单元重新取形，补回 15 个候选编号，并补绘相邻 22 个单元。建筑统计对应三维体量，不等同于产权户数。普通楼总数为 38,305。
- XM-024 的编号前缀是 hc-bay-。北段补 55、60、64，中段补 74、79、80，东侧补 117、120、123，回车弯和南端补 143、145、146、148、151、152。各编号对应重排后的屋脊分段，位置以[最新落地轮廓](../src/ordinary-surveys/xm-024-haicang-avenue.json)为准。
- 保留外围主路，重接弯道三处出入口。按[64 条步行参考线](../tools/data/bay-approach/future-coast.json)重铺约 17,715 平方米，含转弯处小广场和东侧 5 处接入。此面积含旧路替换。旧海沧连接表第 185 项北移到 167、177 号屋脊外侧。院内减少硬铺地，重排树位。红瓦坡屋顶沿各自轴线生成，近景加内凹阳台、挑檐和横向小坡顶。
- 楼脚以 [Esri Wayback 12718 的 Vantor LG05 原片](https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_2026_r12/MapServer/4)为主，图幅 5270090，拍于 2025-09-16。[Wayback 49849 的 Maxar WV02 原片](https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_2024_r12/MapServer/5)拍于 2023-01-30，用于分辨侧视投影、道路和转角。沿用[既有路网](haicang-links.md)的 © OpenStreetMap contributors 数据。影像只作判读，未嵌入场景。
- 未实测户界、门牌、檐高、层数、阳台和树位。树下被遮住的巷段、门前连接和净宽依照两端可见线形推估。单元高度沿用约 10.6 米，不能据此判定实际小区通行权限。

## 海沧-07　九处工地

[海沧湖商务区 1 至 5](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-9052,164,-139,-1.03476,-0.52789,0,54)与[滨水前场 6 至 9](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-9197,160,24,-2.37134,-0.63306,0,55)。按第 25 版两组中 frame 轮廓的存储顺序编号。相邻框可能同属一宗工程。**九处都无法由现有影像确认单栋封顶、竣工或启用。** 本次保留原九处临时施工体量和估算高度，不擅自改为交付楼盘，也不推断仍在施工。

| 序号及位置 | 2025 → 2026 冬季亮度 | 可见变化 | 判断边界 |
| --- | --- | --- | --- |
| 1 商务区西南端 | 141 → 113 | 西侧亮带缩窄，九月均值同比降低，冬季仍能辨出局部亮面。 | 相邻高楼投影可解释一部分变暗，无法单独判断西端楼顶。 |
| 2 商务区西列中段 | 89 → 50 | 2026 年三月和九月较上年同期明显偏暗，入冬仍在连片阴影内。 | 和北侧楼群共用阴影，无法从暗区判定本栋已封顶。 |
| 3 商务区西列北端 | 76 → 69 | 九月亮面收窄，入冬暗区与中段相连，雷达交叉极化回波较上年降低。 | 阴影、施工设施和屋面方向均可能改变回波，不能换算层数。 |
| 4 商务区东侧 | 66 → 65 | 三月亮面转暗，两个冬季都可见暗带，雷达同轨 VV 中位数降低。 | 受相邻建筑遮挡，无法区分外装与主体施工。 |
| 5 商务区南侧 | 199 → 190 | 2025 年三月的蓝灰区在 2026 年春、秋形成连续亮面，入冬仍明显。 | 支持表面发生变化，无法区分顶板、浅色覆盖或场坪。 |
| 6 滨水前场南角 | 65 → 161 | 2025 年冬季的暗区到 2026 年秋冬出现稳定亮带，同轨 VH 回波增强。 | 九处中冬季变化最清楚，可能有新增暴露结构，不能据此确认交付。 |
| 7 滨水前场东侧 | 46 → 36 | 2025 年九月亮区在次年同期显著缩小，十二月与场内阴影相连。 | 周边遮挡明显，不能把亮度下降解释为停工或拆除。 |
| 8 滨水前场西侧 | 134 → 133 | 九月仍可见局部浅色面，冬季两期的平均亮度接近。 | 仅九个光学采样中心，难以把楼顶与场地边缘分开。 |
| 9 滨水前场北角 | 102 → 88 | 九月亮斑减少，冬季北边缘深浅交错，雷达强点位置接近邻楼。 | 仅九个光学采样中心，无法区分本栋、邻楼和临时设施。 |

### 时相与复算

1. 上述 Vantor 图幅按轮廓相交核定。1 至 5 均落在 LG04 图幅 5270018，拍于 2025-03-20，可辨临路结构、塔吊和施工面。6 至 9 均落在 LG05 图幅 5270090，拍于 2025-09-16，可辨施工平台、起重设备与覆盖区。高层屋顶存在视差，框选的是模型楼脚附近的地面投影。未取得更新的可核实亚米级原片。
2. [Copernicus Sentinel-2 L2A，50RPN](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_50RPN_20261203_0_L2A)共 22 景。2026-12-03 为所查资料中九处均可用的最近一景。其后 12 月 8、13、18、20、23 日与每个框相交的 20 米分类像元都为 9（高概率云）。[Landsat 9](https://planetarycomputer.microsoft.com/api/stac/v1/collections/landsat-c2-l2/items/LC09_L2SP_119043_20261222_02_T1)另查 12 月 6 日和 22 日，30 米 QA_PIXEL 含云影、云或邻云标记，未据此判定进度。
3. 表中亮度按框内 10 米真彩色像元中心取三通道平均，单框仅 9 至 18 个中心。取 2025 年 12 月 8、18、28 日及 2026 年 11 月 28、30 日与 12 月 3 日两组中位数。三月、九月各做同季对读。亮度用于复核画面深浅，会受太阳高度、邻楼投影和大气影响，不能解释为施工比例。
4. [Sentinel-1 RTC 雷达](https://planetarycomputer.microsoft.com/api/stac/v1/collections/sentinel-1-rtc/items/S1D_IW_GRDH_1SDV_20261223T101648_20261223T101717_006031_00BAAA_rtc)最近一景拍于 2026-12-23。比较相对轨道 40 升轨，2025-11-03 至 12-21 和 2026-11-05 至 12-23 各 5 景。取框内 VV、VH 线性强度中位数，换算到 dB，再取年内五景中位数。天线视向、叠掩、含水量和跨星差异会改变亮点，不用强度推定施工楼层。
5. [34 景逐框记录](../tools/data/bay-approach/construction.json)含原始场景标识、目录链接、裁片摘要、云分类与各框取样。配套影像包只含公开的 Sentinel 和 Landsat 分区栅格。Contains modified Copernicus Sentinel data (2025, 2026). Landsat 9 courtesy of USGS.

### 重建与检查

沿用[上一版地面导出流程](haicang-avenue.md)。城市索引 76bb38fe83f7，变动格为 −9_1、−9_2。街道包 bay-b7f7eba16257.json.gz。街区内部仅替换海沧道路分块 2,2 内的指定裁切区，外圈衔接处沿原地形剖分，后续重建会先剥离庭院后缀。修改裁切边界时，先重建基础道路。调整楼脚后，同时更新普通楼、屋顶、近中远景、碰撞与植被。

```sh
python tools/prepare-haicang-avenue.py "$WORK"
python tools/check-bay-approach.py
node tools/check-haicang-avenue.mjs
python tools/check-haicang-works.py
# 配套 observations.zip 解压后，可复算全部 306 组样本
python tools/check-haicang-works.py /path/to/dates
npm run test:surveys
npm run test:regression
npm run build
```
