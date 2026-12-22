# Changelog / 变更记录

## 2.0.1

- Clearing a calibration now also clears the copy stored by image id, so Save As does not bring back the old µm/px when the panel has not yet refreshed that id. A label or inset on a clipping mask is wrapped with the mask in a normal group, so updating the original no longer deletes the copy. An inset still cannot be selected on its own; apply a new adjustment to the main image, then use Update inset to rebuild it.
- 16-bit TIFF display range transparency and batch consistency: single-page 16-bit TIFFs now display their 16→8 mapping range in the preview status, warn when auto-stretching without ImageJ `min`/`max`, and record `displayRange` in `.json` processing records. When every 16-bit image in a batch uses the same display window, including each channel, that window is kept. When the windows differ, the batch asks whether to keep each image's own range or use one shared data range.
- Fixed Inset after Batch Apply using the unadjusted original image by resetting the applied baseline (`rerootAppliedBaseline`) after batch replacement.
- Fixed scale bars, figure labels, and insets duplicating after Apply or Save As, and prevented updating an image's scale bar from deleting a duplicated image's scale bar; per-image calibration now persists across Save As via stable `SCI_IMG_ID` tracking.
- Fixed ImageJ RGB stacks in the Raw tab dropping green and blue channels (now unpacked into `R`, `G`, `B`, and unexpected multi-sample layouts fail with a clear error).
- Fixed CSP in `client/index.html` blocking `blob:` Web Workers (`worker-src 'self' blob:`) so TIFF decoding runs off the main thread.
- Fixed ImageJ pixel calibration on uncompressed single-frame ImageJ TIFFs and `\u00B5m` unit escapes, and unified OME-TIFF default channel names (`C1`, `C2`, ...) across compressed and uncompressed files.
- Fixed GIF, BMP, and indexed/low-bit PNG opening in the RGB workflow without misleading TIFF errors.
- Added calibration save failure error reporting when `localStorage` is full, lightweight stat-based selection checks (`quickMetaStamp`) to avoid UI lag on large files, a **Next to document (`paperfig-out`)** output location option, and direct TIFF calibration probing in the Scale tab even when the Raw tab is hidden.
- Excluded `tests` and `scripts` from macOS source installs (`install.sh`), documented tested Illustrator/CSXS versions in `INSTALL.md`, expanded CI to Linux/Windows/macOS, updated devDependencies (`npm audit` clean), and added regression tests in `tests/audit-2.0.1.js`.
- 清除标定也会清掉按图片 ID 保存的那一份，面板还没刷新这个 ID 时另存为不会把旧的 µm/px 带回来。剪切蒙版上的标签或插图会和蒙版包进同一个普通组，更新原图不再删掉副本。插图仍不能单独选中；主图应用新的调整后，需要点「更新插图」重新生成。
- 16 位 TIFF 显示范围透明化与批量一致性：预览状态栏显示 16→8 映射范围，无 ImageJ `min`/`max` 走自动拉伸时给出提示，`.json` 记录保存 `displayRange`。一批 16 位图的显示窗口（含各通道）相同时沿用该窗口；不一致时询问是各用各的范围，还是改用统一数据范围。
- 修复批量应用后再做放大插图仍读取未调整原图的问题（批量替换后同步重设基线 `rerootAppliedBaseline`）。
- 修复标尺、标签与插图在再次应用或另存为后重复，以及更新原图标尺时误删副本标尺的问题；另存为后按图保存的标定也能通过持久化 `SCI_IMG_ID` 保持对应。
- 修复 ImageJ RGB 堆栈在「原始」页丢失绿、蓝通道的问题（完整解出 `R`、`G`、`B`，异常多样本布局明确报错）。
- 修复 `client/index.html` 的 CSP 拦截 `blob:` Worker 的问题（加入 `worker-src 'self' blob:`），恢复后台线程解码 TIFF。
- 修复未压缩单张 ImageJ TIFF 与 `\u00B5m` 单位转义导致像素标定读不到的问题，并统一压缩与未压缩 OME-TIFF 的默认通道名（`C1`、`C2`…）。
- 修复 GIF、BMP 及索引色/低位深 PNG 无法打开及误报 TIFF 错误的问题。
- 新增 `localStorage` 写满时的标定保存失败提示、选图阶段免全文件哈希（`quickMetaStamp`）、导出页「保存到文档旁边（`paperfig-out`）」选项，以及标尺页直接读取 TIFF 空间标定。
- 修复 macOS 源码安装脚本（`install.sh`）排除 `tests` 与 `scripts`，在 `INSTALL.md` 写明实测最低版本，CI 扩展为 Linux/Windows/macOS 三平台，修复开发依赖审计告警，并新增 `tests/audit-2.0.1.js` 回归测试。

