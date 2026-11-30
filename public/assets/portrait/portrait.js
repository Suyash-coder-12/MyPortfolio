/* A photo-textured, two-joint bust. Both renderers use the same model and skin. */
const modelURL = new URL('./suyash.glb', import.meta.url);
const channelCount = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16};
const componentTypes = {5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array};
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

async function loadImage(bytes, type) {
  const url = URL.createObjectURL(new Blob([bytes], {type}));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadPortrait(signal) {
  const response = await fetch(modelURL, {signal});
  if (!response.ok) throw new Error('Portrait model could not load');
  const data = await response.arrayBuffer();
  const header = new DataView(data);
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2) {
    throw new Error('Invalid portrait model');
  }
  const jsonLength = header.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, jsonLength)));
  const binaryOffset = 20 + jsonLength + 8;
  function accessor(index) {
    const entry = doc.accessors[index];
    const view = doc.bufferViews[entry.bufferView];
    const Type = componentTypes[entry.componentType];
    return new Type(data, binaryOffset + (view.byteOffset || 0) + (entry.byteOffset || 0),
      entry.count * channelCount[entry.type]);
  }
  const parts = doc.meshes[0].primitives.map(p => ({
    points: accessor(p.attributes.POSITION),
    weights: accessor(p.attributes.WEIGHTS_0),
    uv: accessor(p.attributes.TEXCOORD_0),
    indices: accessor(p.indices),
    grid: p.extras?.grid,
    image: p.material
  }));
  const images = await Promise.all(doc.images.map(im => {
    const view = doc.bufferViews[im.bufferView];
    return loadImage(new Uint8Array(data, binaryOffset + view.byteOffset, view.byteLength), im.mimeType);
  }));
  return {...doc.extras, parts, images};
}

function rotatedPoint(matrix, p) {
  return [0, 1, 2].map(i => matrix[i]*p[0] + matrix[4+i]*p[1] + matrix[8+i]*p[2] + matrix[12+i]);
}

// Column-major rigid transform about a point. Positive pitch looks up; positive yaw looks right.
function rotation(yaw, pitch, roll, pivot, target = pivot) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const matrix = new Float32Array([
    cy*cr-sy*sp*sr, cp*sr, -sy*cr-cy*sp*sr, 0,
    -cy*sr-sy*sp*cr, cp*cr, sy*sr-cy*sp*cr, 0,
    sy*cp, sp, cy*cp, 0,
    0, 0, 0, 1
  ]);
  const moved = rotatedPoint(matrix, pivot);
  for (let i = 0; i < 3; ++i) matrix[12+i] = target[i]-moved[i];
  return matrix;
}

function matrices(model, state) {
  const {yaw, pitch, scroll} = state;
  const torso = rotation(scroll*.14 + yaw*.14, scroll*.016, -scroll*.018, model.torsoPivot);
  const head = rotation(yaw, pitch, -yaw*.055, model.headPivot, rotatedPoint(torso,model.headPivot));
  return {torso, head};
}

function makeProgram(gl) {
  const vertexSource = `
    attribute vec3 aPosition;
    attribute vec2 aUV;
    attribute vec4 aWeight;
    uniform mat4 uTorso, uHead;
    uniform vec2 uScale;
    varying vec2 vUV;
    void main() {
      vec4 p = vec4(aPosition, 1.);
      vec4 posed = (uTorso * p) * aWeight.x + (uHead * p) * aWeight.y;
      gl_Position = vec4(posed.xy * uScale, -.5 * posed.z, 1.);
      vUV = aUV;
    }`;
  const fragmentSource = `
    precision mediump float;
    varying vec2 vUV;
    uniform sampler2D uPhoto;
    void main() { gl_FragColor = vec4(texture2D(uPhoto, vUV).rgb,1.); }`;
  const shaders = [];
  let program = null;
  try {
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
      const shader = gl.createShader(kind);
      shaders.push(shader);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error('Portrait shader unavailable');
    }
    program = gl.createProgram();
    for (const shader of shaders) gl.attachShader(program,shader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error('Portrait program unavailable');
    return program;
  } catch (error) {
    if (program) gl.deleteProgram(program);
    throw error;
  } finally {
    for (const shader of shaders) gl.deleteShader(shader);
  }
}

