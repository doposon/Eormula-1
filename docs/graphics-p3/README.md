# 银石 P3 镜头对照

[游戏](../../index.html)的「设置 → 显示」和[实验室](../../graphics-lab.html)共用同一套镜头效果。打开 [SF26 正面对照](../../graphics-lab.html?team=ferrari&shot=front&compare=1)或[侧逆光对照](../../graphics-lab.html?team=ferrari&shot=backlit&compare=1)，拖动 A/B 分界。左边是关掉五个镜头效果的 P2，右边是当前设置。「对比 P2」会暂停在当前帧并重新采集左侧画面，保留 HDR、天气、车速、机位和当前开关。换机位后可再次点击。

| 场景 | P2 | P3 |
| --- | --- | --- |
| 正午发车格 | [原图](../graphics-p2/noon.png) | [原图](noon.png) |
| 傍晚逆光 | [原图](../graphics-p2/sunset.png) | [原图](sunset.png) |
| 阴天 | [原图](../graphics-p2/overcast.png) | [原图](overcast.png) |
| 大雨 | [原图](../graphics-p2/rain.png) | [原图](rain.png) |
| SF26 低机位正面 | [原图](sf26-front-p2.png) | [原图](sf26-front.png) |
| SF26 侧逆光 | [原图](sf26-backlit-p2.png) | [原图](sf26-backlit.png) |

## 开关与成本

- 泛光从线性 HDR 提取亮部，阈值 1.0，过渡区 0.75–1.25。逐级缩小后用帐篷滤波逐级放大，合成强度 0.065，在曝光和 ACES 之前加入。Low 关闭，Mid 从四分之一宽高起做 3 层，High 从一半宽高起做 4 层，分别增加 0、5、7 次小分辨率绘制。单元 0 读场景，单元 9 用于最终泛光合成，保留 1–8 上的其他输入。
- 色彩分级、轻暗角和防色带抖动默认开启。分级略微提起接近黑色的细节，给阴影和亮部分别加入冷暖色调，保护中性白色和黑位。暗角在中心为零，四角最多衰减 4.5%。输出前加入固定屏幕坐标的单色抖动，幅度为半个 8 位色阶，静止时不闪烁。
- 轻锐化默认关闭，开启时在泛光合成前读取相邻四个像素，限制高反差边缘的增益。它和以上三项都在原有输出着色器内完成。场景深度、动态模糊、扬水、HUD、驾驶机位及比赛逻辑沿用 P2。
- 关闭 HDR 后镜头开关暂时不可用，重新开启会恢复原设置。可用 [lens=0](../../index.html?lens=0) 一次关闭 P3，或通过 bloom、colorGrade、vignette、dither 和 sharpen 参数分别指定 0 或 1。仅调整链接不会写入偏好。

## 观测

SF26 的两组原图在 864 × 486、晴天、第 0 帧、静止、无对手条件下拍摄。正面鼻锥中段样区（左上角为原点，横向 411–454，纵向 310–325）的 RGB 中位数从约 (211, 38, 71) 变成 (222, 43, 51)。P2 单独关闭环境反射时该处约为 (212, 15, 15)。贴图底色是深红，反射贡献了明显的蓝色。分级仅适度校正暖红色，车漆和反射探针留给 P4。260 km/h 跟拍还检查了路面和护栏的方向性模糊，以及鼻锥文字的清晰度。

[四景帧时间与像素差异](metrics.json)使用 Chromium SwiftShader，1280 × 720，固定第 0 帧，每景预热后同步回读一次。软件耗时只能复核流程，实际帧率需在目标硬件上测量。关闭 P3 后四景与已保存的 P2 逐像素一致。初次集成时还验证了 WebGL 1 及缺少浮点目标的回退，与 P0 四景一致。

## 常规复测

```sh
node --test tools/hdr.test.mjs tools/bloom.test.mjs tools/webgl.test.mjs
python3 tools/graphics_baseline.py --expect 2 --hdr --p3 --compare docs/graphics-p3 --output test-results/p3
python3 tools/graphics_baseline.py --expect 2 --hdr --compare docs/graphics-p2 --output test-results/p3-off
```

跨硬件、浏览器或驱动版本可能出现像素差异。兼容路径发生变化时，可按 [P2 的回退测试](../graphics-p2/README.md)加上 `--p3` 检查降级。
