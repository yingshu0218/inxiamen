# 海沧大道滨海楼群

后续更新见[未来海岸排屋与海沧湖九处工地](future-coast.md)。下文保留第 25 版的统计与复核记录。

2026-12-28（厦门时间）复核。对照版本为第 24 版，Git 提交 `309f8dce1345e8028d1a29443f8fb9580aac2870`。范围从大屏山南坡、桥南沿海沧大道至嵩屿，向内延伸至海沧湖南岸及未来海岸。坐标沿用场景米制 X、Z，东为正 X，南为正 Z。涉及的落地轮廓在 X −9973 至 −7005、Z −2185 至 2651 米。

| 编号 | 本轮交付 | 原站点复查入口 |
| --- | --- | --- |
| 海沧-04 | 海沧湖商务区、长屿路及东南国际航运中心，分层塔楼、退台、灯带 | [航运中心](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=haicang-shipping&time=1427) · [从南面看](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-9155,26,1183,-0.17234,0.05553,0,21) · [商务区](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=haicang-cbd&time=1427) · [夜景](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=2000&cam=-7978,380,270,-1.23387,-0.28127,0,54) |
| 海沧-05 | 桥南、沧林东路、海沧湾公园、湖岸南路、角蒿路和未来海岸的住宅、酒店、庭院与步道 | [桥南](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=haicang-qiaonan&time=1427) · [海沧湾公园](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=haicang-park&time=1427) · [未来海岸](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=haicang-future&time=1427) |

## 海沧-04　航运中心与商务区

从嵩屿方向向北看，航运中心保留四座主塔。北座两翼在同一裙房上向内退台，顶层为空廊和薄盖板。湖畔塔身收成圆角，南座的弧形楼翼沿海岸向南降到裙房。五组上部轮廓按高度保留 94 个截面，重复的连续楼层共用一面外墙。每个截面独立参与净空查询。四座塔楼的主体建模高度约 129、146、140、152 米，另有屋顶构件。白色楼层横带、蓝玻璃、夜间冷色灯带以实景照片为参考。

长屿路按道路弧度布置分段楼翼。商务区内区分沿湖塔楼、低层配楼与工地。九个尚未核实完工的体量只表现可辨的结构，未套用规划效果图或宣称交付。商办窗灯和航运中心轮廓灯跟随现有昼夜系统。

## 海沧-05　住宅与地面

- 两项共 22 个组团、228 个专用落地轮廓、7 个上层组件。其中 171 个落地轮廓为住宅。另有 153 栋独立普通建筑，包括 120 个坡屋顶。保留并校正 6 栋原有住宅的高度和楼层。新轮廓含旧楼替换，不能按净新增楼栋计数。
- 从第 24 版的普通建筑图层撤换 377 个轮廓，其中 XM-022 为 217 个，XM-023 为 14 个，另按原轮廓退出 146 个。同步近、中、远景和碰撞数据，普通楼剩 38,268 个体量。合并的航运中心旧楼只保留新模型。全城 315 块中 8 块变动。
- 海沧大道沿线住宅按可辨认的屋脊与空隙逐个取形。沿海排屋有 15 个候选轮廓与既有通道或邻房无法可靠分开，暂不落模。桥南、沧林东路及角蒿路分别使用折角、错排和退进外墙，按组团区分屋顶和楼色。
- 28 处场地控制区和 77 条步道参考线，经楼脚、现有道路与水面裁切，只保留接入现有路网的部分。新增步道约 41,440 平方米，桥南酒店前场另铺约 14,734 平方米，保留 6 个树池。酒店东侧越过旧地面图边界，前场按实际地形三角面切分，避开树池和回车道。海沧植被数据保留 47,624 个旧采样，重新布置 2,351 个采样。另用步道边缘 2.8 米净距过滤另一套光学植被点。

## 影像与时相

| 原始来源 | 拍摄日期与核查范围 |
| --- | --- |
| [Esri World Imagery / Wayback 12718，Vantor 元数据](https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_2026_r12/MapServer/4) | LG04，5270018，2025-03-20。桥南、沧林东路、海沧湾公园、长屿路、海沧湖商务区、嵩屿码头周边。LG05，5270090，2025-09-16。航运中心、湖岸南路、角蒿路和未来海岸。滨水前场跨两期。按落地轮廓归属，两期分别覆盖 142 和 239 个轮廓。 |
| [Esri Wayback 49849，Maxar WV02](https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_2024_r12/MapServer/5) | 2023-01-30，全段。利用不同观测方向区分高层楼脚和屋顶偏移，变化处以 2025 年可辨状态为准。 |
| [从嵩鼓码头向北看海沧区的建筑](https://commons.wikimedia.org/wiki/File:从嵩鼓码头向北看海沧区的建筑.jpg) · [鹭江上看海沧区建筑](https://commons.wikimedia.org/wiki/File:鹭江上看海沧区建筑.jpg) · [第二张](https://commons.wikimedia.org/wiki/File:鹭江上看海沧区建筑_2.jpg) | EXIF 2019-08-20，航运中心的正面轮廓、开口、白横带及海上夜景。 |
| [海沧远景](https://commons.wikimedia.org/wiki/File:An_overall_view_of_Haicang_District.jpg) · [厦门港远眺海沧 1](https://commons.wikimedia.org/wiki/File:Looking_towards_Haicang_from_Xiamen_Port_20230827_01.jpg) · [远眺海沧 2](https://commons.wikimedia.org/wiki/File:Looking_towards_Haicang_from_Xiamen_Port_20230827_02.jpg) | EXIF 2019-08-24 的湖岸轮廓与 2023-08-27 从港区看滨海天际线的相对高低。 |
| [Copernicus Sentinel-2 L2A 50RPN](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_50RPN_20261203_0_L2A) | 2026-12-03，10 米分辨率，仅用作桥南、商务区建设范围及植被变化的复核。该分辨率无法判断单栋封顶、验收状态或小巷宽度。 |
| [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL，经 [OpenFreeMap](https://openfreemap.org/) | 沿用海沧-02 的道路、水面与区位参照，矢量快照 `20261220_080001_pt`。 |

卫星图与地面照片只用于人工比对。模型不包含上述照片或卫星图贴片。没有竣工测绘与逐户实测，层数、楼高、弧面细节、绿化、灯色和部分院落内路为场景估算。影像无法确认的后续变化未作竣工推断。

## 重建和检查

建筑轮廓与退台在 `src/haicang-avenue/survey.json`，普通楼和旧轮廓撤换表在 `src/ordinary-surveys/xm-024-haicang-avenue.json`。庭院边界与路径在 `tools/data/bay-approach/avenue.json`，坐标单位为米。调整建筑时应同时更新普通楼索引、流式模型、屋顶、碰撞和地面净空。

沿用[海沧前序地面流程](haicang-links.md)的 `lines.json`、`water.wkb`、`prior.wkb` 和主城导出 `city.json`。在基础道路、冠层和材质生成后，执行下列命令。重复执行会先剥离上一轮附加的步道和前场三角形，保留已有车道与路肩。

```sh
node tools/bay-grade.mjs "$WORK"
python tools/prepare-haicang-avenue.py "$WORK"
python tools/check-bay-approach.py
node tools/check-haicang-avenue.mjs
node tools/check-outer-buildings.mjs
npm run test:surveys
npm run test:regression
npm run build
```

本版城市索引为 `ad3e3c26a393`，街道包为 `bay-964456232677.json.gz`。专用模型三档共用 324 个碰撞分段。近景设备在中远景中保留保守净高。检查覆盖三档顶点、相邻楼体、步道和前场、树位以及五个复查机位。