## 2.0.0

- Removed all Fiji / Java / Bio-Formats external dependencies. PaperFig now runs completely self-contained inside the Illustrator CEP panel with no external software to install or configure.
- Added a built-in pure JS + WebAssembly TIFF decoder (`tiff-wasm` 0.2.1 lite, vendored) running in a Blob Web Worker with automatic main-thread fallback. Supports uncompressed, LZW, Deflate, PackBits, JPEG, predictor, tiled, planar, BigTIFF, 8/16-bit gray and RGB/RGBA, compressed OME-TIFF (including multi-series within one file), ImageJ hyperstacks, and unlabelled multi-page Z stacks.
- RGB workflow now opens 16-bit TIFFs directly and maps them to 8-bit using ImageJ's display range (`min=`/`max=` metadata or per-channel min/max).
- Enabled named ImageJ/Fiji lookup tables (`Grays`, `Fire`, `Ice`, `Spectrum`, `Glasbey`) in both live preview and Apply.
- Replaced soft blur and sharpen with ImageJ-compatible separable Gaussian Blur (σ = 0.8) and Unsharp Mask (radius = 1, weight = 0.40). Note: existing presets with soft blur or sharpen enabled will produce ImageJ-aligned results rather than the previous 3×3 box filter.
- Removed Fiji setup UI, first-run Fiji gate modal, `fiji-bridge.js`, `raw-service.groovy`, and `macros/*.ijm`; legacy `fijiPath` settings are cleaned up automatically on load.
- Fixed named LUTs having no effect: the LUT chosen in the panel is now passed to the live preview, Apply, and batch processing. The Worker decode timeout now grows with file size, and a slow decode no longer disables the Worker for the rest of the session. OME-TIFF channels without a `Name` are labelled C1, C2, and so on instead of their OME ID. Also removed leftover Fiji wording and styles.
- Fixed TIFF files showing no preview in Illustrator, with the red error "WebAssembly.Compile is disallowed on the main thread, if the buffer size is larger than 4KB". Illustrator's CEP 12 runs Chromium 99, which refuses to compile a WebAssembly module larger than 4 KB synchronously on the main thread. When decoding fell back from the Worker to the main thread, the decoder compiled the module that way. The main-thread fallback now loads the decoder asynchronously, and concurrent requests share one load.
- 彻底移除 Fiji / Java / Bio-Formats 外部依赖，PaperFig 现在完全在 Illustrator CEP 面板内独立运行，无需安装或配置任何外部软件。
- 内置纯 JS + WebAssembly TIFF 解码器（vendored `tiff-wasm` 0.2.1 lite），优先在 Blob Web Worker 中解码并在不可用时自动回退主线程。支持无压缩、LZW、Deflate、PackBits、JPEG、predictor、tiled、planar、BigTIFF、8/16 位灰度及 RGB/RGBA、压缩 OME-TIFF（含单文件多 series）、ImageJ hyperstack 及无标签多页 Z 堆栈。
- RGB 工作流现可直接读取 16 位 TIFF，并按 ImageJ 显示范围规则（`min=`/`max=` 元数据或逐通道最小/最大值）映射为 8 位显示。
- 启用命名 LUT（`Grays`、`Fire`、`Ice`、`Spectrum`、`Glasbey`），在面板预览与 Apply 中均实时生效。
- 柔化模糊与锐化升级为与 ImageJ 一致的可分离高斯模糊（σ = 0.8）与 Unsharp Mask（radius = 1, weight = 0.40）。注意：旧预设中若勾选了柔化模糊或锐化，效果将对齐 ImageJ 而与旧版 3×3 均值滤波略有差异。
- 移除 Fiji 设置面板、首次配置弹窗、`fiji-bridge.js`、`raw-service.groovy` 及 `macros/*.ijm`；升级后自动清理旧设置中的 `fijiPath`。
- 修复在面板中选择命名 LUT 后不起作用的问题：所选 LUT 现在会传入实时预览、Apply 和批量处理。Worker 解码超时时间改为随文件大小增加，某次解码较慢也不会让本次会话之后都停用 Worker。没有 `Name` 的 OME-TIFF 通道改为显示 C1、C2 等，而不再显示 OME ID。另外清理了遗留的 Fiji 字样和样式。
- 修复在 Illustrator 中打开 TIFF 时没有预览、并出现红色错误 "WebAssembly.Compile is disallowed on the main thread, if the buffer size is larger than 4KB" 的问题。Illustrator 的 CEP 12 使用 Chromium 99，它不允许在主线程上同步编译大于 4 KB 的 WebAssembly 模块，而解码从 Worker 回退到主线程时正是这样编译的。现在主线程回退改为异步加载解码器，同时发生的请求共用同一次加载。

