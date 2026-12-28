import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carBodyFrame, cockpitCamera, bodyDirection, DRIVING_CAMERAS } from '../src/camera.mjs';

const teams = ['redbull','ferrari','astonmartin'];
const close = (a, b) => assert.ok(Math.abs(a-b) < 1e-9, `${a} != ${b}`);
const dot = (a,b) => a.reduce((sum,v,i)=>sum+v*b[i],0);

test('V cycles through the five driving views', () => {
  assert.deepEqual(DRIVING_CAMERAS, ['chase','cockpit','halo','frontwing','rear']);
});

test('all team origins face forward, with the seat below the Halo', () => {
  for (const team of teams) for (const heading of [0, Math.PI/2, Math.PI, -.7]) {
    const frame = carBodyFrame(team, 100, 40, -70, heading, {pitch:0,roll:0});
    const c = cockpitCamera(frame);
    const seat = -.1;
    close(c.eye[0],100+seat*Math.cos(heading));
    close(c.eye[1],40+.72);
    close(c.eye[2],-70+seat*Math.sin(heading));
    const forward = c.center.map((x,i)=>x-c.eye[i]);
    assert.ok(dot(forward,[Math.cos(heading),0,Math.sin(heading)])>21);
    assert.ok(c.near<.1, 'Nearby steering wheel must survive near clipping, including Silverstone');
  }
});

test('camera remains rigid to the rendered chassis on slopes and road feedback', () => {
  for (const team of teams) for (const pitch of [-.32,0,.32]) for(const roll of [-.12,.12]) {
    const frame = carBodyFrame(team, -250, 64.3, 700, 1.2, {pitch,roll});
    const c=cockpitCamera(frame);
    const axes=[[1,0,0],[0,1,0],[0,0,1]].map(v=>bodyDirection(frame,v));
    const offset=c.eye.map((v,i)=>v-[frame.x,frame.y,frame.z][i]);
    close(dot(offset,axes[0]),-.1*frame.sign);
    close(dot(offset,axes[1]),.72-frame.originY);
    close(dot(offset,axes[2]),0);
    close(Math.hypot(...c.up),1);
    const direction=c.center.map((v,i)=>v-c.eye[i]);
    close(dot(direction,axes[0]),22*Math.cos(2*Math.PI/180)*frame.sign);
    close(dot(direction,axes[1]),-22*Math.sin(2*Math.PI/180));
    assert.ok([...c.eye,...c.center,...c.up].every(Number.isFinite));
  }
});

test('other teams keep their existing cockpit camera', () => {
 for (const team of ['williams','alpine','audi','haas','racingbulls','cadillac']) {
  assert.equal(cockpitCamera(carBodyFrame(team,0,0,0,0,{pitch:0,roll:0})),null);
 }
});

test('Halo camera sits above cockpit and follows the same rigid chassis', () => {
 for (const team of teams) for (const pitch of [-.2,0,.2]) {
  const frame=carBodyFrame(team,0,35,0,.8,{pitch,roll:.04});
  const halo=cockpitCamera(frame,'halo'),seat=cockpitCamera(frame);
  assert.ok(halo.eye[1]>seat.eye[1]+.25);
  const axes=[[1,0,0],[0,1,0],[0,0,1]].map(v=>bodyDirection(frame,v));
  const offset=halo.eye.map((v,i)=>v-[frame.x,frame.y,frame.z][i]);
  close(dot(offset,axes[0]),(team==='redbull'?-.17:-.35)*frame.sign);
  close(dot(offset,axes[1]),(team==='redbull'?1.02:1.12)-frame.originY);
  assert.ok(halo.near<.1);
 }
});

test('MCL40 seat clears the headrest and Halo view clears the cockpit rim', () => {
  const frame = carBodyFrame('mclaren', 0, 0, 0, 0, {pitch:0,roll:0});
  const seat = cockpitCamera(frame);
  const halo = cockpitCamera(frame, 'halo');
  assert.ok(seat.eye[0] > 0 && seat.eye[0] < .4);
  assert.ok(seat.eye[1] > .69 && seat.eye[1] < .9);
  assert.ok(halo.eye[1] > 1.1 && halo.eye[0] < seat.eye[0]);
  assert.ok(halo.center[1] < halo.eye[1]);
});

test('W17 seat sees the wheel ahead and Halo mount clears the airbox', () => {
  const frame = carBodyFrame('mercedes',0,0,0,0,{pitch:0,roll:0});
  const seat = cockpitCamera(frame), halo = cockpitCamera(frame,'halo');
  assert.ok(seat.eye[0] > 0 && seat.eye[0] < .62);
  assert.ok(seat.eye[1] > .65 && seat.eye[1] < .88);
  assert.ok(halo.eye[0] < seat.eye[0] && halo.eye[1] > 1.12);
});

test('nose camera stays on the left and looks forward and down across model orientations', () => {
  for (const team of [...teams, 'mclaren', 'mercedes']) {
    const frame = carBodyFrame(team, 2, 0, 5, .8, {pitch:.08, roll:-.04});
    const camera = cockpitCamera(frame, 'frontwing');
    const left = bodyDirection(frame, [0, 0, -frame.sign]);
    const forward = bodyDirection(frame, [frame.sign, 0, 0]);
    const offset = camera.eye.map((v,i) => v - [frame.x,frame.y,frame.z][i]);
    const ray = camera.center.map((v,i) => v - camera.eye[i]);
    assert.ok(dot(offset,left) > .12);
    assert.ok(dot(offset,forward) > 1.5);
    assert.ok(dot(ray,forward) > 18 && dot(ray,camera.up) < -2);
  }
});
