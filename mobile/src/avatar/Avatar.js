import React, { useEffect, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import { GLView } from 'expo-gl';
import { photoKey, readPhoto } from './photo';
import { buildModel } from './model';
import { pickCategory } from './pick';
import { accessorySlot } from '../services/garmentTypes';

const RATIO = 0.63; // width of the view divided by its height
const FLAT = ['bag', 'scarf', 'other']; // accessories that show their photo

const vertex = `
attribute vec3 pos,normal,color,uv;
attribute float fabric;
uniform float angle,aspect,zoom,centerY;
varying vec3 n,c,t;
varying float weave;
void main(){
 float a=cos(angle), b=sin(angle);
 mat3 rot=mat3(a,0.,-b,0.,1.,0.,b,0.,a);
 vec3 p=rot*vec3(pos.x,pos.y-centerY,pos.z);
 gl_Position=vec4(p.x*aspect,(p.y-.085*p.z),-p.z,94./zoom);
 n=rot*normal; c=color; t=uv; weave=fabric;
}`;
const fragment = `
precision highp float;
varying vec3 n,c,t;
varying float weave;
uniform sampler2D photo;
uniform float textured;
const vec3 ground=vec3(.945,.941,.945);
void main(){
 if(weave<-.5){
   float fade=1.-smoothstep(.05,1.,t.x);
   gl_FragColor=vec4(mix(ground,c,fade*fade*.36),1.);
   return;
 }
 vec3 N=normalize(n);
 float key=max(0.,dot(N,normalize(vec3(-.5,.62,.8))));
 float fill=max(0.,dot(N,normalize(vec3(.75,.1,.5))));
 float sky=.5+.5*N.y;
 float rim=pow(1.-clamp(abs(N.z),0.,1.),3.);
 vec3 pigment=c;
 float photoMix=0.;
 if(textured>.5){
   vec4 tex=texture2D(photo,t.xy);
   photoMix=smoothstep(.25,.86,tex.a);
   pigment=mix(pigment,tex.rgb,photoMix);
   // Lift the knit or weave of the photo slightly, so it reads as relief.
   vec2 px=vec2(.0016,.0016);
   float relief=dot(tex.rgb-texture2D(photo,t.xy+px).rgb,vec3(.299,.587,.114));
   pigment*=1.+clamp(relief,-.14,.14)*.7*photoMix;
 }
 // Photos already contain their own light, so shade them less than plain surfaces.
 float shape=mix(.50+.44*key+.12*fill+.13*sky,.62+.33*key+.09*fill+.11*sky,photoMix);
 vec3 shade=pigment*shape;
 float plain=step(weave,.001);
 shade+=plain*pigment*vec3(.10,.03,.01)*(1.-key)*.6;
 shade+=vec3(.05,.045,.06)*rim;
 shade+=.07*plain*pow(max(0.,dot(N,normalize(vec3(-.3,.45,.9)))),24.);
 gl_FragColor=vec4(shade,1.);
}`;

function renderer(gl) {
  const program = gl.createProgram();
  function attach(type, src) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, vertex);
  attach(gl.FRAGMENT_SHADER, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniform = (name) => gl.getUniformLocation(program, name);
  const angle = uniform('angle'),
    centerY = uniform('centerY'),
    zoom = uniform('zoom'),
    tex = uniform('textured');
  const attributes = ['pos', 'uv', 'normal', 'color', 'fabric'].map((name) =>
    gl.getAttribLocation(program, name),
  );
  const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
  gl.viewport(0, 0, w, h);
  gl.uniform1f(uniform('aspect'), h / w);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(241 / 255, 240 / 255, 241 / 255, 1);
  const plain = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, plain);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([255, 255, 255, 255]),
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  let live = true,
    parts = [],
    rotation = -0.21;
  function draw(a = rotation) {
    if (!live) return;
    rotation = a;
    gl.uniform1f(angle, a);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const part of parts) {
      gl.bindTexture(gl.TEXTURE_2D, part.texture || plain);
      gl.uniform1f(tex, part.texture ? 1 : 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, part.buffer);
      attributes.forEach((id, i) => {
        gl.enableVertexAttribArray(id);
        gl.vertexAttribPointer(id, i === 4 ? 1 : 3, gl.FLOAT, false, 52, i * 12);
      });
      gl.drawArrays(gl.TRIANGLES, 0, part.count);
    }
    gl.endFrameEXP();
  }
  // Textures stay on the GPU while a garment is worn, so swapping stays quick.
  const textures = new Map();
  function textureFor(uri) {
    if (textures.has(uri)) return textures.get(uri);
    let texture = null;
    try {
      texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, { localUri: uri });
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } catch (error) {
      console.warn('Kumaş dokusu yüklenemedi', error.message);
      if (texture) gl.deleteTexture(texture);
      texture = null;
    }
    textures.set(uri, texture);
    return texture;
  }
  function clear() {
    for (const p of parts) gl.deleteBuffer(p.buffer);
    parts = [];
  }
  function update(model) {
    if (!live) return;
    clear();
    gl.uniform1f(centerY, 89);
    gl.uniform1f(zoom, model.scale);
    const used = new Set();
    for (const { uri, vertices } of model.groups) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      used.add(uri);
      parts.push({ buffer, count: vertices.length / 13, texture: uri ? textureFor(uri) : null });
    }
    for (const [uri, texture] of textures)
      if (!used.has(uri)) {
        if (texture) gl.deleteTexture(texture);
        textures.delete(uri);
      }
    draw();
  }
  return {
    draw,
    update,
    dispose() {
      live = false;
      clear();
      for (const texture of textures.values()) if (texture) gl.deleteTexture(texture);
      textures.clear();
      gl.deleteTexture(plain);
      gl.deleteProgram(program);
    },
  };
}

