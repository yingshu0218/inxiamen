# 山海健康步道共用模型

`src/parks/trail-structures.js` 导出 `drawTrailSections(batch, paths, terrain)`。线路模块负责实景中心线、地面和桥段判定、实测或估绘标高、几何归属及正常机位。`terrain(x,z)` 返回场景接地高程。`paths` 的每条记录包含以下字段。

| 字段 | 用途 |
| --- | --- |
| `id` | 线路内唯一且可复查的路段标识 |
| `rows` | 由 `measuredPath(...).sections(step)` 生成的行，保留 `x,z,rx,rz,s`，并给定实际渲染 `y`。跨段接头须共用同一端点及设计标高 |
| `width` | 铺装总宽，单位米 |
| `type` | `ground`、`boardwalk`、`bridge`、`stairs`、`platform`、`owned` 或 `tunnel`。`path` 是 `ground` 的别名。`owned` 由该处现存专模提供面层，`tunnel` 地表不造人行桥，二者仍可保留在线路数据中 |
| `spec` | 可选。`surface`、`girder`、`rail` 决定材质色。`depth` 为梁板厚度。`structure` 为 `box` 或 `slab`。`postSpacing`、`pierSpacing`、`railHeight` 为米。`pierRadius`、`pierPair`、`railing`（`bars`、`solid` 或 `none`）决定支承及边栏。`pierAt(row,x,z)` 按各个候选柱脚排除车道或已有专模位置。`pierFoot(x,z)` 可指定水下地形或单独承台。`openRailsAt` 给出支路端口在本段的里程以留开口 |

接入正常场景时，将各线路入口加入 `src/scenery-landmarks.js` 的 `streamed` 注册表。远景和细节按约 160 米分段，调用现有 `drawLandmarkPart`。远景保留原始转折和纵断面，近景加杆件和支座；退远后由通用地标管理器回收详模。线路层可直接在工具中以普通 `MeshBatch` 调用，生成全部细节用于离线检测。

XM-012 填 `src/parks/linhai/`，XM-005 填 `src/parks/yunhai/`。金山接口 `[3058.3, -3297.5]` 西向云海、北向五缘湾，两边的 `839802289` 是同一个测绘 way 的不重叠子段。`trailProfile(geo)` 提供林海端高度。观湖台 `1231732567` 的桥板、梁底、支墩和湖边东去支桥 `1231732562` 均由林海注册。云海的观湖台电梯塔及张弦造型读取同一 `1231732567` 断面，湖边东侧台阶 `1231732561` 与无台阶园路 `1231732558` 读取 `1231732562` 上的实际连接节点同高。和熙楼、和美桥专模留在云海入口。
