# 道路-02　厦门岛道路错位、重叠和断口复查

基准为 `f44f50b`，核查截止 2026-12-26。全岛筛查覆盖交通网络中的 2,255 条有向边、4,176 条车道。实景核对和人工修复集中在下列路段。复查点链接可从有权限的账号直接进入站点自由镜头，本地构建可复用问号及之后的参数。

## 已修复

| 位置 | 原因与处理 |
| --- | --- |
| 成功大道 · 高崎机场西南 | 机场的矩形整平区超出围界，误裁 OSM 127162211、127162397。只恢复这两幅地面道路，原断口分别约 197 和 207 米。保留跑道、机坪和航站楼的遮罩。 |
| 仙岳路 · 海沧大桥东端 | 两端原有约 23 和 34 米缺口。将 472104828、472104830 的轴线、横断面和纵坡接到桥面末板，保留原路网节点。末板参与轮位接触查询，移除引桥上重复绘制的旧高架，树冠按实际路面避让。 |
| 枋钟路 · 翔安大桥下方 | 匝道避让区误裁下层 127162492 约 39 米。恢复下层路面后发现等间距布置的桥墩挡路，将这根墩沿匝道从第 449 米移到第 461 米。具体墩位为模型净空适配值。 |
| 机场西路、枋钟路、金尚路、金湖路和枋湖片区 | 按全行坐标、方向、层级和道路类型匹配重叠旧记录。清除旧路肩、残段和多余虚线。枋湖北二路靠楼侧收窄并接回主路，保留真实的支路和上跨匝道。 |
| 湖滨南路 | 白鹭洲路两侧至湖滨中路一带的四段辅道沿实测主路边缘生成，狭窄段渐变并回主路。分隔带随可用空间收窄，避免侵占建筑。 |
| 会展南二路 | 相邻的中央车道原来各画成 18 米宽，互相盖住。保留中央双向道路和外侧辅路，将南北两段中央车行面分别调至每幅 7.15 米、7.5 米，接通南弯。文兴东路和会展北路附近遮挡处保留可辨认的地面口。 |
| 吕岭路、前埔东路口和会展片区 | 调整吕岭路西段约 50 米的接入线。删除遮住吕岭路东段的 1 个狭长旧体量、会展沿线 12 个过期轮廓。仅匹配轮廓与用途均相同的旧记录。近、中、远景同步，碰撞体减少 14 个，含一处屋顶附属体。 |
| 5 个路口的支路及小径 | 金尚路与吕岭路、湖滨南路与白鹭洲路、前埔东路与前埔中路、会展南二路与会展北路各修 1 处车行接头。在观日路与前埔东路修 8 处步道接头。补面合计约 26.235 平方米，按主路边缘的坡度折点拼接。 |

## 影像依据与复查入口

