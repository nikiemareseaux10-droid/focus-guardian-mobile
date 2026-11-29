// Focus Guardian Mobile - robust startup
let FaceLandmarker, FilesetResolver;
const video = document.querySelector('#video');
const canvas = document.querySelector('#canvas');
const ctx = canvas?.getContext('2d');
const el = id => document.getElementById(id);

let detector = null, stream = null, running = false;
let calibrating = false, lastTime = 0, sessionStart = 0;
let focusedSecs = 0, awaySecs = 0, closedSecs = 0, yawnSecs = 0;
let yawnAt = 0, yawnLatch = false, alertCount = 0, distractions = 0;
let yawns = 0, baseEar = 0, closedAt = 0, awayAt = 0;
let blinkTimes = [], score = 100;

const eyePairs = [[33,160,158,133,153,144],[362,385,387,263,373,380]];

function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function ear(l,p){
  return (dist(l[p[1]],l[p[5]])+dist(l[p[2]],l[p[4]]))/(2*dist(l[p[0]],l[p[3]]));
}
function fmt(s){
  s=Math.max(0,Math.floor(s));
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
}
function setState(t){if(el('state'))el('state').textContent=t}
function showOverlay(message,show=true){
  if(!el('overlay'))return;
  el('overlay').textContent=message;
  el('overlay').style.display=show?'grid':'none';
}

async function loadDetector(){
  if(detector)return detector;
  showOverlay('Chargement du moteur de vision…');
  try{
    const visionModule=await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22');
    FaceLandmarker=visionModule.FaceLandmarker;
    FilesetResolver=visionModule.FilesetResolver;
    const vision=await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm'
    );
    const options={
      baseOptions:{
        modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
      },
      runningMode:'VIDEO',
      numFaces:1
    };
    try{
      detector=await FaceLandmarker.createFromOptions(vision,{
        ...options,
        baseOptions:{...options.baseOptions,delegate:'GPU'}
      });
    }catch(gpuError){
      detector=await FaceLandmarker.createFromOptions(vision,options);
    }
    showOverlay('',false);
    return detector;
  }catch(error){
    showOverlay('Moteur de vision indisponible. Vérifie Internet puis réessaie. Détail : '+(error?.message||error));
    setState('ERREUR MOTEUR');
    throw error;
  }
}

async function cameraStart(){
  if(stream)return;
  if(!navigator.mediaDevices?.getUserMedia)
    throw new Error('Caméra non disponible dans cette version Android.');
  stream=await navigator.mediaDevices.getUserMedia({
    video:{facingMode:'user',width:{ideal:720},height:{ideal:960}},
    audio:false
  });
  video.srcObject=stream;
  await video.play();
  canvas.width=video.videoWidth;
  canvas.height=video.videoHeight;
  showOverlay('',false);
}

function offFace(offset){return offset>.075}

