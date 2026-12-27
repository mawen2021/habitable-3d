# Related work

These projects address different parts of the same problem. The comparisons below reflect their published documentation. The demo here uses original geometry and local code. No external weights, assets, credentials or running services from these projects are required.

| Project | Useful idea | Choice in Habitable 3D |
| --- | --- | --- |
| [Holodeck](https://github.com/allenai/Holodeck) · [paper](https://arxiv.org/abs/2312.09067) | Convert natural language into spatial constraints before arranging objects. | Encode destinations and test reachability independently of how an agent proposes a layout. |
| [WorldBuilder](https://github.com/AdamRolander/WorldBuilder) | Fit a room and give each recovered object its own editable mesh. | Keep stable furniture IDs from the plan through GLB export and report the object causing a blocked door. |
| [LiteReality-Agent](https://github.com/LiteReality/LiteReality-Agent) | Check physical placement, collisions and articulation in reconstructed scenes. | Test the swept door area before claiming entry. Leave full contact and joint validation to the runtime. |
| [HY-World 2.0](https://github.com/Tencent-Hunyuan/HY-World-2.0) | Distinguish generation from reconstruction using multiple views. | Separate observed dimensions, creative completion, alternate designs and time-of-day variants. |
| [threejs-skills](https://github.com/emiliodominguez/threejs-skills) | Exercise broken inputs and runnable examples alongside skill checks. | Include a failing room and a passing room that differ by one object position. |
| [cc-blender-skill](https://github.com/RobLe3/cc-blender-skill/blob/main/tests/README.md) | Separate scripted tests from agent behavior checks. | Distinguish offline geometry tests, agent decisions and in-engine tests in the acceptance record. |

A useful comparison starts with one change. Put the same chest in the door arc and ask each workflow to identify what moved, what blocked the person, and which assumptions changed. No cross-project benchmark scores are claimed here.

## 中文对照

| 参考项目 | 可以借鉴的具体做法 | 在这个仓库里怎样验证 |
| --- | --- | --- |
| Holodeck | 把“书桌在窗下”拆成有方向和距离的摆放约束 | 把人站立和走动的位置也写进场景数据，独立检查入口到目标之间的路线 |
| WorldBuilder | 家具逐件建模，允许替换和移动 | 核对 GLB 中的床、柜子、书桌等名称与布局数据一致 |
| LiteReality-Agent | 在模型外观之外检查碰撞、支撑和关节 | 示范内开门从关闭到完全打开时扫过的区域，具体的刚体和铰链留给目标引擎实测 |
| HY-World 2.0 | 区分按提示生成和按多视图重建 | 同一扇窗在多个视角中只建一次，分开记录观察与补全 |
| threejs-skills | 专门保留会失败的输入，证明检查确实找得出问题 | 只调整一个矮柜的坐标，验证报错是否明确指向它 |
| cc-blender-skill | 分清脚本检查、智能体理解和真实运行 | 对话理解、数值检查、进屋操作分别记录，互相不能替代 |

这些项目提供了思路。本仓库独立编写示例和检查程序，没有内置上述项目的模型权重、源代码或素材。没有以相同输入对原项目进行性能排名。
