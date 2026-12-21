(function(){
const canvas = document.getElementById('game');
const mainCtx = canvas.getContext('2d');
let ctx = mainCtx; // drawing functions use `ctx`; it is swapped to an offscreen layer for outlines

// Enemy highlight: enemies (and their thrown axes) are drawn to an offscreen layer,
// then a solid black copy is stamped around them to make a bold outline.
const OUTLINE_PX = 1.5;
let highlightEnemies = true;
const enemyLayer = document.createElement('canvas');
const outlineLayer = document.createElement('canvas');
enemyLayer.width = outlineLayer.width = canvas.width;
enemyLayer.height = outlineLayer.height = canvas.height;
const enemyCtx = enemyLayer.getContext('2d');
const outlineCtx = outlineLayer.getContext('2d');
const W = canvas.width, H = canvas.height;
const GROUND_Y = 330;
const GRAVITY = 0.55;
const JUMP_VEL = -11.5;
const MOVE_SPEED = 3.4;

const titleScreen = document.getElementById('titleScreen');
const levelSelect = document.getElementById('levelSelect');
const endScreen = document.getElementById('endScreen');
const startBtn = document.getElementById('startBtn');
const nextBtn = document.getElementById('nextBtn');
const retryBtn = document.getElementById('retryBtn');
const mapBtn = document.getElementById('mapBtn');
const endTitle = document.getElementById('endTitle');
const endSub = document.getElementById('endSub');
const endCoins = document.getElementById('endCoins');
const endScore = document.getElementById('endScore');
const levelGrid = document.getElementById('levelGrid');
const mapRelics = document.getElementById('mapRelics');
const mapTotalScore = document.getElementById('mapTotalScore');
const hudLevelName = document.getElementById('hudLevelName');
const pauseScreen = document.getElementById('pauseScreen');
const pauseBtn = document.getElementById('pauseBtn');

let keys = {};
window.addEventListener('keydown', e=>{ keys[e.code]=true; if(['ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault(); });
window.addEventListener('keyup', e=>{ keys[e.code]=false; });
window.addEventListener('blur', ()=>{ keys={}; });
function toggleHighlight(){
  highlightEnemies = !highlightEnemies;
  const b = document.getElementById('highlightBtn');
  if(b) b.classList.toggle('on', highlightEnemies);
}
window.addEventListener('keydown', e=>{ if(e.code==='KeyH' && !e.repeat) toggleHighlight(); });
document.getElementById('highlightBtn').addEventListener('pointerdown', e=>{ e.preventDefault(); toggleHighlight(); });

// On-screen buttons for touch screens: hold to press, release to let go.
document.querySelectorAll('#touch button[data-key]').forEach(btn=>{
  const code = btn.dataset.key;
  const press = e=>{ e.preventDefault(); keys[code]=true; btn.classList.add('on'); };
  const release = e=>{ e.preventDefault(); keys[code]=false; btn.classList.remove('on'); };
  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('pointerleave', release);
  btn.addEventListener('contextmenu', e=>e.preventDefault());
});

function rect(x,y,w,h){ return {x,y,w,h}; }
function seg(x,w){ return rect(x,GROUND_Y,w,H-GROUND_Y); }
// safe bonus platform staircase: always reachable in small, verified steps
function cluster(x0,y0){
  return [rect(x0,y0,90,20), rect(x0+95,y0-70,90,20), rect(x0+190,y0-30,90,20)];
}

// ---------------- Enemy definitions ----------------
const ENEMY_DEFS = {
  goblin:    {name:'Goblin',        w:26,h:28,speed:1.1,hp:1,flying:false,low:false,ranged:false},
  skeleton:  {name:'Skeleton',      w:24,h:32,speed:1.6,hp:1,flying:false,low:false,ranged:false},
  bat:       {name:'Cave Bat',      w:22,h:14,speed:0,  hp:1,flying:true, low:false,ranged:false},
  raider:    {name:'Desert Nomad',  w:24,h:32,speed:1.3,hp:1,flying:false,low:false,ranged:false},
  scorpion:  {name:'Giant Scorpion',w:30,h:16,speed:1.9,hp:1,flying:false,low:true, ranged:false},
  sandgolem: {name:'Sand Golem',    w:34,h:36,speed:0.7,hp:2,flying:false,low:false,ranged:false},
  barbarian: {name:'Barbarian',     w:28,h:32,speed:1.0,hp:1,flying:false,low:false,ranged:true, throwEvery:120},
  wolf:      {name:'Wolf',          w:32,h:18,speed:2.3,hp:1,flying:false,low:true, ranged:false},
  viking:    {name:'Viking',        w:28,h:32,speed:1.0,hp:2,flying:false,low:false,ranged:true, throwEvery:110},
  eagle:     {name:'Mountain Eagle',w:26,h:16,speed:0,  hp:1,flying:true, low:false,ranged:false},
  pirate:    {name:'Pirate',        w:24,h:32,speed:1.3,hp:1,flying:false,low:false,ranged:false},
  seaserpent:{name:'Sea Serpent',   w:40,h:22,speed:0,  hp:2,flying:true, low:false,ranged:false},
};

// ---------------- Level data ----------------
function genCoins(worldW){
  const ys=[300,260,220,190,250,210,270,230,190,260,220,200];
  const arr=[]; let i=0;
  for(let x=220; x<worldW-200; x+=175){ arr.push({x,y:ys[i%ys.length],r:8,taken:false}); i++; }
  return arr;
}

const LEVELS = [
  {
    id:'desert', name:'Sunscar Desert',
    winText:"You lift the Ankh of the Sun King from its pedestal. The desert wind falls still.",
    worldW:3110, objective:{x:3020,y:GROUND_Y-46,type:'ankh',name:'Ankh of the Sun King'}, ruin:'pyramid',
    theme:{skyTop:'#d9994a',skyBottom:'#f3c988',ground:'#d9b877',groundTop:'#c9a05a',platform:'#b89a68',pit:'sand',sun:'#fff6d8'},
    groundSegs:[seg(0,650),seg(750,450),seg(1300,320),seg(1720,480),seg(2290,340),seg(2730,380)],
    platforms:[...cluster(950,240),...cluster(1850,240),...cluster(2450,240)],
    enemySpawns:[{x:300,type:'raider',range:80},{x:850,type:'scorpion',range:60},{x:1100,type:'raider',range:70},{x:1450,type:'sandgolem',range:50},{x:1950,type:'raider',range:80},{x:2100,type:'scorpion',range:60},{x:2450,type:'sandgolem',range:50},{x:2900,type:'raider',range:90}],
  },
  {
    id:'forest', name:'Wildwood Forest',
    winText:"You pry the Totem of the Old Grove free of the roots. The forest exhales around you.",
    worldW:2780, objective:{x:2690,y:GROUND_Y-46,type:'totem',name:'Totem of the Old Grove'}, ruin:'tree',
    theme:{skyTop:'#2f4a3f',skyBottom:'#6a8a6a',ground:'#4a3a22',groundTop:'#3f5b2f',platform:'#6a5a3a',pit:'chasm',sun:'#d8e8c0'},
    groundSegs:[seg(0,500),seg(600,380),seg(1080,320),seg(1500,380),seg(1980,320),seg(2400,380)],
    platforms:[...cluster(700,240),...cluster(1600,240)],
    enemySpawns:[{x:250,type:'wolf',range:70},{x:700,type:'barbarian',range:80},{x:1150,type:'wolf',range:70},{x:1550,type:'barbarian',range:90},{x:2000,type:'wolf',range:70},{x:2450,type:'barbarian',range:90},{x:2600,type:'wolf',range:70}],
  },
  {
    id:'mountain', name:'Frostpeak Mountains',
    winText:"You pull the Rune Stone from the ice. Its carvings glow, then quiet.",
    worldW:2940, objective:{x:2850,y:GROUND_Y-46,type:'runestone',name:'Rune Stone of Frostpeak'}, ruin:'fortress',
    theme:{skyTop:'#4a5a7a',skyBottom:'#c9d9e9',ground:'#d8e0e8',groundTop:'#b8c5d5',platform:'#9aa5b5',pit:'ice',sun:'#eef6ff'},
    groundSegs:[seg(0,420),seg(520,300),seg(920,280),seg(1300,320),seg(1720,300),seg(2120,340),seg(2560,380)],
    platforms:[...cluster(680,240),...cluster(1550,240)],
    enemySpawns:[{x:250,type:'viking',range:70},{x:600,type:'eagle',range:70},{x:950,type:'viking',range:70},{x:1350,type:'eagle',range:80},{x:1750,type:'viking',range:70},{x:2150,type:'eagle',range:80},{x:2600,type:'viking',range:80}],
  },
  {
    id:'boat', name:'Stormtide Seas',
    winText:"You wrench the Trident of the Deep from the wreck. The waves calm around the hull.",
    worldW:2920, objective:{x:2830,y:GROUND_Y-46,type:'trident',name:'Trident of the Deep'}, ruin:'ship',
    theme:{skyTop:'#2a4a6a',skyBottom:'#7aa5c9',ground:'#6a4a2a',groundTop:'#8a6a3a',platform:'#7a5a3a',pit:'water',sun:'#fff0d0'},
    groundSegs:[seg(0,420),seg(520,300),seg(920,280),seg(1300,340),seg(1740,300),seg(2140,320),seg(2560,360)],
    platforms:[...cluster(680,240),...cluster(1550,240)],
    enemySpawns:[{x:250,type:'pirate',range:70},{x:600,type:'seaserpent',range:60},{x:950,type:'pirate',range:70},{x:1400,type:'pirate',range:80},{x:1800,type:'seaserpent',range:60},{x:2200,type:'pirate',range:80},{x:2650,type:'pirate',range:80}],
  },
  {
    id:'castle', name:'Castle Keep — The Throne',
    winText:"", ruin:'castle',
    worldW:3880, objective:{x:3800,y:GROUND_Y-46,type:'throne',name:'The Ivory Throne'},
    theme:{skyTop:'#3b5c8a',skyBottom:'#8fb6d9',ground:'#5a4a2f',groundTop:'#3f6b3f',platform:'#8a8578',pit:'spikes',sun:'#fff0c8'},
    groundSegs:[seg(0,500),seg(600,380),seg(1080,320),seg(1500,360),seg(1960,320),seg(2380,380),seg(2860,420),seg(3380,500)],
    platforms:[...cluster(750,240),...cluster(1650,240),...cluster(2600,240)],
    enemySpawns:[{x:250,type:'goblin',range:80},{x:700,type:'skeleton',range:80},{x:1150,type:'goblin',range:70},{x:1500,type:'bat',range:80},{x:1650,type:'skeleton',range:80},{x:2050,type:'goblin',range:80},{x:2400,type:'bat',range:90},{x:2550,type:'skeleton',range:90},{x:2950,type:'goblin',range:90},{x:3100,type:'skeleton',range:90}],
  },
];

// ---------------- Mutable state ----------------
let groundSegs=[], platforms=[], enemies=[], coins=[], projectiles=[];
let WORLD_W=3000, objective={x:0,y:0,r:26,type:'ankh',taken:false};
let currentLevelIdx=0;
let completedLevels = new Set();
let relicsFound = new Set();
let sessionTotalScore=0;

const player = {x:60,y:GROUND_Y-40,w:26,h:40,vx:0,vy:0,onGround:false,facing:1,hp:3,maxHp:3,invuln:0,attacking:0,score:0,coinsCollected:0};
let camX=0, gameState='title', elapsed=0, scene=null, stompPuffs=[];
player.stompGrace = 0;

function allSegs(){ return groundSegs.concat(platforms); }

function makeEnemy(x,type,range){
  const def = ENEMY_DEFS[type];
  return {x,startX:x,type,dir:1,range,alive:true,phase:Math.random()*10,hp:def.hp,
    throwCooldown: def.ranged ? (40+Math.random()*70) : 0,
    y: def.flying ? GROUND_Y-100 : GROUND_Y-def.h, w:def.w, h:def.h};
}

function loadLevel(idx){
  currentLevelIdx = idx;
  const lvl = LEVELS[idx];
  groundSegs = lvl.groundSegs.map(s=>({...s}));
  platforms = lvl.platforms.map(p=>({...p}));
  WORLD_W = lvl.worldW;
  objective = {...lvl.objective, r:26, taken:false};
  enemies = lvl.enemySpawns.map(s=>makeEnemy(s.x,s.type,s.range));
  coins = genCoins(lvl.worldW);
  projectiles = [];
  player.x=60; player.y=GROUND_Y-40; player.vx=0; player.vy=0;
  player.hp=3; player.invuln=0; player.attacking=0;
  player.score=0; player.coinsCollected=0; player.facing=1;
  camX=0; elapsed=0;
  player.stompGrace=0; stompPuffs=[];
  scene = buildScene(lvl.id);
  gameState='playing';
  hudLevelName.textContent = lvl.name;
  hideAllOverlays();
  pauseBtn.classList.remove('hidden');
}

function hideAllOverlays(){
  titleScreen.classList.add('hidden');
  levelSelect.classList.add('hidden');
  endScreen.classList.add('hidden');
  pauseScreen.classList.add('hidden');
  pauseBtn.classList.add('hidden');
}

function renderLevelSelect(){
  levelGrid.innerHTML='';
  LEVELS.forEach((lvl,idx)=>{
    const isCastle = lvl.id==='castle';
    const unlocked = !isCastle || (relicsFound.size>=4);
    const card = document.createElement('div');
    card.className='lvl-card'+(unlocked?'':' lvl-locked');
    const swatch = document.createElement('div');
    swatch.className='lvl-swatch';
    swatch.style.background = `linear-gradient(135deg, ${lvl.theme.skyTop}, ${lvl.theme.ground})`;
    const name = document.createElement('div');
    name.className='lvl-name';
    name.textContent = unlocked ? lvl.name : 'Castle Keep (find 4 relics)';
    card.appendChild(swatch);
    card.appendChild(name);
    if(completedLevels.has(idx)){
      const chk = document.createElement('div');
      chk.className='lvl-check';
      chk.textContent = isCastle ? '\u2713 Crowned' : '\u2713 Relic Recovered';
      card.appendChild(chk);
    }
    if(unlocked) card.addEventListener('click', ()=>loadLevel(idx));
    levelGrid.appendChild(card);
  });
  mapRelics.textContent = relicsFound.size;
  mapTotalScore.textContent = sessionTotalScore;
  hideAllOverlays();
  levelSelect.classList.remove('hidden');
  gameState='menu';
}

function dist(x1,y1,x2,y2){ return Math.hypot(x1-x2,y1-y2); }
function overlap(a,b){ return a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y; }

function collideSolid(px,py,pw,ph,vy){
  let res = {y:py,vy:vy,onGround:false};
  const segs = allSegs();
  let ny = py+vy;
  for(const s of segs){
    if(px+pw>s.x && px<s.x+s.w){
      if(vy>=0 && py+ph<=s.y+16 && ny+ph>=s.y){ ny=s.y-ph; res.vy=0; res.onGround=true; }
      else if(vy<0 && py>=s.y+s.h-16 && ny<=s.y+s.h){ ny=s.y+s.h; res.vy=0; }
    }
  }
  res.y=ny;
  return res;
}

// ---------------- Update ----------------
function update(dt){
  if(gameState!=='playing') return;
  elapsed += dt;
  if(keys['ArrowLeft']){ player.vx=-MOVE_SPEED; player.facing=-1; }
  else if(keys['ArrowRight']){ player.vx=MOVE_SPEED; player.facing=1; }
  else player.vx*=0.7;

  if(keys['Space'] && player.onGround){ player.vy=JUMP_VEL; player.onGround=false; }
  if(keys['KeyX'] && player.attacking<=0){ player.attacking=16; }
  if(player.attacking>0) player.attacking--;

  const prevBottom = player.y + player.h; // feet position before this step (used for stomps)
  player.vy += GRAVITY; if(player.vy>14) player.vy=14;
  let nx = player.x+player.vx;
  nx = Math.max(0, Math.min(WORLD_W-player.w, nx));
  player.x = nx;
  const col = collideSolid(player.x,player.y,player.w,player.h,player.vy);
  player.y=col.y; player.vy=col.vy; player.onGround=col.onGround;

  if(player.y > H+80){ damagePlayer(true); }
  if(player.invuln>0) player.invuln--;
  if(player.stompGrace>0) player.stompGrace--;

  for(const c of coins){
    if(!c.taken && dist(player.x+player.w/2,player.y+player.h/2,c.x,c.y)<26){ c.taken=true; player.coinsCollected++; player.score+=10; }
  }

  const swordBox = player.attacking>8 ? {x: player.facing===1?player.x+player.w:player.x-22, y:player.y+6, w:22, h:22} : null;

  for(const e of enemies){
    if(!e.alive) continue;
    const def = ENEMY_DEFS[e.type];
    if(e.flash>0) e.flash--;
    if(def.flying){
      e.phase += 0.045;
      e.y = (GROUND_Y-90) + Math.sin(e.phase)*36;
      e.x = e.startX + Math.sin(e.phase*0.55)*e.range;
    } else {
      e.x += e.dir*def.speed;
      if(e.x > e.startX+e.range || e.x < e.startX-e.range) e.dir*=-1;
    }
    if(def.ranged){
      e.throwCooldown--;
      if(e.throwCooldown<=0 && Math.abs(player.x-e.x)<320 && Math.abs(player.y-e.y)<90){
        const dir = player.x > e.x ? 1 : -1;
        projectiles.push({x:e.x+e.w/2, y:e.y+e.h/2, vx:dir*4.2, w:12, h:6});
        e.throwCooldown = def.throwEvery + Math.random()*40;
      }
    }
    if(swordBox && overlap(swordBox,{x:e.x,y:e.y,w:e.w,h:e.h})){
      e.hp--; player.attacking=Math.min(player.attacking,7);
      if(e.hp<=0){ e.alive=false; player.score+=50; }
      else e.flash = 12;
    }
    if(!e.alive) continue;
    const touching = overlap({x:player.x,y:player.y,w:player.w,h:player.h},{x:e.x,y:e.y,w:e.w,h:e.h});
    // Stomp: falling, and the knight's feet were above the enemy's head last step.
    if(touching && player.vy>0 && prevBottom <= e.y + 10){
      e.hp--;
      if(e.hp<=0){ e.alive=false; player.score+=50; }
      else e.flash = 12;
      player.vy = keys['Space'] ? -11 : -7.5; // hold jump for a higher bounce
      player.onGround = false;
      player.y = e.y - player.h;
      player.stompGrace = 10;
      stompPuffs.push({x:e.x+e.w/2, y:e.y, t:0});
      continue;
    }
    if(touching && player.invuln<=0 && player.stompGrace<=0){
      damagePlayer(false);
    }
  }

  for(let i=projectiles.length-1;i>=0;i--){
    const p = projectiles[i];
    p.x += p.vx;
    if(swordBox && overlap(swordBox,{x:p.x-p.w/2,y:p.y-p.h/2,w:p.w,h:p.h})){ projectiles.splice(i,1); player.score+=5; continue; }
    if(player.invuln<=0 && overlap({x:player.x,y:player.y,w:player.w,h:player.h},{x:p.x-p.w/2,y:p.y-p.h/2,w:p.w,h:p.h})){
      projectiles.splice(i,1); damagePlayer(false); continue;
    }
    if(p.x<-50 || p.x>WORLD_W+50) projectiles.splice(i,1);
  }

  for(const p of stompPuffs) p.t++;
  stompPuffs = stompPuffs.filter(p=>p.t<18);
  updateScene();

  if(!objective.taken && dist(player.x+player.w/2,player.y+player.h/2,objective.x,objective.y)<objective.r+18){
    objective.taken = true;
    winLevel();
  }
  camX = Math.max(0, Math.min(WORLD_W-W, player.x - W/2));
}

function damagePlayer(fromPit){
  if(player.invuln>0 && !fromPit) return;
  player.hp--;
  player.invuln=60;
  if(fromPit || player.hp<=0){
    if(player.hp<=0){ loseLevel(); return; }
    player.x = Math.max(20, player.x-140);
    player.y = GROUND_Y-40; player.vy=0;
  } else {
    player.vx = -player.facing*4; player.vy=-6;
  }
}

function winLevel(){
  gameState='end';
  pauseBtn.classList.add('hidden');
  sessionTotalScore += player.score;
  completedLevels.add(currentLevelIdx);
  const lvl = LEVELS[currentLevelIdx];
  const isCastle = lvl.id==='castle';
  if(isCastle){
    endTitle.textContent = 'All Hail Sir Alden!';
    endSub.textContent = "You place the four relics before the throne and take your seat as protector of the realm. The kingdom is whole again.";
  } else {
    relicsFound.add(lvl.id);
    endTitle.textContent = 'Relic Recovered!';
    endSub.textContent = lvl.winText;
  }
  endCoins.textContent = 'Coins: '+player.coinsCollected;
  endScore.textContent = 'Score: '+player.score;
  nextBtn.classList.add('hidden');
  retryBtn.classList.add('hidden');
  endScreen.classList.remove('hidden');
}
function loseLevel(){
  gameState='end';
  pauseBtn.classList.add('hidden');
  endTitle.textContent = 'Fallen in Battle';
  endSub.textContent = "Sir Alden regroups and prepares to try again.";
  endCoins.textContent = 'Coins: '+player.coinsCollected;
  endScore.textContent = 'Score: '+player.score;
  nextBtn.classList.add('hidden');
  retryBtn.classList.remove('hidden');
  endScreen.classList.remove('hidden');
}

// ---------------- Background scenery ----------------
// Each world is built from layers that scroll at different speeds (parallax):
// far layers move slowly, near layers move faster. Everything repeats seamlessly.
function theme(){ return LEVELS[currentLevelIdx].theme; }
function mod(a,n){ return ((a%n)+n)%n; }
// Small seeded random generator so every world looks the same each time it loads.
function rng(seed){ return function(){ seed=(seed+0x6D2B79F5)|0; let t=Math.imul(seed^(seed>>>15),1|seed); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }; }
// Screen x for copy i of a repeating prop (count copies, spacing apart, scrolling at factor x camera).
function loopX(i,spacing,count,factor,margin){ return mod(i*spacing - camX*factor, spacing*count) - margin; }

const TILE = 1600; // width of one repeating ridge/cloud tile
const TAU = Math.PI*2;

// A seamless hill or mountain line. freqs must be whole numbers so the ends meet.
function makeRidge(seed, baseY, amp, freqs, peaky){
  const r = rng(seed), n = 120, raw = [];
  const ph = freqs.map(()=>r()*TAU);
  for(let i=0;i<=n;i++){
    const a = i/n*TAU;
    let y = 0;
    freqs.forEach((k,j)=>{
      const s = Math.sin(a*k+ph[j]);
      y += (peaky ? 1-Math.abs(s) : (s+1)/2) / (j+1);
    });
    if(peaky && i>0 && i<n) y += r()*0.06;
    raw.push(y);
  }
  raw[n] = raw[0];
  const lo = Math.min(...raw), hi = Math.max(...raw);
  return raw.map((v,i)=>({x:i/n*TILE, y: baseY - (v-lo)/(hi-lo)*amp}));
}
function drawRidge(pts, factor, fill){
  const off = mod(camX*factor, TILE);
  ctx.fillStyle = fill;
  ctx.beginPath();
  for(let t=0;t<2;t++){
    const ox = t*TILE - off;
    for(let i=0;i<pts.length;i++){
      const X = ox+pts[i].x;
      if(t===0 && i===0) ctx.moveTo(X,pts[i].y); else ctx.lineTo(X,pts[i].y);
    }
  }
  ctx.lineTo(2*TILE-off, H); ctx.lineTo(-off, H); ctx.closePath(); ctx.fill();
}
// Paint the part of a ridge above a wavy snow line in white.
function drawSnowcaps(pts, factor, snowY, fill){
  const off = mod(camX*factor, TILE);
  const k1 = 11*TAU/TILE, k2 = 37*TAU/TILE;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(W,0);
  for(let x=W; x>=0; x-=10) ctx.lineTo(x, snowY + Math.sin((x+off)*k1)*8 + Math.sin((x+off)*k2)*3);
  ctx.closePath(); ctx.clip();
  drawRidge(pts, factor, fill);
  ctx.restore();
}

function makeClouds(seed, count, yMin, yMax, sMin, sMax){
  const r = rng(seed);
  return Array.from({length:count},(_,i)=>{
    const s = sMin + r()*(sMax-sMin);
    return {
      x:(i + r()*0.6)*TILE/count, y:yMin + r()*(yMax-yMin), s,
      puffs:Array.from({length:5},(_,j)=>({
        dx:(j-2)*0.42*s + (r()-0.5)*0.15*s,
        dy:-Math.sin(j/4*Math.PI)*0.32*s*(0.6+r()*0.6),
        rr:(0.28+r()*0.18)*s,
      })),
    };
  });
}
function drawClouds(list, factor, drift, fill){
  ctx.fillStyle = fill;
  for(const c of list){
    const x = mod(c.x - camX*factor - elapsed*drift, TILE) - (TILE-W)/2;
    if(x < -c.s*1.6 || x > W+c.s*1.6) continue;
    ctx.beginPath();
    for(const p of c.puffs){ ctx.moveTo(x+p.dx+p.rr, c.y+p.dy); ctx.arc(x+p.dx, c.y+p.dy, p.rr, 0, TAU); }
    ctx.moveTo(x+c.s*0.95, c.y+c.s*0.08);
    ctx.ellipse(x, c.y+c.s*0.08, c.s*0.95, c.s*0.2, 0, 0, TAU);
    ctx.fill();
  }
}

function drawSkyGradient(stops){
  const g = ctx.createLinearGradient(0,0,0,GROUND_Y);
  stops.forEach((c,i)=>g.addColorStop(i/(stops.length-1), c));
  ctx.fillStyle = g; ctx.fillRect(0,0,W,H);
}
function drawGlowOrb(x, y, r, core, glow){
  const g = ctx.createRadialGradient(x,y,r*0.5,x,y,r*3.4);
  g.addColorStop(0,glow); g.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x,y,r*3.4,0,TAU); ctx.fill();
  ctx.fillStyle = core; ctx.beginPath(); ctx.arc(x,y,r,0,TAU); ctx.fill();
}
function drawHazeBand(y0, y1, color){
  const g = ctx.createLinearGradient(0,y0,0,y1);
  g.addColorStop(0,'rgba(0,0,0,0)'); g.addColorStop(0.5,color); g.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0,y0,W,y1-y0);
}

// Darkens the corners slightly so the eye is drawn to the middle.
const vignette = (()=>{
  const g = mainCtx.createRadialGradient(W/2,H/2,H*0.45,W/2,H/2,W*0.62);
  g.addColorStop(0,'rgba(0,0,0,0)'); g.addColorStop(1,'rgba(0,0,0,0.32)');
  return g;
})();

// ----- Build the layers and effects for one world -----
function buildScene(id){
  const r = rng(id.length*977 + id.charCodeAt(0));
  const S = {id};
  if(id==='desert'){
    S.cloudsFar = makeClouds(11,4,40,110,40,70);
    S.far  = makeRidge(101, GROUND_Y-55, 45, [2,3], false);
    S.mid  = makeRidge(102, GROUND_Y-15, 42, [3,5], false);
    S.near = makeRidge(103, GROUND_Y+8,  30, [5,8], false);
    S.sand = Array.from({length:45},()=>({x:r()*W, y:120+r()*(GROUND_Y-110), v:0.08+r()*0.12, s:1+r()*1.5}));
  } else if(id==='forest'){
    S.far  = makeRidge(201, GROUND_Y-95, 55, [9,17,31], true);
    S.mid  = makeRidge(202, GROUND_Y-45, 70, [7,13,23], true);
    S.flies = Array.from({length:26},()=>({x:r()*TILE, y:120+r()*(GROUND_Y-120), ph:r()*TAU, sp:0.6+r()*0.8}));
  } else if(id==='mountain'){
    S.stars = Array.from({length:45},()=>({x:r()*W, y:r()*150, s:0.6+r()*1.2, ph:r()*TAU}));
    S.far  = makeRidge(301, GROUND_Y-55, 175, [3,5,9], true);
    S.mid  = makeRidge(302, GROUND_Y-20, 120, [4,7,11], true);
    S.hills= makeRidge(303, GROUND_Y+6,  40, [5,9], false);
    S.snow = Array.from({length:70},()=>({x:r()*W, y:r()*H, s:0.8+r()*2.2, drift:r()*TAU}));
  } else if(id==='boat'){
    S.cloudsFar  = makeClouds(401,7,10,80,80,130);
    S.cloudsNear = makeClouds(402,6,-10,50,100,160);
    S.rocks = makeRidge(403, GROUND_Y-36, 34, [3,7,12], true);
    S.rain = Array.from({length:110},()=>({x:r()*(W+200), y:r()*H, v:9+r()*5, l:10+r()*10}));
    S.flash = 0; S.bolt = null;
  } else {
    S.cloudsFar  = makeClouds(501,5,40,120,50,90);
    S.cloudsNear = makeClouds(502,4,70,140,70,110);
    S.far = makeRidge(503, GROUND_Y-45, 60, [2,4], false);
    S.mid = makeRidge(504, GROUND_Y-8,  45, [3,6], false);
    S.birds = Array.from({length:6},(_,i)=>({x:r()*W, y:50+r()*90, sp:0.3+r()*0.3, ph:r()*TAU}));
  }
  return S;
}

// Weather that changes over time (runs at the fixed game speed).
function updateScene(){
  const S = scene; if(!S) return;
  if(S.id==='boat'){
    if(S.flash>0) S.flash--;
    else if(Math.random()<0.004){
      S.flash = 14;
      const bx = 80+Math.random()*(W-160); let by = 0; S.bolt=[[bx,0]];
      let x = bx; while(by < GROUND_Y-60){ by += 18+Math.random()*22; x += (Math.random()-0.5)*40; S.bolt.push([x,by]); }
    }
  }
}

// ----- Small props -----
function drawPyramid(x, baseY, h){
  ctx.fillStyle='#e0ae6a';
  ctx.beginPath(); ctx.moveTo(x-h,baseY); ctx.lineTo(x,baseY-h); ctx.lineTo(x,baseY); ctx.closePath(); ctx.fill();
  ctx.fillStyle='#c08850';
  ctx.beginPath(); ctx.moveTo(x,baseY); ctx.lineTo(x,baseY-h); ctx.lineTo(x+h,baseY); ctx.closePath(); ctx.fill();
}
function drawCactus(x, y, s){
  ctx.fillStyle='#4a7a45';
  const rr = (cx,cy,w,h)=>{ ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx,cy,w,h,w/2) : ctx.rect(cx,cy,w,h); ctx.fill(); };
  rr(x-4*s, y-38*s, 8*s, 38*s);
  rr(x-14*s, y-28*s, 6*s, 14*s); ctx.fillRect(x-14*s, y-18*s, 12*s, 5*s);
  rr(x+8*s, y-32*s, 6*s, 14*s);  ctx.fillRect(x+2*s, y-22*s, 12*s, 5*s);
  ctx.fillStyle='rgba(255,255,255,.12)'; ctx.fillRect(x-2*s, y-36*s, 2*s, 34*s);
}
function drawPine(x, y, s, color, snowy){
  ctx.fillStyle='#3a2a18'; ctx.fillRect(x-3*s, y-12*s, 6*s, 14*s);
  for(let i=0;i<3;i++){
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.moveTo(x, y-(62+i*20)*s);
    ctx.lineTo(x-(30-i*6)*s, y-(14+i*20)*s);
    ctx.lineTo(x+(30-i*6)*s, y-(14+i*20)*s);
    ctx.closePath(); ctx.fill();
    if(snowy){
      ctx.fillStyle='rgba(240,246,255,.9)';
      ctx.beginPath();
      ctx.moveTo(x, y-(62+i*20)*s);
      ctx.lineTo(x-(12-i*2)*s, y-(44+i*20)*s);
      ctx.lineTo(x+(12-i*2)*s, y-(44+i*20)*s);
      ctx.closePath(); ctx.fill();
    }
  }
}
function drawRoundTree(x, y, s, leaf, dark){
  ctx.fillStyle='#4a3522'; ctx.fillRect(x-3*s, y-26*s, 6*s, 26*s);
  ctx.fillStyle=dark;
  ctx.beginPath(); ctx.arc(x-9*s,y-30*s,13*s,0,TAU); ctx.arc(x+10*s,y-31*s,12*s,0,TAU); ctx.fill();
  ctx.fillStyle=leaf;
  ctx.beginPath(); ctx.arc(x,y-40*s,16*s,0,TAU); ctx.fill();
}
function drawDistantCastle(x, baseY){
  ctx.fillStyle='#7d97a6';
  ctx.fillRect(x-50, baseY-46, 100, 46);
  for(let i=0;i<6;i++) ctx.fillRect(x-50+i*18, baseY-54, 10, 8);
  [[-60,80],[60,80],[0,104]].forEach(([dx,h])=>{
    ctx.fillStyle='#7d97a6'; ctx.fillRect(x+dx-11, baseY-h, 22, h);
    ctx.fillStyle='#5f7a8c';
    ctx.beginPath(); ctx.moveTo(x+dx-15,baseY-h); ctx.lineTo(x+dx,baseY-h-26); ctx.lineTo(x+dx+15,baseY-h); ctx.closePath(); ctx.fill();
    const wave = Math.sin(elapsed*0.006 + dx)*3;
    ctx.strokeStyle='#5f7a8c'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(x+dx,baseY-h-26); ctx.lineTo(x+dx,baseY-h-40); ctx.stroke();
    ctx.fillStyle='#b8494a';
    ctx.beginPath(); ctx.moveTo(x+dx,baseY-h-40); ctx.quadraticCurveTo(x+dx+7,baseY-h-37+wave,x+dx+14,baseY-h-36+wave); ctx.lineTo(x+dx,baseY-h-32); ctx.closePath(); ctx.fill();
  });
  ctx.fillStyle='#5f7a8c'; ctx.beginPath(); ctx.arc(x,baseY-12,9,Math.PI,0); ctx.fillRect(x-9,baseY-12,18,12); ctx.fill();
}
function drawShipSilhouette(x, y, s){
  ctx.fillStyle='rgba(12,24,36,.75)';
  ctx.beginPath(); ctx.moveTo(x-40*s,y); ctx.lineTo(x+40*s,y); ctx.lineTo(x+30*s,y+12*s); ctx.lineTo(x-30*s,y+12*s); ctx.closePath(); ctx.fill();
  ctx.fillRect(x-1.5*s,y-55*s,3*s,55*s);
  ctx.beginPath(); ctx.moveTo(x+2*s,y-50*s); ctx.quadraticCurveTo(x+26*s,y-30*s,x+2*s,y-8*s); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x-2*s,y-44*s); ctx.quadraticCurveTo(x-20*s,y-28*s,x-2*s,y-12*s); ctx.closePath(); ctx.fill();
}
function drawWaveBand(baseY, amp, k, speed, factor, fill, foam){
  const off = camX*factor;
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.moveTo(0,H);
  for(let x=0;x<=W;x+=8) ctx.lineTo(x, baseY + Math.sin((x+off)*k + elapsed*speed)*amp + Math.sin((x+off)*k*2.3 + elapsed*speed*1.6)*amp*0.35);
  ctx.lineTo(W,H); ctx.closePath(); ctx.fill();
  if(foam){
    ctx.strokeStyle = foam; ctx.lineWidth = 2; ctx.beginPath();
    for(let x=0;x<=W;x+=8){
      const y = baseY + Math.sin((x+off)*k + elapsed*speed)*amp + Math.sin((x+off)*k*2.3 + elapsed*speed*1.6)*amp*0.35;
      if(x===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    }
    ctx.stroke();
  }
}

// ----- Sky + background layers (behind the level) -----
function drawSky(){
  const S = scene, id = S.id;
  if(id==='desert'){
    drawSkyGradient(['#e27d3a','#f2ac62','#fbdca0','#fdeac0']);
    drawGlowOrb(610, 92, 40, '#fff6dc', 'rgba(255,214,140,.6)');
    drawClouds(S.cloudsFar, 0.04, 0.006, 'rgba(255,236,205,.55)');
  } else if(id==='forest'){
    drawSkyGradient(['#173430','#2f5a4a','#6f9a76','#b8d4a4']);
    drawGlowOrb(540, 120, 26, 'rgba(245,252,220,.95)', 'rgba(220,240,190,.45)');
  } else if(id==='mountain'){
    drawSkyGradient(['#141d38','#33466f','#6f87b0','#c7d7ea']);
    for(const s of S.stars){
      ctx.fillStyle = `rgba(255,255,255,${0.35+0.35*Math.sin(elapsed*0.003+s.ph)})`;
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }
    // aurora ribbons
    ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.lineCap='round';
    [['rgba(90,255,180,.07)',60,0],['rgba(120,170,255,.06)',85,2.1]].forEach(([c,y0,p])=>{
      for(let w=26; w>=8; w-=9){
        ctx.strokeStyle=c; ctx.lineWidth=w; ctx.beginPath();
        for(let x=-20;x<=W+20;x+=20){
          const y = y0 + Math.sin(x*0.008 + elapsed*0.0007 + p)*22 + Math.sin(x*0.021 + elapsed*0.0013)*8;
          if(x===-20) ctx.moveTo(x,y); else ctx.lineTo(x,y);
        }
        ctx.stroke();
      }
    });
    ctx.restore();
    drawGlowOrb(150, 70, 16, '#eef4ff', 'rgba(200,220,255,.35)');
  } else if(id==='boat'){
    drawSkyGradient(['#0d1522','#1f2e44','#3c5470','#5d7690']);
    drawClouds(S.cloudsFar, 0.05, 0.012, '#34445b');
    if(S.flash>0 && S.bolt){
      ctx.save();
      ctx.strokeStyle=`rgba(235,245,255,${S.flash/14})`; ctx.lineWidth=2.5; ctx.shadowColor='#bfe0ff'; ctx.shadowBlur=12;
      ctx.beginPath(); S.bolt.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.stroke();
      ctx.restore();
    }
    drawClouds(S.cloudsNear, 0.1, 0.025, '#222f42');
  } else {
    drawSkyGradient(['#3a68a8','#6fa3d6','#b4d6ee','#e4f1f8']);
    drawGlowOrb(650, 80, 32, '#fff7df', 'rgba(255,240,200,.5)');
    drawClouds(S.cloudsFar, 0.04, 0.008, 'rgba(255,255,255,.7)');
  }
}

function drawScenery(){
  const S = scene, id = S.id;
  if(id==='desert'){
    drawRidge(S.far, 0.08, '#efc189');
    for(let i=0;i<3;i++) drawPyramid(loopX(i,600,3,0.12,300), GROUND_Y-22, 70+(i%2)*30);
    drawHazeBand(GROUND_Y-90, GROUND_Y-10, 'rgba(255,236,200,.35)');
    drawRidge(S.mid, 0.22, '#dfa766');
    drawRidge(S.near, 0.42, '#cb904e');
    for(let i=0;i<7;i++) drawCactus(loopX(i,260,7,0.6,200), GROUND_Y+2, 0.8+(i%3)*0.15);
  } else if(id==='forest'){
    drawRidge(S.far, 0.07, '#2c5546');
    drawHazeBand(GROUND_Y-150, GROUND_Y-30, 'rgba(200,230,205,.28)');
    // light shafts through the canopy
    ctx.save(); ctx.globalCompositeOperation='lighter';
    for(let i=0;i<5;i++){
      const sx = 380 + i*85 + Math.sin(elapsed*0.0006+i)*15;
      ctx.fillStyle=`rgba(230,255,200,${0.035+0.02*Math.sin(elapsed*0.001+i*1.7)})`;
      ctx.beginPath(); ctx.moveTo(sx,0); ctx.lineTo(sx+26,0); ctx.lineTo(sx-90,GROUND_Y); ctx.lineTo(sx-170,GROUND_Y); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    drawRidge(S.mid, 0.18, '#1f4236');
    for(let i=0;i<7;i++) drawPine(loopX(i,230,7,0.35,120), GROUND_Y+6, 1.1, '#1c3a2c', false);
    for(let i=0;i<9;i++) drawPine(loopX(i,180,9,0.6,100), GROUND_Y+16, 0.85, '#2b4d31', false);
  } else if(id==='mountain'){
    drawRidge(S.far, 0.05, '#5a6c91');
    drawSnowcaps(S.far, 0.05, GROUND_Y-165, '#e4ecf7');
    drawHazeBand(GROUND_Y-140, GROUND_Y-40, 'rgba(210,225,245,.3)');
    drawRidge(S.mid, 0.14, '#44567a');
    drawSnowcaps(S.mid, 0.14, GROUND_Y-100, '#d7e2f0');
    drawRidge(S.hills, 0.3, '#8798b2');
    for(let i=0;i<8;i++) drawPine(loopX(i,200,8,0.5,100), GROUND_Y+4, 0.7, '#28463f', true);
  } else if(id==='boat'){
    drawRidge(S.rocks, 0.06, '#1c2b3c');
    const sea = ctx.createLinearGradient(0,GROUND_Y-40,0,H);
    sea.addColorStop(0,'#24425c'); sea.addColorStop(1,'#0e2131');
    ctx.fillStyle=sea; ctx.fillRect(0,GROUND_Y-28,W,H);
    for(let i=0;i<3;i++) drawShipSilhouette(loopX(i,620,3,0.1,200), GROUND_Y-30, 0.6+(i%2)*0.2);
    drawWaveBand(GROUND_Y-22, 4, 0.03, 0.002, 0.15, '#1f3d56', 'rgba(220,235,255,.18)');
    drawWaveBand(GROUND_Y-6, 6, 0.022, 0.0028, 0.3, '#183349', 'rgba(220,235,255,.25)');
  } else {
    drawRidge(S.far, 0.07, '#87ab92');
    for(let i=0;i<3;i++) drawDistantCastle(loopX(i,640,3,0.12,250), GROUND_Y-30);
    drawHazeBand(GROUND_Y-110, GROUND_Y-20, 'rgba(235,245,250,.35)');
    drawClouds(S.cloudsNear, 0.09, 0.015, 'rgba(255,255,255,.85)');
    drawRidge(S.mid, 0.25, '#5f8c61');
    for(let i=0;i<8;i++) drawRoundTree(loopX(i,230,8,0.45,120), GROUND_Y+4, 0.95, '#4a8050', '#3a6a42');
    ctx.strokeStyle='rgba(40,50,60,.7)'; ctx.lineWidth=1.6;
    for(const b of S.birds){
      const bx = mod(b.x + elapsed*0.03*b.sp - camX*0.2, W+80)-40;
      const by = b.y + Math.sin(elapsed*0.002+b.ph)*6;
      const f = Math.sin(elapsed*0.012+b.ph)*4;
      ctx.beginPath(); ctx.moveTo(bx-7,by-f); ctx.quadraticCurveTo(bx-3,by-2,bx,by); ctx.quadraticCurveTo(bx+3,by-2,bx+7,by-f); ctx.stroke();
    }
  }
}

// ----- Foreground effects (in front of the level, behind the HUD) -----
function drawWeather(){
  const S = scene, id = S.id;
  if(id==='desert'){
    ctx.fillStyle='rgba(255,230,180,.55)';
    for(const p of S.sand){
      const x = mod(p.x - elapsed*p.v - camX*0.8, W+40) - 20;
      const y = p.y + Math.sin(elapsed*0.004 + p.x)*6;
      ctx.fillRect(x, y, p.s*2.2, p.s*0.8);
    }
  } else if(id==='forest'){
    ctx.save(); ctx.globalCompositeOperation='lighter';
    for(const f of S.flies){
      const x = mod(f.x - camX*0.7 + Math.sin(elapsed*0.0011*f.sp+f.ph)*30, TILE) - (TILE-W)/2;
      if(x<-10||x>W+10) continue;
      const y = f.y + Math.sin(elapsed*0.0017*f.sp+f.ph*2)*16;
      const a = 0.35 + 0.35*Math.sin(elapsed*0.004*f.sp+f.ph);
      ctx.fillStyle=`rgba(210,255,120,${a*0.35})`; ctx.beginPath(); ctx.arc(x,y,6,0,TAU); ctx.fill();
      ctx.fillStyle=`rgba(240,255,190,${a})`; ctx.beginPath(); ctx.arc(x,y,1.8,0,TAU); ctx.fill();
    }
    ctx.restore();
  } else if(id==='mountain'){
    for(const f of S.snow){
      const fy = mod(f.y + elapsed*0.02*f.s, H);
      const fx = mod(f.x + Math.sin(elapsed*0.0015+f.drift)*14 - elapsed*0.01*f.s - camX*0.1*f.s, W);
      ctx.fillStyle=`rgba(255,255,255,${0.45+f.s*0.18})`;
      ctx.beginPath(); ctx.arc(fx,fy,f.s,0,TAU); ctx.fill();
    }
  } else if(id==='boat'){
    ctx.strokeStyle='rgba(190,210,235,.35)'; ctx.lineWidth=1.2; ctx.beginPath();
    for(const d of S.rain){
      const y = mod(d.y + elapsed*0.06*d.v, H+40) - 20;
      const x = mod(d.x - elapsed*0.018*d.v - camX*0.3, W+200) - 100;
      ctx.moveTo(x,y); ctx.lineTo(x-d.l*0.35, y+d.l);
    }
    ctx.stroke();
    if(S.flash>0){ ctx.fillStyle=`rgba(220,235,255,${(S.flash/14)*0.35})`; ctx.fillRect(0,0,W,H); }
  }
}

function drawStompPuffs(){
  for(const p of stompPuffs){
    const x = p.x-camX, k = p.t/18;
    ctx.strokeStyle=`rgba(255,250,230,${1-k})`; ctx.lineWidth=2;
    ctx.beginPath(); ctx.ellipse(x, p.y, 8+k*22, 3+k*6, 0, 0, TAU); ctx.stroke();
  }
}

function drawVignette(){ ctx.fillStyle = vignette; ctx.fillRect(0,0,W,H); }

function drawGround(){
  const t = theme();
  for(const s of groundSegs){
    const x = s.x-camX; if(x+s.w<0||x>W) continue;
    ctx.fillStyle=t.ground; ctx.fillRect(x,s.y,s.w,H-s.y);
    ctx.fillStyle=t.groundTop; ctx.fillRect(x,s.y,s.w,10);
    ctx.strokeStyle='rgba(0,0,0,.25)'; ctx.lineWidth=1;
    for(let gx=0;gx<s.w;gx+=14){ ctx.beginPath(); ctx.moveTo(x+gx,s.y); ctx.lineTo(x+gx,s.y+10); ctx.stroke(); }
  }
  for(let i=0;i<groundSegs.length-1;i++){
    const gapStart = groundSegs[i].x+groundSegs[i].w;
    const gapEnd = groundSegs[i+1].x;
    const gx0 = gapStart-camX, gx1 = gapEnd-camX;
    if(gx1<0||gx0>W) continue;
    if(t.pit==='spikes'){
      ctx.fillStyle='#2a2a2a';
      for(let sx=gapStart; sx<gapEnd; sx+=14){ const x=sx-camX; if(x<-14||x>W)continue;
        ctx.beginPath(); ctx.moveTo(x,H); ctx.lineTo(x+7,H-16); ctx.lineTo(x+14,H); ctx.closePath(); ctx.fill(); }
    } else if(t.pit==='water'){
      ctx.fillStyle='#1e4a68'; ctx.fillRect(gx0,GROUND_Y+10,gx1-gx0,H-GROUND_Y-10);
      ctx.strokeStyle='rgba(255,255,255,.35)'; ctx.lineWidth=2;
      for(let sx=gapStart; sx<gapEnd; sx+=20){ const x=sx-camX;
        ctx.beginPath(); ctx.moveTo(x,GROUND_Y+14+Math.sin(elapsed*0.005+sx)*3); ctx.lineTo(x+12,GROUND_Y+14+Math.sin(elapsed*0.005+sx+2)*3); ctx.stroke(); }
    } else if(t.pit==='sand'){
      ctx.fillStyle='#a97f3f'; ctx.fillRect(gx0,GROUND_Y+8,gx1-gx0,H-GROUND_Y-8);
      ctx.strokeStyle='rgba(0,0,0,.2)';
      for(let sx=gapStart; sx<gapEnd; sx+=16){ const x=sx-camX; ctx.beginPath(); ctx.moveTo(x,GROUND_Y+8); ctx.lineTo(x+8,GROUND_Y+16); ctx.stroke(); }
    } else if(t.pit==='ice'){
      ctx.fillStyle='#2a3a52'; ctx.fillRect(gx0,GROUND_Y+8,gx1-gx0,H-GROUND_Y-8);
      ctx.strokeStyle='rgba(200,230,255,.5)';
      for(let sx=gapStart; sx<gapEnd; sx+=18){ const x=sx-camX; ctx.beginPath(); ctx.moveTo(x,GROUND_Y+8); ctx.lineTo(x+9,GROUND_Y+30); ctx.stroke(); }
    } else {
      ctx.fillStyle='#1a1410'; ctx.fillRect(gx0,GROUND_Y+8,gx1-gx0,H-GROUND_Y-8);
    }
  }
}

function drawPlatforms(){
  const t = theme();
  for(const p of platforms){
    const x = p.x-camX; if(x+p.w<0||x>W) continue;
    ctx.fillStyle=t.platform; ctx.fillRect(x,p.y,p.w,p.h);
    ctx.fillStyle='rgba(0,0,0,.2)'; ctx.fillRect(x,p.y+p.h-5,p.w,5);
    ctx.strokeStyle='rgba(0,0,0,.25)';
    for(let gx=0;gx<p.w;gx+=16){ ctx.beginPath(); ctx.moveTo(x+gx,p.y); ctx.lineTo(x+gx,p.y+p.h); ctx.stroke(); }
  }
}

function drawCoins(){
  for(const c of coins){
    if(c.taken) continue;
    const x=c.x-camX; if(x<-20||x>W+20) continue;
    ctx.save(); ctx.translate(x,c.y);
    ctx.fillStyle='#d4af37';
    ctx.beginPath(); ctx.ellipse(0,0,Math.max(2,c.r*Math.abs(Math.sin(elapsed*0.05+c.x))),c.r,0,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='#8a6d1f'; ctx.lineWidth=1.5; ctx.stroke();
    ctx.restore();
  }
}

function drawRuinBackdrop(){
  const lvl = LEVELS[currentLevelIdx];
  const x = objective.x-camX;
  if(x<-200||x>W+200) return;
  if(lvl.ruin==='pyramid'){
    ctx.fillStyle='#c9a868';
    ctx.beginPath(); ctx.moveTo(x-70,GROUND_Y); ctx.lineTo(x,GROUND_Y-140); ctx.lineTo(x+70,GROUND_Y); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#8a6d1f';
    ctx.beginPath(); ctx.moveTo(x-14,GROUND_Y); ctx.lineTo(x,GROUND_Y-38); ctx.lineTo(x+14,GROUND_Y); ctx.closePath(); ctx.fill();
  } else if(lvl.ruin==='tree'){
    ctx.fillStyle='#3a2a16'; ctx.fillRect(x-20,GROUND_Y-130,40,130);
    ctx.fillStyle='#3f5b2f'; ctx.beginPath(); ctx.ellipse(x,GROUND_Y-140,80,64,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#2f4a22'; ctx.beginPath(); ctx.ellipse(x-40,GROUND_Y-110,40,34,0,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x+42,GROUND_Y-110,40,34,0,0,Math.PI*2); ctx.fill();
  } else if(lvl.ruin==='fortress'){
    ctx.fillStyle='#7a8290'; ctx.fillRect(x-48,GROUND_Y-110,110,110);
    for(let i=0;i<5;i++) ctx.fillRect(x-48+i*22,GROUND_Y-124,12,14);
    ctx.fillStyle='#c9d9e9'; ctx.fillRect(x-6,GROUND_Y-100,20,100);
  } else if(lvl.ruin==='ship'){
    ctx.fillStyle='#5a3a1e';
    ctx.beginPath(); ctx.moveTo(x-60,GROUND_Y); ctx.lineTo(x+60,GROUND_Y); ctx.lineTo(x+45,GROUND_Y+26); ctx.lineTo(x-45,GROUND_Y+26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#4a3822'; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(x,GROUND_Y-96); ctx.lineTo(x,GROUND_Y); ctx.stroke();
    ctx.fillStyle='#e8d9b5';
    ctx.beginPath(); ctx.moveTo(x,GROUND_Y-90); ctx.lineTo(x,GROUND_Y-6); ctx.lineTo(x-38,GROUND_Y-28); ctx.closePath(); ctx.fill();
  } else if(lvl.ruin==='castle'){
    ctx.fillStyle='#5a5648'; ctx.fillRect(x-90,GROUND_Y-140,220,140);
    ctx.fillStyle='#3a3830';
    for(let i=0;i<7;i++) ctx.fillRect(x-90+i*32,GROUND_Y-156,18,18);
    ctx.fillStyle='#2a1810'; ctx.fillRect(x-20,GROUND_Y-70,60,70);
    ctx.fillStyle='#8c2f2f'; ctx.fillRect(x-14,GROUND_Y-130,10,44);
  }
}

function drawObjective(){
  if(objective.taken) return;
  const x = objective.x-camX; if(x<-40||x>W+40) return;
  const bob = Math.sin(elapsed*0.004)*5;
  const y = objective.y+bob;
  // pedestal
  ctx.fillStyle='#5a5648'; ctx.fillRect(x-16,GROUND_Y-16,32,16);
  // glow
  ctx.fillStyle='rgba(212,175,55,.25)';
  ctx.beginPath(); ctx.arc(x,y,26,0,Math.PI*2); ctx.fill();
  ctx.save(); ctx.translate(x,y);
  if(objective.type==='ankh'){
    ctx.fillStyle='#d4af37';
    ctx.beginPath(); ctx.arc(0,-10,7,0,Math.PI*2); ctx.fill();
    ctx.fillRect(-3,-4,6,20);
    ctx.fillRect(-12,4,24,6);
  } else if(objective.type==='totem'){
    ctx.fillStyle='#8a6d42'; ctx.fillRect(-8,-18,16,36);
    ctx.fillStyle='#c9a868'; ctx.fillRect(-6,-16,12,10);
    ctx.fillStyle='#8c2f2f'; ctx.fillRect(-6,-2,12,10);
    ctx.fillStyle='#3f5b2f'; ctx.fillRect(-6,14,12,6);
  } else if(objective.type==='runestone'){
    ctx.fillStyle='#8a95a5';
    ctx.beginPath(); ctx.moveTo(0,-20); ctx.lineTo(14,10); ctx.lineTo(-14,10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#7fe0ff'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(-6,0); ctx.lineTo(0,-8); ctx.lineTo(6,0); ctx.stroke();
  } else if(objective.type==='trident'){
    ctx.strokeStyle='#c9c9c9'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(0,20); ctx.lineTo(0,-14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10,-14); ctx.lineTo(-10,-22); ctx.moveTo(0,-16); ctx.lineTo(0,-26); ctx.moveTo(10,-14); ctx.lineTo(10,-22); ctx.stroke();
  } else if(objective.type==='throne'){
    ctx.fillStyle='#d4af37'; ctx.fillRect(-20,-30,40,50);
    ctx.fillStyle='#8c2f2f'; ctx.fillRect(-16,-24,32,40);
    ctx.fillStyle='#d4af37'; ctx.fillRect(-24,-40,48,10);
  }
  ctx.restore();
}

function drawHumanoid(x,y,w,h,body,accent,trim){
  ctx.fillStyle=body; ctx.fillRect(x,y,w,h);
  if(accent){ ctx.fillStyle=accent; ctx.fillRect(x+3,y+3,w-6,Math.min(9,h*0.28)); }
  if(trim){ ctx.fillStyle=trim; ctx.fillRect(x-2,y+h-7,w+4,5); }
}

function drawEnemy(e){
  const def = ENEMY_DEFS[e.type];
  const x = e.x-camX; if(x<-50||x>W+50) return;
  if(e.flash>0 && Math.floor(e.flash/3)%2===0) return; // blink after taking a hit
  const hpFrac = e.hp/def.hp;

  if(e.type==='goblin'){
    drawHumanoid(x,e.y,e.w,e.h,'#4f7a3f','#2f4f22','#5a3a1a');
    ctx.fillStyle='#4f7a3f';
    ctx.beginPath(); ctx.moveTo(x,e.y+2); ctx.lineTo(x-6,e.y-4); ctx.lineTo(x+2,e.y+6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x+e.w,e.y+2); ctx.lineTo(x+e.w+6,e.y-4); ctx.lineTo(x+e.w-2,e.y+6); ctx.fill();
    ctx.fillStyle='#6a4a2a'; ctx.fillRect(x+e.w,e.y+e.h*0.5,12,4); ctx.beginPath(); ctx.arc(x+e.w+12,e.y+e.h*0.5+2,4,0,Math.PI*2); ctx.fill();
  } else if(e.type==='skeleton'){
    ctx.fillStyle='#d8d4c8'; ctx.fillRect(x,e.y+8,e.w,e.h-8);
    ctx.fillStyle='#3a3a3a';
    for(let i=0;i<3;i++) ctx.fillRect(x+3,e.y+14+i*5,e.w-6,2);
    ctx.fillStyle='#e8e4d8'; ctx.beginPath(); ctx.arc(x+e.w/2,e.y+6,8,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#1a1a1a'; ctx.beginPath(); ctx.arc(x+e.w/2-3,e.y+5,1.6,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(x+e.w/2+3,e.y+5,1.6,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#c9c9c9'; ctx.fillRect(x+e.w,e.y+16,3,18);
  } else if(e.type==='bat'){
    ctx.fillStyle='#3a2f4a'; ctx.beginPath(); ctx.ellipse(x+e.w/2,e.y+e.h/2,e.w/2,e.h/2,0,0,Math.PI*2); ctx.fill();
    const flap=Math.sin(elapsed*0.3)*8;
    ctx.beginPath(); ctx.moveTo(x+e.w/2-2,e.y+e.h/2); ctx.lineTo(x-10,e.y+e.h/2-flap); ctx.lineTo(x+2,e.y+e.h/2+4); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x+e.w/2+2,e.y+e.h/2); ctx.lineTo(x+e.w+10,e.y+e.h/2-flap); ctx.lineTo(x+e.w-2,e.y+e.h/2+4); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#c9302c'; ctx.beginPath(); ctx.arc(x+e.w/2-3,e.y+e.h/2-2,1.4,0,Math.PI*2); ctx.arc(x+e.w/2+3,e.y+e.h/2-2,1.4,0,Math.PI*2); ctx.fill();
  } else if(e.type==='raider'){
    ctx.fillStyle='#c9a05a'; ctx.beginPath();
    ctx.moveTo(x+e.w/2,e.y+8); ctx.lineTo(x+e.w+4,e.y+e.h); ctx.lineTo(x-4,e.y+e.h); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#f0e6d0'; ctx.beginPath(); ctx.ellipse(x+e.w/2,e.y+2,9,7,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#c9c9c9'; ctx.beginPath();
    ctx.moveTo(x+e.w,e.y+e.h*0.5); ctx.quadraticCurveTo(x+e.w+18,e.y+e.h*0.4,x+e.w+14,e.y+e.h*0.6); ctx.stroke();
    ctx.strokeStyle='#c9c9c9'; ctx.lineWidth=2; ctx.stroke();
  } else if(e.type==='scorpion'){
    ctx.fillStyle='#5a3a2a'; ctx.beginPath(); ctx.ellipse(x+e.w/2,e.y+e.h/2,e.w/2,e.h/2,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#3a2418';
    ctx.beginPath(); ctx.moveTo(x-2,e.y+2); ctx.lineTo(x-12,e.y-4); ctx.lineTo(x-6,e.y+6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x-2,e.y+e.h-2); ctx.lineTo(x-12,e.y+e.h+2); ctx.lineTo(x-6,e.y+e.h-8); ctx.fill();
    ctx.strokeStyle='#5a3a2a'; ctx.lineWidth=4; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(x+e.w-4,e.y+2); ctx.quadraticCurveTo(x+e.w+14,e.y-14,x+e.w+6,e.y-24); ctx.stroke();
    ctx.fillStyle='#3a2418'; ctx.beginPath(); ctx.moveTo(x+e.w+6,e.y-24); ctx.lineTo(x+e.w+2,e.y-30); ctx.lineTo(x+e.w+10,e.y-30); ctx.fill();
  } else if(e.type==='sandgolem'){
    ctx.fillStyle='#b89a68';
    ctx.fillRect(x,e.y+e.h*0.35,e.w,e.h*0.65);
    ctx.fillRect(x+e.w*0.15,e.y,e.w*0.7,e.h*0.4);
    ctx.strokeStyle='#8a6d42'; ctx.lineWidth=1.5;
    ctx.strokeRect(x,e.y+e.h*0.35,e.w,e.h*0.32);
    ctx.strokeRect(x,e.y+e.h*0.62,e.w,e.h*0.32);
    ctx.fillStyle='#fff0c8'; ctx.fillRect(x+e.w*0.28,e.y+e.h*0.12,4,4); ctx.fillRect(x+e.w*0.6,e.y+e.h*0.12,4,4);
  } else if(e.type==='barbarian'){
    drawHumanoid(x,e.y,e.w,e.h,'#7a5a3a','#8a6d42','#3f5b2f');
    ctx.fillStyle='#c9302c'; ctx.beginPath(); ctx.moveTo(x+e.w/2,e.y-8); ctx.lineTo(x+e.w/2-6,e.y+2); ctx.lineTo(x+e.w/2+6,e.y+2); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#8a8a8a'; ctx.fillRect(x+e.w,e.y+e.h*0.3,4,20);
    ctx.beginPath(); ctx.moveTo(x+e.w+2,e.y+e.h*0.3); ctx.lineTo(x+e.w+16,e.y+e.h*0.2); ctx.lineTo(x+e.w+16,e.y+e.h*0.42); ctx.closePath(); ctx.fill();
  } else if(e.type==='wolf'){
    ctx.fillStyle='#6a6a6a';
    ctx.beginPath(); ctx.ellipse(x+e.w*0.4,e.y+e.h*0.5,e.w*0.42,e.h*0.5,0,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x+e.w*0.75,e.y+e.h*0.15); ctx.lineTo(x+e.w+8,e.y+e.h*0.25); ctx.lineTo(x+e.w*0.75,e.y+e.h*0.6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x+e.w*0.25,e.y-6); ctx.lineTo(x+e.w*0.15,e.y+e.h*0.2); ctx.lineTo(x+e.w*0.4,e.y+e.h*0.1); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#4a4a4a'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(x+e.w*0.15,e.y+e.h); ctx.lineTo(x+e.w*0.15,e.y+e.h+6);
    ctx.moveTo(x+e.w*0.65,e.y+e.h); ctx.lineTo(x+e.w*0.65,e.y+e.h+6); ctx.stroke();
    ctx.strokeStyle='#8a8a8a'; ctx.beginPath(); ctx.moveTo(x,e.y+e.h*0.5); ctx.quadraticCurveTo(x-12,e.y+e.h*0.3,x-14,e.y+e.h*0.1); ctx.stroke();
  } else if(e.type==='viking'){
    drawHumanoid(x,e.y,e.w,e.h,'#5a6a7a','#c9c9c9','#8a6d42');
    ctx.fillStyle='#e8d9b5'; ctx.fillRect(x+2,e.y-6,e.w-4,8);
    ctx.strokeStyle='#f0e6d0'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(x+2,e.y-4); ctx.quadraticCurveTo(x-8,e.y-14,x-4,e.y-20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x+e.w-2,e.y-4); ctx.quadraticCurveTo(x+e.w+8,e.y-14,x+e.w+4,e.y-20); ctx.stroke();
    ctx.fillStyle='#8a8a8a'; ctx.fillRect(x+e.w,e.y+e.h*0.25,4,22);
    ctx.beginPath(); ctx.moveTo(x+e.w+2,e.y+e.h*0.25); ctx.lineTo(x+e.w+18,e.y+e.h*0.16); ctx.lineTo(x+e.w+18,e.y+e.h*0.4); ctx.closePath(); ctx.fill();
  } else if(e.type==='eagle'){
    ctx.fillStyle='#6a4a2a'; ctx.beginPath(); ctx.ellipse(x+e.w/2,e.y+e.h/2,e.w/2,e.h/2,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#e8d9b5'; ctx.beginPath(); ctx.arc(x+e.w-4,e.y+e.h/2,5,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#d4af37'; ctx.beginPath(); ctx.moveTo(x+e.w+1,e.y+e.h/2); ctx.lineTo(x+e.w+9,e.y+e.h/2-2); ctx.lineTo(x+e.w+1,e.y+e.h/2+3); ctx.fill();
    const flap=Math.sin(elapsed*0.25)*10;
    ctx.fillStyle='#6a4a2a';
    ctx.beginPath(); ctx.moveTo(x+e.w*0.4,e.y+e.h*0.3); ctx.lineTo(x-14,e.y-flap); ctx.lineTo(x+e.w*0.3,e.y+e.h*0.7); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x+e.w*0.6,e.y+e.h*0.3); ctx.lineTo(x+e.w+14,e.y-flap); ctx.lineTo(x+e.w*0.7,e.y+e.h*0.7); ctx.closePath(); ctx.fill();
  } else if(e.type==='pirate'){
    drawHumanoid(x,e.y,e.w,e.h,'#3a3a3a','#8c2f2f','#c9c9c9');
    ctx.fillStyle='#1a1a1a'; ctx.beginPath(); ctx.moveTo(x-2,e.y-2); ctx.lineTo(x+e.w+2,e.y-2); ctx.lineTo(x+e.w-2,e.y+4); ctx.lineTo(x+2,e.y+4); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#1a1a1a'; ctx.fillRect(x+e.w*0.55,e.y+5,e.w*0.35,3);
    ctx.fillStyle='#c9c9c9'; ctx.beginPath();
    ctx.moveTo(x+e.w,e.y+e.h*0.4); ctx.quadraticCurveTo(x+e.w+16,e.y+e.h*0.3,x+e.w+16,e.y+e.h*0.55); ctx.quadraticCurveTo(x+e.w+10,e.y+e.h*0.5,x+e.w,e.y+e.h*0.5); ctx.closePath(); ctx.fill();
  } else if(e.type==='seaserpent'){
    ctx.fillStyle='#2f6b4f';
    for(let i=0;i<4;i++){ ctx.beginPath(); ctx.ellipse(x-i*10,e.y+Math.sin(elapsed*0.015+i*0.8)*6,12-i,8-i*0.5,0,0,Math.PI*2); ctx.fill(); }
    ctx.beginPath(); ctx.ellipse(x+16,e.y,13,10,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#1f4b34'; ctx.beginPath(); ctx.moveTo(x+8,e.y-10); ctx.lineTo(x+14,e.y-20); ctx.lineTo(x+18,e.y-8); ctx.fill();
    ctx.fillStyle='#fff0c8'; ctx.beginPath(); ctx.arc(x+22,e.y-2,2,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#8c2f2f'; ctx.beginPath(); ctx.moveTo(x+27,e.y+1); ctx.lineTo(x+34,e.y+3); ctx.lineTo(x+27,e.y+6); ctx.fill();
  }

  if(e.hp<def.hp){ ctx.fillStyle='rgba(255,255,255,.7)'; ctx.fillRect(x,e.y-8,e.w*hpFrac,3); ctx.strokeStyle='rgba(0,0,0,.4)'; ctx.strokeRect(x,e.y-8,e.w,3); }
}

function drawProjectiles(){
  for(const p of projectiles){
    const x = p.x-camX; if(x<-20||x>W+20) continue;
    ctx.save(); ctx.translate(x,p.y); ctx.rotate(elapsed*0.02);
    ctx.fillStyle='#8a6d42'; ctx.fillRect(-6,-1.5,12,3);
    ctx.fillStyle='#c9c9c9'; ctx.fillRect(2,-4,6,8);
    ctx.restore();
  }
}

function drawPlayer(){
  const x = player.x-camX;
  if(player.invuln>0 && Math.floor(elapsed/4)%2===0) return;
  ctx.save(); ctx.translate(x,player.y);
  ctx.fillStyle='#3a3a5a'; ctx.fillRect(4,player.h-14,7,14); ctx.fillRect(player.w-11,player.h-14,7,14);
  ctx.fillStyle='#7a8a9a'; ctx.fillRect(2,12,player.w-4,20);
  ctx.fillStyle='#8c2f2f'; ctx.fillRect(player.w/2-2,14,4,12); ctx.fillRect(player.w/2-6,18,12,4);
  ctx.fillStyle='#e8c99a'; ctx.fillRect(6,0,player.w-12,12);
  ctx.fillStyle='#9aa5b0'; ctx.fillRect(4,-2,player.w-8,8);
  if(player.attacking>0){
    ctx.fillStyle='#d8d8d8'; const reach=20;
    if(player.facing===1){ ctx.fillRect(player.w,10,reach,5); ctx.fillStyle='#c9b57f'; ctx.fillRect(player.w-2,8,4,10); }
    else { ctx.fillRect(-reach,10,reach,5); ctx.fillStyle='#c9b57f'; ctx.fillRect(-2,8,4,10); }
  } else {
    ctx.fillStyle='#d8d8d8';
    if(player.facing===1) ctx.fillRect(player.w-4,16,3,16); else ctx.fillRect(1,16,3,16);
  }
  ctx.restore();
}

function drawHeart(cx,cy,s){
  ctx.beginPath();
  ctx.moveTo(cx,cy+s*0.3);
  ctx.bezierCurveTo(cx,cy,cx-s,cy,cx-s,cy+s*0.3);
  ctx.bezierCurveTo(cx-s,cy+s*0.7,cx,cy+s,cx,cy+s*1.2);
  ctx.bezierCurveTo(cx,cy+s,cx+s,cy+s*0.7,cx+s,cy+s*0.3);
  ctx.bezierCurveTo(cx+s,cy,cx,cy,cx,cy+s*0.3);
  ctx.fill();
}
function drawHUD(){
  for(let i=0;i<player.maxHp;i++){ ctx.fillStyle = i<player.hp ? '#c9302c' : 'rgba(255,255,255,.25)'; drawHeart(20+i*26,24,9); }
  ctx.fillStyle='#d4af37'; ctx.beginPath(); ctx.ellipse(24,54,7,7,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#fff2d0'; ctx.font='bold 14px Georgia'; ctx.fillText('x '+player.coinsCollected,36,59);
  ctx.textAlign='right'; ctx.fillText('Score: '+player.score, W-16,26); ctx.textAlign='left';
}

function drawEnemiesLayer(){
  if(!highlightEnemies){
    for(const e of enemies) if(e.alive) drawEnemy(e);
    drawProjectiles();
    return;
  }
  // 1. Draw enemies and projectiles on their own transparent layer.
  enemyCtx.setTransform(1,0,0,1,0,0);
  enemyCtx.clearRect(0,0,W,H);
  ctx = enemyCtx;
  for(const e of enemies) if(e.alive) drawEnemy(e);
  drawProjectiles();
  ctx = mainCtx;
  // 2. Turn a copy of that layer into a solid black silhouette.
  outlineCtx.globalCompositeOperation='source-over';
  outlineCtx.clearRect(0,0,W,H);
  outlineCtx.drawImage(enemyLayer,0,0);
  outlineCtx.globalCompositeOperation='source-in';
  outlineCtx.fillStyle='#000';
  outlineCtx.fillRect(0,0,W,H);
  // 3. Stamp the silhouette around each sprite, then draw the sprites on top.
  const d = OUTLINE_PX;
  for(let ox=-d; ox<=d; ox+=d){
    for(let oy=-d; oy<=d; oy+=d){
      if(ox||oy) ctx.drawImage(outlineLayer,ox,oy);
    }
  }
  ctx.drawImage(enemyLayer,0,0);
}

function render(){
  drawSky(); drawScenery(); drawPlatforms(); drawCoins();
  drawRuinBackdrop(); drawObjective();
  drawEnemiesLayer();
  drawGround(); drawStompPuffs(); drawPlayer();
  drawWeather(); drawVignette(); drawHUD();
  if(highlightEnemies){
    ctx.save();
    ctx.font='bold 11px Georgia'; ctx.textAlign='left'; ctx.fillStyle='rgba(255,242,208,.8)';
    ctx.shadowColor='#000'; ctx.shadowBlur=3;
    ctx.fillText('Highlight on (H)', 16, 82);
    ctx.restore();
  }
}

// Fixed 60 updates per second, so the game runs at the same speed on
// 60 Hz, 120 Hz (ProMotion) and other refresh rates.
const STEP = 1000/60;
let lastTime=null, acc=0;
function loop(t){
  if(lastTime===null) lastTime=t;
  acc += Math.min(t-lastTime, 250); // cap catch-up after a background tab
  lastTime=t;
  while(acc>=STEP){ update(STEP); acc-=STEP; }
  if(gameState==='playing') render();
  requestAnimationFrame(loop);
}

function pauseGame(){
  if(gameState!=='playing') return;
  gameState='paused';
  keys={}; document.querySelectorAll('#touch button.on[data-key]').forEach(b=>b.classList.remove('on'));
  pauseScreen.classList.remove('hidden');
  pauseBtn.classList.add('hidden');
}
function resumeGame(){
  if(gameState!=='paused') return;
  pauseScreen.classList.add('hidden');
  pauseBtn.classList.remove('hidden');
  lastTime=null; acc=0; // don't count the paused time
  gameState='playing';
}
window.addEventListener('keydown', e=>{
  if((e.code==='KeyP' || e.code==='Escape') && !e.repeat){
    if(gameState==='playing') pauseGame(); else if(gameState==='paused') resumeGame();
  }
});
document.addEventListener('visibilitychange', ()=>{ if(document.hidden) pauseGame(); });
pauseBtn.addEventListener('click', pauseGame);
document.getElementById('resumeBtn').addEventListener('click', resumeGame);
document.getElementById('restartBtn').addEventListener('click', ()=>loadLevel(currentLevelIdx));
document.getElementById('pauseMapBtn').addEventListener('click', ()=>renderLevelSelect());

startBtn.addEventListener('click', ()=>{ renderLevelSelect(); });
mapBtn.addEventListener('click', ()=>{ renderLevelSelect(); });
nextBtn.addEventListener('click', ()=>{ loadLevel(currentLevelIdx+1); });
retryBtn.addEventListener('click', ()=>{ loadLevel(currentLevelIdx); });

requestAnimationFrame(loop);
})();
