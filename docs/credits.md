# 镜织 · 资料与依赖

## 本地运行

「镜织.exe」用同目录的 FrameWeave 文件夹启动 Windows x64 桌面程序。保留两者的相对位置。首次打开时下载运行环境、视频工具及模型，随后进入示例项目。无需单独安装 Python、Node 或第三方剪辑软件。所有项目写在 FrameWeave/data，请将整个程序放在有写入权限的磁盘上。转移到别的电脑前需另行处理源素材路径，本版不提供跨机工程打包。

| 部分 | 使用内容与依据 |
| --- | --- |
| 桌面界面 | [Electron 45.8.2](https://github.com/electron/electron/releases/tag/v45.8.2)，许可见 bin/LICENSE 和 bin/LICENSES.chromium.html。启动器源码见 Launcher.cs。 |
| 中文图文模型 | [OFA-Sys Chinese-CLIP ViT-B/16](https://github.com/OFA-Sys/Chinese-CLIP)，[模型卡](https://huggingface.co/OFA-Sys/chinese-clip-vit-base-patch16)。采用 [i-dj 的 ONNX 转换版](https://huggingface.co/i-dj/chinese-clip-onnx/tree/18ab3f78a52163f81ecdb700f2d26eb3a01b3b7b/chinese-clip-vit-b-16)，词表和两个模型文件已按 meta.json 校验 SHA-256。见 engine/model/LICENSE.txt。 |
| 推理与缩略图 | [ONNX Runtime 1.31.1](https://github.com/microsoft/onnxruntime)，CPU 执行。许可见 engine/LICENSE-onnxruntime.txt、engine/ThirdPartyNotices.txt。[jpeg-js 0.4.4](https://github.com/jpeg-js/jpeg-js)，许可附于对应目录。 |
| 编解码 | [FFmpeg / FFprobe 9.0.2 Essentials](https://www.gyan.dev/ffmpeg/builds/)，由启动器从原发布方下载，独立进程调用，GPL v3 文本见 engine/LICENSE-ffmpeg.txt。[FFmpeg 源码](https://github.com/FFmpeg/FFmpeg/tree/n9.0.2)。 |
| 图标 | 镜织标记为本项目绘制，操作图标来自 [Lucide 0.545.0](https://lucide.dev/)，见 ui/LICENSE-lucide.txt。 |

## 样片镜头来源

演示原片《远方》由下面十条 [Pexels 许可](https://www.pexels.com/license/) 下的素材节选、调整色彩和帧率后重新剪辑而成，每条六秒。已去掉原音。公开版使用 1080p 重新编码的样片，并由同一模型重建画面索引。

| 原片区间 | 来源 |
| --- | --- |
| 00–06 秒 | [海岸浪花](https://www.pexels.com/video/drone-flying-over-cliffs-and-blue-ocean-with-waves-16298299/) |
| 06–12 秒 | [秋林弯道](https://www.pexels.com/video/aerial-view-of-a-car-driving-on-a-winding-road-in-autumn-19382550/) |
| 12–18 秒 | [沙丘](https://www.pexels.com/video/flying-with-a-drone-above-a-dune-lighted-by-the-sunset-gran-canaria-17833698/) |
| 18–24 秒 | [雪山](https://www.pexels.com/video/drone-video-of-snow-capped-mountains-11272959/) |
| 24–30 秒 | [海边的人](https://www.pexels.com/video/a-man-on-a-cliff-edge-2825068/) |
| 30–36 秒 | [深蓝银河](https://www.pexels.com/video/the-milky-is-seen-in-the-night-sky-above-a-mountain-9341151/) |
| 36–42 秒 | [雪坡徒步](https://www.pexels.com/video/drone-video-of-a-man-climbing-a-snow-covered-mountain-15781852/) |
| 42–48 秒 | [湖面小船](https://www.pexels.com/video/boats-on-lake-11335960/) |
| 48–54 秒 | [森林直路](https://www.pexels.com/video/drone-footage-of-a-road-between-the-trees-10350470/) |
| 54–60 秒 | [山谷和星空](https://www.pexels.com/video/milkyway-galaxy-over-the-mountains-4k-16542902/) |

## 复核路径

- 双击镜织.exe，按空格看完五镜。按 Ctrl + K，选“第二镜换成沙丘，片尾多留一秒”，点预览修改。核对第二、第五镜标绿，应用后整片变为 16 秒。按 Ctrl + Z 回到初剪。
- 需要重置时，点项目名后点“还原示例”。这个动作会丢弃示例项目里新增的编辑和索引。新建项目与示例相互独立。
- 核心源码在 main.js、preload.js、engine 和 ui。需要开发复核时，可在 FrameWeave 目录使用 Node.js 24 执行 `node --test tests/logic.test.js tests/commands.test.js` 和 `node tests/search-demo.js`。普通使用无需这些命令。
- tests/prepare-demo.js 用于重建内置示例索引，tests/search-demo.js 的 --save 会更新示例基准，仅在修改内置素材时于副本中运行。

## 本地文件与手动准备

以下路径相对于 ZIP 内的 FrameWeave 文件夹。在源码目录开发时，以仓库根目录为准。通常只需运行启动器。如果需要离线部署，可以在已完成初始化的电脑上关闭镜织，复制程序目录并排除 data 和 .cache，再传到另一台 Windows x64 电脑。

- [Electron 45.8.2 Windows x64](https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip) 解压到 `bin`，将 `electron.exe` 改为 `FrameWeave.exe`，保留仓库中的 `bin/resources/app`。不要用空的 resources 目录覆盖它。
- 从 [GyanD 发布的 FFmpeg 9.0.2 Essentials](https://github.com/GyanD/codexffmpeg/releases/download/9.0.2/ffmpeg-9.0.2-essentials_build.zip) 提取 `ffmpeg.exe` 和 `ffprobe.exe` 到 `engine`。发布包不附带这两个程序。
- 从文首链接的固定模型版本下载 `text.onnx` 和 `visual.onnx` 到 `engine/model`。保留已有的 `vocab.txt` 和 `meta.json`，后者记录了模型和词表的 SHA-256。下载受阻时可手动准备文件后重试。
- 启动器会检查缺少的文件。下载时请留出空间，完整解压到普通用户可写的本地目录。首启下载不上传视频或本地项目。要卸载，请关闭镜织并先备份自己的项目与导出文件。