## 1.3.3

- TIFF and raw jobs work with the current Fiji download for Windows, which has only the Jaunch launcher (`fiji-windows-x64.exe`) and Java 21. With 1.3.2, every macro there ended with "no success marker, exit 0". That Fiji starts and exits 0 on `fiji-windows-x64.exe --headless <macro>` without running the macro.
- On the Jaunch launcher, macros now start Fiji's own Java directly, the way Jaunch does: Fiji's `-D` settings, its `--add-opens` list, its memory setting, and `net.imagej.Main --headless -macro <macro> <argument>`. Fiji's output and exit code come back, so a failing macro shows its own message.
- If a launch method does not run the macro, PaperFig tries the next one: Fiji's Java with `-batch`, the launcher with `-batch`, the launcher with `--headless`, then `ImageJ-win64.exe` when it sits next to the launcher. `ImageJ-win64.exe` uses `--headless --console -macro`, then `-batch`. The method that works is remembered for each Fiji install and checked again after Fiji is updated. **Test connection** always checks again. A macro that fails on its own is reported once, not retried with every method.
- On Jaunch, the raw Bio-Formats service starts without `--ij2`, which the current Fiji rejects there.
- When no method runs a macro, the error lists the methods tried and the supported Fiji range. When the Java found is too old for that Fiji (for example Java 8 with a Fiji that needs Java 21), the error names the Java version to use. Plugin override notices and JVM option warnings are left out of error text. These errors are in Chinese in the Chinese interface.
- Tested on Windows: Fiji from July 2023 and December 2024 (`ImageJ-win64.exe`, Java 8); Fiji from May 2025 and the current stable (both launchers, Java 8); Fiji Latest (Jaunch, Java 21); and Fiji Latest without Java, with `JAVA_HOME` set to Java 21. Chinese temporary folders and Chinese TIFF paths work on Java 8.
- Windows 上当前下载的 Fiji 只有 Jaunch 启动器（`fiji-windows-x64.exe`）和 Java 21，现在 TIFF 和原始数据任务都能用了。1.3.2 在这个 Fiji 上每个宏都报"没有成功标记，退出码 0"：它收到 `fiji-windows-x64.exe --headless <宏>` 后启动又以 0 退出，宏根本没执行。
- 在 Jaunch 启动器上，宏现在像 Jaunch 一样直接启动 Fiji 自带的 Java：带上 Fiji 的 `-D` 设置、`--add-opens` 列表和内存设置，运行 `net.imagej.Main --headless -macro <宏> <参数>`。Fiji 的输出和退出码都能拿到，宏失败时显示宏自己的提示。
- 某种启动方式没有执行宏时，PaperFig 会换下一种：Fiji 的 Java 加 `-batch`、启动器加 `-batch`、启动器加 `--headless`，同目录有 `ImageJ-win64.exe` 时最后用它。`ImageJ-win64.exe` 先用 `--headless --console -macro`，再用 `-batch`。能用的方式按每个 Fiji 安装记住，Fiji 更新后会重新检查。**测试连接** 每次都重新检查。宏自身失败时只报告一次，不会把每种方式都试一遍。
- Jaunch 上的原始 Bio-Formats 服务启动时不再带 `--ij2`，当前 Fiji 在这里不接受它。
- 所有方式都运行不了宏时，报错会列出试过的方式和支持的 Fiji 范围。找到的 Java 对这个 Fiji 太旧时（比如用 Java 8 运行需要 Java 21 的 Fiji），报错会写明该用哪个 Java 版本。插件覆盖提示和 JVM 参数警告不再出现在报错里。中文界面下这些报错显示为中文。
- 已在 Windows 上测试：2023 年 7 月和 2024 年 12 月的 Fiji（`ImageJ-win64.exe`，Java 8）；2025 年 5 月的 Fiji 和当前 stable（两个启动器，Java 8）；Fiji Latest（Jaunch，Java 21）；不带 Java 的 Fiji Latest 加上指向 Java 21 的 `JAVA_HOME`。在 Java 8 上，中文临时目录和中文 TIFF 路径都能用。

