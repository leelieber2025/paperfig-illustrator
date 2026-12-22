# How to use PaperFig / 使用说明

Adobe Illustrator CEP panel · License **[GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html)**

English, then the matching Chinese.

## 1. Install / 安装

The installer is in the folder that contains `CSXS/manifest.xml`.

安装脚本就在含 `CSXS/manifest.xml` 的目录里。

| OS / 系统 | Double-click / 双击 | Or run / 或执行 |
|-----------|---------------------|-----------------|
| Windows | `install.bat` | `powershell -ExecutionPolicy Bypass -File install.ps1` |
| macOS | `install.command` | `bash install.sh` |

To remove it, quit Illustrator and double-click `uninstall.bat` or `uninstall.command` in the same folder. That deletes only the PaperFig CEP folder.

要删除时，先退出 Illustrator，再在同一目录双击 `uninstall.bat` 或 `uninstall.command`。这只删除 PaperFig 的 CEP 文件夹。

Manual copy and `PlayerDebugMode`: [`INSTALL.md`](INSTALL.md).

手动复制和 `PlayerDebugMode` 见 [`INSTALL.md`](INSTALL.md)。

## 2. Open the panel / 打开面板

Quit and reopen Illustrator. **Window → Extensions** or **Extensions (Legacy) → PaperFig for Illustrator**. The footer shows the installed package version. Select a linked bitmap. The preview shows that image.

退出并重新打开 Illustrator。**窗口 → 扩展** 或 **扩展（旧版）→ PaperFig for Illustrator**。页脚显示已安装包的版本。选中链接的位图后，预览显示该图。

The panel opens on **Scale**. Raw and Export are hidden by default. Show either under **Settings → Advanced features**. No Fiji or Java setup is needed.

面板默认进入 **标尺**。**原始** 和 **导出** 默认隐藏，可在 **设置 → 高级功能** 打开。无需配置 Fiji 或 Java。

## 3. Tabs / 各页

The top stays put: preview, **Apply / Refresh / Reset**, **Artboard preview / Cancel preview / Hold = original**, and the notice.

顶部固定：预览、**应用 / 刷新 / 重置**、**画板预览 / 取消预览 / 按住=原图**，以及状态提示。

| Tab / 页 | Role / 作用 |
|----------|-------------|
| **Adjust / 调整** | RGB8 tone, color, filters, fluorescence keep-channel, presets. RGB8 色调、颜色、滤镜、荧光保留通道、预设。 |
| **Scale / 标尺** | Calibration and vector scale bar. 标定与矢量标尺。 |
| **Geom / 几何** | Rotate, flip, straighten. 旋转、翻转、拉平。 |
| **Crop / 裁剪** | Crop in file pixels. 按文件像素裁剪。 |
| **Inset / 放大插图** | Enlarged inset and source frame. 放大插图与原图框线。 |
| **Label / 标签** | Editable A/B/C labels with reusable styles. 可编辑图版标签与可复用样式。 |
| **Raw / 原始** | uint8/uint16 planes, histograms, group range lock. uint8/uint16、直方图、组范围锁定。 |
| **Export / 导出** | Optional batch and file format controls. 可选批量与格式设置。 |
| **⚙ Settings / 设置** | Fixed button at the right of the tab bar; show or hide advanced tabs. 标签栏右侧固定按钮；高级页开关。 |

Sliders update the preview only. **Apply** writes a full-resolution 8-bit display file and relinks. Undo with Ctrl/Cmd+Z. Raw files on disk are not modified.

滑块只改预览。**应用** 写出全分辨率 8 位展示图并重新链接。撤销用 Ctrl/Cmd+Z。不修改磁盘上的原始文件。

## 4. Adjust / 调整

**Fluorescence** is the default. It has per-channel Low/High and an overall Low/High that runs after the composite. **Photograph** has brightness, contrast, black/white points, color balance, grayscale, invert, blur, and sharpen.

默认是 **荧光照片**。各通道有低/高，另有一组整体低/高，作用在合成之后。**普通照片** 有亮度、对比、黑白点、色彩平衡、灰度、反相、模糊和锐化。

Turn on recoloring, then **Keep** the planes you want (all, pairs, or one). Hidden planes are zero on preview and on Apply. Color swatches match Fiji / ImageJ Merge Channels. The RGB picker is still there.

