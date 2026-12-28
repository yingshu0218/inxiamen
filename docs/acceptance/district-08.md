# 全岛-08、街巷-09、天空-02 · 嘉福花园、桥南长棚与分层云

2026 年 12 月 28 日（厦门时间）。以第 28 版 `a1daa05` 为对照，第 29 版的城市分块标识为 `269f2626a7f5`。站内机位沿用原站点的访问权限。

## 天空-02 · 中层云和高空冰云

[接近垂直仰视](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1444&weather=cloudy&cam=-3200,504,3800,0.2792527,1.553343,0,78) · [云间侧光](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1443&weather=cumulus&cam=-3200,1600,3800,0.2792527,0.1745329,0,69) · [午后迎光](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1649&weather=cloudy&cam=-1545,1830,2823,-1.6755161,0.2617994,0,66) · [无云](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1444&weather=cloudless&cam=-3200,504,3800,0.2792527,1.553343,0,78) · [随机天气](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1443&weather=random)

中层云在三维空间内随风平移。每步先按云量和高度排除空区，再用细尺度噪声改变边缘密度，向太阳或月亮方向前探 135 米，估算相邻云团的遮光。视线接近地平线时逐渐减弱细节，减少远处条纹。高空冰云沿风向加入细丝。沿用已有体积数据、视向缓存和无云时的空缓存。未增加采样器或改动天气菜单、实况来源、随机权重。模拟云形只用于画面表现。

## 全岛-08 · 建筑与树位

[长棚入口](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1411&weather=cloudless&cam=-1813,14,-8037,-0.8552113,-0.1396263,0,52) · [场坪全景](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1410&weather=cloudless&cam=-1820,130,-8020,-0.7679449,-0.7330383,0,58) · [嘉福花园](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1411&weather=cloudless&cam=-1669,166,-8115,0.0872665,-0.9599311,0,54) · [各栋机位和时相](district-08-buildings.csv)

- 退下 28 个旧体量，按屋脊、间断和立面投影绘制 97 个体量。全域普通体量从 38,511 增至 38,580。近景质心在岛内的普通落地体量从 31,015 增至 31,080。315 个分块中有 8 个发生变化。新轮廓在近、中、远景和碰撞层一致，未与邻楼发生新增面积交叠。
- 嘉福花园北侧分绘 78 个红瓦屋面，拆开原来连成一片的西侧楼翼，保留横巷。94 号测绘楼门仍对应原墙段，体量序号 1219 调至 1291。502 处门前铺装按原墙线重新关联，轮廓摘要一致。
- 厦门大桥南侧场坪的 3 处实心体量改为 4 片长棚。模型采用 7.25 米顶高，近景有檐板、横梁和柱脚，中景保留立柱，远景保留棚盖。80 根柱子的近景柱脚距实际支巷路面最小 0.546 米，中景柱身最小 0.677 米。对有支巷穿过的前两片，路面至横梁底的保守净高约 5.76 米。飞行碰撞仍以整片屋面的最高点为准，棚下没有开放给飞机穿越。
- 在嘉禾路、枋湖北二路、仙岳路、文兴西路、莲前西路等位置改绘 15 个体量。金山路等处保留塔楼和铺装，清退树带、操场及通道上的误绘体量。模型清退不代表现实建筑发生拆除。
- 在本轮核过的高分辨率原片中筛选连续绿斑，避开楼脚、道路和既有树位。新增候选 836 处，实际显示 808 处，另有 2 处随旧楼撤下恢复。修正冲突和棚下树位后，院落记录减少 54 处，重打 6 个院落包。岛内两类树位记录共 295,989 条，净增 756 条。既有 16 处重复坐标未增加。重烘 4096 × 4096 地面阴影。按树心、实际路面高度和 1.05 倍树高核查，普通楼体、近中景支巷、主车道、服务路和路肩均为零交叠。枝叶边缘仍可能擦碰。
- 低空相机在特定角度出现树冠倒置。树片现在直接取世界竖向在屏幕上的投影，接近垂直俯视时渐变到屏幕竖向，树根按图集底部透明边距下移。使用桥南 14 米、22 米机位和滚转视角复核。

