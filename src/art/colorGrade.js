import * as THREE from 'three';

// #368 An in-game colour grade (look critic: the grade must be fixed in the in-game frame itself, toward ex5). The
// game renders straight to the low-res canvas with no post pass, so the grade rides three's CustomToneMapping hook:
// one function every lit material and the sky run last, on the frame's own pixels. toneMappingExposure carries the
// grade's weight, set each frame from the daylight cycle: 1 = full day grade, 0 = untouched (dusk), -1 = night (-2 deep night), where
// only the darkest pixels are lifted to the bible's #141a40 shadow (the sky keeps its exact hex). Day grade:
//   - greens turn olive and straw (meadow #3a5a20 -> moss #8a8a40, tips toward #c8a868), not saturated lawn green;
//   - shadows take a violet-brown hue at their own value and never sink below the #2a2030 floor (no green-black);
//   - the light end warms a touch toward straw.
const GRADE = /* glsl */ `
vec3 CustomToneMapping( vec3 c ) {
  float w = clamp( toneMappingExposure, -2.0, 1.0 );
  if ( w < 0.0 ) {                                          // night: nothing sinks below the #141a40 shadow floor
    // #426 deep night (w -1 -> -2): the floor itself sinks to the bible's darkest allowed colour, #0c0b1e
    vec3 nightC = mix( vec3( 0.0070, 0.0103, 0.0513 ), vec3( 0.0067, 0.0060, 0.0236 ), clamp( -w - 1.0, 0.0, 1.0 ) );   // #141a40 -> #0c0b1e / 0.55 (linear)
    w = max( w, -1.0 );
    float ln = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    float keep0 = smoothstep( 0.0, 0.00002, ln );           // only true black stays black (additive layers add nothing);
                                                            // #426 the deeper night's darkest lit pixels still get the floor
    return c + nightC * 0.55 * ( 1.0 - smoothstep( 0.0, 0.02, ln ) ) * keep0 * -w;   // a lift, so detail in the dark keeps its steps
  }
  if ( w == 0.0 ) return c;
  vec3 g = c;
  float ex = max( 0.0, g.g - max( g.r, g.b ) );            // how green the pixel is
  g.r += ex * 1.05; g.g -= ex * 0.3; g.b -= ex * 0.05;      // green -> olive / straw
  float l = dot( g, vec3( 0.2126, 0.7152, 0.0722 ) );
  const vec3 floorC = vec3( 0.0232, 0.0144, 0.0296 );       // #2a2030 (linear)
  vec3 vb = floorC / 0.0167 * l;                            // violet-brown at this pixel's value
  float s = 1.0 - smoothstep( 0.004, 0.035, l );
  g = mix( g, vb, s * 0.75 );
  g = mix( g, max( g, floorC ), smoothstep( 0.0, 0.0008, dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );   // (black stays black)
  g *= mix( vec3( 1.0 ), vec3( 1.1, 1.02, 0.8 ), smoothstep( 0.04, 0.3, l ) * ( 1.0 - smoothstep( 0.4, 0.7, l ) ) );   // warm straw light (not the sky)
  g *= mix( 1.0, 1.35, smoothstep( 0.03, 0.08, l ) * ( 1.0 - smoothstep( 0.2, 0.32, l ) ) );   // lift sunlit ground toward #8a8a40
  return mix( c, g, w );
}`;

let installed = false;
/** Turns the grade on for this renderer (patches the shader chunk once). Returns setWeight(w). */
export function installColorGrade(renderer) {
  if (!installed) {
    const k = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
    const src = THREE.ShaderChunk.tonemapping_pars_fragment;
    if (src.includes(k)) THREE.ShaderChunk.tonemapping_pars_fragment = src.replace(k, GRADE);
    else console.warn('colorGrade: three changed its tone mapping chunk; no grade');
    installed = true;
  }
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = 1;
  return (w) => { renderer.toneMappingExposure = Math.min(1, Math.max(-2, w)); };   // #426 -1..-2: deep night
}