## 1.3.2

- On Fiji's Jaunch launcher, the raw Bio-Formats service now gets the same `-D` settings Jaunch passes: `imagej.dir`, `ij.dir`, `fiji.dir`, `plugins.dir`, the native library folder, and the rest. Fiji is found even though the service runs in a temporary folder.
- Java for that service is looked up in Jaunch's order: the Java recorded in `fiji.cfg`, Fiji's own `java` folder, `JAVA_HOME`, the cjdk download cache (`%LOCALAPPDATA%\cjdk\cache` on Windows), then `java` on PATH. A Fiji without bundled Java works when one of these has Java. If none does, the error lists every place that was checked. Java 9 and later get Fiji's `--add-opens` settings through `JDK_JAVA_OPTIONS`, which Java 8 ignores.
- Chinese folder names work with Fiji on Java 8. That Java reads macro files in the Windows code page, not UTF-8, and both Windows launchers garble a non-ASCII macro path on the command line. Paths inside macros now use `fromCharCode` for non-ASCII characters. When the temporary folder has non-ASCII characters, such as a Chinese user name, macro files and the raw service folder go to `C:\ProgramData\PaperFig\tmp` instead. Each file is deleted after its job.
- When Fiji fails, the error shows both its output and its error stream. Before, any text on the error stream, such as a Java warning, hid the macro's own message.
- When the raw service is restarted for a retry, the whole Fiji process tree is ended, as on a timeout. Before, only the launcher was stopped, and its Java process could keep running.
- The Fiji launcher errors are shown in Chinese in the Chinese interface. Fiji output that spans several lines is now translated too.
- The headers of the bundled macros now say GPL-3.0, the project's license.
- 在 Fiji 的 Jaunch 启动器上，原始 Bio-Formats 服务现在带上 Jaunch 自己传的 `-D` 设置：`imagej.dir`、`ij.dir`、`fiji.dir`、`plugins.dir`、本地库目录等。服务虽然在临时目录里运行，也能找到 Fiji。
- 这个服务用的 Java 按 Jaunch 的顺序查找：`fiji.cfg` 里记录的 Java、Fiji 自带的 `java` 目录、`JAVA_HOME`、cjdk 下载缓存（Windows 上是 `%LOCALAPPDATA%\cjdk\cache`），最后是 PATH 里的 `java`。不带 Java 的 Fiji，只要其中一处有 Java 就能用。都找不到时，报错会列出所有查过的位置。Java 9 及以上通过 `JDK_JAVA_OPTIONS` 拿到 Fiji 的 `--add-opens` 设置，Java 8 会忽略它。
- 在 Java 8 上，含中文的文件夹名也能用 Fiji。这个 Java 按 Windows 代码页读取宏文件，不按 UTF-8；Windows 上两个启动器也都会把命令行里的非 ASCII 宏路径弄乱。现在宏里的路径用 `fromCharCode` 写非 ASCII 字符。临时目录含非 ASCII 字符时（比如中文用户名），宏文件和原始服务目录改放到 `C:\ProgramData\PaperFig\tmp`，每个文件在任务结束后删除。
- Fiji 失败时，报错同时显示它的输出和错误输出。以前只要错误输出里有内容（比如一条 Java 警告），宏自己的提示就被盖掉。
- 原始服务为重试而重启时，会结束整个 Fiji 进程树，和超时一样。以前只结束启动器，它的 Java 进程可能留下。
- 中文界面下，Fiji 启动器相关的报错显示为中文。多行的 Fiji 输出现在也能翻译。
- 自带宏文件的开头注明 GPL-3.0，与项目许可证一致。

## 1.3.1

