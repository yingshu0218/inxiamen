# 沙坡尾-01　避风坞两岸、大学路和艺术西区

2026 年 12 月 30 日（厦门时间）复查。以站点第 37 版、GitHub `06ec0a55` 为基线。工程坐标以米计，X 向东，Z 向南。

## 从水面复查一圈

沿[内坞](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=shapowei-inner-basin&time=1535&weather=clear)飞向双塔，左手边是[大学路临水店屋](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=shapowei-quay&time=1540&weather=clear)。顺着栈道看屋顶、檐下、店面和巷口。到坞尾后转向[艺术西区](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=shapowei&time=1535&weather=clear)和[厂院入口](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=shapowei-court&time=1518&weather=clear)，查看门架下面的通道，再绕到[南岸仓库](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1230&weather=clear&cam=-4195,70,4265,-1.5810524,-0.3078259,0,49)。从[坞口](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1542&weather=scattered&cam=-4570,125,4435,0.9587556,-0.3564251,0,49)和[上空](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1234&weather=cloudless&cam=-4330,508,4304,0.0,-1.5688278,0,48)复看岸线与水道。大学路店屋和厂院是本轮新增的城市地图入口。

## 影像和推断范围

- 核查框 X −4590 至 −4050，Z 3970 至 4540，约 0.308 平方千米。[Esri World Imagery 原片记录](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0) 5270018 覆盖全框。Vantor Vivid Advanced LG04 原片拍摄于 **2025-03-20**，标称分辨率 0.34 米，定位精度 8.47 米。按屋脊、色差和街巷分栋，局部查看 19 级瓦片。放大级别没有单独可核的拍摄日。
- [Earth Search 的 Sentinel-2 L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a) 50RPN 覆盖全框。对照 2026-11-10、11-30 和 12-03 的 10 米真彩与 20 米场景分类。西侧旧围护附近两点（−4430，4180）与（−4425，4200）在 11-10 和 12-03 均落在水类格，保留坞口通水。12 月 8、13、18、20、23、28 日中心区有云。未据此认定西侧工程已完工或投用。
- 可辨楼顶和场地布局沿用 2025 年细图。层高、被遮挡的院落边界、门窗、遮棚、店面颜色、树种及设施位置含估绘。车位和舟艇为场景示意，未核实实际商户、当日停放或现场通行条件。

## 本次修改与独立复验

| 位置 | 处理和复验 |
| --- | --- |
| 北岸至坞尾 | 临坞店屋 35、大学路东侧 8、坞尾转角 10、民族路巷尾 3、坞口 4 个体量。沿岸分开做坡顶、平顶、屋顶附房、窗框和雨篷。55 条旧步巷的中心线并集 3331.76 米，补 27 处巷口铺面约 100.18 平方米，留出 3 个孔洞。按 3 厘米接缝容差，原缺少铺面的 52.86 米中心线已补齐，按全宽算覆盖 99.75%。 |
| 南岸和厂院 | 仓库 8、厂房 13、艺术西区附房 16 个体量，保留原红顶厂房和天台馆。清退覆盖入口的 35102 号旧楼，门架离最近楼脚约 9 米。调整坡地门楣、雨篷高度与相邻楼体的间距。一处高檐在巷边上方约 4 米处投影伸入约 0.026 平方米，楼脚让开通道。 |
| 地面与道路 | 七类地面及巷口衔接投影合计约 83,601 平方米，含楼下铺面和道路衔接部分。沿地形三角形切分。补大学路接头，两端搭接处采样高差最大约 7.2 厘米。重排 14 排共 214 个车位，复核所画车位没有压住楼脚、道路、树池或水面。新增 156 株树、5 段棚顶、11 顶伞和 9 处座凳。 |
| 岸线 | 两段石堤、三处下水阶和 11 艘坞内泊船。南岸向陆侧 4 米的平行线上，原约 144 米低洼段从低于 1 米改为工程高程 2.53 至 2.57 米。船体均在水内，坞内减弱外海风浪。 |
| 分块与避障 | 97 个手工体量各登记一个轮廓，不叠加近中远三档。城市清单 `faad8585d4d5` 的 315 块中仅四块改变楼体记录。撤下 51 个旧轮廓，其中 2 个裁切后重新装入，每档 784 → 735 条。碰撞记录 809 → 759 条，多出的 1 条为原轮廓内的子件。北岸原 138 栋样本中 16 栋换手工体量，122 栋保留校验。复核新旧楼脚、步巷、厦港手工道路、栈道、院坪与水面无误压。 |

## 工程复查

先按[环境说明](README.md)安装依赖，在仓库根目录运行以下命令。专项检查同时构建三档建筑，验证楼脚落地、入口净空、船体、树位、索引、三角形朝向和巷口面积。

```sh
work=$(mktemp -d)
node tools/check-shapowei.mjs
node tools/check-island-footprints.mjs --city-block-source="$work/city.json" --authored-bodies="$work/authored.json"
node tools/check-island-footprints.mjs --before-ordinary-surveys --city-block-source="$work/pre.json"
python3 tools/check-ordinary-building-surveys.py "$work/pre.json" "$work/city.json" --baked
python3 tools/check-residential-alleys.py
node tools/check-island-links.mjs "$work/faces.json"
```

改岸边地形后先用 `node tools/pack-terrain.mjs`、`node tools/prepare-streamed-streets.mjs` 与 `node tools/pack-streets.mjs` 更新地形和路面。城市、楼顶、院落和远景须随地形与楼体数据重新生成。复查铺面与阴影输入时，`node tools/export-island-alleys.mjs "$work/streets.bin" . "$work/floors.gz"` 会跳过原有的补画层。`node tools/export-island-groves.mjs "$work/stems.bin"` 导出树心。地面方向和树荫沿用[全岛-11 的影像缓存和流程](island-11.md)，阴影命令末尾加 `--authored "$work/authored.json"` 纳入沿岸手工楼体。

本地核查包含沙坡尾专项、城市分块、住宅屋顶与步巷、普通楼测绘、双塔、场馆标识、岛内路网、交叉口和道路衔接。道路检查覆盖 156 个有铺面数据的分区，共 153,598 个路面三角形。发布构建入口依赖 1,215,295 字节，最大单个脚本 435,997 字节。未重跑全仓测试或实体手机性能测试。

对照帧由本地 WebGL2 软件渲染，使用固定日期、相同机位、时间与天气。为便于比较，常规对照关闭实时近景阴影、缩短远裁剪距离，省去飞行器与界面。部分帧早于最后的车位线、雨篷和门架文字微调，厂院及艺术西区另复拍。实际帧率、远景和光影随设备与日期而异。
