# 旧版验收与测绘资料

[2026 年 11 月 26 日合并版](https://github.com/yingshu0218/inxiamen/commit/75a74622c682371e605d8692e55507c844a7f944) 保留了 [全部 710 份资料](https://github.com/yingshu0218/inxiamen/tree/75a74622c682371e605d8692e55507c844a7f944/docs)，其中 40 篇文字记录按目录列在下方。各页中的结论、实景日期、截图与灯光条件只适用于原文所述范围。12 月 15 日的发布版移除了整个 `docs/` 目录。

旧 README 引用的 `f2cc9b1` 以及 5484 恢复检查锁定的 `f938556bdfde62f837d88792fcdd770ebe929410` 均不在本次完整克隆的可达历史里。此索引保留可以验证的原始资料。缺失的 12 月结果仍需原交付方的存档。

## 本地查阅

从完整克隆的仓库根目录执行。以下命令不会切换分支或覆盖现有工作。

```bash
old=75a74622c682371e605d8692e55507c844a7f944
git ls-tree -r --name-only "$old" -- docs
git show "$old:docs/acceptance/README.md"
git show "$old:docs/urban-review/mainland-roads/followup/README.md"
```

原台账里以 localhost 或 127.0.0.1 开头的链接依赖当时的预览服务。要在当前版本复查，先比较机位 ID、时钟和天气，再到 [回归说明](README.md) 选择检查。不要把旧截图直接用作新版本的验收结果。

## 验收台账

[查看这个目录的全部 596 份文件](https://github.com/yingshu0218/inxiamen/tree/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance)

- [XM-003 国铁厦门高崎站](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/XM-003-gaoqi-railway.md)
- [XM-011 最后一次正式构建验收](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/final-live/README.md)
- [XM-011 本轮复查事项](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/issues.md)
- [XM-011 合并复验离线收件](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/merged-intake/README.md)
- [XM-011 合并实机复验](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/merged-live/README.md)
- [XM-011 合并验收待修](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/merged-live/issues.md)
- [XM-011 五缘大桥及 HUD 返工验收](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/rework-live/README.md)
- [XM-011 同版补验](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/supplemental-live/README.md)
- [XM-001 鼓浪屿竖屏地名与罗盘复验](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/xm-001-island-hud/README.md)
- [XM-006 · 厦门航空产业园（高崎园区）](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/xm-006/README.md)
- [XM-007 岛内地标复验](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/xm-007/README.md)
- [XM-008 鼓浪屿制作前独立基线](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/xm-008-baseline/README.md)
- [XM-011 鼓浪屿整合独立验收](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/xm-008-integrated/README.md)
- [XM-011 鼓浪屿地理和地标资料抽查](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/xm-008-sources/README.md)
- [XM-008　鼓浪屿山顶、山腰与南岸地标](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/xm008-heritage/README.md)
- [XM-008　黄荣远堂至海天堂构的街侧复查](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/2026-11-25/xm008-heritage/street/README.md)
- [鹭岛飞行独立验收台账](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/README.md)
- [XM-004　地面与海面闪烁复查](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/XM-004/README.md)
- [XM-004　鼓浪屿地形地貌](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/acceptance/XM-004/island/README.md)

## 本岛道路与建筑

[查看这个目录的全部 69 份文件](https://github.com/yingshu0218/inxiamen/tree/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review)

- [厦门普通街区航拍复核 · 2026-11-24](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/README.md)
- [普通住宅第二批实拍复核](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/bridge-districts/README.md)
- [XM-009 湖滨四里回迁街区](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/hubin-sili/README.md)
- [本岛办公与产业园区首批修订](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/island-workplaces/README.md)
- [厦门本岛交通道路与自然地形](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/mainland-roads/README.md)
- [本岛道路复查与吕岭路匝道](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/mainland-roads/followup/README.md)
- [XM-008 鼓浪屿普通住宅 · 内厝澳至笔山路](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/neicuoao/README.md)
- [中山路西口、鹭江道和沙坡尾内岸](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/old-town-waterfront/README.md)
- [鹭江道南段、厦港街巷与沙坡尾](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/old-town-waterfront/xiagang.md)
- [厦门本岛住宅街坊首版 · XM-RES-01](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/residential-blocks.md)
- [本岛住宅跟进 · XM-RES-01 第二批](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/residential-followup.md)
- [本岛住宅跟进 · XM-RES-01 第三批](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/residential-review-v3.md)
- [XM-本岛办公园区-02A · 五通办公线](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/workplaces-round2-offices/README.md)
- [XM-本岛办公园区-02B · 火炬园产业线](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/workplaces-round2-parks/README.md)
- [XM-013｜软件园一期、软件园二期、观音山商务区](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/urban-review/xm-013/README.md)

## 环岛路和五缘大桥

[查看这个目录的全部 33 份文件](https://github.com/yingshu0218/inxiamen/tree/75a74622c682371e605d8692e55507c844a7f944/docs/huandao-review)

- [XM-012 厦门环岛路滨海走廊](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/huandao-review/README.md)
- [XM-012 观音山至五缘大桥东桥头](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/huandao-review/north.md)
- [XM-012 五缘大桥断口复验](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/huandao-review/wuyuan-bridge.md)
- [XM-012 · 五缘大桥桥下铺面二次返工](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/huandao-review/wuyuan-lower/README.md)

## 公园

[查看这个目录的全部 12 份文件](https://github.com/yingshu0218/inxiamen/tree/75a74622c682371e605d8692e55507c844a7f944/docs/park-review)

- [厦门三处公园航拍复查](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/park-review/README.md)
- [XM-010 交付与复核入口](https://github.com/yingshu0218/inxiamen/blob/75a74622c682371e605d8692e55507c844a7f944/docs/park-review/bay-fude-and-maze.md)
