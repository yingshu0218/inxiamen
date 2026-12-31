# 鹭岛飞行

在厦门驾驶轻型飞机环岛观光，跟随直升机沿海低飞，或乘波音 787-9 进近、着陆并滑入高崎机场。可从地图前往厦门本岛、鼓浪屿和周边地标。游戏地图、模型、灯光和音效均在本机运行。

## 安装与运行

使用支持 WebGL 2 的浏览器。开发环境需要 Node.js 22.12 或更高版本及 npm。

```sh
npm ci
npm run dev
```

构建静态包使用 `npm run build`，预览使用 `npm run preview`。macOS 安装 Python 3 后可双击 `开始飞行.command`。启动器会在源码更新后重新构建。仅复用同一目录下由启动器开启的 5187 服务。端口已被其他服务占用时会另选空闲端口。

飞行时按 **M** 打开地图，**P** 切换自动驾驶，**C** 切换视角，**F** 进入或离开自由移动，**Esc** 暂停。自由移动使用 **WASD** 或方向键平移、**E / Q** 升降，拖动画面环顾。直达参数包括 `?tour=787`、`?tour=787-full`、`?tour=campus-overview` 和 `?tour=gulangyu`。

大厅点「直升机低飞」，或访问 `?tour=helicopter&time=1615&weather=cumulus`，可跟拍「鹭岛 01」。从沙坡尾外海沿演武大桥、白城、曾厝垵飞行，经鼓浪屿和鹭江返回。**C** 在机外、迎面和机头航拍之间切换，可拖动环顾、滚轮或双指缩放，双击回正。默认一圈约 10 分 53 秒，独立巡游时可选 1×、2× 或 4×。也可以从「航线图 → 观看飞机」跟拍正在飞行的直升机。模型和[模拟观光环线](docs/acceptance/helicopter-01.md)为游戏原创。

在城市地图搜索「世茂双塔」，可从海上看两座帆冠。在「演武大桥」的机位列表可切到塔顶、裙楼或滨海街区。也可直接访问 `?tour=shimao&time=1554&weather=cumulus`、`?tour=shimao-crown`、`?tour=shimao-podium` 或 `?tour=shimao-east`。

想近看岛内楼群，可在城市地图搜索「高林塔楼」「筼筜湖南岸」或「枋钟路住宅」。[六处高楼机位与逐栋记录](docs/acceptance/island-14.md)附低空视角和影像日期。

点击时间打开「时间与天气」。选择「无云」可清空所有云层。「随机天气」每次抽取另一种手动天气，结果会保持到下次选择。需要随飞行时间变化时，选择「自然演变」。直达链接可加 `&weather=cloudless`、`&weather=cumulus` 或 `&weather=random`，随机结果会写回当前链接，方便分享同一机位。

从地图进入「观音山南」后，可在塔埔路沿街低飞，切换积云、无云、中雨或傍晚，观察玻璃反光、树影和路面的变化。[直接查看各个机位](docs/acceptance/visual-31.md)。

## 地图、模型和音频来源

- 地形使用 Copernicus GLO-30，包含经过修改的 Sentinel 数据。道路、岸线和建筑轮廓包含 © OpenStreetMap contributors、OpenMapTiles 与 OpenFreeMap 数据，建筑还参考 CMAB 和 Overture。[地理来源与许可](public/geo/credits.json) · [场景和地标来源](public/scenery/credits.json)
- 在城市地图搜索“观音山南”或“塔埔路”，可从南侧查看楼群、庭院和楼间支巷。[观音山南与前埔池畔复查](docs/acceptance/district-09.md)列出机位、实际影像时相和估绘范围。
- [东渡与自贸片区港口](docs/port-yards.md)记录了七段岸线、仓储与装卸区的影像时相、测绘范围和复查方法。
- 787 模型、引擎、反推及轮胎声源自 FlightGear 787-9。客机空中航程参考高崎 05 跑道公开进场、进近航图，地面滑行按游戏场景模拟。[模型与音效上游](https://github.com/IskenderWang/787-family/tree/02626b5b659d89b9399943ee167bbb0b46f0c871) · [作者](public/aircraft/787/Authors.md) · [GPL 2 许可](public/aircraft/787/LICENSE) · [可编辑模型、原始贴图及转换脚本](public/aircraft/787/model-source.tar.xz)
- 客舱广播使用游戏自写词和 Kokoro 合成语音。《鹭岛登机》《海湾归航》为游戏原创编配，钢琴采样来自 Alexander Holm 的 Salamander Grand Piano，吉他采样来自 Meta Steel Guitar。游戏亦保留《鼓浪屿之波》《假日时光》《蓝天白鹭之歌》《きっとまたいつか》的器乐编配，项目内未找到这四首的发行授权凭证。[Kokoro 中文](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) · [Kokoro 英文](https://huggingface.co/hexgrad/Kokoro-82M) · [Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano/tree/3382bf9496bba2486f5ab0de55a264d1dfc38404) · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) · [Meta Steel Guitar CC0](https://github.com/facebookincubator/Meta-open-sound/blob/514c926efecdb3c7812bf00eedf8e5c8d61dd681/systems/instruments/meta-steel-guitar/LICENSE)

地图和近景是游戏重建。馆舍开放、交通安排和通行权限以现场为准。

## 回归与验收

按[回归说明](docs/acceptance/README.md) 安装 npm 和 Python 依赖后，运行 `npm test` 检查飞行、渲染、分块和道路。修改场景或资源加载时运行 `npm run test:regression`。完整离线检查使用 `npm run test:all`。

## 数据制作

路网和天际线由 `node tools/pack-streets.mjs` 和 `node tools/pack-skyline.mjs` 生成。工具在 gzip 前按字节重排适合压缩的字段，并逐字节复核解码结果。更新路网后同步运行 `node tools/pack-courts.mjs`，最后更新启动包。提交前核对清单指向的文件，移除已被替换的构建产物。

修改地形、地表覆盖、道路、海湾、远景建筑、人工树冠、植被禁种区或树木生成逻辑后，先更新对应的底图数据，再运行 `node tools/pack-launch.mjs` 和 `node tools/check-launch-base.mjs`。将 `src/streaming/launch-base.json` 和它引用的两个 `public/geo/` 压缩包一起提交。启动时会核对地形、道路、海湾和天际线的资源版本，缺包或版本不符时会读原始数据。只改种植规则和人工布点时，资源文件名可能保持不变，仍需重新生成。

正常开发和构建直接使用仓库里的离线素材。数据制作脚本与依赖见 `tools/`，矢量输入、地形采样和回归夹具在 `tools/data/`。原始测绘元数据沿用各来源字段。查阅旧版机位、截图和测绘记录，请使用[历史验收与测绘索引](docs/acceptance/history.md)。
