// 솔버로 각 레벨의 승리 입력 경로(결정 간격별 held)를 뽑아 JSON 출력
const CORE=require('../src/core.js');const STEPS=8;
function solve(json){const L=CORE.prep(json);let front=[{P:CORE.newPlayer(L),held:false,path:[]}];let t=0;const DT=CORE.K.DT;
 while(front.length){const next=new Map();
  for(const n of front)for(const h of [false,true]){const P=CORE.clone(n.P);let tt=t;
   for(let s=0;s<STEPS;s++){tt+=DT;CORE.step(L,P,tt,h,h&&!n.held&&s===0);if(P.dead||P.won)break;}
   if(P.won)return n.path.concat([h?1:0]);if(P.dead)continue;
   const key=[Math.round(P.y*8),Math.round(P.vy),P.mode,P.gs,P.grounded,h,Object.keys(P.used).length].join();
   if(!next.has(key))next.set(key,{P,held:h,path:n.path.concat([h?1:0])});}
  t+=STEPS*DT;front=[...next.values()].slice(0,3000);}
}
console.log(JSON.stringify(CORE.LEVELS.map(l=>solve(l).join(''))));
