const WIDTH = 512;
const HEIGHT = 288;
const HORIZON = 111;
const ROAD_NEAR = 266;
const FINISH = 720;
const VISIBILITY = 330;
const FOCAL = 26;
const VELOCITY = 28;
const LANES = [-1, 0, 1];
const BARRIER_PATTERN = [1, 0, -1, 1, -1, 0, 1, 0, -1, 0, 1, -1];
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

function course() {
  const obstacles = [];
  for (let i = 0, z = 51; z < FINISH - 16; i++, z += 39) {
    const barrier = BARRIER_PATTERN[i % BARRIER_PATTERN.length];
    const clearLanes = LANES.filter(lane => lane !== barrier);
    obstacles.push({ z, lane: barrier, type: 'barrier', passed: false });
    obstacles.push({ z: z + 4, lane: clearLanes[i % 2], type: 'signal', passed: false });
  }
  return obstacles;
}

function polygon(ctx, points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(Math.round(points[0][0]), Math.round(points[0][1]));
  for (const [x, y] of points.slice(1)) ctx.lineTo(Math.round(x), Math.round(y));
  ctx.closePath();
  ctx.fill();
}

function mountain(x, layer) {
  const profiles = [
    [[0,85],[38,69],[51,72],[82,59],[103,76],[123,72],[155,92],[191,78],[226,84],[248,70],[286,76],[316,87],[338,73],[361,82],[391,63],[415,78],[459,68],[492,83],[512,75]],
    [[0,94],[35,78],[56,82],[80,91],[117,73],[142,79],[166,98],[196,90],[216,95],[250,82],[287,99],[319,89],[343,96],[374,81],[402,84],[428,67],[452,88],[478,81],[512,88]],
    [[0,103],[31,92],[62,100],[94,91],[125,104],[172,94],[212,106],[252,103],[295,107],[323,101],[364,104],[395,93],[420,96],[462,86],[482,97],[512,91]]
  ];
  const points = profiles[layer];
  let index = 1;
  while (index < points.length - 1 && points[index][0] < x) index++;
  const [x1, y1] = points[index - 1];
  const [x2, y2] = points[index];
  return y1 + (y2 - y1) * (x - x1) / (x2 - x1);
}

function buildSky() {
  const sky = document.createElement('canvas');
  sky.width = WIDTH;
  sky.height = HEIGHT;
  const ctx = sky.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, HORIZON);
  gradient.addColorStop(0, '#563750');
  gradient.addColorStop(.36, '#be675d');
  gradient.addColorStop(.71, '#ffac6c');
  gradient.addColorStop(1, '#ffd298');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // The sun is rasterized in two-pixel scanlines, like a handheld display.
  for (let y = 18; y < 108; y += 2) {
    const dy = y - 63;
    const x = Math.floor(Math.sqrt(Math.max(0, 45 * 45 - dy * dy)));
    if (y > 66 && (y % 8 === 0 || y > 87 && y % 4 === 0)) continue;
    ctx.fillStyle = y < 52 ? '#ffdf98' : '#ffc17e';
    ctx.fillRect(318 - x, y, x * 2, 2);
  }
  for (let i = 0; i < 35; i++) {
    const x = (i * 113 + 17) % WIDTH;
    const y = (i * 47 + 9) % 51;
    if (x < 273 || x > 363) {
      ctx.fillStyle = i % 5 === 0 ? '#ffd6ad' : '#bc8b87';
      ctx.fillRect(x, y, i % 5 === 0 ? 2 : 1, 1);
    }
  }
  ['#b76a71','#8b586b','#64435b'].forEach((color, layer) => {
    ctx.fillStyle = color;
    for (let x = 0; x < WIDTH; x += 2) {
      const y = Math.round(mountain(x, layer) / 2) * 2;
      ctx.fillRect(x, y, 2, HORIZON + 11 - y);
    }
  });
  ctx.fillStyle = '#65445b';
  ctx.fillRect(0, HORIZON + 2, WIDTH, HEIGHT - HORIZON);
  return sky;
}

function perspective(z, distance) {
  const scale = FOCAL / (FOCAL + Math.max(-3, z));
  const bend = 25 * (Math.sin((distance + Math.max(0, z)) / 95) - Math.sin(distance / 95));
  return {
    scale,
    x: WIDTH / 2 + bend * (1 - scale),
    y: HORIZON + (ROAD_NEAR - HORIZON) * scale,
    half: 224 * scale,
  };
}

