export const rb22SteeringCenter=[.3623,.509,0];

export function steeringAngle(steer){
 return Math.max(-Math.PI*5/12,Math.min(Math.PI*5/12,-steer*8));
}

export function driverFit(team,asset){
 const pivot=asset.wheelCenters?.[5];
 if(team==='redbull')return {pivot:rb22SteeringCenter,scale:1,sign:1,animated:true};
 if(pivot){
  const {min,max}=asset.steeringBounds;
  return {pivot,scale:(max[2]-min[2])/.22375,sign:team==='mclaren'?1:-1,animated:true};
 }
 return {pivot:[-.36,.045,0],scale:1,sign:-1,animated:false};
}