- TIFF files open with either launcher that ships in a current Fiji on Windows. A saved path of `fiji-windows-x64.exe` stays on that Jaunch launcher. `ImageJ-win64.exe` still works. JPG still does not use Fiji.
- Jaunch was started with `-macro`. That build treats `-macro` as a macro file name (`macros\-macro`) and cancels. Jaunch macros now start as `--headless`, the macro path, and the argument. The macro writes its success marker to a file when it finishes. This launcher is a Windows GUI program, so its console output is empty, and it still exits 0 when the macro fails. No marker file means the macro failed.
- On Jaunch, the raw Bio-Formats service starts with Fiji's bundled Java: `java -Djava.awt.headless=true -cp jars\*;jars\bio-formats\*;plugins\* org.scijava.launcher.ClassLauncher net.imagej.Main --ij2 --headless --run`. `ImageJ-win64.exe` still uses `--ij2 --headless --console --run` and still returns macro text.
- Windows 上当前 Fiji 自带的两个启动器都能打开 TIFF。保存的路径如果是 `fiji-windows-x64.exe`，就继续用这个 Jaunch 启动器。`ImageJ-win64.exe` 仍然可用。JPG 仍不经过 Fiji。
- Jaunch 以前带 `-macro` 启动。该版本会把 `-macro` 当成宏文件名（`macros\-macro`）然后取消。现在 Jaunch 的宏以 `--headless`、宏路径和参数启动。宏正常结束时把成功标记写进文件。这个启动器是 Windows 图形程序，控制台输出是空的，而且宏失败时退出码仍是 0。没有标记文件就是失败。
- Jaunch 上的原始 Bio-Formats 服务改由 Fiji 自带的 Java 启动：`java -Djava.awt.headless=true -cp jars\*;jars\bio-formats\*;plugins\* org.scijava.launcher.ClassLauncher net.imagej.Main --ij2 --headless --run`。`ImageJ-win64.exe` 仍使用 `--ij2 --headless --console --run`，并且仍返回宏文本。

## 1.3.0

- Host scripts no longer parse panel JSON with `eval`. Injected code is rejected, and control characters round-trip.
- A full-range histogram no longer paints the top bin red. Right-click does not start a crop or inset. User actions stay ahead of background selection checks.
- Crop boxes keep their aspect inside the image. A zero-size crop is rejected. Channel Low equal to High no longer writes NaN. DPI 0 is rejected. File-normalized geometry follows a 180° rotation and a horizontal flip.
- PNG size reads the color-type byte. Mixed TIFF bits-per-sample is detected. TIFF byte order must be `II` or `MM`. Strip counts must cover every strip. A broken OME directory chain stops instead of reading past the file.
- A missing source file counts as changed during calibration, instead of throwing. Names that are not real length units are rejected.
- Fiji raw jobs use UTF-8, treat a missing series, Z, or T as 0, and always close the reader. Plane files are read without blocking the panel and must stay in the job folder. A timeout kills the Fiji process tree on Windows. Only `~/` expands as a home path.
- Recipe files go through a unique temporary name and are retried when Windows says the file is busy. Output folders are created with any missing parents. Temp-folder checks ignore case on Windows and macOS.
- CEP 9 and 10: styles no longer use `inset` or `:focus-visible`. The color picker opens from the keyboard. Scrolling inside an open menu does not close it. English collapse and expand labels are English.
- Install copies nested files and still skips scratch folders. A leftover install backup is removed before the swap. Uninstall wrappers return the real exit code. If PaperFig is not installed, an interactive window waits for Enter.
- The release zip omits tests and pack scripts, and marks `.sh` and `.command` executable. `read-raw.groovy` is removed.
- 宿主脚本不再用 `eval` 解析面板 JSON。注入代码会被拒绝，控制字符可以往返。
- 全范围直方图不再把最高一档画成红色。右键不会开始裁剪或插图框选。用户操作排在后台选区检查前面。
- 裁剪框在图像内保持宽高比。宽或高为 0 的裁剪会被拒绝。通道低值等于高值时不再写出 NaN。DPI 为 0 会被拒绝。文件坐标会跟上 180° 旋转和水平翻转。
- 读取 PNG 尺寸时包含颜色类型字节。能识别各通道位数不一致的 TIFF。TIFF 字节序必须是 `II` 或 `MM`。条带计数必须覆盖每一条。损坏的 OME 目录链会停止，不再读过文件末尾。
- 标定时，源文件缺失记为已改变，不再直接抛错。不是真实长度单位的名称会被拒绝。
- Fiji 原始数据任务使用 UTF-8。缺省的序列、Z、T 当作 0，并总会关闭读取器。平面文件异步读取，且必须留在任务目录里。超时会在 Windows 上结束整个 Fiji 进程树。只有 `~/` 会展开成用户主目录。
- 配方文件先写到唯一的临时名。Windows 报告文件被占用时会重试。输出目录会连同缺失的上级目录一起创建。判断临时目录时，Windows 和 macOS 忽略大小写。
- CEP 9 和 10：样式不再使用 `inset` 和 `:focus-visible`。颜色选择器可用键盘打开。在已打开的菜单里滚动不会关掉菜单。英文界面的收起和展开是英文。
- 安装会复制子目录里的文件，同时仍跳过临时文件。替换前会清掉残留的安装备份。卸载包装脚本返回真实退出码。未安装时，交互窗口会等按回车。
- 发布压缩包不含测试和打包脚本，并把 `.sh`、`.command` 标为可执行。已删除 `read-raw.groovy`。