勾选 **启用换色**，再用 **保留** 留下要显示的平面。隐藏的平面在预览和应用时为零。色块与 Fiji / ImageJ 合并通道一致，仍可自选 RGB。

Presets store intensity and RGB colors. They do not store crop, rotation, or paths. **Apply** writes the display file.

预设保存强度和 RGB 颜色，不含裁剪、旋转或路径。**应用** 写出展示图。

## 5. Raw / 原始

Set **Raw source** and click **Load channels**. Supports TIFF, compressed OME-TIFF (including multi-series), BigTIFF, ImageJ hyperstacks, and unlabelled multi-page Z stacks directly via the built-in WASM decoder. Proprietary formats (CZI/ND2/LIF) should be exported to OME-TIFF first.

设置原始文件并点 **加载通道**。内置 WASM 解码器直接支持 TIFF、压缩 OME-TIFF（含单文件多 series）、BigTIFF、ImageJ hyperstack 和无标签多页 Z 堆栈。专有格式（CZI/ND2/LIF）请先导出为单文件 OME-TIFF。

Choose series, Z, and T (starting at 0). Keep one or two channels if you need to. Set low, high, color, and gamma. **Lock group ranges** uses one range for the batch and does not autoscale each image.

选择 Series、Z、T（从 0 起）。需要时只保留一到两个通道。设定下限、上限、颜色和 gamma。**锁定组范围** 整批共用一个范围，不按单张自动拉伸。

**Apply** writes an 8-bit display file. The raw file stays as it is.

**应用** 只写 8 位展示图，原始文件保持原样。

## 6. Scale / 标尺

The panel reads the selected image’s original pixel dimensions automatically. Pixel dimensions alone do not provide µm/px.

面板会自动读取所选图片的原始像素尺寸；仅凭像素尺寸无法得到 µm/px。

Methods / 方式:

- **Raw metadata · µm/px** / **原始元数据 · µm/px** (automatically probed from linked OME-TIFF / ImageJ TIFF even when the Raw tab is hidden / 即使隐藏「原始」页，选中 OME-TIFF 或 ImageJ TIFF 时也会自动读取其中的空间标定)
- **Two points on a known-length line (any direction)** / **已知长度线段的两端（任意方向）**

Pick / 拾取:

1. Choose the two-point method and enter the length and unit. 选择两点方式，填写长度和单位。
2. Click **Pick reference endpoints**. 点 **拾取参考端点**。
3. Zoom with the wheel, pinch, or − / +. **Fit** resets. Space-drag or middle-drag pans. A new selection returns to Fit. 用滚轮、捏合或 − / + 放大。**适合** 复位。空格拖或中键拖可平移。换选区后回到适合大小。
4. Click the two endpoints. Coordinates are full-source file pixels. 在预览上点两端。坐标是全图文件像素。
5. **Save calibration**, then set the bar and click **Create / update vector bar**. **保存标定**，再设置标尺并点 **创建/更新矢量标尺**。

Each image keeps its own calibration. Selecting an uncalibrated image clears the fields and does not reuse the previous µm/px. **Reuse last** copies the last saved calibration onto the current image. **Clear** removes only this image’s calibration.

每张图单独保存标定。选中未标定的图会清空字段，不会沿用上一张的 µm/px。**复用上次标定** 才把上次保存的标定抄到当前图。**清除** 只删这张图的标定。

**Save** writes a JSON preset through the system dialog, starting in `~/paperfig/scales` (Windows: `%USERPROFILE%\paperfig\scales`). **Load** opens that folder and applies the calibration and bar style.

**保存** 用系统对话框把 JSON 预设写到 `~/paperfig/scales`（Windows 为 `%USERPROFILE%\paperfig\scales`）。**加载** 从同一文件夹读入标定和标尺样式。

Crop, resize, and **Crop Reset** do not clear calibration. The bar uses display width times µm/px. A new bar joins the image in a group, so scaling the entire group scales both. If the image is inside a normal group, the bar joins that group. Select exactly one image; clipped groups are not changed. After cropping, replacing, or scaling only the image, update the bar. Do not use print DPI as spatial calibration.

裁剪、改大小和 **裁剪页的重置** 不会清除标定。标尺按显示宽度乘以 µm/px 计算。新标尺与图片编组，缩放整个组时会一起变化；图片已在普通组内则标尺加入该组。须明确选中一张图片，剪切蒙版组不会自动改动。裁剪、替换或单独缩放图片后，仍需更新标尺。不要把打印 DPI 当作空间标定。

