# 鹭岛飞行回归与验收

从[项目根目录](../../README.md)运行。历史机位、截图、测绘和任务台账见[旧版资料索引](history.md)。请用当前构建复测计划交付的功能，并把旧版记录和本轮结果分开。

第 43 版的[厦门岛高楼与天际线](island-14.md)附六个机位、逐楼清单、影像时相和碰撞复查步骤。

第 42 版的[民族路、寿山路和铁路公园西段](island-13.md)附演武大桥北岸、鸿山脚下和旧铁路的低空机位、实景时相与道路接缝复查方法。

第 39 至 41 版的[厦港街巷、两校与演武大桥接线](island-12.md)附思明南路和蜂巢山路机位、楼脚净距、坡屋顶与巷道实铺复验方法。

第 38 版的[沙坡尾避风坞两岸、大学路和艺术西区](shapowei-01.md)附低空机位、影像日期、巷口复查结果和地面再生成方法。

第 37 版的[厦门岛地表、建筑、林地与滨水街巷](island-11.md)附地块覆盖、道路接续、两港实景依据和同机位复查方法。

第 36 版的[全局光照、云层与海面](visual-36.md)附同机位复查链接、日照计算和回归方法。

第 35 版的[岛内山地、林下层和花岗岩露头](terrain-01.md)附四组城市地图机位、影像覆盖日期和三种地形路径的复查方法。

第 34 版的[岛内建筑、支巷与地面](district-10.md)附[逐处复查表](district-10.csv)。前两版见[第 33 版的世茂双塔与滨水街景](twins-02.md)和[第 32 版的直升机巡游](helicopter-01.md)。地表光影见[第 31 版的幕墙、光影与庭院材质](visual-31.md)。地块测绘沿用[第 30 版的观音山南、前埔池畔与岛内街巷](district-09.md)。可按地名和交面面积筛选[已修位置](district-09-alleys.csv)和[待核清单](district-09-remaining.csv)。上一轮见[嘉福花园、桥南长棚与分层云](district-08.md)。

## 首次安装

建议 Node.js 24（最低 22.12）和 Python 3.12。仅开发或打包时用 npm 即可。核心检查会调用 Python 和 Pillow 读取离线海岸线，回归和测绘还需要地理依赖。完整组需要系统路径中可用的 `ffprobe`，可随 FFmpeg 安装。

```bash
npm ci
python3 -m venv ../inxiamen-geo
source ../inxiamen-geo/bin/activate
python3 -m pip install -r tools/geo-requirements.txt
npm test
```

以后打开新终端先激活环境。检查默认串行，每个子进程上限 420 秒。机器内存充足时可用 `CHECK_WORKERS=2 npm run test:all`。排查时先串行复现，尤其要区分渲染时间、异步加载等待与主机资源竞争。

| 场景 | 命令 | 覆盖 |
| --- | --- | --- |
| 开发自查 | `npm test` | 11 项，含 787 全程、航班观察、页面资源释放、启动进度、进入后分批加载、启动资源包、渲染预算、天文时钟、建筑分块、本岛路网和环岛路 |
| 提交前 | `npm run test:regression` | 43 个检查和道路审计。含核心组、[双塔造型与避障](twins-02.md)、[直升机航线与跟拍](helicopter-01.md)、[岛内平交口与接缝](roads-01.md)、[道路错位、重叠和断口](roads-02.md)、[客机外形与涂装](aircraft-01.md)、飞行与交通、天气和云层、场景切换、纹理、住宅轮廓、HTTP 及取消请求 |
| 测绘或地块变更 | `npm run test:surveys` | 高崎进近楼体、普通楼增量、会展下穿网格和道路审计 |
| 发布前离线回归 | `npm run test:all` | 自动发现 123 个可独立执行的检查，另加道路审计。其余 2 个辅助文件由环岛路主脚本调用，6 个专项脚本需要另备输入 |

以上组有重叠。后三组均先构建到新的临时目录，启动仅监听本机的随机端口预览，结束后关闭。`Logs` 行给出目录，内有逐项 `.log`、退出结果 `summary.json` 和构建清单 `build.json`。单项失败会让整组返回非零。临时导出的楼体、报告和构建不写回 `public/`。

全部通过后自动清理本次临时目录的 `dist/` 和可再生成的城市导出文件（`city.json`、`gaoqi-survey.json`、`ordinary-surveys.json`），保留日志、报告和构建清单。失败或中断时保留现场。如需复查成功构建，可用 `KEEP_CHECK_ARTIFACTS=1 npm run test:regression`。

