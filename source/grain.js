// GLSL ES 3.00 snippet for an opaque Three.js MeshStandardMaterial.
export const grain = `
highp float odHash(highp vec2 odCell) {
  highp vec3 odValue = fract(odCell.xyx * vec3(0.1031, 0.1030, 0.0973));
  odValue += dot(odValue, odValue.yzx + 33.33);
  return fract((odValue.x + odValue.y) * odValue.z);
}

highp float odNoise(highp vec2 odUV, highp vec2 odWidth) {
  // Fade to the mean as a pixel approaches the size of a lattice cell.
  highp float odFade = 1.0 - smoothstep(0.35, 0.85, max(odWidth.x, odWidth.y));
  if (odFade <= 0.0) return 0.0;

  highp vec2 odCell = floor(odUV);
  highp vec2 odBlend = fract(odUV);
  odBlend *= odBlend * (3.0 - 2.0 * odBlend);
  highp float odLower = mix(odHash(odCell), odHash(odCell + vec2(1.0, 0.0)), odBlend.x);
  highp float odUpper = mix(odHash(odCell + vec2(0.0, 1.0)), odHash(odCell + 1.0), odBlend.x);
  return (mix(odLower, odUpper, odBlend.y) - 0.5) * odFade;
}

vec3 paintedSurface(highp vec3 p, vec3 n, vec3 color, float wetness) {
  // Evaluate derivatives before branching on position or normal.
  highp vec3 odDx = dFdx(p);
  highp vec3 odDy = dFdy(p);
  highp vec3 odWidth = abs(odDx) + abs(odDy);
  float odWet = clamp(wetness, 0.0, 1.0);

  if (p.z < 0.06) {
    float odWear = odNoise(p.xy * 3.5, odWidth.xy * 3.5);
    float odChips = odNoise(p.xy * 76.0, odWidth.xy * 76.0);
    float odGrit = odNoise(p.xy * 235.0, odWidth.xy * 235.0);
    vec3 odAsphalt = mix(color, vec3(0.052, 0.049, 0.046), 0.56);
    float odVariation = 0.31 * odWear + 0.39 * odChips + 0.15 * odGrit;
    return odAsphalt * (1.0 + odVariation) * mix(1.0, 0.69, odWet);
  }

  if (p.z <= 0.14) {
    float odMottle = odNoise(p.xy * 6.0, odWidth.xy * 6.0);
    float odPores = odNoise(p.xy * 165.0, odWidth.xy * 165.0);
    vec3 odConcrete = mix(color, vec3(0.57, 0.55, 0.51), 0.46);
    return odConcrete * (1.0 + 0.12 * odMottle + 0.15 * odPores)
                     * mix(1.0, 0.84, odWet);
  }

  if (p.y > 3.3 && abs(n.z) < 0.25) {
    // Choose the horizontal world axis that best spans the wall face.
    bool odUseX = abs(n.y) >= abs(n.x);
    highp vec2 odWall = vec2(odUseX ? p.x : p.y, p.z);
    highp vec2 odWallWidth = vec2(odUseX ? odWidth.x : odWidth.y, odWidth.z);
    highp vec2 odStreakScale = vec2(3.0, 55.0);
    highp vec2 odFiberScale = vec2(14.0, 220.0);
    float odStreaks = odNoise(odWall * odStreakScale, odWallWidth * odStreakScale);
    float odFibers = odNoise(odWall * odFiberScale, odWallWidth * odFiberScale);
    return color * (1.0 + 0.105 * odStreaks + 0.045 * odFibers);
  }

  return color;
}
`;

