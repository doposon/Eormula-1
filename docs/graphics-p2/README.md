# 银石 P2 光照对照

[游戏](../../index.html)与[实验室](../../graphics-lab.html)默认开启 HDR。游戏内在「设置 → 显示」切换。可以在实验室选择固定场景，点「设为 A」，切换 HDR 再拖动 A/B。也可[直接查看旧版光照](../../graphics-lab.html?hdr=0)。

| 固定场景 | 原图 | P2 |
| --- | --- | --- |
| 晴天正午 | [P0](../graphics-p0/noon.png) | [P2](noon.png) |
| 傍晚逆光 | [P0](../graphics-p0/sunset.png) | [P2](sunset.png) |
| 阴天 | [P0](../graphics-p0/overcast.png) | [P2](overcast.png) |
| 大雨 | [P0](../graphics-p0/rain.png) | [P2](rain.png) |

[测量记录](metrics.json)使用同一 Chromium 软件渲染器、1280 × 720 和固定第 0 帧。与 P0 比较时，HDR 每帧增加一个全屏三角形。这里每景记录一次预热后同步回读的时间，不能据此推算设备帧率。EA 参考图与银石机位、车型和天气并非完全一致，调光主要参考亮部、阴影、地平线雾和湿路反射。

WebGL 2 支持 EXT_color_buffer_float 时，场景用 RGBA16F。动态模糊、烟雾和雨滴按需解析颜色，保留深度和模板附件，场景 alpha 供深度读取。最后统一做固定曝光、ACES 曲线和 1/2.2 输出转换。赛道底色采用 sRGB 纹理，车队贴图在采样后解码以节省显存。草地高度和预计算数据保持线性。

Low 关闭场景 MSAA，Mid 请求 2×，High 请求 4×。颜色与深度附件必须共同支持采样数。当前 SwiftShader 仅支持 4×，因此 Mid 也使用 4×。实验室状态栏显示实际值。关闭 HDR、缺少浮点扩展或 WebGL 1 回退时，保留原始画布抗锯齿。

## 复测

```sh
node --test tools/hdr.test.mjs tools/webgl.test.mjs
python3 tools/graphics_baseline.py --expect 2 --hdr --compare docs/graphics-p0 --output test-results/hdr
python3 tools/graphics_baseline.py --expect 2 --compare docs/graphics-p0 --output test-results/off
python3 tools/graphics_baseline.py --expect 2 --disable-float --compare docs/graphics-p0 --output test-results/no-float
python3 tools/graphics_baseline.py --expect 1 --disable-webgl2 --compare docs/graphics-p0 --output test-results/gl1
```

本次三个 LDR 路径的四景逐像素比较均无差异。跨设备或浏览器版本可能存在差异。

[后续画质待办与 SF26 对照方法](../GRAPHICS_TODO.md)
