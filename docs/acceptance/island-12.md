# 全岛-12　厦港的街巷、校舍与公路洞口

厦门时间 2026 年 12 月 31 日。基线为第 38 版 `55f68f1`，本次城市分块版本为 `102a20e47387`。全岛复查道路与楼脚的关系，手工修改集中在岛内西南部。

## 低空复查

| 机位 | 观察位置 |
|---|---|
| [演武大桥接成功大道](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1436&weather=clear&cam=-4496,67,3884,0.9928944,-0.5802469,0,45) | 从海侧观察四段高架桥面和两侧较低的地面道路。此处于第 41 版补接。 |
| [思明小学](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=xiagang-schools&time=1556&weather=clear) | 沿架空运动场看两片篮球场、栏杆开口、下地台阶、校舍之间的庭院和思明南路 |
| [蜂巢山路](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=fengchaoshan&time=1525&weather=clear) | 从坡脚往上看临街立面、人行道、巷口和后排红瓦屋 |
| [公路洞口](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=xiagang-portals&time=1607&weather=clear) | 左侧铁路文化公园的旧隧道独立保留，中间和右侧的公路各接一座拱形洞口 |
| [华侨中学](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1509&weather=clear&cam=-4048,113,3754,0.5867336,-0.3827888,0,48) | 体育场西侧的院路、下方台阶和北侧沿坡长楼 |
| [街区总览](https://inxiamen.bluepigeon0715.chatgpt.site/?tour=free&time=1430&weather=clear&cam=-4514,198,3898,1.1604124,-0.5392732,0,49) | 沿高架检查匝道合流、桥下树木及两侧楼栋间距 |

## 实景依据和边界

- 工程坐标以米计，X 向东、Z 向南。核查框 X −5100 至 −3460、Z 2920 至 4550，约 2.67 平方千米。按可辨屋脊和檐口分绘重点街坊，核查框内没有逐户核实。
- [Esri World Imagery 的原片元数据](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/0/query?objectIds=5270018&outFields=*&returnGeometry=false&f=pjson) 对应 Vantor Vivid Advanced LG04，拍摄于 **2025-03-20**，标称分辨率 0.34 米、位置精度 8.47 米。这是本轮可核实、覆盖全框且能分辨单体的最近时相。本轮提交保留重绘的几何与来源说明。
- 用 [Sentinel-2 L2A 50RPN](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a) 2026-11-30、2026-12-03 的 10 米真彩及 20 米场景分类核对五处街区。中心为 (−4330,3940)、(−4540,3650)、(−4120,3650)、(−3940,4000)、(−4410,3230)。12 月 8、13、18、20、23、28 日后续样本受云影响。该尺度仅供街区格局参考。
- 楼高、楼层、树下巷线、台阶、球场标线、立面和洞口细部含估绘。公路建模至可见入口与内衬，未复原地下全线，未变更行车导航、匝道限行或校内通行规则。模型净距不代表实地测量值。未核实最新门牌、工地状态或卫星影像之后的逐栋改造。

## 修改与复验

- 退出 12 个旧轮廓，其中 3 个楼角退让后保留主体。按屋脊、楼翼与独立附房建立 167 个体量，普通体量净增 158 个。两个分块 `-5_3` 和 `-4_3` 同步更新近景、中景、远景、碰撞、屋顶与地表。17 个长楼体量采用内退窗带、立柱、层间挑檐及屋顶楼梯间。修复了屋角裁切产生极短边时整片屋面丢失的问题。
- 民族路两处和寿山路一处旧墙角，与按项目实宽绘制的街面边界净距约 0.78 米。按实际三角网复验沙坡尾西北街坊 24 条、北侧 55 条巷道，补齐西北侧 10 处共约 14.04 米的断铺。以 3 厘米边界容差检查，两组中轴均连续。
- 新增铺面按地形三角形分切，含院内车行道、人行道、步道、路缘、硬地和树池。90 段复查线去重后约 5.94 千米，含校内和楼间的估绘路径。28 组铺面均接上原有路网。模型中 71 个新树位避开通道和楼脚。对比第 38 版，原有静态树位减少 14 处，增加 71 株院落树。最终静态树清单与第 40 版逐项相同。其中一棵树的树干距高架车道约 1.41 米，树冠半径却达 5.7 米。沿民族路回看时能看到树冠穿出桥面侧缘。第 40 版已移除这棵树并更新树影，另在专项检查中保留两处高架边的树位回归测试。
- 两条匝道与分幅主路保持各自的道路记录和朝向。匝道中部宽 5.55 米，接入段收至 4.2 米。按 5 毫米边界容差，对两条匝道中间 2.9 米宽带抽检 27,434 点，对两幅主路抽检 16,489 点，均有实铺覆盖。公路与旧铁路洞口分开登记。
- 第 41 版将演武大桥的四条独立桥面接入成功大道。参照上文 2025-03-20 的实景分幅，修正原来两条匝道共用同一端点、桥面避让范围过大导致断开的情况。以安装包 `roads-2498e25dc2af.gz` 核查四条连接段，合计约 1,100.18 米。演武侧逐幅对齐横断面，陆侧主路接线含肩宽 8.3 米，匝道接线含肩宽 4.2 米。桥段中间 2.9 米宽带的 121,000 个采样点均有路面。复验中消除了 7.25 平方米的路肩重叠，三对相邻桥面含肩净距至少约 0.39 米。演武侧车道同高，路肩外缘较车道低 2.6 厘米。高程、纵坡、匝道细部为模型估算。未改变车辆导航。
- 处理桥头时将旧高架片段与地面路按来源和层级分开。清除两片覆盖车道线的旧面，恢复北侧地面路西端约 81.86 米。两条地面路模型长约 318.28、290.51 米。沿中央 8.5 米宽带抽查 66,968 个点，路面完整。此项与上面的桥面分开检查。
- 全岛 31,450 个落地普通建筑体量与安装包的 196,373 个车行面、219,659 个路肩面、782 个服务路面逐档复查，近、中、远景和碰撞档均为零接触。另对近、中景支巷复查，未发现压楼。手工地标、架空桥梁和所有现实道路不包含在这项全岛统计里。

## 复现

从仓库根目录运行。修改桥面线形后，依次运行 `node tools/pack-streets.mjs` 和 `node tools/pack-courts.mjs` 更新道路及院落依赖。铺面源在 `tools/data/xiagang-courts.json`，回归采样线在 `tools/xiagang-lanes.json`。生成工具需要 NumPy 和 Shapely 2.1 或以上版本。只改铺面时重跑下列首行并检查三个生成文件。改楼体、地形或道路后应另外按[项目验收索引](README.md)更新受影响的分块、路面、院落和树影。

```sh
python3 tools/prepare-xiagang-paving.py
node tools/check-xiagang.mjs
node tools/check-huandao-corridor.mjs
node tools/check-island-commerce.mjs
node tools/check-island-crossings.mjs
node tools/check-island-road-network.mjs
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
```
