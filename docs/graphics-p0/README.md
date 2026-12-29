# Silverstone · P0 画面对照

在 [Graphics Lab](../../graphics-lab.html) 的「P0 / 固定场景」下选择画面。按钮会暂停播放并还原第 0 帧、100% 分辨率和同一套光影参数。此版本的天空只依赖视线、太阳与天气，阴影使用静态光照图，没有随实时时钟变化的 `cloudTime`。雨滴与扬水按固定帧取样。以下为无 HUD 的 WebGL1 原图。

| 场景 | 检查内容 |
| --- | --- |
| [晴天正午](noon.png) | 发车格追尾，22 辆车、远景简化、看台和地面投影 |
| [傍晚逆光](sunset.png) | 侧面低机位，车身暗部、天空、轮廓和长投影 |
| [阴天](overcast.png) | 首弯追尾，草地、路缘、天空和远景 |
| [大雨](rain.png) | 首弯环绕，235 km/h 下的水雾、雨滴、湿路反射和动态模糊 |

[测量记录](metrics.json) 包含浏览器、渲染器、场景参数、绘制次数、三角形数、RGBA 指纹与每场景 5 次计时。使用 Chromium + SwiftShader，画布 1280 × 720，DPR 1。预热后用 `performance.now()` 记录命令提交时间 `submitMs`，并通过单像素同步回读测得含等待与回读开销的 `frameMs`。截图编码和浏览器刷新等待不计入。软件渲染读数不能代表玩家设备的帧率。

安装 `tools/requirements-test.txt` 和 Chromium 后，在仓库根目录运行以下命令复测 WebGL1。默认输出到 `test-results/graphics`。同一浏览器与渲染器下检查场景参数、绘制规模和每个 RGBA 像素，任何差异都会报告。

```sh
python3 tools/graphics_baseline.py --expect 1 --disable-webgl2 --compare docs/graphics-p0
```
