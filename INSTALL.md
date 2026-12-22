# Install / 安装 — PaperFig for Illustrator

License **[GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html)**

Usage / 用法: [`HOWTO.md`](HOWTO.md).

## Scripts / 脚本

Run the installer in the folder that contains `CSXS/manifest.xml`. The release zip already uses the folder name `paperfig/`. A GitHub source zip may use another top-level folder name. Do not rename it. The script finds the manifest from its own directory. Running it again replaces only `extensions/paperfig`.

在含 `CSXS/manifest.xml` 的目录里运行安装脚本。发布包顶层目录已是 `paperfig/`。GitHub 源码包顶层可能使用别的名字，不必改名。脚本从自身所在目录找清单。再次运行只替换 `extensions/paperfig`。

| OS / 系统 | Double-click / 双击 | Or run / 或执行 |
|-----------|---------------------|-----------------|
| Windows | `install.bat` | `powershell -ExecutionPolicy Bypass -File install.ps1` |
| macOS | `install.command` | `bash install.sh` |

Uninstall the same way. Quit Illustrator, then double-click `uninstall.bat` (Windows) or `uninstall.command` (macOS) in that folder. The script removes only `extensions/paperfig` after the manifest id is `com.zhaoli.paperfig`. It does not change `PlayerDebugMode`.

卸载用同样的方式。先退出 Illustrator，再在该目录双击 `uninstall.bat`（Windows）或 `uninstall.command`（macOS）。脚本确认清单 id 是 `com.zhaoli.paperfig` 后，只删除 `extensions/paperfig`。不修改 `PlayerDebugMode`。

[`install/`](install/) repeats those entry points.

The script copies the extension to `%APPDATA%\Adobe\CEP\extensions\paperfig` or `~/Library/Application Support/Adobe/CEP/extensions/paperfig`, and sets `PlayerDebugMode=1` for CSXS.9–15.

`install.ps1` is UTF-8 with a BOM so Windows PowerShell reads the bilingual text. Keep the BOM if you edit that file.

脚本把扩展复制到上述 CEP 目录，并为 CSXS.9–15 写入 `PlayerDebugMode=1`。`install.ps1` 带 UTF-8 BOM，改这个文件时请保留 BOM。

## Package / 安装包

- Release assets / 发布附件: [releases page](https://github.com/leelieber2025/paperfig-illustrator/releases)
- Local pack output / 本地打包输出: `dist/`
- Or clone this repository and run the installer in the repo root. / 或克隆本仓库，在仓库根目录运行安装脚本。

Quit Illustrator, unzip, and run the installer. Or copy the `paperfig` folder to the CEP path above.

先退出 Illustrator，解压后运行安装脚本。也可以把 `paperfig` 文件夹复制到上面的 CEP 路径。

| OS / 系统 | Path / 路径 |
|-----------|-------------|
| Windows | `%APPDATA%\Adobe\CEP\extensions\paperfig` |
| macOS | `~/Library/Application Support/Adobe/CEP/extensions/paperfig` |

## Unsigned extensions / 未签名扩展

This is not a signed ZXP. `PlayerDebugMode` follows the CEP/CSXS runtime, not the Illustrator product version. The installer sets CSXS.9–15 (Adobe Illustrator CC 2019 / v23.0 and newer; tested on Illustrator 2022–2025 / CEP 11–12). `CSXS/manifest.xml` declares `ILST 19.0+` / `CSXS 6.0+` for legacy compatibility, but versions older than CC 2019 (CSXS 9) are not tested and require setting `PlayerDebugMode` manually. Example for CEP 11:

这不是已签名的 ZXP。`PlayerDebugMode` 对的是 CEP/CSXS 运行时，不是 Illustrator 的产品版本号。安装脚本写入 CSXS.9–15（对应 Adobe Illustrator CC 2019 / v23.0 及以上；实际测试版本为 Illustrator 2022–2025 / CEP 11–12）。`CSXS/manifest.xml` 为兼容旧版声明了 `ILST 19.0+` / `CSXS 6.0+`，但 CC 2019（CSXS 9）以前的版本未经测试，需要手动设置 `PlayerDebugMode`。以 CEP 11 为例：

Windows registry / 注册表: `HKEY_CURRENT_USER\Software\Adobe\CSXS.11`  
String / 字符串: `PlayerDebugMode` = `1`

```bash
defaults write com.adobe.CSXS.11 PlayerDebugMode 1
```

https://github.com/Adobe-CEP/CEP-Resources/blob/master/CEP_11.x/Documentation/CEP%2011.1%20HTML%20Extension%20Cookbook.md#debugging-unsigned-extensions

## Check / 检查

Start Illustrator. **Window → Extensions** or **Extensions (Legacy) → PaperFig for Illustrator**. The footer shows the installed package version. The panel opens on **Scale** and works out of the box with no external software required.

启动 Illustrator。**窗口 → 扩展** 或 **扩展（旧版）→ PaperFig for Illustrator**。页脚显示已安装包的版本。默认进入 **标尺**，开箱即用，无需安装 Fiji 或 Java。

Built-in TIFF/OME-TIFF/ImageJ decoding is included directly inside the panel (pure JS + WebAssembly). Supported formats: PNG, JPEG, GIF, BMP, and 8/16-bit TIFF, compressed OME-TIFF, BigTIFF, and ImageJ hyperstacks.

面板内置纯 JS + WebAssembly 解码器，直接支持 PNG、JPEG、GIF、BMP 以及 8/16 位 TIFF、压缩 OME-TIFF、BigTIFF 和 ImageJ hyperstack。

## macOS

`install.sh` and `install.command` use LF line endings. The release zip and the git repository mark `*.sh` and `*.command` as executable.

`install.sh` 和 `install.command` 使用 LF 换行。发布包和 git 仓库都把 `*.sh` 和 `*.command` 标为可执行。

The scripts are not signed. The first time, macOS Gatekeeper may say `install.command` "cannot be opened" or "Apple could not verify" it. Control-click (or right-click) `install.command`, choose **Open**, then **Open** again. On macOS 15 and later, if there is no Open button: **System Settings → Privacy & Security**, scroll down, click **Open Anyway** next to `install.command`, then double-click it again. Do the same for `uninstall.command`.

脚本没有签名。第一次运行时，macOS 门禁（Gatekeeper）可能提示 `install.command`“无法打开”或“Apple 无法验证”。按住 Control 点按（或右键）`install.command`，选 **打开**，再点 **打开**。macOS 15 及以后若没有“打开”按钮：**系统设置 → 隐私与安全性**，滚到下方，在 `install.command` 旁点 **仍要打开**，再双击一次。`uninstall.command` 同理。

If Finder still will not open `install.command`, use Terminal:

若 Finder 仍打不开 `install.command`，用终端：

```bash
cd /path/to/paperfig
chmod +x install.command install.sh install/install.command install/install.sh
xattr -dr com.apple.quarantine .
bash install.sh
```

## License / 许可

**[GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html)**. Copyright © 2026 Zhao Li. See [`LICENSE`](LICENSE).
