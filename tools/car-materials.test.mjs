import assert from 'node:assert/strict';
import test from 'node:test';
import {carPart,part} from '../src/car-materials.mjs';
import {daylight,bindDaylight} from '../src/daylight.mjs';
import {preset,surfaceOptions,surfaceKeys,showLensControls} from '../graphics-settings.mjs';

test('Split cars use material names, not the name of the wheel or its parent mesh',()=>{
 for(const materialName of ['tyre_tread','tread_medium.002','tread_medium.010','tread_medium.007','tread_medium']){
  assert.equal(carPart({group:1,name:'WHEEL_FL',materialName}),part.tread);
 }
 for(const materialName of ['tyre_sides','sidewall','sidewall.010']){
  assert.equal(carPart({group:4,name:'WHEEL_RR',materialName}),part.sidewall);
 }
 for(const materialName of ['sf25_carbon1_white','carbon.sw','mclaren_carbon2.002','force_india_carbon4','mercedes_carbon3.007']){
  assert.equal(carPart({group:0,name:'Body',materialName}),part.carbon);
 }
 for(const materialName of ['sf25_wheel_hub','discs','chrome.002','force_india_wheel','sf25_decals','redbull_paint','glass']){
  assert.equal(carPart({group:1,name:'tyre_tread',materialName}),part.other);
 }
});

test('Use geometric masks only for combined bodies and reset for the driver',()=>{
 for(const team of ['alpine','audi','cadillac','haas','racingbulls','williams']){
  assert.equal(carPart({name:team+'Body',group:0}),part.merged);
 }
 assert.equal(carPart({}),part.other);
 assert.equal(carPart({name:'driver'}),part.other);
 assert.equal(carPart({name:'Body',materialName:'redbull_color'}),part.other);
});

test('Material and sunny options are independent and survive switching HDR off and on',()=>{
 const options=surfaceOptions(new URLSearchParams('lens=0&softSun=0'));
 assert.deepEqual(options,{tyreCarbon:true,softSun:false});
 assert.deepEqual(surfaceOptions(new URLSearchParams('tyreCarbon=0')),{tyreCarbon:false,softSun:true});
 const inputs=Object.fromEntries(surfaceKeys.map(key=>[key,{}]));
 const root={getElementById:key=>inputs[key]};
 showLensControls(root,options,false,1);
 assert.ok(surfaceKeys.every(k=>preset[k] && inputs[k].disabled && !inputs[k].checked));
 showLensControls(root,options,true,.5);
 assert.ok(surfaceKeys.every(k=>!inputs[k].disabled && inputs[k].checked===options[k]));
});

test('Softer sunlight changes only sunny exposure and invalidates cached daylight immediately',()=>{
 const update=bindDaylight({useProgram(){}},[]);
 for(const weather of ['sunny','cloudy','light','medium','heavy']){
  for(const time of [0,1,2]){
   const ref=daylight(weather,time);
   const exposure=weather==='sunny'?[.60,.67,.96][time]:ref.exposure;
   assert.deepEqual(update(true,weather,time,null,true),{...ref,exposure});
   assert.deepEqual(update(true,weather,time,null,false),ref);
  }
 }
});