function drawRoad(ctx, distance) {
  // Project each row back onto the road to keep every dash and curb in world space.
  for (let y = HORIZON + 1; y < HEIGHT; y++) {
    const s = (y - HORIZON) / (ROAD_NEAR - HORIZON);
    const z = FOCAL * (1 / s - 1);
    const p = perspective(z, distance);
    const half = 224 * s;
    const center = p.x;
    const band = Math.floor((distance + z) / 5) % 2;
    ctx.fillStyle = band ? '#6e4b5f' : '#69475d';
    ctx.fillRect(0, y, WIDTH, 1);
    ctx.fillStyle = band ? '#f6ac87' : '#aa6879';
    ctx.fillRect(Math.round(center - half * 1.09), y, Math.ceil(half * 2.18), 1);
    ctx.fillStyle = band ? '#39344c' : '#373249';
    ctx.fillRect(Math.round(center - half), y, Math.ceil(half * 2), 1);
    if ((distance + z) % 13 < 7) {
      ctx.fillStyle = '#cda0a6';
      const dash = Math.max(1, half * .023);
      ctx.fillRect(Math.round(center - half / 3 - dash / 2), y, Math.ceil(dash), 1);
      ctx.fillRect(Math.round(center + half / 3 - dash / 2), y, Math.ceil(dash), 1);
    }
  }
}

function drawPosts(ctx, distance) {
  const spacing = 23;
  for (let z = VISIBILITY - (distance + VISIBILITY) % spacing; z > 0; z -= spacing) {
    const p = perspective(z, distance);
    for (const side of [-1, 1]) {
      const x = Math.round(p.x + side * p.half * 1.17);
      const w = Math.max(1, Math.round(5 * p.scale));
      const h = Math.max(2, Math.round(30 * p.scale));
      ctx.fillStyle = '#352e48';
      ctx.fillRect(x - w / 2, p.y - h, w, h);
      ctx.fillStyle = '#ffd3a0';
      ctx.fillRect(x - w / 2, p.y - h, w, Math.max(1, h / 4));
    }
  }
}

function drawSignal(ctx, x, y, s, time) {
  const bob = Math.sin(time * 3.1) * 2;
  const top = y + (-48 + bob) * s;
  const bottom = top + 34 * s;
  const mid = top + 15 * s;
  const w = 14 * s;
  polygon(ctx, [[x,y-2*s],[x+w,y],[x,y+2*s],[x-w,y]], '#352d47');
  polygon(ctx, [[x,top],[x+w,mid],[x,bottom],[x-w,mid]], '#7af4e1');
  polygon(ctx, [[x,top],[x,mid],[x-w,mid]], '#d6ffec');
  polygon(ctx, [[x,mid],[x+w,mid],[x,bottom]], '#3699a3');
}

function drawBarrier(ctx, x, y, s) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(s, s);
  polygon(ctx, [[-35,-3],[32,-3],[46,3],[-26,5]], '#29263c');
  polygon(ctx, [[-27,0],[-32,-3],[-23,-27],[23,-27],[31,-3],[25,0]], '#6d373c');
  polygon(ctx, [[-32,-3],[-24,-22],[20,-22],[26,-3]], '#e98259');
  polygon(ctx, [[-24,-22],[-20,-28],[22,-28],[20,-22]], '#ffd6a0');
  for (let i = -24; i < 18; i += 16) polygon(ctx, [[i,-7],[i+5,-18],[i+13,-18],[i+8,-7]], '#372b40');
  ctx.restore();
}

function drawShip(ctx, x, t, lean) {
  const y = ROAD_NEAR - 8 + Math.sin(t * 6) * 1.1;
  ctx.save();
  ctx.translate(x, y);
  polygon(ctx,[[-40,4],[29,3],[42,8],[8,13],[-36,10]],'#252338');
  ctx.translate(0, -6);
  ctx.rotate(lean * .06);
  const flame = 8 + 4 * Math.sin(t * 36);
  for (const side of [-1,1]) {
    const bx = side * 21;
    polygon(ctx, [[bx-5,0],[bx+5,0],[bx+3,flame+1],[bx,flame+6],[bx-3,flame]], '#f77750');
    polygon(ctx, [[bx-3,0],[bx+3,0],[bx,flame]], '#ffdc92');
  }
  polygon(ctx, [[-36,-2],[-21,-22],[-10,-25],[0,-37],[9,-32],[19,-24],[34,-6],[37,0],[16,5],[-9,5]], '#241e32');
  polygon(ctx, [[-34,-3],[-21,-20],[-8,-24],[-16,-8]], '#c59086');
  polygon(ctx, [[-34,-3],[-16,-8],[0,-9],[17,-8],[34,-4],[16,2],[-18,2]], '#f3c9a8');
  polygon(ctx, [[-18,-9],[-11,-24],[0,-35],[10,-27],[17,-10],[0,-6]], '#faf0d8');
  polygon(ctx, [[-10,-19],[-5,-27],[0,-31],[5,-27],[10,-18],[0,-15]], '#48384f');
  polygon(ctx, [[-8,-21],[-3,-27],[1,-27],[-2,-21]], '#94e1d9');
  polygon(ctx, [[12,-23],[19,-20],[32,-5],[18,-8]], '#b77778');
  polygon(ctx, [[-3,-14],[0,-17],[4,-14],[3,-4],[-3,-4]], '#ed6346');
  ctx.fillStyle='#ff835c';
  ctx.fillRect(-28,-3,9,3);
  ctx.fillRect(19,-3,9,3);
  ctx.restore();
}