function makeGL(gl, model) {
  const program = makeProgram(gl);
  const names = ['aPosition','aUV','aWeight'];
  const attribs = names.map(name => gl.getAttribLocation(program,name));
  const uni = Object.fromEntries(['uTorso','uHead','uScale','uPhoto'].map(name => [name,gl.getUniformLocation(program,name)]));
  const buffers = [];
  function buffer(target, data) {
    const obj = gl.createBuffer();
    buffers.push(obj);
    gl.bindBuffer(target,obj);
    gl.bufferData(target,data,gl.STATIC_DRAW);
    return obj;
  }
  const parts = model.parts.map(p => ({
    attributes: [p.points,p.uv,p.weights].map(arr => buffer(gl.ARRAY_BUFFER,arr)),
    indices: buffer(gl.ELEMENT_ARRAY_BUFFER,p.indices),
    count: p.indices.length, image: p.image
  }));
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  const textures = model.images.map(img => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    return texture;
  });
  const sizes = [3,2,4];
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0,0,0,0);
  return {
    kind:'webgl', dpr:2,
    draw(w,h,{torso,head}) {
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      const scaleY=Math.min(1,w/(h*model.frameAspect));
      gl.uniform2f(uni.uScale,scaleY*h/w,scaleY);
      gl.uniformMatrix4fv(uni.uTorso,false,torso);
      gl.uniformMatrix4fv(uni.uHead,false,head);
      gl.uniform1i(uni.uPhoto,0);
      gl.activeTexture(gl.TEXTURE0);
      for (const part of parts) {
        for (let i=0;i<attribs.length;i++) {
          gl.bindBuffer(gl.ARRAY_BUFFER,part.attributes[i]);
          gl.enableVertexAttribArray(attribs[i]);
          gl.vertexAttribPointer(attribs[i],sizes[i],gl.FLOAT,false,0,0);
        }
        gl.bindTexture(gl.TEXTURE_2D,textures[part.image]);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,part.indices);
        gl.drawElements(gl.TRIANGLES,part.count,gl.UNSIGNED_SHORT,0);
      }
    },
    destroy() {
      for (const obj of buffers) gl.deleteBuffer(obj);
      for (const texture of textures) gl.deleteTexture(texture);
      gl.deleteProgram(program);
    }
  };
}

const sampleEnds = (n,step) => {
  const result=[];
  for(let i=0;i<n-1;i+=step) result.push(i);
  result.push(n-1);
  return result;
};

// Reduce triangle count only for Canvas2D rasterization. The face keeps the same joint weights.
function canvasPatch(part, image) {
  const [rows,columns] = part.grid;
  const rowNumbers = sampleEnds(rows,5);
  const columnNumbers = sampleEnds(columns,part.image===0 ? 4 : 6);
  const vertices=[];
  for(const row of rowNumbers) for(const column of columnNumbers) {
    const i=row*columns+column;
    vertices.push({
      x:part.points[i*3],y:part.points[i*3+1],z:part.points[i*3+2],weight:part.weights[i*4+1],
      u:part.uv[i*2]*image.width,v:part.uv[i*2+1]*image.height,dx:0,dy:0,dz:0
    });
  }
  const triangles=[];
  function triangle(a,b,c) {
    const du=b.u-a.u,dv=b.v-a.v,eu=c.u-a.u,ev=c.v-a.v;
    const d=du*ev-dv*eu;
    if(Math.abs(d)<.001)return;
    triangles.push({a,b,c,iu:ev/d,iv:-dv/d,ju:-eu/d,jv:du/d,depth:0});
  }
  const n=columnNumbers.length;
  for(let r=0;r<rowNumbers.length-1;r++) for(let col=0;col<n-1;col++) {
    const k=r*n+col;
    triangle(vertices[k],vertices[k+n],vertices[k+1]);
    triangle(vertices[k+1],vertices[k+n],vertices[k+n+1]);
  }
  return {vertices,triangles,image};
}

function drawTriangle(context, triangle, image) {
  const {a,b,c,iu,iv,ju,jv}=triangle;
  const bx=b.dx-a.dx,by=b.dy-a.dy,cx=c.dx-a.dx,cy=c.dy-a.dy;
  // Camera looks towards -Z. Canvas' vertical axis points down.
  if(bx*cy-by*cx>=-.018)return;
  const A=bx*iu+cx*iv, B=by*iu+cy*iv, C=bx*ju+cx*jv, D=by*ju+cy*jv;
  const mx=(a.dx+b.dx+c.dx)/3,my=(a.dy+b.dy+c.dy)/3;
  const inflate=.47;
  const clipPoint = (v,move) => {
    const fx=v.dx-mx,fy=v.dy-my,k=1+inflate/Math.max(1,Math.hypot(fx,fy));
    if(move)context.moveTo(mx+k*fx,my+k*fy);else context.lineTo(mx+k*fx,my+k*fy);
  };
  context.save();
  context.beginPath();
  clipPoint(a,true);clipPoint(b,false);clipPoint(c,false);
  context.closePath();context.clip();
  context.transform(A,B,C,D,a.dx-A*a.u-C*a.v,a.dy-B*a.u-D*a.v);
  // A bounded source rectangle avoids asking a software-only browser to sample the full
  // portrait for each triangle.
  const x0=Math.max(0,Math.floor(Math.min(a.u,b.u,c.u))-3);
  const y0=Math.max(0,Math.floor(Math.min(a.v,b.v,c.v))-3);
  const x1=Math.min(image.width,Math.ceil(Math.max(a.u,b.u,c.u))+3);
  const y1=Math.min(image.height,Math.ceil(Math.max(a.v,b.v,c.v))+3);
  if(x1>x0 && y1>y0)context.drawImage(image,x0,y0,x1-x0,y1-y0,x0,y0,x1-x0,y1-y0);
  context.restore();
}

