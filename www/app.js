import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

const video = document.querySelector('#video');
const canvas = document.querySelector('#canvas');
const ctx = canvas.getContext('2d');
const el = id => document.getElementById(id);
let detector = null, stream = null, running = false, calibrating = false, lastTime = 0, sessionStart = 0, pausedTotal = 0, pauseStarted = 0, focusedSecs = 0, awaySecs = 0, closedSecs = 0, yawnSecs = 0, yawnAt = 0, yawnLatch = false, alertCount = 0, distractions = 0, yawns = 0, baseEar = 0, closedAt = 0, awayAt = 0, blinkTimes = [], score = 100;
let audioCtx = null, alarmOsc = null, alarmGain = null, alarmTimer = null, alarmHigh = false, badSince = 0;
const ALARM_DELAY_MS = 15000; // délai avant la sirène (en millisecondes)
const eyePairs = [[33,160,158,133,153,144],[362,385,387,263,373,380]];
function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function ear(l,p){return (dist(l[p[1]],l[p[5]])+dist(l[p[2]],l[p[4]]))/(2*dist(l[p[0]],l[p[3]]))}
function fmt(s){s=Math.max(0,Math.floor(s));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function setState(t){el('state').textContent=t}
function audioInit(){
  try{
    if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    if(audioCtx.state==='suspended')audioCtx.resume();
  }catch(e){}
}
function alarmStart(){
  if(alarmOsc)return;
  audioInit();
  if(!audioCtx)return;
  alarmOsc=audioCtx.createOscillator();
  alarmGain=audioCtx.createGain();
  alarmOsc.type='square';
  alarmOsc.frequency.value=800;
  alarmGain.gain.value=1;
  alarmOsc.connect(alarmGain);
  alarmGain.connect(audioCtx.destination);
  alarmOsc.start();
  alarmHigh=false;
  alarmTimer=setInterval(()=>{
    alarmHigh=!alarmHigh;
    if(alarmOsc)alarmOsc.frequency.setValueAtTime(alarmHigh?1300:800,audioCtx.currentTime);
  },300);
}
function alarmStop(){
  if(alarmTimer){clearInterval(alarmTimer);alarmTimer=null;}
  if(alarmOsc){try{alarmOsc.stop();}catch(e){}try{alarmOsc.disconnect();}catch(e){}alarmOsc=null;}
  if(alarmGain){try{alarmGain.disconnect();}catch(e){}alarmGain=null;}
}
function checkAlarm(bad,now){
  if(!bad){badSince=0;alarmStop();return;}
  if(!badSince)badSince=now;
  if(now-badSince>ALARM_DELAY_MS)alarmStart();
}
async function loadDetector(){
  if(detector) return detector;
  el('overlay').textContent='Chargement du moteur de vision local…';
  const vision = await FilesetResolver.forVisionTasks('./vision/wasm');
  detector = await FaceLandmarker.createFromOptions(vision, {
    baseOptions:{modelAssetPath:'./models/face_landmarker.task',delegate:'CPU'},
    runningMode:'VIDEO',numFaces:1
  });
  return detector;
}
async function cameraStart(){
  if(stream) return;
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:720},height:{ideal:960}},audio:false});
  video.srcObject=stream;await video.play();canvas.width=video.videoWidth;canvas.height=video.videoHeight;el('overlay').style.display='none';
}
function frame(now){
  if(!running)return;requestAnimationFrame(frame);if(video.readyState<2||!detector)return;
  const res=detector.detectForVideo(video,now);ctx.clearRect(0,0,canvas.width,canvas.height);const dt=Math.min(.1,(now-lastTime)/1000||0);lastTime=now;
  if(res.faceLandmarks?.length){
    const l=res.faceLandmarks[0];const e=(ear(l,eyePairs[0])+ear(l,eyePairs[1]))/2;const mouth=dist(l[13],l[14])/Math.max(.001,dist(l[78],l[308]));const nose=l[1],faceCenter=(l[234].x+l[454].x)/2;const off=Math.abs(nose.x-faceCenter);let eyeClosed=e<(baseEar?baseEar*.65:.19);
    if(eyeClosed){if(!closedAt)closedAt=now;if((now-closedAt)/1000>1.4){el('statusText').textContent='SOMNOLENCE DÉTECTÉE';el('hint').textContent='Ouvre les yeux, fais une pause';if((now-closedAt)/1000>1.5&&!closedSecs){alertCount++;closedSecs=.01;}closedSecs+=dt;score=Math.max(0,score-1.4);}}
    else{if(closedAt){blinkTimes.push(now);closedAt=0;}el('statusText').textContent=offFace(off)?'REGARD À VÉRIFIER':'CONCENTRÉ';el('hint').textContent=offFace(off)?'Reviens vers l’écran':'Bonne vigilance';focusedSecs+=dt;score=Math.min(100,score+.12);}
    const distracted=offFace(off);if(distracted){awaySecs+=dt;if(!awayAt)awayAt=now;if(now-awayAt>1800){distractions++;awayAt=now;score=Math.max(0,score-2);}}else awayAt=0;
    checkAlarm((eyeClosed&&closedAt&&(now-closedAt)/1000>1.4)||distracted,now);
    if(mouth>.42){if(!yawnAt)yawnAt=now;if(now-yawnAt>850&&!yawnLatch){yawns++;yawnLatch=true;score=Math.max(0,score-3);}}else{yawnAt=0;yawnLatch=false;}
    const xs=l.map(p=>p.x*canvas.width),ys=l.map(p=>p.y*canvas.height);const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;ctx.strokeStyle=distracted?'#ffbd59':'#37d67a';ctx.lineWidth=3;ctx.strokeRect(x,y,w,h);
  }else{el('statusText').textContent='VISAGE NON DÉTECTÉ';el('hint').textContent='Positionne ton visage devant la caméra';score=Math.max(0,score-.35);checkAlarm(true,now);}
  el('score').textContent=Math.round(score);el('focused').textContent=fmt(focusedSecs);el('distractions').textContent=distractions;el('yawns').textContent=yawns;el('alerts').textContent=alertCount;el('timer').textContent=fmt((now-sessionStart-pausedTotal)/1000);
}
function offFace(offset){return offset>.075}
el('start').onclick=async()=>{audioInit();try{if(!running){await cameraStart();await loadDetector();const now=performance.now();if(!sessionStart)sessionStart=now;else if(pauseStarted){pausedTotal+=now-pauseStarted;pauseStarted=0;}running=true;lastTime=now;badSince=0;el('start').textContent='Pause';setState('EN COURS');requestAnimationFrame(frame);}else{running=false;alarmStop();badSince=0;pauseStarted=performance.now();el('start').textContent='Reprendre';setState('PAUSE');}}catch(e){running=false;alarmStop();el('overlay').style.display='grid';el('overlay').textContent='Erreur caméra/moteur : '+(e?.message||e);setState('ERREUR');}};
el('calibrate').onclick=async()=>{try{await cameraStart();await loadDetector();el('overlay').style.display='grid';el('overlay').textContent='Garde les yeux ouverts et regarde l’écran pendant 4 secondes…';let vals=[];let start=performance.now();while(performance.now()-start<4000){const r=detector.detectForVideo(video,performance.now());if(r.faceLandmarks?.length){const l=r.faceLandmarks[0];vals.push((ear(l,eyePairs[0])+ear(l,eyePairs[1]))/2);}await new Promise(resolve=>setTimeout(resolve,100));}if(vals.length)baseEar=vals.reduce((a,b)=>a+b,0)/vals.length;el('overlay').textContent=baseEar?'Calibration réussie':'Visage non détecté, réessaie';setTimeout(()=>el('overlay').style.display='none',1400);}catch(e){el('overlay').textContent='Calibration impossible : '+e.message;setState('ERREUR');}};
el('reset').onclick=()=>{running=false;alarmStop();badSince=0;sessionStart=pausedTotal=pauseStarted=focusedSecs=awaySecs=closedSecs=yawnSecs=0;distractions=yawns=alertCount=0;score=100;closedAt=awayAt=0;el('start').textContent='Démarrer';setState('PRÊT');el('statusText').textContent='Session inactive';el('hint').textContent='Place ton visage dans le cadre';['score','distractions','yawns','alerts'].forEach(id=>el(id).textContent=id==='score'?'--':'0');el('focused').textContent=el('timer').textContent='00:00';};
window.addEventListener('beforeunload',()=>{alarmStop();stream?.getTracks().forEach(t=>t.stop());});