路网底稿为项目已有的 [OpenStreetMap](https://www.openstreetmap.org/copyright) 提取数据。核对 [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) 18、19 级 Vantor Vivid Advanced 影像。以 19 级元数据层查询样区中心，用 `SRC_DATE` 和 `SRC_DATE2` 的 UTC 日期交叉核对。传感器分辨率字段为 0.34 米，位置精度字段为 8.47 米。表内每个日期可打开对应的代表性元数据。影像足以判断大段错位、道路数量及走向，表中亚米级细节取自模型几何。

| 复查机位 | 样区数 | 最新可核实的原始拍摄日及传感器 |
| --- | ---: | --- |
| [成功大道 · 高崎机场西南侧](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-1000,176.996,-5837,0.53862,-1.00674,0,54) | 5 | [2025-03-20 LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.11590100770599%2C24.533159315931595&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |
| [仙岳路 · 海沧大桥东端](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-4160,136.804,-1460,-0.37624,-0.86889,0,54) | 3 | [2025-03-20 LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.08261707172495%2C24.494491449144913&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |
| [枋钟路 · 翔安大桥匝道下](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=2948,149,-7341,0.07983,-1.21983,0,54) | 1 | [2025-01-19 LG02](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.15419383521044%2C24.546525652565258&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |
| [机场西路、枋钟路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=1341,135.696,-6373,0.47704,-0.86267,0,54) | 19 | [2025-01-19 LG02](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14635941513535%2C24.54079207920792&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json)、[2025-02-11 LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.13854475400119%2C24.53817281728173&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |
| [金尚路、金湖路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=1585,102.872,-4756,1.18109,-0.87844,0,54) | 2 | [2025-02-11 LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14116281367319%2C24.523087308730872&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |
| [枋湖北二路、枋湖东路、云顶北路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=1916,160.66,-4762,0.38549,-1.04048,0,54) | 17 | [2025-01-19 LG02](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14871072910492%2C24.524914491449145&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json)、[2025-02-11 LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14435388263189%2C24.523564356435642&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |
| [湖滨南路 · 白鹭洲路以西](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-4086,104.736,1064,0.30373,-0.90285,0,54) | 15 | [2025-03-20 LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.08482019363763%2C24.470990099009903&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |
| [湖滨南路 · 白鹭洲路至湖滨中路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-3058,115.328,771,-0.48996,-0.97362,0,54) | 11 | [2025-03-20 LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.0941266548113%2C24.473555355535552&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |
| [吕岭路 · 西段及金尚路口](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=98,147.36,-1493,0.47835,-0.93256,0,54) | 3 | [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.12646216162814%2C24.494176417641764&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |
| [吕岭路 · 前埔东路口西侧](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=4908,204.44,-530,0.6732,-1.05689,0,54) | 3 | [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.1753260225252%2C24.484986498649864&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |
| [前埔东路 · 前埔中路和观日路口](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=4594,62.036,338,0.8409,-0.89806,0,54) | 2 | [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.17058387670421%2C24.47707470747075&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |
| [会展南二路 · 文兴东路至南弯](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=4838,166.168,1576,0.86757,-0.887,0,54) | 13 | [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.17378482513337%2C24.466768676867687&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |
| [会展南二路 · 会展北路以北](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=5433,137.528,538,-0.80637,-0.88263,0,54) | 8 | [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.17801323849042%2C24.475814581458145&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) |

另核对 [湖滨东路梧村段](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-1677,201.56,916,0.76901,-0.9448,0,54) 1 处，原始拍摄日 [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.10935091879075%2C24.47265526552655&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json)。共 103 个中心点，覆盖范围按各点正方形样区计算，存在重叠。每处使用可核实的局部时相，未把图层更新日当作拍摄日。树冠、桥下、地下段及拍摄之后的施工变化仍须补证。

## 复验数据

| 检查 | 结果 |
| --- | --- |
| 单米扫描 | 对每条有向车道按不超过 1 米间距，查询中心和同断面左右 0.81 米，允许与车道高度相差 0.65 米。基准中心 977,976 点中 5,140 点未通过，本版 978,254 点中 3,853 点未通过。侧点由 10,328 / 1,955,952 降至 7,754 / 1,956,508。 |
| 5 条修复路段 | 在成品包每 0.5 米内测一次中心和两侧，85,350 点均有支撑，与车道参考高度差小于 0.25 米。6 条重新描绘的中心线另测 7,076 点，未见漏面。 |
| 立交与桥墩 | 独立检查翔安大桥 3 档模型。补回的路面与桥墩投影最小间隔约 3.58 米，梁底最小净空约 4.80 米。海沧大桥东端桥板与两幅路面均接通。 |
| 交叉口与接缝 | 原 12 个平交口共 262 条行车组合，自动回归核对 550,776 个轮位。另沿路口各延长 145 米，独立检查 211,207 个车道中心和 844,828 个轮位。新增接头逐条取 5 条横向位置不同的采样线，未见缺面或压到导流岛。 |
| 其他复查 | 独立抽检涉及的 22 条线路，223,102 个中心点、446,204 个侧点均有路面。核对 34,593 个普通楼体与 13,074 个专模投影，确认新铺车道没有压楼。另在 17 个近景窗口复查，未见树干中心占道。翔安大桥桥板在平面投影与桥下公路重合，已按高程复核。 |
| 分块和体积 | `roads-863f0498f20c.gz` 共 16,661,732 字节，比基准小 34,778 字节。匹配 `surface-2137bc2545ea.gz`、`clearance-e15526f7ba59.gz`、162 个街巷分块及 126 个院落分块。城市数据修订号 `c5be346d32b1`，305 格中更新 5 格。 |

不同检查有重复采样，不能合计为不同地点数量。预检退回后，先处理桥头轮位、辅道压楼和南弯并线，再移开枋钟路上方的匝道桥墩并按路面三角网补齐巷口坡度折点。前埔东路与前埔中路交界的补面尖角仍可测得约 12 毫米局部高差，轮位采样连续。

## 后续核查范围

单米扫描把车道中心或两侧未命中、相对高差超限、相邻参考高度跳变超过 0.45 米的连续样本合并。仍有 **61 个 OSM 编号上的 120 组候选**，均能在基准中找到对应位置。桥梁、站前系统等专模可能单独管理车行面。候选数量不能作为实际断路数量。

- 先核对湖滨东路梧村段 164551389、441793403，随后检查枋钟路 1132589719、1189632645 和高崎一带的未命名匝道。比对实际可见的上下层模型后再决定是否补画。
- 湖滨南路约 `(-4169,1027)`、吕岭路附近约 `(767,-1674)` 的端点距离很近，现有层级、方向和影像不支持直接跨过分隔带接线。
- 未逐段核对全市每条道路的实景，也未核定最新交通组织、精确车道宽度和桥墩施工坐标。以上为三维场景检查，未进行真机移动端性能或线上逐视角飞行测试。

## 复现

使用[项目检查环境](README.md)。按仓库内的原始街道与测绘文件重建时，先运行下列四条命令。若更换 OSM 底稿，先逐项核对 `src/island-street-repairs.json` 中的原始坐标及特殊桥头的道路编号。

```bash
python3 tools/prepare-island-crossings.py
node tools/prepare-streamed-streets.mjs
node tools/pack-streets.mjs
node tools/pack-courts.mjs
```

楼体以 `node tools/check-island-footprints.mjs --city-block-source=city.json` 导出的当前数据为准。更新 `4_-1`、`4_0`、`4_1`、`5_-1`、`5_0` 的近中远与碰撞数据，并按外轮廓重映射住宅索引。重新生成城市流式清单、天际线、屋顶及体量包，保留字节相同的既有分块。

直接复查已提交的成品可执行下列命令。全岛脚本输出 JSON，`candidates` 中保留 OSM 编号、行驶方向、从零开始的车道编号、里程和本地米制坐标，便于复查和版本对比。

```bash
node tools/check-island-crossings.mjs
node tools/audit-island-road-contact.mjs > road-contact.json
node tools/check-road-traffic.mjs
node tools/check-commute-traffic.mjs
node tools/pack-courts.mjs --check
CHECK_WORKERS=2 npm run test:regression
npm run test:surveys
npm run build
```