function frame(now){
  if(!running)return;
  requestAnimationFrame(frame);
  if(video.readyState<2||!detector)return;

  const res=detector.detectForVideo(video,now);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const dt=Math.min(.1,(now-lastTime)/1000||0);
  lastTime=now;

  if(res.faceLandmarks?.length){
    const l=res.faceLandmarks[0];
    const e=(ear(l,eyePairs[0])+ear(l,eyePairs[1]))/2;
    const mouth=dist(l[13],l[14])/Math.max(.001,dist(l[78],l[308]));
    const nose=l[1],faceCenter=(l[234].x+l[454].x)/2;
    const off=Math.abs(nose.x-faceCenter);
    const eyeClosed=e<(baseEar?baseEar*.65:.19);

    if(eyeClosed){
      if(!closedAt)closedAt=now;
      if((now-closedAt)/1000>1.4){
        el('statusText').textContent='SOMNOLENCE DÉTECTÉE';
        el('hint').textContent='Ouvre les yeux, fais une pause';
        if((now-closedAt)/1000>1.5&&!closedSecs){
          alertCount++;
          closedSecs=.01;
        }
        closedSecs+=dt;
      }
    }else{
      if(closedAt){blinkTimes.push(now);closedAt=0;}
      el('statusText').textContent=offFace(off)?'REGARD À VÉRIFIER':'CONCENTRÉ';
      el('hint').textContent=offFace(off)?'Reviens vers l’écran':'Bonne vigilance';
      focusedSecs+=dt;
      score=Math.min(100,score+.12);
    }

    const distracted=offFace(off);
    if(distracted){
      awaySecs+=dt;
      if(!awayAt)awayAt=now;
      if(now-awayAt>1800){
        distractions++;
        awayAt=now;
        score=Math.max(0,score-2);
      }
    }else awayAt=0;

    if(mouth>.42){
      if(!yawnAt)yawnAt=now;
      if(now-yawnAt>850&&!yawnLatch){
        yawns++;
        yawnLatch=true;
        score=Math.max(0,score-3);
      }
    }else{
      yawnAt=0;
      yawnLatch=false;
    }

    const xs=l.map(p=>p.x*canvas.width),ys=l.map(p=>p.y*canvas.height);
    const x=Math.min(...xs),y=Math.min(...ys);
    const w=Math.max(...xs)-x,h=Math.max(...ys)-y;
    ctx.strokeStyle=distracted?'#ffbd59':'#37d67a';
    ctx.lineWidth=3;
    ctx.strokeRect(x,y,w,h);
  }else{
    el('statusText').textContent='VISAGE NON DÉTECTÉ';
    el('hint').textContent='Positionne ton visage devant la caméra';
    score=Math.max(0,score-.35);
  }

  el('score').textContent=Math.round(score);
  el('focused').textContent=fmt(focusedSecs);
  el('distractions').textContent=distractions;
  el('yawns').textContent=yawns;
  el('alerts').textContent=alertCount;
  el('timer').textContent=fmt((now-sessionStart)/1000);
}

// Bouton Démarrer / Pause
el('start').onclick=async()=>{
  try{
    if(!running){
      setState('DÉMARRAGE');
      await cameraStart();
      await loadDetector();
      running=true;
      sessionStart=performance.now();
      lastTime=sessionStart;
      el('start').textContent='Pause';
      setState('EN COURS');
      requestAnimationFrame(frame);
    }else{
      running=false;
      el('start').textContent='Reprendre';
      setState('PAUSE');
    }
  }catch(e){
    running=false;
    el('start').textContent='Réessayer';
    setState('ERREUR');
  }
};

// Bouton Calibrer
el('calibrate').onclick=async()=>{
  try{
    setState('CALIBRATION');
    await cameraStart();
    await loadDetector();
    showOverlay('Garde les yeux ouverts et regarde l’écran pendant 4 secondes…');
    let vals=[],start=performance.now();
    while(performance.now()-start<4000){
      const r=detector.detectForVideo(video,performance.now());
      if(r.faceLandmarks?.length){
        const l=r.faceLandmarks[0];
        vals.push((ear(l,eyePairs[0])+ear(l,eyePairs[1]))/2);
      }
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    if(vals.length)baseEar=vals.reduce((a,b)=>a+b,0)/vals.length;
    showOverlay(baseEar?'Calibration réussie':'Visage non détecté, réessaie');
    setState(baseEar?'CALIBRÉ':'ÉCHEC CALIBRATION');
    setTimeout(()=>showOverlay('',false),1400);
  }catch(e){
    setState('ERREUR');
    showOverlay('Calibration impossible : '+(e?.message||e));
  }
};

// Bouton Réinitialiser
el('reset').onclick=()=>{
  running=false;
  sessionStart=focusedSecs=awaySecs=closedSecs=yawnSecs=0;
  distractions=yawns=alertCount=0;
  score=100;
  closedAt=awayAt=0;
  el('start').textContent='Démarrer';
  setState('PRÊT');
  el('statusText').textContent='Session inactive';
  el('hint').textContent='Place ton visage dans le cadre';
  ['score','distractions','yawns','alerts'].forEach(id=>{
    el(id).textContent=id==='score'?'--':'0';
  });
  el('focused').textContent=el('timer').textContent='00:00';
  showOverlay('Application prête. Appuie sur Démarrer pour activer la caméra.',true);
};

window.addEventListener('beforeunload',()=>{
  stream?.getTracks().forEach(t=>t.stop());
});
setState('PRÊT');
  
