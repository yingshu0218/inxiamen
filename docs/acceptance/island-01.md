# 全岛 01 · 厦门岛道路、住宅与独立地标

以 `48c3096` 为对照，复查范围为项目中厦门本岛的道路、住宅地面轮廓及其邻接处。灰模、组合屋顶和独立地标分别计数。检查日期为 2026-12-26，影像拍摄日见末节。下列链接打开同一个私有站点，需站点所有者权限。

## 道路-03　复验通过

[梧村站前](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-1707,164.248,772,0.76754,-1.07082,0,54) · [高崎 T3](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=237,155.756,-5960,-0.30288,-1.02498,0,54) · [蔡岭路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=2551,177.44,-624,0.11787,-1.04865,0,54) · [湖滨北路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-1825,198.404,-800,0.26811,-1.09689,0,54) · [枋钟路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=2814,234.18,-7172,0.61321,-1.02614,0,54) · [演武大桥](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-3027,132.8,5012,0.71992,-0.90469,0,54) · [海沧大桥](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-4481,209.888,-1601,0.42903,-1.03975,0,54)

- 对照项目两套输入线和原始 OSM 图线，共 1,189 条、约 469.02 公里，分幅分别计算。沿项目输入线每 2 米以内取样，1,173 条距对应原图线的最大横距低于 1 米。其余 16 条在最大偏差处看图，涉及枋湖北二路与金尚路、湖滨中路与湖滨南路等转弯、接入和对齐节点。保留现有路口衔接。输入线差值仅用于定位疑点，不能作为实地定位误差。
- 127 条旧分幅记录按整行坐标、方向和层级匹配。121 条沿线至少 73% 的样点能匹配邻近单向道路，另 6 条按局部图形核对。按单幅宽度铺设。蔡岭路西段原双向六车道与另一幅西行道重复，校准为东西向各两车道。分流段之外继续保留主路。
- 调整梧村和高崎机场前区误裁的铺装边界。专门建模的站前路、引桥与桥板按实际渲染三角形分别参与取高。翔安大桥处理匝道搭接、支承和护栏开口，海沧桥头区分上下层，演武合流处消除细缝。桥墩位置、坡度及路肩为通行净空拟合值。
- 主路网从 2,255 条有向边、4,176 条车道变为 2,254 条有向边、4,172 条车道。原 61 个道路编号的 120 组疑点包含遗漏专模取高、断面及高度突变，不能直接当作 120 条断路。每米扫描未命中或高差超限的中心点从 3,853 变为 0，侧点从 7,754 变为 0，超限跳高从 34 变为 0。侧向距中心 0.81 米，高差容差 0.65 米，单步高度跳变阈值 0.45 米。
- 独立复验按不超过 0.25 米步长检查主路网 3,897,264 个中心和 7,794,528 个侧点，三项均为 0。原窗口前后各加 5 米，57,363 处按 5 毫米高度容差对照近景实面，另对投影连续线求差，均通过。桥区抽查 148,260 点，未发现桥墩、低梁和护栏干涉。湖滨北路东西两向各三车道含连接段另外复验通过。
- 同层铺装投影按长边不短于 27 米、交集至少 60 平方米聚合，约 332,952 降至 196,109 平方米，减少 41.1%。其中包括正常平交与汇入，成功大道北段、会展南二路北端等仍有待区分的投影。没有逐一实测全岛通行限制、转弯组合、道路标线和施工改道。

## 住宅-13 与 13b　复验通过

[东渡道路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-5260,140.72,-1482,0.39479,-1.17657,0,54) · [弧形楼入口](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-3072,111.956,-5805,0.59666,-0.98229,0,54) · [东渡院落](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-4356,135.712,-2255,0.15177,-0.937,0,54) · [思明街坊](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-4377,141.144,4003,0.35299,-0.98472,0,54) · [云顶北路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=2373,121.808,-5331,0.59335,-1.02811,0,54) · [吕岭路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=1232,123.88,-1631,0.83188,-0.97608,0,54)