// Program variants share a time-varying wetness uniform but have different world scales.
export function finishSurface(mesh,kind){
  const wetness={value:0},m=mesh.material=mesh.material.clone();
  m.customProgramCacheKey=()=>'od-grain-3-'+kind;
  m.onBeforeCompile=s=>{
    s.uniforms.odRain=wetness;
    s.vertexShader='varying vec3 odP;varying vec3 odN;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n odP=(modelMatrix*vec4(transformed,1.)).xyz;odN=mat3(modelMatrix)*normal;');
    const declarations='varying vec3 odP; varying vec3 odN; uniform float odRain;\n';
    let detail;
    if(kind==='porch')detail=[
      'vec3 oc=diffuseColor.rgb;',
      'vec3 paint=paintedSurface(odP,odN,oc,odRain);',
      'float keepInk=step(.78,oc.r)+step(.35,abs(oc.r-oc.b));',
      'diffuseColor.rgb=mix(paint,oc,clamp(keepInk,0.,1.));',
      'if(odP.y>3.3 && odP.z>.3){',
      ' float sill=fract((odP.z-.312)/.136);',
      ' float contact=smoothstep(.01,.21,sill);',
      ' diffuseColor.rgb*=.89+.11*contact;',
      ' if(oc.b>oc.r*1.34 && oc.g>.1){',
      '  float sky=.5+.5*sin(odP.z*7.+odP.x*4.);',
      '  diffuseColor.rgb+=vec3(.036,.058,.09)*sky;',
      ' }',
      '}',
      'if(odP.z>.14)diffuseColor.rgb*=.77+.23*smoothstep(.11,.63,odP.z);'
    ].join('\n');
    if(kind==='building')detail=[
      'vec3 op=odP;vec3 nn=normalize(odN);vec3 oc=diffuseColor.rgb;',
      'vec2 face=vec2(op.x*nn.y-op.y*nn.x,op.z);',
      'vec2 roof=vec2(face.x,op.z*1.8);',
      'vec2 footprint=fwidth(face);',
      'float odPatch=odNoise(face*.64,footprint*.64);',
      'float broad=odNoise(odP.xy*1.4,fwidth(odP.xy)*1.4);',
      'float course=1.-smoothstep(.025,.11,abs(fract(op.z*5.75)-.07));',
      'float closeUp=1.-smoothstep(.043,.21,footprint.y);',
      'if(abs(nn.z)<.3){',
      ' if(oc.b>oc.r*1.4&&oc.g<.17){',
      '   oc=mix(oc,vec3(.22,.36,.4),.22+.15*sin(face.y*2.9)+odPatch*.18);',
      ' }else oc*=1.+odPatch*.095-course*.26*closeUp;',
      ' oc*=.70+.30*smoothstep(0.,1.23,op.z);',
      '}else if(abs(nn.z)<.995 && op.z>1.8){',
      ' vec2 tile=roof*vec2(2.6,3.35);tile.x+=mod(floor(tile.y),2.)*.5;',
      ' float ridge=smoothstep(.005,.15,fract(tile.y))*smoothstep(.006,.11,fract(tile.x));',
      ' oc*=.95+broad*.21+(.87*ridge-.74+(odHash(floor(tile))-.5)*.37)*closeUp*.48;',
      '}',
      'diffuseColor.rgb=oc;'
    ].join('\n');
    if(kind==='street')detail=[
      'vec3 oc=diffuseColor.rgb; vec2 w=fwidth(odP.xy);',
      'float cloud=odNoise(odP.xy*.56,w*.56);float sand=odNoise(odP.xy*7.6,w*7.6);',
      'if(odP.z<.38){',
      ' if(oc.g>oc.b*1.5 && oc.r<oc.g*1.16 && odP.z<.07){',
      '   oc=mix(vec3(.124,.256,.124),vec3(.48,.553,.26),clamp(.48+cloud*.69+sand*.53,0.,1.));',
      '   float blade=odNoise(odP.xy*vec2(72.,28.),w*vec2(72.,28.));',
      '   float turf=odNoise(odP.xy*26.,w*26.);',
      '   oc*=.95+.30*turf+.30*blade;',
      ' }else if(abs(oc.r-oc.b)<.04 && oc.g>.16 && oc.g<.38){',
      '   oc*=.68+cloud*.29+sand*.34-.16*odRain;',
      ' }else oc*=.95+cloud*.105+sand*.18;',
      '}else if(oc.g>oc.b*1.6 && oc.g>oc.r*.91){oc*=.94+.4*cloud+.32*sand;}',
      'diffuseColor.rgb=oc;'
    ].join('\n');
    s.fragmentShader=declarations+grain+s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n'+detail);
  };
  return wetness;
}