export default function Avatar({ profile, items, onPick }) {
  const engine = useRef(null),
    yaw = useRef(-0.21),
    initial = useRef(0),
    touch = useRef(null),
    size = useRef(null),
    model = useRef(null),
    drawn = useRef(false);
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false);

  useEffect(() => () => engine.current?.dispose(), []);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const draw = (rows) => {
      model.current = buildModel(profile, rows);
      engine.current?.update(model.current);
    };
    // Show the body straight away. The photos follow as soon as they are read.
    if (!drawn.current) draw(items);
    drawn.current = true;
    const load = async (item) => {
      if (item.category === 'accessory' && !FLAT.includes(accessorySlot(item))) return item;
      const options = {
        legs: item.category === 'bottom',
        lean: item.category === 'top' || item.category === 'outerwear',
      };
      for (const key of new Set([photoKey(item), item.thumb_url].filter(Boolean)))
        try {
          const { uri, cut } = await readPhoto(key, options);
          return { ...item, texture: uri, cut };
        } catch (error) {
          console.warn('Kıyafet fotoğrafı okunamadı', error.message);
        }
      return item;
    };
    Promise.all(items.map(load)).then((rows) => {
      if (active) draw(rows);
    });
    return () => {
      active = false;
    };
  }, [ready, profile, items]);

  // A short touch that stays in place selects what is under the finger. Anything else turns.
  const release = (e) => {
    const start = touch.current;
    touch.current = null;
    if (!onPick || !start || start.moved || Date.now() - start.time > 500) return;
    if (!size.current || !model.current) return;
    const { width, height } = size.current,
      view = height * RATIO;
    const x = ((e.nativeEvent.locationX - (width - view) / 2) / view) * 2 - 1,
      y = 1 - (e.nativeEvent.locationY / height) * 2;
    const category = pickCategory(model.current, { x, y, angle: yaw.current, aspect: 1 / RATIO });
    if (category) onPick(category);
  };
  return (
    <View
      style={{ flex: 1, alignItems: 'center' }}
      accessible
      accessibilityLabel="3D avatar. Döndürmek için yana sürükle, değiştirmek istediğin parçaya dokun"
      onLayout={(e) => {
        size.current = e.nativeEvent.layout;
      }}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(e) => {
        const { pageX, pageY } = e.nativeEvent;
        initial.current = pageX;
        touch.current = { x: pageX, y: pageY, time: Date.now(), moved: false };
      }}
      onResponderMove={(e) => {
        const x = e.nativeEvent.pageX;
        const start = touch.current;
        if (start && !start.moved) {
          // Fingers tremble. Do not turn until it is clearly a drag.
          if (Math.hypot(x - start.x, e.nativeEvent.pageY - start.y) < 7) return;
          start.moved = true;
          initial.current = x;
        }
        yaw.current += (x - initial.current) * 0.018;
        initial.current = x;
        engine.current?.draw(yaw.current);
      }}
      onResponderRelease={release}
      onResponderTerminate={() => {
        touch.current = null;
      }}
    >
      <GLView
        style={{ height: '100%', aspectRatio: RATIO }}
        pointerEvents="none"
        onContextCreate={(gl) => {
          try {
            engine.current = renderer(gl);
            setReady(true);
          } catch (e) {
            console.warn(e.message);
            setFailed(true);
          }
        }}
      />
      {failed && <Text>3D önizleme açılamadı.</Text>}
    </View>
  );
}
