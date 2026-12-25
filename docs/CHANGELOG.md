## Split car models, cloud shadows and sun haze

**Models.** The Red Bull RB22 now has the steering wheel as its own node (`STEERING_WHEEL`, 25,221 triangles) plus an empty `steeringwheel_axis`; the Ferrari SF26 has its four wheels (`Front_Left`, `Front_Right`, `Rear_Left`, `Rear_Right`) and the steering wheel split out the same way. Wheel nodes keep the RB22 convention (origin = axle centre, local +Z = axle axis, camber in the rotation); the steering wheel's local +Z is the steering axis pointing towards the driver. Geometry, UVs, materials and textures are unchanged (every triangle checked one-to-one). `loadFerrariCar()` in `silverstone-race.mjs` and `src/game.js` now bakes node transforms into the vertices exactly like the RB22 loader, so the new local-space nodes land in place. Ferrari wheel spin / steering animation is not wired yet. Because `assets/lab-surface.bin` and `assets/lab-lod.bin` are baked per render batch, the entries of the two cars were rebuilt (old vertex data carried over, LOD triangles reassigned); `tools/pack_assets.py` packs the GLBs and updates the size table and `assets/manifest.json`. Full conventions: `docs/CAR_SPLIT.md`; split sources: `models/RB22_split.glb`, `models/SF26_split.glb`. `tools/rb22_wheels_smoke.py` now expects 42 RB22 batches.

**Cloud shadows and sun haze.** Two new graphics settings (both on by default, both in the settings panel and the graphics lab): *Cloud shadows* drifts patches of shade over the track and cars (only the direct sun is reduced, the sky fill stays; fades with overcast) and *Sun haze* makes the distance haze brighter, warmer and denser when looking towards the sun. With both off the image is pixel-identical to the previous build. New shader uniform `uSkyAir`; the lab can freeze the cloud clock with `cloudTime`.

## Touch controls for phones and tablets

New on-screen controls for landscape play on touch devices: GAS (rightmost) and BRAKE at bottom right, steer ◀ ▶ at bottom left, a camera icon beside SETTINGS (same as V), and EXIT at top left (same as Esc / Space). Buttons fire the same keyboard events as the keys, so the existing keyboard controls are untouched. Hidden on computers; `?touch=1` / `?touch=0` force it on / off. New `src/touch-controls.mjs`, `tools/touch.test.mjs` and `docs/TOUCH.md`; both offline exporters bundle the module.

## English / 中文 bilingual interface

The start screen (PRACTICE / GRAND PRIX) now has an English / 中文 switch underneath, and the settings panel has the same one. Chinese mode translates menus, HUD, timing, pause, replay, audio setup and the loading-screen facts; the choice is remembered. English remains the default and the source text. New `src/i18n.mjs`, `tools/i18n.test.mjs` (jsdom) and `docs/LANGUAGE.md`; both offline exporters bundle the module. Cache token bumped to `lang18`.

## English game UI, lock-up alert and per-lap replay

All game interface text now uses English motorsport terminology. A LOCK-UP alert appears next to the gear indicator. The pause menu offers replay of every valid completed lap in the current session, with lap selection, play/pause, restart, scrubbing, five driving cameras, Orbit Car and Track Overview. Dragging switches mounted replay views to orbit, and the mouse wheel zooms. Rendering temporarily uses recorded car/suspension/tyre state and restores live state after every frame; physics, timing and wear stay paused. Session reset clears the lap archive.

## Tyre compounds and timed stints

Pre-drive selection now offers soft/medium/hard/intermediate/wet tyres and 1–5 or unlimited laps. Compound grip and wear are tuned for the current dry surface; wet-weather performance is not simulated yet. Base road wear is quartered, grass reduced to 0.008 points/metre and front lockup to 4 points/second before compound multipliers. Each valid lap remains in the history. Finite stints show summed lap time and individual laps for about two seconds then fade, freeze timing at the target, and restart with R. Unlimited sessions keep recording and show each lap result.

## Optional tyre wear and HUD layout

Four tyre durability percentages appear at top left; lap timing moves to bottom right. The pre-drive team screen enables/disables wear. Fresh starts and grid resets fit new tyres. Actual travelled distance controls baseline and per-wheel grass wear; stationary cars never wear. Braking adds modest wear and lockup rapidly wears the front pair. Front axle grip reduces steering/yaw capacity (understeer); rear grip reduces traction and trajectory stability (slip/oversteer). Disabled wear uses full grip. Normal wear is 0.0004 percentage points/metre, grass 0.03; moving lockup adds 12 points/second to each front tyre. Replay fade now occupies only the final min(0.09s, 20% of duration), except the unchanged first clip.

