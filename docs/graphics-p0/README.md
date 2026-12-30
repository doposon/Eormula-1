# Silverstone · P0 画面对照

在 [Graphics Lab](../../graphics-lab.html) 的「P0 / 固定场景」下选择画面。按钮会暂停播放并还原第 0 帧、100% 分辨率和同一套光影参数。此版本的天空只依赖视线、太阳与天气，阴影使用静态光照图，没有随实时时钟变化的 `cloudTime`。雨滴与扬水按固定帧取样。以下为无 HUD 的 WebGL1 原图。

| 场景 | 检查内容 |
| --- | --- |
| [晴天正午](noon.png) | 发车格追尾，22 辆车、远景简化、看台和地面投影 |
| [傍晚逆光](sunset.png) | 侧面低机位，车身暗部、天空、轮廓和长投影 |
| [阴天](overcast.png) | 首弯追尾，草地、路缘、天空和远景 |
| [大雨](rain.png) | 首弯环绕，235 km/h 下的水雾、雨滴、湿路反射和动态模糊 |

[测量记录](metrics.json) 包含浏览器、渲染器、场景参数、绘制次数、三角形数、RGBA 指纹与每场景 5 次计时。使用 Chromium + SwiftShader，画布 1280 × 720，DPR 1。预热后用 `performance.now()` 记录命令提交时间 `submitMs`，并通过单像素同步回读测得含等待与回读开销的 `frameMs`。截图编码和浏览器刷新等待不计入。软件渲染读数不能代表玩家设备的帧率。

## P1 · WebGL 2 迁移

主游戏和实验室优先使用 WebGL 2。若创建上下文失败则自动尝试 WebGL 1。可在[实验室强制使用 WebGL 1](../../graphics-lab.html?webgl=1)，「进入游戏」会保留该参数。实验室顶部和导出的 JSON 都会显示实际版本。独立的 `classic.html` 仍使用原有渲染器。

WebGL 2 使用 GLSL ES 3.00，直接使用内置的 32 位索引、导数和纹理 LOD 功能。WebGL 1 按原有扩展能力渲染。两条路径共用着色计算，保留场景 alpha 中的深度数据，供烟雾与动态模糊使用。

在同一 Chromium 与 SwiftShader 上，[WebGL 2 复测](webgl2-comparison.json)与自动回退到 WebGL 1 的复测均与 P0 一致。4 个场景共 3,686,400 个像素，RGBA 差异为 0。绘制次数与三角形数量也一致。跨设备和不同浏览器可能有浮点或抗锯齿差异。

安装 `tools/requirements-test.txt` 和 Chromium 后，在仓库根目录运行以下命令。第二条浏览器测试会模拟无法创建 WebGL 2 上下文的设备。仅在同一环境下要求逐像素一致。

```sh
node tools/webgl.test.mjs
python3 tools/graphics_baseline.py --expect 2 --compare docs/graphics-p0 --output test-results/p1
python3 tools/graphics_baseline.py --expect 1 --disable-webgl2 --compare docs/graphics-p0 --output test-results/fallback
```
