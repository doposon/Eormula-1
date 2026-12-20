# 银石雨天路面

正式游戏的银石赛道和 Graphics Lab 共用这一版渲染。保留原有的驾驶物理、抓地力和镜头雨珠。

## 同一机位对比

在 Graphics Lab 选择银石发车区、大雨、转播镜头，打开对手与反射，关闭空中雨丝和镜头雨珠以便观察地面。

| 更新前 | 更新后 |
| --- | --- |
| ![原来的横向条纹](before.png) | ![不规则湿地和近车倒影](after.png) |

[车头近景](front.png) · [弯道追尾视角，开启雨效，模拟车速 235 km/h](at-speed.png)

## 实现与取舍

- 路面按赛道坐标采样多种尺度的凹凸，打散重复横条。小雨以薄水膜为主，大雨时浅洼逐渐连成片。贴近地面观察时，天空反射会更明显。
- 沿赛车常走的路线预先计算两条略干的轮迹。它们随赛道弯曲，未模拟每辆车实时挤开积水。对白线和发车格降低反光，保持可读性。
- 复用湿地反射缓冲和赛车简化网格。用 11 支车队的原车贴图生成低成本的倒影颜色。近车倒影随朝向和路面坡度变化，在距相机 30 至 45 米之间淡出。车身文字等小细节不逐一反射。
- 修改车辆源模型后，可在项目根目录运行 `python tools/bake-mirror-colors.py` 重建颜色文件，需要 NumPy、SciPy 与 Pillow。正常游玩无需运行。

## 验证

Chromium 和 SwiftShader 下，11 组画面检查均无 WebGL 错误，晴天追尾对照图与改动前逐字节相同。正式游戏从菜单进入银石大雨练习赛也已验证。大雨转播镜头的绘制调用数从 93 增至 98，车载镜头从 251 增至 257。此结果不能推算真实显卡的帧率。

## 技术参考

- Sébastien Lagarde 介绍了[湿表面的光学特性](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/)和[雨量与积水的变化](https://seblagarde.wordpress.com/2013/01/03/water-drop-2b-dynamic-rain-and-its-effects/)。
- Anderson Mancini 介绍了[用模糊的平面反射表现湿地](https://andersonmancini.dev/blog/wet-ground-without-ssr.md)。