## 1.2.9

- Raw crop fix: after a cropped raw Apply, the scale bar uses the placed crop width, not the full raw width. Before, the bar was too short by crop width ÷ raw width.
- Fiji's new launchers are found: `fiji-macos-arm64`, `fiji-macos-x64`, `fiji-windows-x64.exe`, `fiji-linux-x64`, and the nested macOS folder `/Applications/Fiji/Fiji.app`. They start without `--ij2` and `--console`, which they read as a macro name. `ImageJ-*` launchers work as before.
- `install.command` and `install.sh` are executable in git too. INSTALL.md explains Control-click → Open for Gatekeeper.
- Apply output does not land in a temporary folder when macOS reports it as `/private/var/...`. iCloud Drive and `Library/CloudStorage` folders use the durable output folder.
- `install.ps1` copies into a staged folder, checks it, then swaps it in. A failed copy leaves the previous install in place.
- The release zip contains only files tracked by git. Install also skips `_probe.js` and `.ipynb_checkpoints`.
- An OME pixel size with an unknown unit skips metadata calibration with a warning instead of failing the load. `&#181;m` and `Å` are read.
- File paths with `?` or `#` open in the preview. Without Arial, scale-bar text uses Helvetica or the current Illustrator font instead of failing.
- 原始数据裁剪修复：裁剪后执行 Apply，标尺按置入的裁剪宽度计算，不再按原始全宽。此前标尺会短到“裁剪宽 ÷ 原始宽”。
- 识别 Fiji 新启动器：`fiji-macos-arm64`、`fiji-macos-x64`、`fiji-windows-x64.exe`、`fiji-linux-x64`，以及 macOS 嵌套目录 `/Applications/Fiji/Fiji.app`。新启动器不再带 `--ij2` 和 `--console`（它们会被当成宏名）。`ImageJ-*` 启动器照旧可用。
- git 里的 `install.command` 和 `install.sh` 也带可执行权限。INSTALL.md 说明了门禁提示时按住 Control 点按 → 打开。
- macOS 把临时目录报成 `/private/var/...` 时，Apply 输出不再落进临时目录。iCloud 云盘和 `Library/CloudStorage` 下的文件改用持久输出目录。
- `install.ps1` 先复制到暂存目录并校验，再替换。复制失败时旧安装保持不变。
- 发布包只包含 git 跟踪的文件。安装时也会跳过 `_probe.js` 和 `.ipynb_checkpoints`。
- OME 像素尺寸单位无法识别时，跳过元数据标定并提示，不再读取失败。可读取 `&#181;m` 和 `Å`。
- 路径含 `?` 或 `#` 的文件可以预览。没有 Arial 时，标尺文字改用 Helvetica 或 Illustrator 当前字体，不再报错。

## 1.2.8

- Long panes use the system scrollbar with `display: block`, the form used by other Illustrator CEP panels. While this panel is in front, selection checks compare identity and position only and do not redraw. The check stops when the panel is closed or covered.
- 长页面使用系统滚动条，并加上其它 Illustrator CEP 面板用过的 `display: block`。面板在前台时，选区检查只比较身份和位置，不重绘画板。面板关掉或被盖住后停止检查。