## 街巷-09 · 铺装与交面

嘉福花园新增 4 段院内车行支巷（996.93 米）和 7 段步道（736.49 米），合计 1,733.42 米。11 段中心线全部落在近景的同一片连续铺装中，检查容差 5 毫米。中景保留 4 段车行支巷。枋湖北二路及莲前西路附近两段调整弯折点，保持首尾接点。显示街巷共 162 个分片、7,470 条记录，主路包 `roads-ecbf16508fbe.gz` 保持原样。没有把院内巷道加入过境车辆的寻路图。

| 普通落地楼体与显示街巷 | 第 28 版 | 第 29 版 |
| --- | ---: | ---: |
| 近景交面候选 | 342 | 327 |
| 中景交面候选 | 320 | 305 |
| 近景交面面积（平方米） | 23,187.44 | 19,722.82 |
| 中景交面面积（平方米） | 22,343.56 | 18,927.00 |

初稿两条改线在相邻的 3 处旧楼边产生约 20.76 平方米近景交面。修正弯折点后，两层均清除[同一批 15 项](district-08-alleys.csv)，没有新增或扩大交面。近、中层不可相加。另有 195,959 个主车道、782 个服务路、218,429 个路肩有效三角面，岛内普通落地体量在四层均无交面。手工地标不计入该统计。

[剩余 327 项](district-08-remaining.csv)按近、中层交面较大值排序，含 14 处测绘楼门。架空廊、檐下通行和影像遮挡需要地面信息。屏幕投影重叠不能直接判定道路阻断。

## 依据与边界

在 [Esri World Imagery 图层 0](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0) 按各轮廓、路径的实际范围核查 `SRC_DATE`、`SRC_DATE2` 和影像覆盖。下表为 Vantor 原始拍摄日期，影像标称分辨率 0.34 米，标称定位精度 8.47 米。坐标按项目的局部米制近似转换。与原片匹配的范围仅限下列地块及巷线。

| 原片日期 | 影像 | 范围 |
| --- | --- | --- |
| 2025-03-20 | LG04 | 嘉福花园北侧、桥南场坪、11 段新增支巷及 496 处新增树位 |
| 2025-01-19 | LG02 | 枋湖北二路两段浅色屋盖和旁侧支巷、仙岳路北侧 30 处新增树位 |
| 2025-08-06 | LG03 | 嘉禾路、仙岳路、金山路、文兴西路、莲前西路所列楼体及其余 282 处新增树位 |

上表为本轮能核实到的楼栋尺度时相。楼翼分界、被遮挡墙线、建筑高度、用途、树种和棚柱位置均为估绘，未核实原片之后的改造或拆除。街巷距离、柱脚间距与净高仅为模型量测值。

## 复查命令

```sh
out=$(mktemp -d)
node tools/check-island-footprints.mjs --city-block-source="$out/city.json"
node tools/export-island-groves.mjs "$out/stems.bin"
node tools/pack-courts.mjs --check
python tools/audit-jiafu.py
python tools/audit-island-groves.py "$out/city.json" "$out/stems.bin"
python tools/audit-island-alleys.py "$out/city.json" "$out/contacts.csv"
for surface in drive service shoulder
do
  python tools/audit-island-clearance.py "$out/city.json" --surface "$surface"
done
python tools/prepare-island-shade.py "$out/city.json" "$out/stems.bin" "$out/shade.webp"
cmp public/scenery/island-shade.webp "$out/shade.webp"
npm run test:surveys
npm run test:regression
npm run build
```

画面对比采用本地 WebGL 2、固定厦门时间 2026 年 12 月 28 日。站内太阳位置按访问日计算，随机天气也会重新抽取。未做移动真机帧率测试或全部航迹逐帧复核。
