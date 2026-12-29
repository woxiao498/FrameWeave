<div align="center">

<img src="ui/logo.png" width="68" alt="镜织">

# 镜织 · FrameWeave

**写下想看的画面，从自己的视频里剪出一条能改的时间线。**

Windows x64 · 中文画面搜索 · 本地推理 · MP4 导出

[下载 Windows 版](https://github.com/woxiao498/FrameWeave/releases/latest/download/FrameWeave-1.0.0-win-x64.zip)　·　[发行说明](https://github.com/woxiao498/FrameWeave/releases/latest)　·　[素材和依赖](docs/credits.md)

</div>

![镜织工作台，左边是分镜，右边是成片预览，底部是时间线](docs/editor.png)

## 先试一条片子

1. 从 [Releases](https://github.com/woxiao498/FrameWeave/releases) 下载 **FrameWeave-1.0.0-win-x64.zip**，完整解压到有写入权限的文件夹。GitHub 自动生成的 Source code 包供开发使用。
2. 双击 **镜织.exe**。首次运行需联网准备桌面运行环境、视频工具和本地模型。启动器校验下载内容，完成后可离线工作。建议预留 3 GB 空间。
3. 按空格播放内置的《山海之间》，按 **Ctrl + K** 输入下面这句话，先预览再应用。

> 第二镜换成沙丘，片尾多留一秒

原来 15 秒的粗剪会变成 16 秒。第二镜的秋林公路换成沙丘，最后的星空从 3 秒延长到 4 秒。按 **Ctrl + Z** 可以一次撤销。

![镜织逐镜预览修改结果](docs/revise.png)

## 用自己的素材

点击「导入素材」新建项目，也可以直接拖入本机视频。画面分析完成后，在左侧写下画面描述，使用逗号或换行分镜。

> 金色的雪山，秋天的森林公路，海浪拍打礁石 2 秒，海边张开双臂的人，银河星空 4 秒

**生成粗剪** 会重新匹配整条时间线。要保留已修好的片段，选 **一句话改片** 或直接操作镜头。

| 想做什么 | 操作 |
| --- | --- |
| 调整镜头顺序 | 拖动镜头，或输入「把最后一镜移到开头」 |
| 指定某一镜 | 输入「第二镜换成沙丘」，或按 R 挑选备选画面 |
| 调整时长 | 输入「片尾多留一秒」，或双击镜头调整入点和时长 |
| 新增或删除 | 输入「在片尾加一段湖上的小船 2 秒」或「删除第二镜」 |
| 预览和保存 | 空格播放，左右方向键切镜，F 放大。项目自动保存在本机 |
| 导出成片 | 横屏或竖屏，720p / 1080p，H.264，30 fps，可选原声 |

## 它怎样选镜

镜织在 CPU 上用 Chinese-CLIP 对中文描述和采样画面做相似度匹配，再根据原片切点、目标时长和片段重复程度组合镜头。编辑指令通过规则解析，支持换镜、调时长、移动、交换、添加和删除。预览自己满意后才写入时间线。

- 模型按画面检索。不会听懂对白、生成新镜头或准确识别所有瞬间动作。「待确认」是经验提示，请检查选镜和切点。
- 一条时间线最多 24 镜，单镜最多 30 秒。横竖素材混剪会保留完整构图并补黑边。
- 项目会保存本机路径、时间点、缩略图和画面向量。部分格式需要生成兼容预览。请保留原片，勿把 `FrameWeave/data` 当作项目源码公开。
- 无需账号或 API 密钥。首次下载依赖时会连接软件和模型托管站点。视频分析、预览、剪辑和导出均在本机完成。
- Windows 程序未签名。建议核对发行页公布的 SHA-256。当前只做过 Windows x64 本机验证。

## 开发和测试

需要 Windows x64、Node.js 24、npm 和 .NET Framework 4.8。克隆仓库后在项目根目录执行下列命令。

```powershell
npm ci --ignore-scripts
npm test
npm run build
node --test tests/package.test.js
```

构建会生成 `dist/镜织.exe` 和 `dist/FrameWeave`。若要在源码目录启动或运行模型测试，按 [依赖说明](docs/credits.md) 准备本地文件，再执行 `npm start` 或 `npm run test:demo`。

核心逻辑在 [engine](engine)，桌面入口在 [main.js](main.js)，界面在 [ui](ui)，回归测试在 [tests](tests)。本仓库未为自有代码指定开放许可。第三方软件、模型和演示素材各自适用原许可。