[GitHub Actions](../../.github/workflows/verify.yml) 在拉取请求与推送到 main 时执行 Linux 回归和 macOS 启动器隔离测试，可手动勾选 `full` 改跑全部离线检查。Linux 作业上传检查日志与清单，保留 14 天。启动器测试使用临时工程和真实本机 HTTP，替代了 npm 构建和浏览器打开动作。单独复查时确保 5187 空闲，执行 `zsh -n 开始飞行.command && python3 tools/test-launcher.py`。

## 如何判断结果

- **首屏和图形**　[检查入口](../../tools/run-checks.mjs) 从 Vite 入口递归计算静态导入，限制大厅 JS 合计 1,250,000 字节，单个 JS 文件 500,000 字节，均按精简后未压缩大小。`build.json` 同时记录 gzip 估算。动态场景、地图、模型和图片需另看浏览器网络记录。`check-venue-signs` 检查纹理上限、重复标签和 UV 位置。
- **飞行与交通**　按当前班表检查高峰、跨夜间隔、备降、跑道与停机净空。分别核对两型客机的起落架、灯位、模型预算和几何复用。交通跟拍覆盖九类目标。天气检查包括环境贴图、昼夜切换和三种设备配置下的云层历史。
- **分块与切换**　取消测试在响应到达、读取正文与网格创建处核对行为。南湖、云海线、翔安和街道断面用实际耗时限制异步工作，队列停滞超过 4 秒或出现错误即失败。仍检查各自的地表、模型和几何约束。脚本循环次数不能换算成实机帧率。
- **建筑**　用相同代码和数据，单独关闭某组测绘规则并生成对照，再与正常导出比较。住宅检查核对替换后的轮廓、用途、高度、基底和专模占地。[小东山社](xiaodongshan.md)、[安兜社至林后社](andou.md)、[曾厝垵等四处街坊](island-villages.md)、[嘉禾路至高崎等四处](island-villages-08.md)、[仙岳路、沙坡尾等五处](island-villages-09.md)、[金尚路北段等六处](island-villages-10.md)、[枋湖、安兜等七处](island-villages-11.md)及[云顶北路、前埔等八处](island-villages-12.md)的楼栋与巷道检查覆盖近、中、远景及碰撞数据中的单栋轮廓、巷道净空及地面铺装。[住宅屋面](residential-roofs.md)还核对分色范围、网格回退、坐标取整和设备贴图上限。高崎和普通楼检查先比对正常导出和分块清单中的 `sourceSHA256`，再核对近、中、远景和碰撞。普通楼还核对 `city-stream` 的初始远景与碰撞源数据。浏览器实际加载 `src/streaming/skyline.json` 指定的预制包，其版本关联和读取另由 HTTP 检查覆盖。旧轮廓已由地标占用时要能对上原始记录，裁余部分被二次退役时要能对上后续测绘。对照导出仅用于本轮差分。
- **道路**　`audit-mainland-roads.mjs` 向标准输出写逐格 CSV，标准错误写诊断 JSON。近距离相向端点保留为候选，并记录端点是否也落在另一条道路的中间节点。判断断路还要核对层级、匝道和路口。审计有残留埋地或占水探针时会失败。

## 定位单项与回放

```bash
work=$(mktemp -d)
node tools/check-spatial-stream.mjs . --mobile
node tools/check-streamed-approach.mjs . "$work/approach.json"
node tools/check-exhibition-underpass-mesh.mjs
node tools/audit-mainland-roads.mjs > "$work/roads.csv" 2> "$work/roads.json"
```

进近默认以 60 Hz 固定步长驱动真实飞行、相机和场景，覆盖末段 32 秒，不包含 GPU 绘制。已有 `cameras.right` 录制时可执行 `node tools/check-streamed-approach.mjs . capture.json "$work/replay.json" recorded`。报告必须使用新文件名，避免误覆盖录制。

下穿通道默认在当前中心线和双车道投射视线，核对路面、净空、地形和步道。运行 `node tools/check-exhibition-underpass-mesh.mjs . --full` 还会实测完整场景的周边街巷。保存了原始 `portals` 数据时，执行 `node tools/check-exhibition-underpass-mesh.mjs . portals.json` 追加历史视线和地面采样点比对。结果中的 `referenceCapture` 表示是否读取了旧记录。

## 另备输入的 6 项

| tools/ 下脚本 | 运行前缺少的输入 |
| --- | --- |
| `check-5484.mjs` | 固定历史版本的恢复清单和对应的 `build-5484`，见[历史索引](history.md) |
| `check-lane-compatibility.py`、`check-residential-revision.py` | 与车道及住户清单的 `sourceSHA256` 一致的上一代导出，以及本版城市导出。旧摘要以 `493bb443` 开头 |
| `check-residential-access.py` | 配套的楼体、专模、地面、路面、坡度、测绘缓存及输出目录。验收住户连接还需对应的 links |
| `check-residential-road-surfaces.py` | 同一版浏览器导出的分区道路三角面和带可见高度、历史标记的住宅体量 |
| `check-787-cabin-mix.mjs` | 独立的 Web Audio 运行环境、匹配的输入及输出目录 |

