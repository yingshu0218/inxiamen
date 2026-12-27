# 全岛-07、绿化-01 · 山麓街巷与岛内林地

2026-12-28（厦门时间）。对照第 27 版 `86d3f4b`，城市分块由 `76bb38fe83f7` 更新为 `91eec8c3a4b4`。[山麓住宅](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1414&weather=cloudless&cam=-817,215,4525,0.0523599,-1.0297443,0,63) · [垂直看巷道](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1414&weather=cloudless&cam=-740,495,4386,0.0,-1.553343,0,63) · [水库林缘](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1450&weather=cloudless&cam=-760,490,4640,0.4363323,-0.7679449,0,63) · [吕岭路街角](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1414&weather=cloudless&cam=6042,257,-288,-0.122173,-1.0995574,0,63) · [安兜社弯道](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1414&weather=cloudless&cam=687,120,-4571,0.0523599,-0.9250245,0,63)。站内机位沿用原有访问权限。

## 全岛-07 · 建筑、道路与院落

在曾厝垵西北山麓按可见屋面和间隙补入 208 个体量。当地坐标 X −1000 至 −450 米，Z 4000 至 4755 米。10 个体量按屋脊方向做双坡屋顶。其余采用平屋顶。楼高为 3.6 至 16.8 米的模型估值。西侧临路房前留出小院，东侧按屋排布置横巷。地表图集增加一块 512 × 858 米的院落、铺装、树池与林缘分区。临路树下着色依据现有树位，不重复种树。

- 新增 **25 段、3,280.58 米**。其中 22 段步道宽 1.6 米，3 段院内车行支巷宽 3.6 米。实测近景铺装并集对所有新中心线的差集为空，计算容差 5 毫米。另每隔不超过 0.24 米抽查 13,707 点，未发现漏铺。与原路面合并后属于同一片连通铺装。中景保留 3 段共 522.54 米的车行支巷，步道按原有显示距离在近景出现。未向穿行车辆的寻路图添加路线。
- 首次独立复查发现两段步道沿既有车道重复铺设。已撤掉原第 17、21 段，并将第 10 段伸入主路的长度从 33.29 米缩至 0.33 米。复验 162 个分片共 7,459 条显示街巷，每段新巷只收录一次。主路包 `roads-ecbf16508fbe.gz` 保持不变。
- [逐项复查表](district-07-alleys.csv)记录了其余 9 个原轮廓。吕岭路、塔埔路、安兜社与金尚路附近 4 处改绘为 7 个体量。安兜社巷线弯折绕开屋面，两端接点保留。五石路、塔埔路、钟宅西三路和莲前西路附近 5 处缺少屋盖依据，撤下误绘体量。撤下模型不代表现实中的建筑刚刚拆除。
- 全域常规体量从 38,305 增至 38,511。以近景质心在岛内且无抬高基底筛选，岛内落地体量从 30,809 增至 31,015。重新对应 502 个门前铺装索引。对 315 个分块解包复核，215 个新增或改绘轮廓在近、中、远和碰撞四层一致，未与其他普通体量产生新增面积重叠。普通住宅的窗楣、阳台和墙脚按距离减弱细纹。主路轮迹按实际车道布局分布，支巷按铺装宽度绘制路缘和接缝。

| 岛内普通落地体量 | 第 27 版 | 第 28 版 |
| --- | ---: | ---: |
| 近景支巷交面候选 | 351 | 342 |
| 中景支巷交面候选 | 329 | 320 |
| 近景交面合计（平方米） | 25,134.97 | 23,187.44 |
| 中景交面合计（平方米） | 24,291.09 | 22,343.56 |

两层均消除同一批 9 项。没有增加或扩大交面。近中景不能相加。[余下 342 项](district-07-remaining.csv)按两层中较大的交面排序，沿用第 19 版复查号和原片时相，体量号按本版重排。14 项涉及带编号的楼门。阴影、架空通道、廊架与连续屋盖需要地面信息，保留候选，不能由投影交面推定地面堵塞。另查主车道、服务路和路肩共 195,959、782、218,429 个有效三角形，岛内落地普通体量在四个层级均无交面。手工地标不计入这项统计。

## 绿化-01 · 林带、树冠与地面阴影

