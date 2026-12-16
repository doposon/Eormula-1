# 银石 · 车身自阴影与车漆反光

| 上一版 | 新版 |
| --- | --- |
| ![原版车尾](before-rear.png) | ![新版车尾](final-rear.png) |

留意尾翼下方、排气管内壁与悬挂连接点，再看引擎盖两侧的天空反光。两张都是同一发车格的游戏画面。

## 怎么玩

完整包解压后运行 `Start-Windows.cmd`，需要 Python 3。已有上一版独立 Graphics Lab 的玩家，也可以把 `Lighting-Update.zip` 解压到原目录，覆盖同名文件，保留原有 assets 和 src。点「车尾特写」，用鼠标拖动和滚轮观察。点「设为 A」再切换「车身自阴影」「环境遮蔽」，拖动 A/B 比较。

车漆反光与明暗对比默认均为 100%。喜欢更亮的车漆可以试试 125% 和 110%。点「进入游戏」会把这两个参数带到银石练习、排位和正赛。其他开关仅用于实验室对比。

| 晴天驾驶舱 | 大雨 T-Cam |
| --- | --- |
| ![晴天](final-driver.png) | ![雨天](final-rain.png) |
| 桥下 | 离开桥影 |
| ![桥下](final-bridge1097.png) | ![出桥](final-bridge1105.png) |

![漆面与轮胎](final-side.png)

## 渲染与实测

- 保留地面投影，把车身沿太阳方向的遮挡高度存入同一张纹理，四次深度比较后再柔化。玩家与相机 22 米内的赛车使用高精度投影网格接收自阴影。细小转向、轮胎旋转和不同车之间的相互投影尚未单独模拟。
- 11 款车共 2,657,699 个顶点，每点离线采样 96 个方向，存一个字节。凹陷处的间接照明和反射会减弱。用 GGX、Smith 和菲涅耳项区分车漆、金属、碳纤维及橡胶，共用一张颜色贴图的车型只能近似区分材质。
- 21 组静态环境立方图随玩家位置连续混合。天空、天气与太阳高光实时计算。附近车辆共享同一对环境图，车漆中没有实时镜像其他赛车。
- Playwright 与 Chromium 软件渲染，1024 × 576。同机位以 0.2126 R + 0.7152 G + 0.0722 B 计算屏幕像素均值，范围 0–255。排气管区域 (500,359,24,30) 从 79.9 降至 20.4，引擎盖 (425,278,65,47) 从 67.0 升至 85.9。关闭再开启自阴影和遮蔽，重复截图逐字节相同。
- [Spector.js 抓帧](spector-lighting.json) 显示静止发车格切换太阳首次绘制 269 次，复用投影后 247 次，关闭自阴影和遮蔽仍为 247 次。片元运算与采样仍有成本，抓帧耗时包含调试开销，不能推算硬件 FPS。
- 在根目录运行 `node tools/check-track-probes.mjs` 可每半米核对混合权重和跨线连续性。离线生成工具见 tools 下的 bake-car-ao.cpp、build-car-ao.mjs 与 bake-track-probes.py，分别使用 Embree 4、Node.js、Python Playwright 和 Chromium。玩家无需重新生成。
- 着色器参考 Three.js r184 的 [阴影采样](https://github.com/mrdoob/three.js/blob/r184/src/renderers/shaders/ShaderChunk/shadowmap_pars_fragment.glsl.js)、[环境遮蔽](https://github.com/mrdoob/three.js/blob/r184/src/renderers/shaders/ShaderChunk/aomap_fragment.glsl.js) 和 [物理材质](https://github.com/mrdoob/three.js/blob/r184/src/renderers/shaders/ShaderChunk/lights_physical_pars_fragment.glsl.js)。游戏仍用原有 WebGL 管线。

![控制面板](final-ui.png)
