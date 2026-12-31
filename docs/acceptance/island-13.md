# 全岛-13　民族路海侧、寿山路和铁路文化公园西段

厦门时间 2026 年 12 月 31 日。以第 41 版 `911c535` 为基线。第 42 版的手工修改集中在厦港西段，另对厦门岛普通建筑与道路做全量几何复查。

## 低空复查

| 机位 | 从哪里看 |
| --- | --- |
| [演武大桥北岸](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=minzu-coast&time=1505&weather=clear) | 从海上看桥后原有的三处浅水缺口、临海低楼、院路与两座椭圆形高楼 |
| [寿山路和旧铁轨](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=shoushan-rail&time=1519&weather=clear) | 从西口沿铁轨看步道、树带、带弧形采光顶的转角楼和沿街红瓦屋 |
| [鸿山脚下](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=hongshan-street&time=1532&weather=clear) | 从山脚朝双子塔看思明南路两侧的楼列、步道过街处和两幅道路的接缝 |
| [寿山路近景](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1525&weather=clear&cam=-4797,56,3490,0.8253769,-0.2579013,0,53) | 从树列和人行横道往里看坡地楼间的间距和背巷 |
| [街区俯视](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1418&weather=clear&cam=-4695,577,3530,0,-1.5690295,0,61) | 比较海侧院路、山脚楼列、旧铁路和思明南路的相对位置 |
| [入夜](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1824&weather=clear&cam=-4913,111,3696,1.2556536,-0.300562,0,53) | 从海侧看路灯、步道和沿街楼群 |

前三个机位已加入城市地图，可搜“民族路”“寿山路”“鸿山脚下”。竖屏使用单独的观察位置。太阳高度和阴影会随模拟日期变化。

## 影像和精度

- [Esri World Imagery 原片记录 5270018](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?objectIds=5270018&outFields=*&returnGeometry=false&f=pjson) 的 Vantor LG04 影像拍摄于 **2025 年 3 月 20 日**，标称分辨率 0.34 米，标称位置精度 8.47 米。用原始覆盖多边形复核，19 级完整覆盖本轮楼栋范围及东侧通道。项目坐标 X 向东、Z 向南，单位为米。楼栋核查范围 X −5020 至 −4350、Z 3060 至 3940，院落和树位复查向东扩至 X −4310。
- [Sentinel-2 L2A 50RPN](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a) 的 2026 年 11 月 30 日和 **12 月 3 日** 两景用于比对 X −4910 至 −4460、Z 3210 至 3890 一带的大屋面和街区走势。真彩分辨率 10 米，场景分类分辨率 20 米。此窗口内 12 月 8、13、18、20、23、28 日各景的云分类占比均超过 99%，不能据此更新楼栋。
- 逐栋轮廓依据上述可核实的大比例尺影像。未核实后续逐户拆建。立面、层数、入口、树下墙线、背巷、踏步及设施含估绘。以下数字描述模型和测试精度，不能用作现场测量或导航。

## 修改和复验

- 退出 24 个旧体量和对应的 26 个碰撞轮廓。按可辨屋脊、楼翼和独立附房绘入 118 个体量，净增 94 个。其中平顶 67 个、四坡顶 47 个、双坡顶 4 个。两座弧形阳台楼、一座扇形楼和四段红瓦廊楼有单独的立面处理。寿山路长楼 `xm-042-shoushan-008` 保留原檐高基准，沿长边补采地面，修正中部约 0.36 米的悬空。
- 城市版本 `88cde481feda` 的 315 个区块中，更新 `-5_2`、`-5_3` 两块及相关流式资源。独立解包检查近景、中景、远景和碰撞数据，118 个轮廓均可匹配，旧轮廓均已退出。最近的新楼脚距原车道约 1.30 米，距路肩约 0.95 米。
- 演武大桥北岸仅在陆侧调整低洼地面。以 1 米间距比较新旧地形，在改动区离岸向内至少 5 米的样点中，高度低于 0.12 米的样点由 1,678 个降至零，最低值约 0.948 米。岸线距离场未改，临水边界仍受网格插值影响。桥面主线、北端和厦港原有 7 条街道、2 条步道的中心线高程抽检无变化。
- 新铺 14 段院车道、86 段步道和 42 段路侧人行铺装。中心线去重约 11.55 千米，含道路两侧及院内估绘段。3 厘米容差下，37 组连片通道均接上已有路网。沿线每隔不超过 20 厘米抽查，59,897 个采样点均落在通行铺面内。七层地表共 66,971 个三角面，投影面积合计约 12.71 万平方米。公共道路包 `roads-2498e25dc2af.gz` 保持原值。
- 铁路公园保留旧轨和枕木，在思明南路两幅车道外收住。过街步道轴线在车道面下约 10 至 14 厘米，10 条过街色带在车道内。两幅车道间的补面按路肩三角形限制顶点高度，在最陡斜切处另校正三个点。复查与路肩相交的 9,759 个角点，补面至少低于路肩 8 毫米，补面顶点至少高于地形 8 毫米。
- 坡道沿地形布置 22 段共 308 级踏步，步道和院路旁增设 63 盏灯、23 张座椅及 273 处树位。另清掉原先压到鹭江道的旧花坛和两棵树，更新树影。扩展区域内的 599 个树干中心均避开楼体、院路和道路。
- 全岛 31,544 个落地普通体量与实装 196,373 个车道面、219,659 个路肩面、782 个服务路面逐档比对，近景、中景、远景和碰撞档均无接触。另对 254,306 个近景和 123,906 个中景支巷面复查，未发现街巷穿楼。单独绘制的地标与高架不在这项统计内。

## 复现与维护

分栋和退换记录在 `src/ordinary-surveys/xm-042-minzu.json`。院落多边形、思明南路接缝控制点、设施和踏步在 `tools/data/minzu-courts.json`，复查线在 `tools/minzu-lanes.json`。中缝依赖当前道路包。改变路肩或地形后要重新生成铺面、复核三个控制点及下列检查。只需复查已提交的部署资源时，可跳过首条生成命令。

```sh
python3 tools/prepare-xiagang-paving.py
node tools/check-minzu.mjs
node tools/check-xiagang.mjs
node tools/check-island-crossings.mjs
node tools/check-island-road-network.mjs
node tools/check-huandao-corridor.mjs
node tools/check-island-commerce.mjs
node tools/check-city-night-lighting.mjs
node tools/check-shapowei.mjs
python3 tools/check-residential-alleys.py
work=$(mktemp -d)
node tools/check-island-footprints.mjs --city-block-source="$work/city.json" --authored-bodies="$work/authored.json"
node tools/check-island-footprints.mjs --before-ordinary-surveys --city-block-source="$work/pre.json"
python3 tools/check-ordinary-building-surveys.py "$work/pre.json" "$work/city.json" --baked
for part in drive shoulder service
do
  python3 tools/audit-island-clearance.py "$work/city.json" --surface "$part" --ledger "$work/$part.csv"
done
python3 tools/audit-island-alleys.py "$work/city.json" "$work/alleys.csv"
```

本轮检查覆盖实包几何、本地渲染和静态构建。未验证实体手机帧率、登录后的线上飞行和全岛逐路通行。
