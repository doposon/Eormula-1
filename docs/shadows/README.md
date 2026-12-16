# 银石 · 赛车投影

下载完整分支，解压后在 Windows 中运行 `Start-Windows.cmd`。在 Graphics Lab 中打开「增强光影」和「投影」，选择「环绕 · Orbit Car」。切换正午、下午、傍晚，可以观察同一辆赛车的影长、方向和边缘。

## 同一机位对比

| 上一版 | 车型网格投影 |
| --- | --- |
| ![原来的近似轮廓](old-side.png) | ![按车身、轮胎和翼面投射](v5-side.png) |

| 车头进入阴影 | 桥下 | 驶出阴影 |
| --- | --- | --- |
| ![进桥](v5-bridge1090.png) | ![桥下](v5-bridge1097.png) | ![出桥](v5-bridge1105.png) |

上图来自 Chromium 软件渲染的 1024 × 576 游戏帧。桥下三帧使用相同的傍晚光照和环绕机位。对红牛引擎盖上同一区域，取左上角为 (445, 270) 的 55 × 50 像素，按 RGB 加权计算画面亮度，依次约为 69、44、70。数字只用于比较这三张图。

可在 Lab 的浏览器控制台中复现。等待画面加载完毕，执行下面的设置，再单独执行各条 seek 命令。

```js
const lab = await graphicsLab.ready()
lab.configure({fixture:'grid',camera:'orbit',field:false,weather:'sunny',
  sun:2,speed:300,scale:1,lighting:true,shadow:true,reflections:true,
  orbitYaw:1.4,orbitPitch:.31,orbitDistance:6.2})
lab.seek(1090)
lab.seek(1097)
lab.seek(1105)
```

## 实现与限制

- 11 支车队各有两级投影网格。网格从各队 GLB 的非透明部件生成，转换到统一的车头方向，去除车轮底部和模型放置基准之间的偏差。接触阴影根据车底三角形离地高度预计算。原始模型文件不需要改动。
- 每个顶点沿太阳光线投向地面。世界坐标采用 Y 轴向上，L 指向太阳。水平面上的交点满足 `Q.xz = P.xz - (P.y - groundY) * L.xz / L.y`。坡道上根据分块采样的路面高度修正。车队共享一张 1280 × 960 的离屏纹理，玩家使用 512 × 384，其他车辆各使用 256 × 192。
- 投影使用覆盖率和最高遮挡点两路数据，按离地高度和太阳角度调整柔化范围。车漆和地面在同一套银石日照图上先比较高度再插值。进入遮挡区时，太阳高光消退，环境反射和补光也随之减弱。
- 同一发车格切换至傍晚后，22 辆车首次绘制共 269 次，复用轮廓时共 247 次，两帧 PNG 完全相同。转弯、切换太阳或切换远近网格会更新相应投影。绘制次数不能直接换算为玩家电脑的 FPS。
- 这版采用固定姿态的简化投影网格，车轮花纹旋转、细微转向和悬挂行程没有单独投射。车身接收场景日照图内的静态遮挡，暂未计算不同赛车相互投影。赛道日照图只覆盖三个太阳预设，细栏杆和树叶的阴影精度有限。

生成工具位于 `tools/build-shadow-meshes.mjs`，用 Node.js 和 meshoptimizer 1.2.0 在仓库根目录运行。预生成文件 `assets/lab-casters.bin` 已随包提供。滤波设计参考 [Three.js r184 阴影采样](https://github.com/mrdoob/three.js/blob/r184/src/renderers/shaders/ShaderChunk/shadowmap_pars_fragment.glsl.js) 和 [meshoptimizer 简化接口](https://github.com/zeux/meshoptimizer/tree/master/js#simplifier)。