- 从 21,675 个原住宅地面轮廓和 579 个项目片区出发。片区含已测边界、路网辅助推断边界及试点子区，部分重叠。117 个片区触及本次调整。完工后岛内中心落在陆域内的住宅地面面数 21,746，落在上述边界内的去重计数 11,088。面数不可换算为真实楼栋或户数。
- 修改 678 个源体量，含 674 个用途码 1 及 4 个关联体量。其中 52 个撤销，74 个拆成多面。总计产生 748 个校准面。普通城市包从 34,593 个体量减去 7 个地标占位、替换 678 个旧体量后共 34,656 个。305 格近景与碰撞数据逐项核对，无新增楼体相交。
- 以卫星图辨认 6 组屋顶，拆成 51 个独立面。近、中、远三档组内最小净距依次为 1.163、0.738、1.064 米。远景简化轮廓叠投近景专用街巷时还有 3 处边缘差异，最大 2.286 平方米。留空表示可辨认的间隔，未确认全部小巷可步行或通车。

| 旧包编号及复查入口 | 拆分面数 | 影像拍摄日 |
| --- | ---: | --- |
| [30384](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-3201,167.216,2283,0.40891,-1.10164,0,54)、[31691](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-4377,141.144,4003,0.35299,-0.98472,0,54) | 5、11 | 2025-03-20 LG04 |
| [10494](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-1366,196.564,-3966,0.89606,-1.15495,0,54)、[1970](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-1148,159.668,-6527,0.77335,-1.15795,0,54) | 12、5 | 2025-03-20 LG04 |
| [7932](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=2373,121.808,-5331,0.59335,-1.02811,0,54) | 11 | 2025-01-19 LG02 |
| [18749](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=1232,123.88,-1631,0.83188,-0.97608,0,54) | 7 | 2025-08-06 LG03 |

- 恢复 OSM 1580173178、1580173210 至 1580173213、1580173221、1580173224（西部，2025-03-20）及 1553933873（北部，2025-02-11）。8 栋与参考轮廓的最低交并比 0.986。1,611 个有参考图形的住宅中，单体交并比达到 0.90 的由 1,521 个增至 1,529 个。
- 原 526 个门面中有 511 个对应的整栋轮廓未变，13 个仅修改楼脚。1063 保持中心及原接驳位置，门前平台变窄。移除东渡双幅道路上的 16597 和旧推断门面 8846，清除 34.07 平方米孤立铺面。525 个保留门面与墙面偏差最大约 6.1 毫米。复查 41 条接驳和 702 处院落入口无新增遮挡。
- 126 个院落包中 6 格修改。修正推断车道 2238 穿楼 55.70 平方米的问题，两侧保留 16.439 米和 38.337 米，距墙最近 0.309 米。清理 21 个树点。修订面与院落沥青、树点零相交。
- 投影复查的车行面相交从 380 处约 34,593 平方米降至 10 处约 39.3 平方米。剩余最大 18.6 平方米涉及既有专模。一个阳角的投影增加 0.685 平方米，所查车轮距墙至少 0.93 米。另有 1,192 处视觉街巷及 138 对普通体量投影待核，可能涉及穿廊、步道、裙房或分层。未按投影统一切楼。

## 地标-01　复验通过

选取在会展天际线、湖岸和大体量街区有辨识度的塔楼及酒店。[11 栋候选的坐标、核对状态及来源](island-landmarks.csv)已逐项记录。先检查原版独立模型、平面位置和碰撞范围，再决定是否替换。A、B 塔分别计数，裙房单列配套体量。