## Grid asphalt, forgiving runoff edge, soft kerbs and replay fades

Spa now includes start-grid asphalt material 63 and patch-joint material 72. Runoff penalties begin 0.7m beyond the authored asphalt/kerb footprint. Singapore retains immediate road height contact, uses adjoining road rather than kerb faces for chassis attitude, samples broad slopes and damps road angles independently of the original spring-based kerb feedback. Removed discontinuous tyre-clearance boosts that caused chassis height jumps. Coast and brake-1 replays after the first fade to zero at their existing segment ends, preserving the original clips, timings and widening silent gaps.

## RB22 spin direction and sound spacing

RB22 wheel spin now reverses sign in the player, ghost and shadow renderers so forward travel rotates the tyres forward. Steering and camber remain intact. Sound 05 removes clip amplification, reduces coast/braking levels and introduces increasingly long silent gaps between coast and brake-1 repetitions.

## Spa runoff and Singapore ground contact

- Spa surface classification now uses the actual asphalt and kerb triangles. Green grass and sand runoff outside those meshes use low grip and strong speed-dependent drag, with slow throttle recovery. Other tracks retain their drag tuning.
- Singapore asphalt, lane markings and bridge deck now provide triangle-based contact across their complete elevation range. Removed the kerb-only 47.54 ± 0.8m height gate.
- Singapore chassis height follows the current road immediately, fits pitch/roll to its slope and samples four tyres for clearance, excluding height jumps onto overlapping bridge layers. RB22 origin clearance and projected shadows follow this contact.

## RB22 separated wheels

- Replaced the RB22 asset with the supplied 22.6 MB GLB, preserving its 41 material parts and embedded textures.
- Applied exported wheel rest transforms and pivots; four wheels spin, only the front pair steer. Camber axes are preserved during spin.
- Player, ghost and projected shadow use the same wheel articulation.
- Browser check passed for model loading, all four pivots and axes, spin and front-only steering uniforms.

# 开发记录

## 2.17.1 座舱镜头

- 按用户最终范围，仅校准 Red Bull RB22 与 Ferrari SF26；其余车型保留旧座舱行为。
- 将镜头从车外高位移到驾驶员位置，降低眼高，向前避开头枕，让 Halo 位于前方视野上方，看到方向盘、车鼻与前轮。
- 镜头与车身使用同一位置、俯仰、侧倾变换；天空方向同步使用镜头上方向。
- 这两种座舱的近裁切改为 0.05 米，避免银石原来的 0.45 米裁切切掉近处内饰。
- V 只循环第三人称、座舱、前翼和朝后；环绕与全图观察单独保留。
- 增加摄像机数学与浏览器画面检查；模型资源及原始基线指纹不变。
- 记录未来 Blender 空物体标记约定，见 CAMERA_MARKERS.md；当前版本尚未读取新模型的空物体。
- 提供单文件导出工具，便于无需开发服务器直接试玩。

## 2.17.0 项目整理

- 保留原始 HTML 与压缩包，放在仓库外 `/workspace/formula-racing-import/`。
- 将 28 份 base64 资源提取成二进制文件，未降低模型或贴图精度。
- 分离 HTML、原版样式、游戏脚本与资源加载入口；保留原版游戏逻辑。
- 新增加载进度及失败提示。
- 修复较矮窗口下车队确认按钮被裁切的问题：菜单面板现在可以滚动。
- 添加资源指纹清单与原版重建校验。
- 添加五条赛道、十一支车队选择、起步和暂停/恢复的浏览器检查。

## 已知限制和后续工作

- 原版存在非 2 的幂尺寸纹理生成 mipmap 的 WebGL 警告，本次未改动渲染逻辑。
- 尚未验证完整圈速、幽灵回放、墙体碰撞、所有镜头以及 Spa 长距离坡面驾驶。
- 浏览器自动检查使用软件渲染，不能证明实际设备上的 60 FPS。
- 全部资源仍在启动时下载；按需加载与更深入的渲染优化留待后续。
- 动态声浪和悬挂改进尚未实施。
- GitHub 发布与云环境发布是独立步骤；本地测试不代表已经发布。
