# Habitable 3D · 可居住三维空间

[项目介绍](docs/intro.zh-CN.md) · [English](README.md) · [技能入口](skills/habitable-3d/SKILL.md) · [可编辑示例模型](examples/studio.glb) · [相关项目](docs/related-work.md#中文对照)

**把门后的矮柜挪到床尾，三条路都通了。原本落在柜顶的阳光，也照到了南墙上。**

Habitable 3D 是一个跨项目使用的 Codex Skill。你可以从一句话、一张照片、多视角图片、平面图或已有项目开始，让 AI 搭建可编辑的三维空间。仓库附带一个可复现的单间示例，用来检查开门、走动、日照和通风。

[读开发手记《把矮柜挪开后，阳光落在了南墙上》](docs/story.zh-CN.md) · [直接试跑示例](#先试一次失败)

![窗边一席，5.8 米乘 4.4 米的原创单间模型](docs/studio.png)

示例《窗边一席》由同一份 [场景数据](examples/studio.json) 生成模型与检查结果。GLB 包含 14 个独立节点，可单独选择床、书桌、椅子和矮柜。渲染图由仓库内的程序生成，没有依赖图库素材。

## 一次安装，跨项目调用

在仓库根目录运行以下命令。使用 Node.js 22.14 以上版本，推荐 Node 24。安装和运行示例检查均无需先安装 npm 依赖。

```sh
node tools/install.mjs
```

默认安装到个人目录 `~/.codex/skills/habitable-3d`。自定义了 `CODEX_HOME` 时使用其中的 skills 目录。遇到不同版本，安装器会停止并保留原文件。进入目标项目后，按需要选一种说法。

> $habitable-3d 只读检查这套住宅。图一是批准的平面图，图二只参考木色。列出门窗和家具冲突，先不修改。

> $habitable-3d 执行。按本项目已确认的图文搭建二楼住宅。先试走入口、窗边与床边，再完成物理、光照、通风、存档和工程检查。

> $habitable-3d 只调整西窗的窗帘，保留墙体、家具和物件 ID。复测窗前光线、气流以及旧存档。

技能能复用工作流程。每次都需要当前会话对相应项目资料有读取权限。项目之间不会自动共享私有素材。只有文字时，可以直接描述尺寸、视线和人物动作。

## 先试一次失败

![左侧柜子挡门，右侧移开柜子后床边、书桌前、窗边均可达](docs/entry.svg)

两份 JSON 只改变矮柜的坐标。人物身高 1.70 米，检查宽度 0.60 米，入户门宽 1.05 米，向内开启。依次运行下面两个命令。

```sh
node skills/habitable-3d/scripts/check.mjs examples/blocked.json
node skills/habitable-3d/scripts/check.mjs examples/studio.json --paths
```

| 观察项 | 预期结果 |
| --- | --- |
| 矮柜挡住门扇 | 退出码 1，列出 DOOR_SWING 和三处无法到达的目标 |
| 矮柜移回床尾前方 | 退出码 0，输出三条路线 |
| 固定太阳方向，关闭透明西窗 | 直射光线不变，两窗压差通风量归零 |
| 西窗遮光 | 西窗的直射样本消失，开口比例保持不变 |
| 数据缺失或格式错误 | 退出码 2，输出错误信息 |

[输入格式与限制](skills/habitable-3d/references/probe.md) · [完整验收流程](skills/habitable-3d/references/verification.md)

## 重新生成模型与图片

```sh
python3 demo/render.py --model-only --glb studio.glb
python3 demo/render.py examples/studio.json studio.png
node tools/compare.mjs
```

第一条用 Python 3.10 以上版本的标准库输出模型。第二条还需要支持 C++17 的编译器，命令名为 c++。第三条更新动线对比图。

## 验证仓库

```sh
npm ci
npm run verify
```

按顺序构建独立技能、执行 ESLint、进行严格类型检查并运行自动化测试。修改后的实际三维项目还要单独运行引擎内测试。

本仓库提供技能、静态模型、检查器和示例。检查器针对单个矩形房间，按简化体积、给定太阳角度与压差做测试。完整交互、动态物理和存档需要在目标引擎中实现。模型没有自带可操控人物，计算结果也不能用作建筑安全或真实居住条件证明。