- 在岛内既有山林间隙补树，保留空地和水面。以 10 米像元为单位，三景中至少两景同时满足 SCL 等于 4、近红外原始值大于 1460、`(B08−B04)/(B08+B04+1) > 0.49`。收缩一圈后选模型标高 34 米以上的非水面格。只在 35 米内已有至少五株树、距最近原树 12.9 至 22 米且离现有楼面和道路至少 9 米的位置取样。山脚另按 0.34 米影像可见的紧凑绿斑选点，避开檐墙和巷线。
- `hill-canopies-1ca2d4b7e10d.bin` 存 10,460 个候选。经场景原有的禁种范围筛选，实际新增山林 9,292 处、山脚 886 处。树位、树种、树高都是近似表现。清退键 346 个，路面预留另避让 4 处。撤下旧轮廓后原有 1 处树位恢复。常驻与院落两类记录从 285,404 增至 295,233，净增 9,829。
- 独立复验将树心处路面高度改为按三角面精确插值，树高保留 5% 余量。初稿残余 20 处，经修正后，楼体、近中支巷、主路、服务路和路肩六项均为零。旧几何按相同标准为 334 处。计算范围为树底下 2 米至模型树高的 1.05 倍，楼体另查屋面上界。检查针对树心，不能排除所有枝叶擦边。
- 侧视保留树干，俯视向树冠过渡，日照改变亮面，远处减弱高光。单张 4096 × 4096 遮蔽图在岛内每像素 5 米，按体量和树位重烘。岛外原有明暗场重采样到较低密度。地形和街巷共用坐标换算，地形材质不增加纹理槽。

## 影像依据

[Esri World Imagery 图幅查询](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?geometry=118.118,24.441&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false&f=json)。按 Vantor 源足迹的 `SRC_DATE` 与 `SRC_DATE2` 核对。山麓 LG04 标称分辨率 0.34 米，标称定位精度 8.47 米。房屋墙脚、屋檐投影、层数与遮挡下的支路只能估绘。调查序号仅用于模型追踪。

| 原始拍摄日 | 图幅 | 采用范围 |
| --- | --- | --- |
| 2025-01-19 | LG02 | 钟宅西三路附近 2020、2035 两项 |
| 2025-02-11 | LG01 | 安兜社与金尚路附近 2011、2057 两项 |
| 2025-03-20 | LG04 | 208 个山麓体量、巷道及地表分区主体 |
| 2025-08-06 | LG03 | 山麓分区边缘、吕岭路等处 2002、2006、2012、2019、2030 五项 |

另核对 Copernicus Sentinel-2 L2A 50RPN 的 [2026-11-30](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_50RPN_20261130_0_L2A)、[2026-12-03](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_50RPN_20261203_0_L2A)、[2026-12-08](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2C_50RPN_20261208_0_L2A) 红光、近红外和场景分类。12 月 13、18、20、23 日影像受云影响，未据此推断建筑变化。10 米影像仅用于片区植被和大范围地表现状，无法确认单栋竣工、单株树位或巷道通行情况。本轮调查原片未打入站点。

## 复查与重建

在项目根目录下执行，Python 需安装 NumPy、SciPy、Shapely 2.1、Pillow 与 rasterio。林地候选、屋面与巷线作为调查源保存在库内。以下命令可复核实包，并重建遮蔽图供字节比对。

```sh
out=$(mktemp -d)
node tools/check-island-footprints.mjs --city-block-source="$out/city.json"
node tools/export-island-groves.mjs "$out/stems.bin"
node tools/pack-courts.mjs --check
python tools/audit-island-groves.py "$out/city.json" "$out/stems.bin"
python tools/audit-south-hillside.py
python tools/audit-island-alleys.py "$out/city.json" "$out/contacts.csv"
for surface in drive service shoulder
do
  python tools/audit-island-clearance.py "$out/city.json" --ledger "$out/$surface.csv" --surface "$surface"
done
python tools/check-lot-atlas.py
python tools/prepare-island-shade.py "$out/city.json" "$out/stems.bin" "$out/shade.webp"
cmp public/scenery/island-shade.webp "$out/shade.webp"
```

实包复查通过后另做 18 个固定机位的本地 WebGL 2 对比，包括入夜、垂直俯瞰、岛南海岸和密集住宅。抽查不能覆盖所有机型、飞行路径或移动设备帧率。
