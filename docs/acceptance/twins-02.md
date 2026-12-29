# 双塔-02 · 世茂海峡双子塔与演武大桥内侧街区

本轮接续[双塔-01 的高度校对](district-04.md)。两塔的楼脚位置、游戏内的共同场地基准与双帆高度约定保持不变。模型只供游戏观景。

## 复查机位

在城市地图搜索「世茂双塔」，选择机位后点击「飞往此处」。也可从「演武大桥」的机位列表进入。下表给出了同一站点的直达链接。

| 机位 | 可以核对的细节 |
| --- | --- |
| [海上全景](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=shimao&time=1554&weather=cumulus) | 面向岛内，西北侧在左。两座帆冠均左高右低，右侧酒店有沿弧面排列的字母 |
| [帆冠](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=shimao-crown&time=1535&weather=clear) | 水平肋条沿圆弧逐层收短，塔顶收边、进风百叶与航空灯随轮廓定位 |
| [裙楼](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=shimao-podium&time=1454&weather=clear) | 弧形商铺、雨篷、玻璃中庭、入口树池和临海绿带，保留原环路与跨桥人行通道 |
| [滨海街区](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=shimao-east&time=1530&weather=clear) | 东南邻地的弧形楼、内院、低翼、蓝色屋盖与沿匝道转弯的绿带 |
| [夜间全景](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=shimao&time=1958&weather=clear) | 蓝色玻璃、分组客房照明、酒店高层横带与浅色帆冠灯带 |
| [星光海岸](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=yanwu-platform&time=1511&weather=clear) | 保留原观景平台仰视机位和桥面遮挡关系 |

## 依据与范围

- 截至本轮核查日 2026-12-29，能核实到拍摄日的楼栋级影像为 Esri World Imagery 的 Vantor LG04，**2025-03-20**。查询[双塔中心](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.0838026081802%2C24.43829882988299&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json)和[东南邻地](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.08523513139696%2C24.436849684968497&geometryType=esriGeometryPoint&inSR=4326&outFields=%2A&returnGeometry=false&f=json)均返回 5270018 号记录，原始分辨率 0.34 米，标注精度 8.47 米。2026.R01 是底图发布版本。核对范围从双塔西北转角，经裙楼、塔间屋面、横向内街至东南弧形地块和桥内侧绿带。斜视影像上塔顶偏离楼脚，楼脚沿用项目内的测绘轮廓。
- [厦门康莱德酒店外景](https://assets.hiltonstatic.com/hilton-asset-cache/image/upload/c_crop,w_7360,h_4140,q_70,f_auto,g_auto/Imagery/Property%20Photography/Conrad/X/XMNCICI/Conrad%20Xiamen%20Hotel%20Exterior.jpg)用于判读海侧立面、酒店标识、裙楼明暗和夜间灯带。[CVU 影集](https://www.skyscrapercenter.com/building/xiamen-shimao-straits-tower-a/10327)中的 [Thomas Jaehndel 近景](https://s3.amazonaws.com/images.skyscrapercenter.com/building/xiamen-shimao-straits-tower-a_thomas-jaehndel2.jpg)和[岛内远景](https://s3.amazonaws.com/images.skyscrapercenter.com/building/xiamenshimaostraights_%28cc-by-nc-sa%29theallseeingguy.jpg)交叉核对朝向。照片未能独立确认原始拍摄日，仅参考形态。[Gensler 方案](https://www.gensler.com/projects/xiamen-shimao-straits-tower)用于理解曲面组织。游戏内未装入外部照片和卫星图。
- CVU 将[西北 A 塔](https://www.skyscrapercenter.com/building/xiamen-shimao-straits-tower-a/10327)和[东南 B 塔](https://www.skyscrapercenter.com/building/xiamen-shimao-straits-tower-b/10326)的完工时间均列为 2015 年，建筑高度分别为 249.9 和 295.3 米。项目 OSM 数据分别为 300 和 261 米。沿用[世茂整体标称](https://www.shimaogroup.com/html/zjsm/csdb/)的约 300 米双帆天际线，分栋实测高度待查。
- 东南邻楼最高点采用场景高程 75.4 米，按屋顶轮廓和相对尺度估绘。未确认其楼名、实际层数、用途和投用日。天窗、设备、窗格、街具、种植和灯光按影像可辨的分区模拟。2025-03-20 以后的局部改造、逐窗亮灯和实时施工状态均未核实。既有道路、观景平台和轨迹沿用项目数据。

## 复测

执行 `node tools/check-twin-towers.mjs` 检查远、中、近三档网格、标识遮挡、灯光注册、低侧上方避障空间、东南楼外挑横肋、铺装与地表高差及各机位投影。测试已纳入 `npm run test:regression`。

| 检查 | 结果 |
| --- | --- |
| 高度 | 以游戏共同场地高程 6.2716 米为零点。西北塔 300.002 米，东南塔 299.999 米，三档一致。灯光和避障余量单列 |
| 机位与标识 | 4 个新增机位分别检查 16∶9、1∶1、9∶16 和 390∶844。海面机位向东南塔六个字母投射 210 条检测射线 |
| 街道 | 从当前 162 个街道分块读取塔旁的服务环路和临海人行道，核对裙楼与东南地块边界。裙楼含外挑构件的避障边界离服务环路中心线最近约 5.9 米 |

| 地表 | 以约 0.33 米网格，在有铺装或绿带覆盖的约 24,063 平方米范围比较构建后的三角形表面与近处地形。修正海堤显示高程后，最低采样高差约 0.085 米。另查普通楼碰撞分块的 137 条记录，未见裙楼或弧形楼面积重叠 |
| 地图与导航 | 构建包的界面测试关闭 GPU 绘制，从海上全景进入，在 1366×820 和 390×844 视口检索「世茂双塔」「滨海街区」「康莱德」，检查搜索、跳转、地点名和机位链接 |
| 独立复验 | 调整帆冠专用材质编号，避免误亮住宅绿地。按横肋外缘登记东南楼避障轮廓。铺装和草地改为共边，前场 5,440 个有效投影三角形中未再检出共面叠铺 |

`npm run build`、`npm test`（8/8）、`node tools/check-twin-towers.mjs`、`node tools/check-city-relief.mjs`、`node tools/check-venue-signs.mjs`、`node tools/check-scene-weather.mjs` 和 `node tools/check-helicopter.mjs` 均通过。完整测绘组、手机真机性能和所有天气组合未逐项验证。构建仍有既有的大文件分块提示。

画面对照取自无界面的离线 WebGL 场景，未显示玩家飞机，关闭实时阴影。夜景对比机位为 `(-4458, 155, 4880)`，视场角 54°。夜景链接使用附近的海上全景机位，构图稍有差别。
