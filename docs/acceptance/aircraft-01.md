# 客机-01　厦航外形与起落架

在首页选择「厦门航空」和「海湾进近」，点击「乘 787 飞抵高崎」。从左前、右后和正前观察机身，落地后检查反推。机场观景机位的按时刻生成航班另用 737-800 和 A321neo 两种轻量模型。

## 比照范围

照片只用于目视核对。表中日期为 JetPhotos 列出的拍摄日，按可见面分别记录，未将照片打包。以舱门和舷窗为定位点估算图案比例。实际漆色随光照和曝光变化。

| 飞机及角度 | 影像与拍摄地 | 可核对的特征 |
| --- | --- | --- |
| B-7838 右舷 | [2026-11-29 · Tony Kwok · 厦门高崎](https://www.jetphotos.com/photo/12307547)、[2026-10-02 · NKG-Pan · 厦门高崎](https://www.jetphotos.com/photo/12285910) | XIAMENAIR 在左，中文居中，白鹭在机头一侧。注册号在后舱门前 |
| B-7838 左舷 | [2026-07-23 · ZGGG-yang · 厦门高崎](https://www.jetphotos.com/photo/12301505)、[2026-07-22 · Ovo · 厦门高崎](https://www.jetphotos.com/photo/12286015) | 白鹭、中文、英文依次正读。垂尾白鹭朝前，蓝色机腹有浅色 DREAMLINER 字样 |
| B-7838 机头及发动机 | [2026-09-23 · Nicholas Kimura · 墨尔本](https://www.jetphotos.com/photo/12302326) | 四片风挡、联盟标志、前轮舱门 38、进气唇口与螺旋整流锥 |
| B-7838 机腹 | [2026-01-11 · ZhiBiHuaXiangz · 厦门高崎](https://www.jetphotos.com/photo/12282812) | 深色腹底、回弯白带与右机翼下的中文航司名 |
| 737-800 | [2026-11-19 · B-6483 · 天津](https://www.jetphotos.com/photo/12316296)、[2026-11-21 · B-5488 · 厦门高崎](https://www.jetphotos.com/photo/12316128) | 机头折线、门窗、白色翼梢和背鳍 |
| A321neo | [2026-10-05 · B-32E5 · 北京大兴](https://www.jetphotos.com/photo/12315991)、[2026-02-06 · B-32CU · 广州白云](https://www.jetphotos.com/photo/12316054) | 圆弧机头、双翼上出口、后部舱门和垂尾 |

[波音 787 机型参数](https://www.boeing.com/commercial/787)中 787-9 的长、翼展、高分别为 62.8、60.1、17.0 米。项目保留已有模型的 62.81、60.12、17.02 米外廓和机轮接地点。[GE Aerospace 的 GEnx 资料](https://www.geaerospace.com/commercial/aircraft-engines/genx)给出 18 片风扇叶片和 GEnx-1B 的 111.1 英寸直径，换算为 2.822 米。

## 实现与复查

- **787-9**　沿原始 UV 烘焙左右舷、垂尾、机翼和轮舱门，机身仍用一张 4096 方形贴图。导出时排除 FlightGear 互斥显示的高速盘和重合整流锥，修正进气口的横纵缩放。沿风挡边缘生成密封条，补齐反推附近的进气道遮蔽、机尾辅助动力装置排气内壁和跟随襟翼的滑轨。当前 GLB 有 116,502 个三角面和 40 个图元，旧版为 122,416 个三角面和 40 个图元。
- **切换航司**　厦航、海航、南航共用 787 结构。完成两张贴图的准备后，更新原纹理的数据，保留阴影材质的引用。切换失败时保持原航司。未改海航、南航的涂装文件。
- **机场交通机**　厦航分别使用 B-6483 和 B-32E5 作外观样例，航班按游戏时刻表模拟。两型共用一张 2048 × 1280 的图集，各自的机身与轮组分别为 662、540 个三角面。主轮绕机翼挂点向内折叠，前轮向前收进机腹。轮组位置和收放计算由同机型的其他航司共用。
- **独立复核**　先发现后机腹断色、主轮支柱悬空和 737 前轮收起末段露出。修正后按实际顶点检查 101 档收放，两型均通过。起降段轮胎与跑道间隙最大约 6 毫米。加载真实 GLB 并模拟延迟、解码失败与连续切换，检查航司、采样参数和资源释放。用离线 WebGL 对比左右舷、进气口、机尾、俯仰视角和起落架中间态。
- **精度边界**　中文字形、联盟标志、色值、轮舱及机械小件按照片近似。翼上标记参考翼下实景和项目其他 787 的布局，缺少该机同一时相的完整俯拍。交通机远景风扇为静态贴图。未在手机或线上交互场景实测。

## 重建与检查

使用项目 Python 环境和系统 Assimp 命令行。本次离线重建使用 Assimp 5.4.3、Pillow 13、NumPy 2.5、Liberation Sans 和 Noto Sans CJK SC。模型来源、作者与许可见 [README](../../README.md)。下列命令从仓库根目录运行，重建会更新模型及源包，不获取音频。

```bash
CACHE_DIR=$(mktemp -d)
tar -xJf public/aircraft/787/model-source.tar.xz -C "$CACHE_DIR"
python3 tools/prepare-dreamliner.py --cache "$CACHE_DIR" --exterior-only
python3 tools/prepare-traffic-paint.py
node tools/check-dreamliner.mjs
node tools/check-air-observers.mjs
node tools/check-airport-flight-motion.mjs
npm run test:regression
npm run build
```

`check-dreamliner.mjs` 读取本地 GLB，替代图片解码与接地阴影画布，测叶片连通分量、直径、挂点、轮形、收轮末帧、切换与面数。`check-air-observers.mjs` 按展开姿态的顶点测量轮底高度，避免将两组旋转增量的包围盒当成实际模型。
