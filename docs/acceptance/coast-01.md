# 岸线-01 与地表-01

基线为第 19 版（`73f9020`），核对日为 2026 年 12 月 27 日，厦门时间。复查入口可用站内自由摄影打开，天气和时间流速会影响画面。

| 任务 | 同机位入口 | 核对位置 |
| --- | --- | --- |
| 岸线-01 | [桥边向岛内看](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-5800,460,-1950,1.11887,-0.37826,0,54) · [浮码头近景](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-5060,200,-2625,2.18152,-0.43398,0,54) | 海天南段、港池口、东南岸浮台及南侧接岸段 |
| 地表-01 | [五通红框](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=5675,548,-4840,2.75494,-0.623,0,54) · [互通西北侧](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=5337,285,-4579,2.88117,-0.65946,0,54) | 环岛东路、仙岳路互通以北，两侧地块和在建组团 |

## 影像时相和复现范围

使用 [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) 17–19 级参考图及[原片覆盖元数据](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0)，核对 Vantor 的 `SRC_DATE`、`SRC_DATE2` 和 `SRC_DESC`。下表用项目局部坐标，原点 118.125°E、24.48°N，X 向东、Z 向南，单位米。

| 原始拍摄日 | 来源 | 区域 |
| --- | --- | --- |
| 2025-03-20 | LG04 | 海天图幅 X −5540 至 −4004，Z −3080 至 −1800。码头折角、集装箱区、伸出式栈桥、浮台、接岸线和沿岸操场 |
| 2025-01-19 | LG02 | 五通图幅 X 5000 至 7048，Z −4900 至 −3364 内约 2.09 km²，包括中央方形围地和互通西北施工组团 |
| 2025-08-06 | LG03 | 上述五通图幅另约 1.06 km²，含南侧工程和过渡区域 |

两期影像在五通接片，未将整片视作同一天。两张地表图幅的数值是外接范围，透明空白、水面、外围过渡和其他专项图层不计为已逐点重建区域。项目中只保留重新编绘的几何和材质数据。码头工作船、箱组堆层、栏杆、树冠、临时铺地细部和 11 个新体块高度为估绘。原片定位误差和屋顶视差仍在。临海施工区、新旧村交界的后续拆建、楼高和投用情况未取得可核实的更新期资料。

## 岸线-01

- 47 个岸线折点与岛屿轮廓、岸距场和打包地形共用。保留通向海峡的水道，在港内减弱涌浪和白沫。针对海岸 25 米网格的低洼点补托底，仍按岸距裁去水侧。
- 岸墙约 3.08 km。补 7 段纵列浮台、3 处靠岸平台、南侧伸出式栈桥及堆场箱列。撤回 71 个原有体块，包括水上误楼、误认成楼房的堆箱和操场内的小楼。住宅入口随原建筑精确撤销，其他保留入口按地面轮廓重新关联。
- 与同一原片独立点位比对，69 点岸线偏差中位数从 9.22 米降至 1.15 米。本版 P90 为 4.25 米，最大 6.63 米。沿岸 271 组陆侧和水侧各 15 米的采样均分侧正确，港岸内侵低面面积从约 11,941 m² 降到 0。偏差反映模型与参考图的一致性，不代表绝对测绘精度。
- 西南接岸段复查时发现护栏投影压入小楼，端点改到 (−5024.2, −2166.7)，复验净距约 1.19 米。保留与实陆的相接面。

## 地表-01

- 原有光学底图覆盖约 38×32 km，分辨率 4096×3450。近景将建成区超亮屋顶与烘入阴影限制在材质可用的色调范围。海滩、林地、内湖和公园等专项图层保持单独处理。全岛其余区域只调整材质表现。
- 两区共享一张 2048×2816 的无损地表图集，按每米一格编绘地类、工区边线、车道铺装、防护林和球场。地表使用统一世界坐标和屏幕导数过滤，不增加地面绘制批次。施工便道只提供地表提示。
- 五通撤回 26 处误绘或局部旧轮廓，补入 9 个在建主体和 2 个低层体块。叠图后保留两处已核对的小屋和 9 段步道、4 段施工轨迹。新轮廓见 `src/ordinary-surveys/xm-020-wutong.json`。新旧相消后，全城普通体块从 34,829 个变为 34,743 个。
- 前后对照使用固定摄像机、晴天、14 时 27 分与 20 时两个时段。隐藏飞机和界面。未实机核验所有移动 GPU，也未逐地块补齐岛内全域。

## 复验

城市数据版本 `e4a4fe660f57`，源 SHA-256 为 `1d67f5aedacfe8eed9b9a85d10d5c20fb3db031c81d50c0ecb0782dd70c0d506`。地形 `5bd24ca088f7`。可在已安装依赖的仓库根目录运行以下检查。Python 依赖为 Pillow、NumPy 和 Shapely 2.1，Node.js 使用 24。

```sh
node tools/check-haitian-basin.mjs
python tools/check-huandao-shore.py
python tools/check-dongdu-neighborhood.py
node tools/check-maritime-traffic.mjs
node tools/check-island-footprints.mjs --city-block-source=/tmp/coast-city.json
python tools/audit-island-alleys.py /tmp/coast-city.json /tmp/coast-alleys.csv
python tools/audit-island-neighbours.py /tmp/coast-city.json /tmp/coast-neighbours.csv
for surface in drive shoulder service
do
  python tools/audit-island-clearance.py /tmp/coast-city.json --surface "$surface"
done
CHECK_WORKERS=2 npm run test:regression
CHECK_WORKERS=2 npm run test:surveys
npm run build
```

重建地表用 `python tools/prepare-coastal-surface.py`。重建岸线和地形依次运行 `python tools/prepare-haitian-bank.py`、`node tools/pack-terrain.mjs`。更新轮廓后同步生成首包、各景别和碰撞、屋面、体块与院落缓存。用 `python tools/align-coast-lots.py 第19版检出路径 输出目录/grounds` 可重建变动的院落源数据。两套缓存索引都需指向重新生成的地形文件。

## 本版验收结果

- **岸线-01 复验通过。** 独立检查港池贯通线 1,365 个采样点，全部在水侧。岸墙无漏段，25 段栈桥与平台均未压入普通建筑。主地形与备用地形的岸距场一致。用第 19 版数据重建岸线，再重复生成一次，两次的岛屿轮廓和岸距图均与本版逐字节一致。
- **地表-01 复验通过。** 两次生成地表图集均与本版逐字节一致。固定 1180 × 742 的无界面画面，红框核心取像素范围 [362,546) × [387,536)。按 sRGB 亮度 0.2126 R + 0.7152 G + 0.0722 B 大于 160 取八连通区域，最大一片由 6,047 像素缩小至 238 像素。该值只度量亮斑。原有约 912 米的步道和 595 米的施工轨迹均无新增缺段。五通局部坐标 (5770, −3930) 和 (6380, −3670) 周边旧村与施工地块的分期仍待核对。
- 岛内 30,295 个贴地体块的车道、路肩和辅路检查，在近中远景和碰撞层各为零相交。原有支巷近景接触 352 处、中景 330 处，邻栋相交 2 对，本次未新增。住宅入口仍有 505 条有效关联。
- 回归检查 33/33、测绘专项 4/4 和生产构建通过，两套检查各含一次全域道路审核。10 处固定机位用本地 WebGL 对照，含日夜视角。阴影路径着色器编译通过，最多占用 16 个采样器。未实测线上连续飞行和移动端帧率。
