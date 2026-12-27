# 海沧-02 与海沧-03

沿用[海沧-01](bay-approach.md)的米制坐标和地形。2026-12-27 复核，第 22 版对照提交 `0ee2cb921ec1e87f565820295dee38bc3ea34f10`。城市索引由 `f30061249a60` 更新至 `04e0262b5fa9`，共 315 块。街道包 `bay-9f3534c2e794.json.gz`。

## 复查入口

[门厅和回车道](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-7216,159,-1929,0.8001,-1.01254,0,54) · [村落分栋](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-8892,300,-1923,0.75636,-1.03934,0,54) · [院前小巷](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-14306,172,901,0.5389,-0.96166,0,54) · [栈道](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-7279,297,-1202,-0.58675,-0.91207,0,54) · [东校操场](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1427&cam=-7924,241,-1767,0.74631,-1.06922,0,54)

## 海沧-02　道路断点

固定第 22 版的 2,325 条候选线，从线段中点按不超过 0.5 米间距复测 998,397 点。计入旧路、桥和新增铺面，机动车线排除步行面和路肩。沿相同线位估计的车行缺口由 113.151 米降至 0，步行缺口由 6,762.917 米降至 0。长度至少 1 米的 16 处车道和 246 处步道另做相邻截面的圆盘连通性检查，分别通过 3.2 米和 2.2 米直径的测试，拼缝单侧容差 7.5 厘米。测试只说明模型中的局部几何连续性，不能判断路权、实际宽度和现场通行状况。

- 将原底图与新铺面的接缝收至毫米精度，按楼体真实接地范围放行。两处跨路建筑分设两翼和上部横梁。对照入口影像，在东边界外 84 米的局部框补足 4 段回车道，共 222.13 米。
- 沿海、沿湖步道按水面轮廓裁切。仅在核对过的栈桥和堤角放行，另从陆侧增加海堤折角的通行宽度。两组栈道合计约 1,041 米，有 5 个平台、171 个桩位和 6 个出入口。板面与步道共用同一铺面，出入口 22 米内的长边按 1.5 米加密。按打包三角面插值复测，六处与板面均为场景标高 2.56 米。
- 旧海岸和地形保持不变。栈道标高、口部坡度、上部净高、桩距和栏杆采用场景估计。

## 海沧-03　地块、建筑与楼间巷道

- 42 个旧连片体块按可辨认的屋脊和楼间间隙拆为 160 个，另将 7 个旧轮廓改为 9 个，并补绘 217 个此前没有的屋顶。共写入 386 个体块，撤换 49 个，普通建筑总量由 38,156 增至 38,493。碰撞层另移除两块旧附属轮廓。
- 34 段支路和 249 段巷道的中心线合计约 7.33 和 17.31 公里。手工确定走向，在影像可辨通道内绕避楼脚和水体。与原街面重叠的部分合并或裁除，长度含路口接入段。逐线精确差集的最长连续拼缝不足 1.1 厘米。按单侧 7.5 厘米拼缝容差检查，连同回车道在内的 287 段均接到原街网。未确认出入口的场院和树下支线暂缺。
- 9 个场地边界合计 63.44 公顷，含 4 处货场、3 处厂院、1 处公共前场和 1 处水处理厂。保留场内绿带与楼体基脚，重排货箱与树木。给厂区 10 处圆形水面补池壁和检修桥，按操场轴线绘制两组跑道、足球场及一组篮球场。设施细节、标线、树种和箱量为示意。

## 依据与时相

调查主窗 X 为 −14600 至 −7160，Z 为 −3400 至 4600。仅东侧回车道延至 X = −7076。下表按扩展外接矩形和体块中心统计，检查窗不等于逐栋完测区域。

| 参考资料 | 原始时相和覆盖 |
| --- | --- |
| [Esri World Imagery / Vantor](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0) LG04，5270018 | 2025-03-20，东部约 19.73 平方公里。本批 241 个楼体和 6 个栈道接岸口。 |
| 同一图层 LG05，5270090 | 2025-09-16，西部约 40.47 平方公里。本批 145 个楼体和 10 座圆池。跨片线面按两张原片核对。 |
| Copernicus Sentinel-2 L2A [50RPN](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_50RPN_20261203_0_L2A) 与 [50RNN](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_50RNN_20261203_0_L2A) | 2026-12-03，主图全域。10 米真彩色用于复核地类、大面积施工和植被，不能判定单栋存废。 |
| [CMAB V7](https://doi.org/10.6084/m9.figshare.27992417.v7)，Yecheng Zhang、Huimin Zhao、Ying Long，CC BY 4.0 | 厦门文件标记 20230318，单体拍摄日期未知。既有体块按原片拆分、校准，楼高沿用或估算。 |
| [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL，经 [OpenFreeMap](https://openfreemap.org/) 和 OpenMapTiles 获取 | z14 矢量快照 `20261220_080001_pt`。用于道路、水体和场地，快照时间与影像拍摄日分别记录。 |

原片仅用于比对，不随站点分发。层数、立面、入口位置和檐下空间存在判读误差。细节时相以表中两张高分原片为限，之后的单栋施工、改造和拆除状态没有逐一核实。

## 数据与重建

`src/ordinary-surveys/xm-023-haicang-links.json` 保存本批新轮廓、旧底图撤换项及 `source.supersedes`。从原基线重建 `xm-022` 时，在分配稳定编号后再过滤被替换的 42 个体块。`tools/data/bay-approach/links.json` 保存补线、平台、厂区圆池、门厅和场地控制点。`tools/bay_links.py` 只在新城市的街道生成阶段加载补线。

沿用[上轮工作目录和输入](bay-approach.md)。重建城市和四层分块后，按以下顺序更新街道、地块和材质。`bay-grade.mjs` 导出约束时跳过本批烘焙的模型，避免把上一轮的结果当作障碍。

```sh
python tools/bay_survey.py "$WORK" public/geo/city-blocks
python tools/prepare-bay-streets.py "$WORK"
python tools/prepare-bay-yards.py "$WORK"
python tools/prepare-bay-ground.py "$WORK"
python tools/prepare-ground-materials.py "$WORK"
python tools/check-bay-approach.py
node tools/check-outer-streets.mjs
node tools/check-outer-buildings.mjs
node tools/check-regional.mjs --packed
npm run test:surveys
npm run test:regression
```