## 7. Geom, Crop, Inset / 几何、裁剪、放大插图

**Rotate**, **Flip**, and **Straighten** change the artboard object immediately. They do not resample pixels. The angle field resets after a live rotate. **Straighten**: drag a line that should be horizontal; release rotates to that line. Esc cancels.

**旋转**、**翻转** 和 **拉平水平** 立即改画板对象，不重采样像素。实时旋转后角度归零。**拉平水平**：在预览上拖一条应成为水平的线，松开后按该线旋转。Esc 取消。

**Crop** and **Inset** cannot both be active. Switching clears the other. Leaving Inset exits inset mode and clears the inset left, top, width, and height.

**裁剪** 和 **放大框** 不能同时使用。切换会清掉另一种选区。离开放大插图页会退出放大框，并清掉插图的左、上、宽、高。

Crop left/top/width/height are file pixels. Width and height of 0, or **Reset** on the Crop tab, means no crop. **Original file px** locks width and height to the linked file’s pixel size. If Illustrator does not report that size, PaperFig reads PNG, JPEG, TIFF, GIF, or BMP on disk.

裁剪的左/上/宽/高是文件像素。宽和高为 0，或在裁剪页点 **重置**，表示不裁剪。**源文件像素** 把宽高锁到链接文件的像素尺寸。若 Illustrator 没有给出尺寸，PaperFig 会读磁盘上的 PNG、JPEG、TIFF、GIF 或 BMP。

**Apply** with a crop writes an upright image. Its aspect ratio is the cropped pixel size. The panel then returns to crop mode and clears the inset rectangle.

带裁剪的 **应用** 按直立方向写入。宽高比等于裁剪后的像素。完成后回到裁剪模式，并清掉插图区域。

**Inset:** open the **Inset** tab. Drag a box or type left/top/width/height. Choose the placement and gap next. Ratios are free, 1:1, 4:3, and 16:9. The PNG is a 1:1 crop of the linked file. Left/right: the inset height matches the main image. Above/below: the inset width matches the main image width, and its height follows the crop aspect ratio. **Apply** places the crop, a frame on the source, and leaders when **Draw leaders** is on. **Update inset** regenerates it from the current region and settings, replacing the previous inset for this image. An inset cannot be selected on its own. Applying a new adjustment to the main image does not change an existing inset; use **Update inset** to build it again. The source frame defaults to red; frame and leaders have their own weight, color, and dash (solid, dashed, dotted, dash-dot). Corners are miter, round, or bevel. Round with a radius above 0 uses a rounded rectangle when the box is axis-aligned. **Add scale bar when calibrated** adds a vector bar on the inset when a calibration exists. Opening Inset copies the Scale bar length, unit, line width, font size, margin, position, color, and text choice; you can then adjust them for the inset.

**放大插图：** 打开 **放大插图** 页。拖选或填写左/上/宽/高，然后选择放置位置和间距。比例为自由、1:1、4:3、16:9。PNG 是链接文件的 1:1 裁切。放在左右时，高度与主图一致。放在上下时，插图宽度与原图一致，高度由裁切区域的宽高比决定。点顶部 **应用** 放置子图和原图框；修改设置后点 **更新插图**，会按当前区域重新生成并替换本图原有插图。插图不能单独选中。主图再应用新的调整时，已有插图不会跟着变，需要点 **更新插图** 重新生成。原图框线默认红色；勾选 **绘制引线** 时加上互不交叉的引线。框和引线各自有线宽、颜色和线型（实线、虚线、点线、点划线）。拐角为尖角、圆角或斜角。圆角且半径大于 0、框又与轴对齐时，用圆角矩形。已有标定且勾选 **已标定则添加标尺** 时，插图上会加矢量标尺。每次打开插图页都会同步标尺页的长度、单位、线宽、字号、边距、位置、颜色和文字开关，之后仍可单独调整插图标尺。

## 8. Label / 标签

**Panel label:** type A, B, C, or another short label and click **Create / update label**. The default is outside the image at the top left. Use the font dropdown (Automatic works without choosing a font), regular/bold/italic style, size, color, and corner. Horizontal offset accepts negative values; positive moves inward from the chosen side. Vertical offset also accepts negative values; positive moves up and negative moves down. The text stays editable in Illustrator. Label text and settings stay in the panel until changed. Save named styles for later use; presets store appearance and position, not the letter. Add up to three staining labels with separate colors; blank slots are skipped. They default to the inside top left and follow slot order from left to right. The staining row has its own font, style, size, position, and signed horizontal and vertical offsets. Its text and settings are saved in label styles.