## 发布前人工抽查

加载进度可用 `/?tour=panorama&weather=clear&streamStats` 复查。在浏览器限速后观察地形、道路和远景大文件，确认数字和飞机同步，重试时上一轮的回调不会改变新进度。普通阶段连续 5 秒没有新进度时，百分比切换为本次等待时长，飞机留在已确认的位置。下一次更新恢复百分比。首帧若绘制较慢，会在“约”标记下估算进度，达到该步上限两秒后显示这一步的绘制用时。开启系统的减少动态效果后只显示实测节点。首帧提交前不能显示 100%。

对照 `streamingStats().stages` 的 `firstScene - launch` 和 `submitted - firstScene` 分开记录场景准备和首帧提交。总时长用 `xm-controls` 与同轮 `xm-launch` 的时间差，注明是否使用软件渲染。冷启动进入前只绘制目标机位，787 进场不再预绘两侧舷窗。海面保留天光、云和波浪。初次进入时 `mirror.passes` 应为 0，第二个活动帧启用城市倒影，在海面可见时按当前机位捕获，`mirror.blend` 渐增到 1。

在 `?streamStats` 下读取 `document.querySelector('#world canvas').streamingStats()`。冷启动时核对 `details.firstRequest` 晚于 `xm-controls`。支巷铺面、高清地面阴影和地块细节通过 `details.waiting`、`active`、`ready`、`finished` 和 `failed` 查看。地块数据供近处使用，4.6 米投影不足半个物理像素时可留在等待队列，降低高度或放大后应读取。每帧最多替换一张纹理或补 12 个支巷地块，按约 2 毫秒的预算在地块之间让出执行权。进入后立即返回大厅再进入，确认未发生过期回调、支巷重叠或进度回退。`node tools/check-flight-details.mjs` 复查分批安装、取消重试、投影阈值及远近切换。

如更新 `public/scenery/island-shade.webp`，在安装有 ImageMagick 的环境中运行 `node tools/pack-entry-shade.mjs` 重建首屏三通道阴影数据并同步提交目录。保留完整分辨率原文件，移除旧目录指向的过时首屏包。原始阴影、预制包及目录之间的对应关系由核心检查核对。

白天全景可在 `streamingStats().mirror` 检查 `widePasses`。相机高度至少 3,000 米且倒影纹理每像素覆盖至少 10 米时，这个计数会随简化的倒影绘制增加。转入低空、夜间或放大至低于该覆盖范围后应恢复完整倒影，主视图始终保留原模型。用 `node tools/check-scene-weather.mjs` 复查倍率切换和绘制中断后的恢复，用 `node tools/check-launch-base.mjs` 复查道路与天际线数据。

同一机位可用 `streamingStats().overviewPasses` 复查远景建筑材质。仅白天、高度至少 3,000 米、按海拔 600 米处估算的 4 米宽窗格投影不超过 1 个实际像素时计数增加。放大或切换夜间后，建筑恢复精细材质，原始顶点和碰撞面不变。若仅改变画布尺寸跨过阈值，倒影也应立即更新。

大厅的静态依赖检查会拒绝提前引入建筑近景材质和园博苑测绘数据，并检查世茂双塔尺寸模块不反向依赖场景。首次打开城市或环岛航线大地图时核对园博苑岸线和游路，加载中关闭面板、切换到 787 航图后不得绘制到旧视口。支巷包无损复原和 156 个地块的远中近切换可用 `node tools/check-island-links.mjs` 复查。

1. `npm run build` 后运行 `npm run preview`，从打印的根地址打开 `/?streamStats`。核对大厅、地图和机型入口，检查控制台、静态资源响应与缓存。实际托管要验证 `.gz` 数据经过或未经过 HTTP 解压时都能正确读取。
2. 从高崎起飞，按 **P** 切自动驾驶，**M** 打开地图，选筼筜湖。观察自由移动时原航班继续，按 **F** 回原机，**Esc** 暂停后返回大厅。再乘 787，用 **C** 切右侧舷窗。
3. 在目标 Mac 和移动设备上各测一次冷启动、横竖屏、夜景、跨区、返航和长时间飞行。控制台用 `document.querySelector('#world canvas').streamingStats()` 记录上下文、错误、队列、驻留量和帧耗。固定机位、天气、时钟，再做前后对比。
4. 交付记录写明任务编号、代码版本、设备、实测结果、日志或截图位置、独立复验结论及未验证项。城市内容另按 [AGENTS.md](../../AGENTS.md) 记录证据日期和覆盖范围。