function makeCanvas(context,model) {
  const patches=model.parts.slice(0,2).map(p=>canvasPatch(p,model.images[p.image]));
  return {
    kind:'canvas', dpr:1.35,
    draw(w,h,{torso,head}) {
      context.clearRect(0,0,w,h);
      const scale=Math.min(h,w/model.frameAspect)*.5;
      for(const part of patches) {
        for(const p of part.vertices) {
          const {x,y,z,weight}=p;
          const f=1-weight;
          const mixed = axis => f*(torso[axis]*x+torso[4+axis]*y+torso[8+axis]*z+torso[12+axis])+
            weight*(head[axis]*x+head[4+axis]*y+head[8+axis]*z+head[12+axis]);
          p.dx=w*.5+scale*mixed(0);p.dy=h*.5-scale*mixed(1);p.dz=mixed(2);
        }
      }
      // Rear silhouette first, then depth-sort the close face/hood transition.
      for(const part of [patches[1],patches[0]]) {
        for(const t of part.triangles)t.depth=t.a.dz+t.b.dz+t.c.dz;
        part.triangles.sort((a,b)=>a.depth-b.depth);
        for(const triangle of part.triangles)drawTriangle(context,triangle,part.image);
      }
    },
    destroy() {}
  };
}

export function mountPortrait(stage) {
  const poster=stage.querySelector('#portrait-poster');
  const abort=new AbortController();
  let visual=null, canvas=null, model=null, frame=0, disposed=false;
  let state={yaw:0,pitch:0,scroll:0};
  let previousDraw=-Infinity;
  stage.dataset.renderer='poster';

  function clearVisual() {
    visual?.destroy();
    visual=null;
    canvas?.remove();canvas=null;
    if(poster)poster.style.visibility='';
    stage.dataset.renderer='poster';
  }
  function draw(now) {
    frame=0;
    if(disposed || !visual)return;
    if(visual.kind==='canvas' && now-previousDraw<32){
      frame=requestAnimationFrame(draw);
      return;
    }
    const ratio=Math.min(window.devicePixelRatio || 1,visual.dpr);
    const w=Math.round(stage.clientWidth*ratio),h=Math.round(stage.clientHeight*ratio);
    if(!w || !h)return;
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
    try {
      visual.draw(w,h,matrices(model,state));
      previousDraw=now;
      canvas.style.visibility='visible';
      if(poster)poster.style.visibility='hidden';
      stage.dataset.renderer=visual.kind;
    } catch {
      if(visual?.kind==='webgl')install(false);
      else clearVisual();
    }
  }
  function schedule() {
    if(!disposed && visual && !frame)frame=requestAnimationFrame(draw);
  }
  function install(preferGL) {
    clearVisual();
    canvas=document.createElement('canvas');
    canvas.setAttribute('aria-hidden','true');
    Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',
      visibility:'hidden',pointerEvents:'none',display:'block'});
    if(preferGL) {
      try {
        const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'});
        if(gl)visual=makeGL(gl,model);
      } catch { visual=null; }
      if(!visual)return install(false);
      canvas.addEventListener('webglcontextlost',event=>{
        event.preventDefault();
        if(!disposed)install(false);
      },{once:true});
    } else {
      const context=canvas.getContext('2d',{alpha:true});
      if(!context){clearVisual();return;}
      visual=makeCanvas(context,model);
    }
    stage.append(canvas);
    previousDraw=-Infinity;
    draw(performance.now());
  }
  const resize=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
  resize?.observe(stage);
  window.addEventListener('resize',schedule);
  const ready=loadPortrait(abort.signal).then(data=>{
    if(disposed)return 'poster';
    model=data;install(true);
    return stage.dataset.renderer;
  }).catch(()=>{if(!disposed)clearVisual();return 'poster';});
  return {
    ready,
    pose(yaw=0,pitch=0,scroll=0) {
      const next={yaw:clamp(yaw,-.25,.25),pitch:clamp(pitch,-.11,.11),scroll:clamp(scroll,0,1)};
      if(next.yaw===state.yaw && next.pitch===state.pitch && next.scroll===state.scroll)return;
      state=next;schedule();
    },
    destroy() {
      disposed=true;abort.abort();cancelAnimationFrame(frame);
      resize?.disconnect();window.removeEventListener('resize',schedule);
      clearVisual();
    }
  };
}