**图版标签：** 输入 A、B、C 等文字后点 **创建/更新标签**。默认放在图外左上角，可从下拉框选已安装字体，也可保留自动字体；还可设常规/粗体/斜体、字号、颜色和位置。左右偏移允许负值，正值向图片内侧移动；上下偏移也允许负值，正值向上、负值向下。文字在 Illustrator 中仍可编辑。文字与设置会一直保留，直到你修改；可保存命名样式供以后调用，样式不包含字母。还可添加最多三段染色说明，各自选颜色；空框不显示。默认在图内左上，按输入框顺序从左到右排。染色说明可单独选择字体、字形、字号、位置与正负左右/上下偏移；文字与设置会随标签样式保存。

## 9. Export / 导出

Select several images. Click **1 · Review selection**, then **2 · Apply checked**. One recipe, no crop, no rotation. Embedded images are skipped. **Stop** cancels the batch that is running.

多选图像。点 **1 · 审查选区**，再点 **2 · 应用勾选**。同一组参数，不裁剪、不旋转。嵌入图跳过。**停止** 取消正在提交的这一批。

Formats: PNG, JPEG, or uncompressed RGBA8 TIFF. DPI is print metadata, not spatial calibration. **Output location** defaults to **Auto** (next to the source file, or local `paperfig-out` when the source is on Desktop, Downloads, or a cloud folder); choose **Next to document (paperfig-out)** to keep generated links next to a saved `.ai` file for easier sharing.

格式为 PNG、JPEG 或未压缩 RGBA8 TIFF。DPI 只写入打印元数据，不是空间标定。**输出位置** 默认 **自动**（源文件旁，若源文件在桌面/下载/云盘则写到本机 `paperfig-out`）；需要把 `.ai` 连同链接图一起发给别人时，可选 **保存到文档旁边（paperfig-out）**。

**16-bit TIFF in the RGB workflow:** Single-page 16-bit TIFFs use the ImageJ `min`/`max` display range when present; without it, PaperFig maps each image's `[min, max]` to 8-bit, displays the range in the preview status with a warning, and records `displayRange` in the `.json` sidecar. When batch-processing multiple 16-bit TIFFs in **Export → Batch**, PaperFig automatically applies a single unified `[min, max]` range across the batch so inter-image intensity differences are preserved (or use the **Raw** tab with **Lock group ranges**).

**RGB 流程中的 16 位 TIFF：** 单页 16 位 TIFF 优先使用文件内 ImageJ 的 `min`/`max` 显示范围；没有该范围时，按本图 `[min, max]` 映射到 8 位，在预览状态栏显示所用范围并提示，同时将 `displayRange` 写入 `.json` 处理记录。在 **导出 → 多图统一处理** 中批量处理多张 16 位 TIFF 时，面板会自动计算整批统一的 `[min, max]` 范围，避免抹掉图间强度差异（也可在 **原始** 页使用 **锁定组范围**）。

**Supported TIFF formats:** Uncompressed, LZW, Deflate, PackBits, and JPEG-compressed TIFF; 8-bit and 16-bit grayscale or RGB/RGBA; striped, tiled, planar, predictor, BigTIFF, OME-TIFF, and ImageJ hyperstacks. No external Fiji or Java installation is required.

**支持的 TIFF 格式：** 无压缩、LZW、Deflate、PackBits、JPEG 压缩 TIFF；8/16 位灰度或 RGB/RGBA；strips/tiles、planar、predictor、BigTIFF、OME-TIFF 与 ImageJ hyperstack。无需安装外部 Fiji 或 Java。

## 10. Notes / 说明

The panel edits source orientation. The artboard preview keeps Illustrator’s rotation and flip. After Apply, an embedded image becomes a linked display PNG. That step does not recover the original microscopy file. Zoom the preview before picking scale endpoints.

面板按源方向编辑。画板预览保留 Illustrator 的旋转和翻转。嵌入图经应用后变成链接的展示 PNG，这一步不能还原原始显微文件。拾取标尺端点前先放大预览。

Module notes: [`ARCHITECTURE.md`](ARCHITECTURE.md).

模块说明见 [`ARCHITECTURE.md`](ARCHITECTURE.md)。