## 1.2.7

- Long panes use a drawn scrollbar. Selection checks run only while the PaperFig panel is in front, and then when the selection changes, so the artboard does not flash behind another panel. `uninstall.command` and `uninstall.bat` remove only the PaperFig CEP folder.
- 长页面使用面板自己画的滚动条。只有 PaperFig 面板在前台、并且选区变化时才检查选中的图，被其它面板挡住时画板不再闪。`uninstall.command` 和 `uninstall.bat` 只删除 PaperFig 的 CEP 文件夹。

## 1.2.6

- The Adjust page puts fluorescence and photo controls above presets. macOS shows a scrollbar on long panes. Selection checks run only while the PaperFig panel is open and in front, so the artboard does not flash when another panel is active.
- 调整页把荧光和普通照片控件放在预设上面。macOS 上长页面显示滚动条。只有 PaperFig 面板打开并在前台时才检查选中的图，其它面板在前时画板不再闪。

## 1.2.5

- The Scale page keeps the loaded preset name at the top until you recalibrate or load another preset. Scale bars use the original µm/px and the current file’s pixel width. Apply on the Scale page creates or updates the scale bar. Apply on the Label page creates or updates the figure label.
- 标尺页顶部会一直显示已加载的预设名，直到重新标定或加载另一个预设。标尺用原标定的 µm/px 和当前文件的像素宽度。标尺页的「应用」创建或更新标尺。标签页的「应用」创建或更新图版标签。

## 1.2.4

- Labels list each installed font face. The default font is Arial, including scale-bar text. A missing bold or italic face uses faux bold or faux italic instead of failing. Empty dropdown choices keep an empty value.
- 标签列出每个已安装的字体。默认字体是 Arial，标尺文字也是。没有粗体或斜体时使用仿粗体或仿斜体，不再报错。下拉框的空选项会保持空值。

## 1.2.3

- Long tabs show a real scrollbar in Illustrator on macOS. The wheel scrolls the tab, batch list, and dropdown under the pointer. Dropdowns stay inside the panel.
- macOS 上的 Illustrator 里，长标签页显示固定滚动条。滚轮滚动指针下的标签页、批量列表和下拉菜单。下拉菜单保持在面板内。

## 1.2.2

- Adjust has two subpages. Fluorescence is the default: per-channel Low/High plus an overall Low/High after the composite. Photo has brightness, contrast, black/white points, color balance, grayscale, invert, blur, and sharpen.
- 调整页分为两个子页。默认是荧光照片：各通道低/高，另有一组作用在合成之后的整体低/高。普通照片有亮度、对比、黑白点、色彩平衡、灰度、反相、模糊和锐化。

## 1.2.1

- Inset source frames default to red. The color picker shows saved colors correctly. Update inset regenerates the current region.
- Panel labels can include up to three colored staining labels, each with its own font, style, size, and position.
- Reset clears only the active Adjust, Crop, or Inset page. Scale reads the original pixel size and gives bar length its own unit. Opening Inset copies the current Scale bar style, including margin and text.
- 插图原图框线默认红色。颜色选择器正确显示已存颜色。更新插图按当前区域重新生成。
- 图版标签可加最多三段彩色染色说明，各自有字体、字形、字号和位置。
- 重置只清除当前调整、裁剪或插图页。标尺自动读取原图像素尺寸，长度有独立单位。打开插图页会同步当前标尺样式，包括边距和文字开关。

## 1.2.0

- Scale bars are grouped with their image and move with a whole-group transform.
- Panel labels: saved styles, installed fonts, black or white presets, and signed horizontal and vertical offsets.
- 标尺与图片编组，整体变换时一起移动。
- 图版标签支持已存样式、已安装字体、黑白颜色预设，以及可输入负值的左右和上下偏移。

## 1.1.0

- Crop and Inset are separate tabs. Raw and Export stay hidden until Settings → Advanced features. Fiji is requested only when a file needs it. The panel opens on Scale.
- 裁剪和放大插图分成独立页。原始和导出默认隐藏，在设置里打开。只有文件需要 Fiji 时才提示配置。面板默认进入标尺。

## 1.0.0

First public release of PaperFig for Illustrator under GPL-3.0.

PaperFig for Illustrator 首次公开发布，采用 GPL-3.0 许可。