| 机位与候选 | 对照结果 | 建模依据 |
| --- | --- | --- |
| 财富中心、厦门国际贸易大厦、港务大厦、观音山商务营运中心 11 号楼、建发国际大厦 | 5 栋已有独立模型，均保留 | `public/geo/tower-heights.json` 及原有专模 |
| [厦门国际金融中心](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=xiamen-finance&time=1427) | 首版，圆形设备顶和塔身分格 | [212.65 米](https://www.skyscrapercenter.com/building/xiamen-financial-centre/11130)，2025-08-06 LG03 |
| [特房波特曼财富中心 A、B 塔](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=portman-towers&time=1427) | 两栋首版，共用 29 米裙房 | [A 塔](https://www.skyscrapercenter.com/building/portman-fortune-center-tower-a/11128) 与 [B 塔](https://www.skyscrapercenter.com/building/portman-fortune-center-tower-b/11129) 各 213.8 米，2025-08-06 LG03 |
| [厦门翔鹭国际大酒店](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=xianglu-hotel&time=1427) | 首版，内院与采光顶 | [OSM 569177614](https://www.openstreetmap.org/way/569177614)，11 层估高 41 米，2025-03-20 LG04 |
| [磐基酒店](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=panji-hotel&time=1427) | 首版，折角立面和屋顶内圈 | [OSM 1490426491](https://www.openstreetmap.org/way/1490426491)，16 层估高 59 米，2025-08-06 LG03 |
| [厦门源昌凯宾斯基大酒店](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=lakeside-kempinski&time=1427) | 首版，弧形塔身和三瓣屋面 | [OSM 386932613](https://www.openstreetmap.org/way/386932613)，塔高暂估 94 米，保留 20.5 米裙房，2025-03-20 LG04 |

独立核对三档几何、原占位清除及 5 个新机位在 151 种画幅下的 755 次投影。主体没有新增平面相交。磐基的装饰肋与邻楼有约 0.34 平方米俯视投影交叠。酒店高度、材料、窗格和屋顶设备为初版近似，夜景和实机表现尚未逐项确认。

## 来源、时相和边界

- [© OpenStreetMap contributors，ODbL](https://www.openstreetmap.org/copyright)。按 `tools/data/island-footprints/source-inputs.json` 所列范围于 2026-12-26 取 36 幅参考图，使用 WGS84 与项目本地东、南向米坐标系。编辑时间只表示图线更新。塔高参考项目已收录的 [The Skyscraper Center](https://www.skyscrapercenter.com/) 建筑档案。道路匹配使用 `src/island-road-survey.json`、`src/neighborhood-road-survey.json` 及历史街道数据，片区边界来自 `public/geo/residential-blocks.json`。
- [Esri World Imagery / Vantor 原始图幅元数据](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.052%2C24.416%2C118.22%2C24.58&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&outFields=%2A&returnGeometry=true&geometryPrecision=7&f=json)，按覆盖多边形的 `SRC_DATE`、`SRC_DATE2` 判定拍摄日。东北主要为 2025-01-19 LG02，北部中段为 2025-02-11 LG01，西部为 2025-03-20 LG04，东部为 2025-08-06 LG03。边缘少量区域为 2023-12-31 和 2024-10-14 WV03。45 个原住宅轮廓涉及 2023 年图幅。影像元数据标注约 0.34 米分辨率、8.47 米定位精度。
- 17 级影像用于检查全岛覆盖及初筛，19 级影像用于重点复核。235,100 个道路采样均有影像。住宅周界 967,533 个采样中有 967,500 个有像素，33 个缺像素。影像边缘强度只用于查找可疑点。屋顶与墙脚会因视角错开，阴影也可能遮住路口。未逐户实测，无法确认各图幅拍摄后所有施工、拆除和分期启用情况。复查图只使用项目模型渲染结果。

## 复查命令

在仓库根目录安装项目依赖并准备 Python 测绘环境。道路包为 `roads-331b0ccc8262.gz`，城市版本 `0da77c925b3b`，源摘要 `32ccfbfaa97445e56d97d4c8e1e82d7fa0c12e0120618dc2ca9976182e8c1406`。

```sh
node tools/audit-island-road-contact.mjs
node tools/audit-island-road-contact.mjs --neighborhoods --dense
CHECK_WORKERS=2 npm run test:regression
npm run test:surveys
npm run build
```

含片区支路的加密模式检查 2,453 条有向边、4,470 条车道。4,122,407 个中心、8,244,814 个侧点，未命中和超限跳高均为零。这是主路网加片区支路的一次独立运行，不能与主路网数字相加。常规回归 33 项、测绘 4 项及生产构建均通过。

保留原始门面与车道输入。`tools/check-residential-revision.py` 可在具有原测绘导出和当前导出时重算映射。本次通过 `48c3096` 已核对摘要的原 526 个门面复算，未取得最早一代完整导出。`python tools/align-island-courts.py <输出目录> <48c3096 工作树>` 将受影响的 6 个地面源包输出到独立目录。替换地面索引后用 `node tools/pack-courts.mjs` 重新出包。不要把旧生成物与新的地面索引混用。
