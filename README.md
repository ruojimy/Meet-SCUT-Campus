# 遇见华工 · Meet SCUT

**新版完整运行包**　[前往 Releases 下载](https://github.com/ruojimy/Meet-SCUT-Campus/releases/latest)，解压后双击 `Start-3D.bat`。支持 Windows 10/11 64 位，建议使用 Chrome 或 Edge。

本仓库基于 [wrq123456789/Meet-SCUT](https://github.com/wrq123456789/Meet-SCUT) 改进。三维校园、虚拟导览和人物模型为本地增强版本，非华南理工大学官方应用。代码仓库的 Source code 压缩包不包含完整运行环境，普通体验请下载 Releases 中的运行包。

**三维校园漫游**　双击 `Start-3D.bat`，或从通话页点击「3D 漫游」。选「三校精华游」可以跟着小华连续参观 10 站，也可以说「带我去百步梯」，边走边问。收录三个校区 295 个建筑轮廓、39 个讲解点。模型为校园外部示意，不能用于实地导航。

小华沿用通话中的实时人脸，讲解和走路由 54 根骨骼驱动。点「近景」观察表情、口型和手势，切回「跟随」看她沿路行走。单校区从 1× 自然步速开始。三校精华游从 12× 开始，可点倍速按钮切换。

**近景口型与人物模型**　3D 讲解使用普通话音素时序控制嘴部。下颌、侧脸和颈部共用肤色采样，头发和上衣保留骨骼动画。调用方式、资源依赖和验证步骤见[面部与口型说明](FACE.md)。下方 Blender 文件为基础造型，当前运行模型为 `web/walk/xiaohua.glb`。

[两版画面对照](Results/walk-comparison.html) · [有声实机演示](Results/3D-Xiaohua.mp4) · [人物近景](Results/3D-Portrait.png) · [可编辑的 Blender 模型](Results/Xiaohua-Rig.blend) · [操作、实景参考与验证方法](notes/三维校园.md)

[五山广场](Results/3D-Wushan.png) · [带路画面](Results/3D-Guide.png) · [百步梯](Results/3D-Stairs.png) · [大学城图书馆](Results/3D-Town.png) · [广州国际校区图书馆](Results/3D-International.png)

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。

**本地增强版 · P0 / P1**　已恢复运行环境的目录可直接双击 `Start.bat`。先试试“我是高中生，想学计算机，帮我规划十五分钟的路线”，讲解时插话问“大学城怎么坐地铁”，再说“继续导览”。

[新版演示步骤与实测记录](notes/升级说明.md) · [15 处地标与图片来源](web/landmarks.json) · [三维全景生成脚本](tools/campus_panos.py)

小华是一位虚构的校园讲解员。你可以和她用普通话聊华南理工大学的三个校区，听她讲百步梯的故事，也可以在讲解途中插话，换一个地点继续逛。本项目为《元宇宙导论与实践》课程作品，与学校官方服务无关。

**[下载上游 V2 Windows x64 运行包（不含新版）](https://github.com/wrq123456789/Meet-SCUT/releases/download/v2.0.0/MeetSCUT2.zip)** · [观看演示](https://github.com/wrq123456789/Meet-SCUT/raw/refs/heads/main/Results/Demo.mp4) · [英文报告](Report.docx) · [实现与测试](notes/design.md)

![小华与五山、大学城、广州国际三校区的导览界面](Results/01-Meet-SCUT.png)

> 上方运行包、报告、截图和录屏属于上游 V2。增强版需要在本目录启动。新克隆请按“从源码运行”补齐模型和依赖。

## 快速启动

1. 使用 Windows 10/11 x64，将 **整个 ZIP** 解压到普通文件夹。建议使用近期的 Chrome 或 Edge 并开启硬件加速。已在 Windows 11 x64、Chrome 测试。无需安装 Python、CUDA、微信插件或配置模型密钥。
2. 双击 **Start.bat**，保留启动窗口。如未自动打开页面，复制启动窗口里的完整 `http://127.0.0.1:端口/` 地址到浏览器。不要直接双击 HTML，也不要在压缩包里启动。
3. 等待右上角显示“本地 AI”。可以先点“听讲解”或“自动导览”。点“语音对话”并允许麦克风，说完停顿约半秒，默认可以在讲解中直接插话。无需摄像头。点击“退出语音”释放麦克风。
4. 红色方块或 Esc 打断讲解。空闲时点击红色话筒图标挂断。右上角可以切换单次/连续提问、字幕和语速，也可看到渲染模式和近一秒帧率。点校区后可以在“看实景”和“看学姐”之间切换。
5. 关闭启动窗口或在其中按 Ctrl+C 退出服务。重开时本机端口可能改变，请使用新地址。浏览器也可能重新询问麦克风权限。

## 试用路线

- 先问“华工的三个校区分别叫什么”，接着说“带我去五山校区”。小华讲到一半时，可以直接说“带我去大学城校区”。
- 追问“那边图书馆呢？”再问“那国际校区呢？”或“食堂呢？”。
- 试试“我记得有栋楼的轮廓很像一顶帽子”。打开回答下方的出处核对内容。也可以问“百步梯有什么来头？”“一共多少级？”。
- [实际运行录屏](Results/Demo.mp4) 展示了本地运行、三校区和问答。录屏中用合成测试语音作为虚拟麦克风输入，回答来自应用自身。请另用真实麦克风检查所在环境的表现。

## 离线能力和注意事项

- 使用 BGE 中文语义检索和 Qwen3-0.6B 本地生成。知识库有 53 条带出处的讲解和 4 条常用对话。语音中的常见明确问题优先播放缓存，开放式提问仍可生成简短回答。事实校验不保证全部正确。预约、交通与招生请核对最新公告。
- 语音、问答、人物、交互地图、挑战和六处三维示意全景支持本地运行。15 张学校公开照片优先使用本地缓存，未缓存时从官网读取。点击来源会联网。地图为示意，不能作为实地导航。
- 录音仅提交本机服务。语音交互通过静音断句和回声抑制判断何时插话。嘈杂房间或大音量外放可能误触，建议佩戴耳机或使用单次提问。浏览器保留当前对话，可自行导出；服务在内存中缓存近期答句和声音，关闭服务后释放。
- 人物由专门训练的神经网络生成。正常运行时在 WebGL2 中逐帧计算，画面为 512×512。若 WebGL2 或浮点纹理不可用，自动使用第一版的动作图集。系统未使用真人视频或真人克隆声纹。表情范围有限，遮挡、口齿和语调偶尔不自然。
- 若首次启动出现 MSVCP140 系列动态库缺失，请安装微软 Visual C++ 2015–2022 x64 运行库。语音模块首次加载需要几秒钟。若语音不可用，检查浏览器录音权限和系统输入设备；若模型未加载，检查 brain、runtime、voice、web 是否已完整解压。请不要把两个版本的文件混在同一目录。

## 从源码运行

在 Windows x64 上克隆仓库，下载 [v2.0.0 完整运行包](https://github.com/wrq123456789/Meet-SCUT/releases/tag/v2.0.0)，再用 Python 3.12 在仓库根目录执行以下命令。脚本先校验整个 ZIP 的 SHA-256，再解压缺少的依赖、模型、讲解音频和兼容模式图集。已存在的文件会保留。

```powershell
python tools/restore.py "$HOME/Downloads/MeetSCUT2.zip"
.\runtime\python.exe -B -X utf8 tools/narrate.py
# 可选，在联网时为本地演示缓存学校公开照片
python tools/cache_views.py
.\Start.bat
```

应用由本机 Python 服务和浏览器页面组成。浏览器用 WebGL2 渲染人物，后端用 Zipformer 识别语音、BGE 检索校园资料、Qwen3 生成回答、MeloTTS 合成带时间标记的声音。模型与第三方组件的来源和许可见[本地问答](notes/brain.md)、[语音组件](voice/README.md)和[人物训练](notes/design.md)。校园实景来自[学校公开页面](notes/scenes.md)，图片权利归各自权利人。

## 项目材料与测试

[英文报告](Report.docx) · [实现与复现](notes/design.md) · [本地问答](notes/brain.md) · [声学时标](notes/voice2.md) · [插话测试](notes/mic.md) · [实景来源](notes/scenes.md) · [单元测试](notes/test-log.txt)

从项目文件夹的 PowerShell 执行。后两项会调用本机模型，第一项对项目数据、模型及功能进行回归测试。

```powershell
.\runtime\python.exe -B -X utf8 -m unittest discover -s tests -v
.\runtime\python.exe -B -X utf8 tests\test_brain.py --eval
.\runtime\python.exe -B -X utf8 tests\test_speech.py --benchmark
```

浏览器开发测试需要额外安装 Python、Playwright 和 Chrome。实际地址以启动窗口为准。第一个测试包含官网照片切换和断网降级，第二个仅访问本机。

```powershell
python tests/browser.py http://127.0.0.1:17424/ tests/ask.wav
python tests/mic_turns.py http://127.0.0.1:17424/
python tests/explore.py http://127.0.0.1:17424/
python tests/routing_matrix.py
```

维护知识库时同时核查 data/scut.json、data/phrases.json、data/second_visit.json、guide.py 及 brain.py。重启后会建立新的检索索引。运行 `runtime\python.exe -B tools\narrate.py` 可以重建变化后的音频。