function drawFinish(ctx, z, distance) {
  const p = perspective(z, distance);
  const w = p.half * 1.07;
  const y = p.y - 90*p.scale;
  const h = Math.max(2, 9*p.scale);
  ctx.fillStyle = '#eed6b5';
  ctx.fillRect(p.x-w, y, w*2, h);
  for(let i=0; i<16; i+=2) {
    ctx.fillStyle = '#352c45';
    ctx.fillRect(p.x-w+i*w/8, y, w/8, h/2);
    ctx.fillRect(p.x-w+(i+1)*w/8, y+h/2, w/8, h/2);
  }
  ctx.fillStyle = '#e8aa92';
  for (const side of [-1,1]) ctx.fillRect(p.x+side*w,y,Math.max(1,2*p.scale),p.y-y);
}

export function mountGame(container) {
  const root = document.createElement('section');
  root.className = 'signal-game';
  root.setAttribute('aria-label', 'Signal Run driving game');
  root.innerHTML = `
    <div class="sg-readout">
      <span>DISTANCE <strong data-distance>0 / 720 m</strong></span>
      <span>SIGNALS <strong data-signals>0</strong></span>
      <span>HULL <strong class="sg-pulse" data-hull>3 / 3</strong></span>
    </div>
    <div class="sg-stage">
      <canvas width="512" height="288" tabindex="0" aria-label="Signal Run road. Use the left and right arrow keys or A and D to steer. P pauses."></canvas>
      <div class="sg-overlay"><div class="sg-panel">
        <h3 class="sg-title"></h3><p class="sg-feedback"></p>
        <button class="sg-start" type="button"></button>
      </div></div>
    </div>
    <div class="sg-controls">
      <button class="sg-control" type="button" data-left>Steer left</button>
      <button class="sg-control" type="button" data-right>Steer right</button>
      <button class="sg-pause" type="button">Pause</button>
    </div>
    <p class="sg-help">Use A / D, the arrow keys, or the steering buttons. Collect mint signals and dodge striped barriers.</p>
    <div class="sg-announce" aria-live="polite" aria-atomic="true"></div>`;
  container.replaceChildren(root);
  const $ = selector => root.querySelector(selector);
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const sky = ctx ? buildSky() : null;
  const events = new AbortController();
  const options = { signal: events.signal };
  const ready = { title: 'Reach the relay.', body: 'Pilot your hovercraft 720 metres to the finish.', button: 'Start run' };
  const overlay = $('.sg-overlay');
  const start = $('.sg-start');
  const pause = $('.sg-pause');
  const left = $('[data-left]');
  const right = $('[data-right]');
  const distanceText = $('[data-distance]');
  const signalsText = $('[data-signals]');
  const hullText = $('[data-hull]');
  const announcement = $('.sg-announce');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let state = 'ready', distance = 0, score = 0, hull = 3;
  let lane = 0, shipX = 0, flash = 0, elapsed = 0;
  let entities = course(), frame = 0, previousTime = 0, destroyed = false, lastMeter = -1;
  let swipeStart = null;

  function updateHud() {
    const meter = Math.floor(distance);
    if (lastMeter !== meter) distanceText.textContent = meter + ' / ' + FINISH + ' m';
    lastMeter = meter;
    signalsText.textContent = String(score);
    hullText.textContent = hull + ' / 3';
  }

  function draw() {
    if (!ctx) return;
    ctx.drawImage(sky, 0, 0);
    drawRoad(ctx, distance);
    drawPosts(ctx, distance);
    if (FINISH - distance < VISIBILITY) drawFinish(ctx, FINISH-distance, distance);
    const visible = entities.filter(item => !item.passed && item.z >= distance && item.z-distance < VISIBILITY);
    visible.sort((a,b) => b.z-a.z);
    for (const item of visible) {
      const p = perspective(item.z-distance, distance);
      const x = p.x + item.lane * p.half * 2/3;
      if (item.type === 'signal') drawSignal(ctx,x,p.y,p.scale,elapsed+item.z);
      else drawBarrier(ctx,x,p.y,p.scale);
    }
    drawShip(ctx, WIDTH/2 + shipX*224*2/3, reduceMotion.matches ? 0 : elapsed, lane-shipX);
    if (flash > 0 && !reduceMotion.matches) {
      ctx.fillStyle = 'rgba(255,190,138,' + flash*.27 + ')';
      ctx.fillRect(0,0,WIDTH,HEIGHT);
    }
  }

  function setState(next) {
    state = next;
    cancelAnimationFrame(frame);
    frame = 0;
    previousTime = 0;
    const running = state === 'running';
    left.disabled = right.disabled = !running;
    pause.disabled = !running;
    overlay.hidden = running;
    if (running) {
      canvas.focus({preventScroll:true});
      frame = requestAnimationFrame(tick);
      return;
    }
    const messages = {
      ready,
      paused: { title:'Run paused', body:'Your hovercraft is holding position.', button:'Resume run' },
      won: { title:'Signal delivered!', body:'Relay reached with ' + score + ' signals and ' + hull + ' hull remaining.', button:'Run again' },
      lost: { title:'Signal lost', body:'You covered ' + Math.floor(distance) + ' m and collected ' + score + ' signals.', button:'Try again' },
      unsupported: { title:'Canvas unavailable', body:'Open this portfolio in a browser with canvas support to play.', button:'' }
    };
    const message = messages[state];
    $('.sg-title').textContent = message.title;
    $('.sg-feedback').textContent = message.body;
    start.textContent = message.button;
    start.hidden = !message.button;
    if (state !== 'ready' && state !== 'unsupported') {
      announcement.textContent = message.title + '. ' + message.body;
      start.focus({preventScroll:true});
    }
  }

  function advance(dt) {
    distance = Math.min(FINISH,distance + dt*VELOCITY);
    elapsed += dt;
    shipX += (lane-shipX) * (1-Math.exp(-dt*12));
    flash = Math.max(0,flash - dt*2);
    for (const item of entities) {
      if (item.passed || item.z > distance) continue;
      item.passed = true;
      if (Math.abs(shipX-item.lane) > .52) continue;
      if (item.type === 'signal') {
        score++;
      } else {
        hull--;
        flash = 1;
        announcement.textContent = hull ? 'Barrier hit. Hull ' + hull + ' of 3.' : '';
        if (!hull) { setState('lost'); break; }
      }
    }
    updateHud();
    if (distance === FINISH && state === 'running') setState('won');
  }

  function tick(now) {
    if (state !== 'running' || destroyed) return;
    if (previousTime) advance(Math.min((now-previousTime)/1000, .075));
    previousTime = now;
    draw();
    if (state === 'running') frame = requestAnimationFrame(tick);
  }

  function begin() {
    if (state === 'unsupported' || state === 'running') return;
    if (state !== 'paused') {
      distance = score = lane = shipX = elapsed = flash = 0;
      lastMeter = -1;
      hull = 3;
      entities = course();
      announcement.textContent = '';
      updateHud();
      draw();
    }
    setState('running');
  }

  function steer(delta) {
    if (state === 'running') lane = clamp(lane+delta, -1, 1);
  }

  start.addEventListener('click',begin,options);
  left.addEventListener('click',()=>steer(-1),options);
  right.addEventListener('click',()=>steer(1),options);
  pause.addEventListener('click',()=>setState('paused'),options);
  root.addEventListener('keydown', event => {
    if (state !== 'running' || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (!['arrowleft','arrowright','a','d','p'].includes(key)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (key === 'p') setState('paused');
    else steer(key === 'arrowleft' || key === 'a' ? -1 : 1);
  },options);
  canvas.addEventListener('pointerdown',event => { swipeStart = event.clientX; },options);
  canvas.addEventListener('pointercancel',()=>{ swipeStart = null; },options);
  canvas.addEventListener('pointerup',event => {
    if (swipeStart !== null && Math.abs(event.clientX-swipeStart)>18) steer(event.clientX>swipeStart ? 1 : -1);
    swipeStart = null;
  },options);
  document.addEventListener('visibilitychange',()=> {
    if (document.hidden && state==='running') setState('paused');
  },options);
  setState(ctx ? 'ready' : 'unsupported');
  if (ctx) { ctx.imageSmoothingEnabled = false; draw(); }
  return { destroy() {
    if (destroyed) return;
    destroyed = true;
    cancelAnimationFrame(frame);
    events.abort();
    root.remove();
  }};
}
