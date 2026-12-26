# 道路-01　厦门岛 12 处平交口

核查基准日为 2026-12-26。与 `d61b475` 相比，本轮重做金尚路、湖滨南路、前埔和会展周边 8 处十字路口、4 处丁字路口，合计 44 个进出方向，重铺约 8.53 万平方米路面。另统一已有车道数据的道路标线及部分地面干道的沥青颜色。未逐段重绘全市路网。

## 范围和来源

- 底图使用项目内的 [OpenStreetMap 路网](https://www.openstreetmap.org/copyright) 和原有地形。保留 OSM 路段编号、共享节点、通行方向和既有转向限制。因路口衔接需要微调湖滨南路与白鹭洲路、湖滨中路两处转弯支路的线位。车道渐宽、等待段和分隔岛按影像及道路宽度近似，未增加虚构的路网连接。
- 核对 [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) 19 级 Vantor Vivid Advanced 影像。下表为本次逐点能核实的原始拍摄日，对照 `SRC_DATE` 和 UTC `SRC_DATE2`。LG01、LG04、LG03 的标称分辨率为 0.34 米，定位精度为 8.47 米。拍摄日不同的交界区域一并列出。图层发布日不代表现状日期。
- 以路口为中心，沿东西、南北各向外取 95 或 125 米。核查正方形中心、四角和四边中点共 108 点，有一处返回两条记录。日期链接选取该范围中出现对应日期的代表点。核查方框包括周边环境，施工范围只限路口和衔接路段。
- 路口名称链接可从已部署站点进入自由镜头，须有站点访问权限。复查本地构建时可复制问号起的参数。表中最后一列依次为斑马线、停止线、分隔岛或中央隔离带分段数。

| 路口机位 | 中心坐标（东经，北纬） | 核查边长 | 影像拍摄日及来源 | 过街 / 停止线 / 隔岛 |
| --- | --- | --- | --- | ---: |
| [金尚路 × 金湖路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=1946,123.412,-3491,0.22504,-0.87036,0,54) | 118.144413，24.512169 | 250 m | [2025-02-11 LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14441315945466%2C24.51216921692169&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json)、[2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14441315945466%2C24.51104410441044&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) | 8 / 4 / 8 |
| [金尚路 × 枋湖北二路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=1778,140.328,-4570,-0.54428,-0.90455,0,54) | 118.142111，24.521818 | 250 m | [2025-02-11 LG01](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14211124283739%2C24.521818181818183&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) | 4 / 4 / 9 |
| [金尚路 × 吕岭路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=1590,130.604,-1316,0.22006,-0.90425,0,54) | 118.140876，24.492529 | 250 m | [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.14087630902984%2C24.492529252925294&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) | 6 / 4 / 8 |
| [湖滨南路 × 白鹭洲路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-3891,101.444,1024,-0.3829,-0.84798,0,54) | 118.086272，24.471431 | 250 m | [2025-03-20 LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.0862724757953%2C24.471431143114312&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) | 7 / 4 / 7 |
| [湖滨南路 × 湖滨中路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-2993,109.832,739,0.44118,-0.88346,0,54) | 118.095767，24.473996 | 250 m | [2025-03-20 LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.09576664690772%2C24.473996399639965&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) | 6 / 4 / 8 |
| [湖滨南路 × 湖滨东路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-1835,107.172,402,-0.41072,-0.94717,0,54) | 118.106604，24.476940 | 250 m | [2025-03-20 LG04](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.10660442600276%2C24.4769396939694&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json)、[2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.10783935981031%2C24.4769396939694&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) | 6 / 4 / 6 |
| [观日路 × 前埔东路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=5258,100.492,-979,0.63275,-0.89075,0,54) | 118.177272，24.489217 | 190 m | [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.17727227820589%2C24.48921692169217&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) | 3 / 3 / 2 |
| [前埔东路 × 前埔中路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=4555,103.048,385,0.64036,-0.86083,0,54) | 118.170376，24.476994 | 190 m | [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.17037640782453%2C24.476993699369938&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) | 2 / 2 / 3 |
| [莲前东路 × 前埔东路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=4475,108.232,745,-0.58108,-0.82055,0,54) | 118.168776，24.473897 | 250 m | [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.16877593360996%2C24.473897389738973&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) | 6 / 4 / 2 |
| [会展南二路 × 会展北路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=5331,110.796,728,-0.63916,-0.78971,0,54) | 118.177124，24.474113 | 190 m | [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.17712408614898%2C24.474113411341136&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) | 2 / 2 / 2 |
| [会展南二路 × 莲前东路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=5073,121.84,1082,0.44345,-0.87009,0,54) | 118.175494，24.470981 | 250 m | [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.17549397352302%2C24.47098109810981&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) | 5 / 3 / 5 |
| [会展南二路 × 文兴东路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=4928,105.352,1396,0.48637,-0.72392,0,54) | 118.174140，24.468218 | 190 m | [2025-08-06 LG03](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.17414048606994%2C24.46821782178218&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json) | 4 / 4 / 2 |

## 实际交付

- 按来向、去向和单独右转道裁去原先相互穿过的路面条带，拼出连续路面，4 处斜接汇入口去除横穿车道的路肩。剔除与新路面重叠的旧瓦片片段，保留仍可接入的支路和上跨道路。
- 增加 42 处主路过街、17 处转弯支路过街和 42 条停止线。前埔东路与前埔中路北侧、会展南二路与会展北路东侧的标线受遮挡，暂不补画这两侧过街及停止线。斑马线条数、标线宽度、绿化退距和路缘高度为建模估值。
- 62 个分隔岛及隔离带分段单独造型，行车面不盖住岛面。金尚路与枋湖北二路四角留出绿地及过街等候区。重新生成道路和树木避让范围，同步 6 个受影响的院落网格。
- 路宽和车道依项目已有数据，按右侧行车布置入口停止线。修正着色器读取车道数时的浮点截断，调整已有车道数据的虚线间距和对比度。车辆通行规则、信号配时未修改。

## 复验

| 检查 | 结果 |
| --- | --- |
| 成品道路包 | `roads-978b5f1dc53a.gz`，16,696,510 字节，较基准增加 1,603,906 字节及 2 个网格 |
| 转弯和直行 | 以路口中心外 42 米为采样边界，排除掉头和长绕行，检查 262 条车道组合，每 0.5 米测中心和四轮。基准 164,256 个轮位中 680 个缺路面，41,064 个中心中 89 个缺路面。修订后 164,296 个轮位及 41,074 个中心均有路面 |
| 并线与接缝 | 各替换段及其前后 12 米按至多 0.25 米间隔追加 386,480 个轮位，合计 550,776 个轮位均有路面，车轮采样处相对车辆参考高度的偏差在 0.25 米内 |
| 标线与分隔岛 | 独立检查斑马线、停止线、车道实虚线均在路面上方，62 块分隔岛与行车面无面积交叠。金尚路与吕岭路西北侧支路入口的装饰边线仍有约 16 平方毫米局部嵌入斜坡，最深约 1.4 毫米 |
| 净空及分块 | 47,680 个现有楼体与本轮铺装没有重叠，最近净距约 0.39 米。12 处近景切换未见树干中心进入重绘车道。核对 162 个道路分块、126 个院落地块，检查缺包、截断和错包恢复 |

复现以仓库提交的 `src/island-road-survey.json` 为起点。若更换 OSM 提取件，先使用 `tools/prepare-island-road-network.py` 重新生成，并核对道路编号、分段和共享节点。路口数据在 [tools/data/island-crossings.json](../../tools/data/island-crossings.json)，中心以 118.125°E、24.48°N 为原点，向东和向南为正，局部锚点相对于各自路口中心，单位为米。

按[安装说明](README.md)准备环境。检查现有成品可直接运行最后四条命令。完整重建顺序如下。

```bash
python3 tools/prepare-island-crossings.py
node tools/prepare-streamed-streets.mjs
node tools/pack-streets.mjs
node tools/pack-courts.mjs
node tools/pack-courts.mjs --check
node tools/check-island-crossings.mjs
node tools/check-road-traffic.mjs
CHECK_WORKERS=2 npm run test:regression
```

## 边界

影像之后的改造、遮挡处的精确线形和实时交通组织未经核实。未调整前埔东路与吕岭路交叉口附近疑似跨路的旧楼体，该处不计入本轮 12 处。行车检查验证的是几何连续性，不代表所有转向在现实中均可通行。对照图为本地三维场景渲染，未在真机上核验线上画面、帧率和弱网表现。
