# 厦门体育场地数据接口

三方分别维护自己的 `sportsSites` 数组。XM-010 写 `island.js`，XM-019 写 `campus.js`，XM-008 写 `gulangyu.js`。统一注册由 `index.js` 完成。各对话可独立写自己的数据文件。

每条为一个可复查的实际场址。字段如下。

| 字段 | 内容 |
| --- | --- |
| `id`, `name`, `district` | 全局稳定键和场名，新增键前缀用 `sport-`、`sport-campus-`、`sport-gulangyu-`。未获正式名用已知公园、街区或校区加设施类型描述。 |
| `type`, `group`, `aliases` | 类型用 `stadium`、`pitch`、`court` 或 `hall`。同园区独立场馆可分条，`group` 填共同正式名。 |
| `evidence` | 含 `source`、可选 `imageDate`、`openingDate`、`note`。网页发布日期与原拍日期单列。 |
| `status` | `built` 为本模块建模，`reuse` 为已有模型，`pending` 为待定位或取证，`retired` 为旧址。复用条目用 `existingTour` 记录当前正式入口。只有具备模型或可复核复用入口的条目上地图。 |
| `parts` | 可含多块设施。以下坐标为游戏 XZ 米，X 东 Z 南。可用 `scenery-mesh.js` 的 `geoPoint(lon,lat)` 做 WGS84 转换。 |
| `view` | 可选，沿用游戏 `venueViews` 的机位字段。没有专用机位时按 `parts` 的实测范围生成。 |

场地组件接受以下形状。

- 足球、篮球等矩形铺场用 `{ kind:'football', corners:[[x,z], ...], surface:'turf' }`。四角按环序，自动识别长边。另支持 `basketball`、`tennis` 及通用 `court`。只有看到标线才用具体项目类型，`court` 保留一般铺地。
- 田径场用 `{ kind:'track', center:[x,z], angle:radians, straight:41, radius:36.5, width:9.75, lanes:8 }`。`angle` 从正东向南，`straight` 是半直道长，`radius` 是弯道内半径，`width` 为跑道总宽。内场用单独足球或草地组件，按证据设置。通用铺地可用 `{ kind:'surface', ring:[[x,z],...], color:'#...' }`。
- 椭圆场有可核直边时可填 `edgeLimit: [[x1,z1],[x2,z2]]`，按有向边的叉积非负侧保留跑道、内场底色和线条。多条边界用 `edgeLimits`。实存楼边只占一小段时可填 `edgeNotch`，用 `capZ`、可选 `untilZ` 和 `wall` 限定裁切范围，并用 `outline` 保存剪裁后的实测外圈。`innerLaneColor` 可单列内侧色带，`laneColors` 可从内向外登记各带颜色。场内独立球场按原始四角单独定位。
- 明确可见的馆体、看台用 `{ kind:'hall', ring:[[x,z],...], height:12 }` 或 `{ kind:'stand', corners:[[x,z],...], height:6, front:[x,z] }`。看台的 `front` 指向草场中点。场地边界可用 `{ kind:'fence', line:[[x,z],...], height:3 }`，默认开放折线。
- 四边馆体可用 `roofRise` 表达四坡顶。露天泳池用 `{ kind:'pool', corners, level, lanes }` 表达水面和泳道，单侧有棚时可用 `{ kind:'poolCanopy', corners, level, eaveHeight, rise, bays }` 表达带柱曲棚。泳池及棚的绝对 `level` 与承托建筑顶面配准。
- 未查到的高度和铺装写入估绘说明。已有馆体模型由实际负责人制作，复用条目无须复制组件。远景保留真实轮廓和主要色块，近景才绘制标线、球门、围栏细件。

通用入口为 `registerSports(parent,geo,material,obstacles)` 和 `sportsViews`。模型由现有场景/地标 LOD 机制注册。地图使用正常 `venueViews`，复用原游戏点位。
