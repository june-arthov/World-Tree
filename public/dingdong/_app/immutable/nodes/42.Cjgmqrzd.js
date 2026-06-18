const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["../chunks/Bi-NQrsx.js","../chunks/CZiL825w.js"])))=>i.map(i=>d[i]);
import{B as e,Bt as t,Ct as n,D as r,E as i,Et as a,F as o,I as s,J as c,Kt as l,L as u,N as d,V as f,Zt as p,_ as m,a as h,ft as g,g as _,gt as v,ht as y,mt as b,tt as ee,ut as te,xt as x,zt as ne}from"../chunks/CZiL825w.js";import"../chunks/DG70CSCZ.js";import{t as re}from"../chunks/kNaey6uv.js";import"../chunks/xihTtKlq.js";import{n as ie}from"../chunks/C0z9f89f.js";import{a as S,i as ae,o as C,r as w}from"../chunks/B0ItNFqt.js";import{Bi as T,Cs as E,G as oe,Ht as D,K as se,Mn as O,Qr as k,To as A,Ts as j,V as M,Xa as ce,Xr as N,Yr as P,Zr as le,_r as ue,at as F,hn as I,i as L,ii as de,ki as fe,ms as pe,n as R,qr as z,r as me,vn as he,ws as B}from"../chunks/ESHgxQmW.js";import{t as ge}from"../chunks/BJkRRVwY.js";import{a as _e,c as ve,i as ye,n as be,o as xe,r as Se,s as Ce,t as we}from"../chunks/Ok4sdi1O.js";import{t as Te}from"../chunks/BniMGBOe.js";import{t as Ee}from"../chunks/CTymHMc5.js";var De=p({prerender:()=>!1,ssr:()=>!1}),V=e=>({subscribe:e.subscribe,get current(){return e.current}}),H=0,Oe=C(!1),U=C(!1),ke=C(void 0),Ae=C(0),je=C(0),Me=C([]),Ne=C(0),{onStart:Pe,onLoad:Fe,onError:Ie}=D;D.onStart=(e,t,n)=>{Pe?.(e,t,n),U.set(!0),ke.set(e),Ae.set(t),je.set(n);let r=(t-H)/(n-H);Ne.set(r),r===1&&Oe.set(!0)},D.onLoad=()=>{Fe?.(),U.set(!1)},D.onError=e=>{Ie?.(e),Me.update(t=>[...t,e])},D.onProgress=(e,t,n)=>{t===n&&(H=n),U.set(!0),ke.set(e),Ae.set(t),je.set(n);let r=(t-H)/(n-H)||1;Ne.set(r),r===1&&Oe.set(!0)},V(U),V(ke),V(Ae),V(je),V(Me),V(Ne),V(Oe),new B,new B,new B,new A,new z,new ce,new B,u(`<!> <!>`,1),new B,new z,new B,new B,new fe,u(`<!> <!> <!>`,1),u(`<!> <!>`,1),Object.freeze({NONE:0,ROTATE:1,TRUCK:2,SCREEN_PAN:4,OFFSET:8,DOLLY:16,ZOOM:32,TOUCH_ROTATE:64,TOUCH_TRUCK:128,TOUCH_SCREEN_PAN:256,TOUCH_OFFSET:512,TOUCH_DOLLY:1024,TOUCH_ZOOM:2048,TOUCH_DOLLY_TRUCK:4096,TOUCH_DOLLY_SCREEN_PAN:8192,TOUCH_DOLLY_OFFSET:16384,TOUCH_DOLLY_ROTATE:32768,TOUCH_ZOOM_TRUCK:65536,TOUCH_ZOOM_OFFSET:131072,TOUCH_ZOOM_SCREEN_PAN:262144,TOUCH_ZOOM_ROTATE:524288}),Math.PI*2,Math.PI/2,Math.PI/180,/Mac/.test(globalThis?.navigator?.platform),u(`<!> <!> <!>`,1),new B,new B,new B,new E;var W=e=>Math.abs(e)<1e-10?0:e,Le=(e,t,n=``)=>{let r=e.elements;return`${n}matrix3d(${W(t[0]*r[0])},${W(t[1]*r[1])},${W(t[2]*r[2])},${W(t[3]*r[3])},${W(t[4]*r[4])},${W(t[5]*r[5])},${W(t[6]*r[6])},${W(t[7]*r[7])},${W(t[8]*r[8])},${W(t[9]*r[9])},${W(t[10]*r[10])},${W(t[11]*r[11])},${W(t[12]*r[12])},${W(t[13]*r[13])},${W(t[14]*r[14])},${W(t[15]*r[15])})`};(e=>t=>Le(t,e))([1,-1,1,1,1,-1,1,1,1,-1,1,1,1,-1,1,1]),(e=>(t,n)=>Le(t,e(n),`translate(-50%,-50%)`))(e=>[1/e,1/e,1/e,1,-1/e,-1/e,-1/e,-1,1/e,1/e,1/e,1,1,1,1,1]),u(`<!> <!>`,1),u(`<div><div><div><!></div></div></div>`),u(`<div><!></div>`),2*Math.PI,[`Right`,`Top`,`Front`,`Left`,`Bottom`,`Back`].map(e=>e.toLocaleLowerCase());function Re(e,...t){if(e instanceof HTMLElement||typeof e!=`object`||!e)return e;for(let n of t)for(let t in n)t!==`container`&&t in n&&(e[t]===void 0?e[t]=n[t]:typeof n[t]==`object`&&!Array.isArray(n[t])&&(e[t]=Re(e[t]||{},n[t])));return e}new M,new B,L.line={worldUnits:{value:1},linewidth:{value:1},resolution:{value:new E(1,1)},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}},me.line={uniforms:pe.merge([L.common,L.fog,L.line]),vertexShader:`
		#include <common>
		#include <color_pars_vertex>
		#include <fog_pars_vertex>
		#include <logdepthbuf_pars_vertex>
		#include <clipping_planes_pars_vertex>

		uniform float linewidth;
		uniform vec2 resolution;

		attribute vec3 instanceStart;
		attribute vec3 instanceEnd;

		attribute vec3 instanceColorStart;
		attribute vec3 instanceColorEnd;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#ifdef USE_DASH

			uniform float dashScale;
			attribute float instanceDistanceStart;
			attribute float instanceDistanceEnd;
			varying float vLineDistance;

		#endif

		void trimSegment( const in vec4 start, inout vec4 end ) {

			// trim end segment so it terminates between the camera plane and the near plane

			// conservative estimate of the near plane
			float a = projectionMatrix[ 2 ][ 2 ]; // 3nd entry in 3th column
			float b = projectionMatrix[ 3 ][ 2 ]; // 3nd entry in 4th column
			float nearEstimate = - 0.5 * b / a;

			float alpha = ( nearEstimate - start.z ) / ( end.z - start.z );

			end.xyz = mix( start.xyz, end.xyz, alpha );

		}

		void main() {

			#ifdef USE_COLOR

				vColor.xyz = ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd;

			#endif

			#ifdef USE_DASH

				vLineDistance = ( position.y < 0.5 ) ? dashScale * instanceDistanceStart : dashScale * instanceDistanceEnd;
				vUv = uv;

			#endif

			float aspect = resolution.x / resolution.y;

			// camera space
			vec4 start = modelViewMatrix * vec4( instanceStart, 1.0 );
			vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );

			#ifdef WORLD_UNITS

				worldStart = start.xyz;
				worldEnd = end.xyz;

			#else

				vUv = uv;

			#endif

			// special case for perspective projection, and segments that terminate either in, or behind, the camera plane
			// clearly the gpu firmware has a way of addressing this issue when projecting into ndc space
			// but we need to perform ndc-space calculations in the shader, so we must address this issue directly
			// perhaps there is a more elegant solution -- WestLangley

			bool perspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 ); // 4th entry in the 3rd column

			if ( perspective ) {

				if ( start.z < 0.0 && end.z >= 0.0 ) {

					trimSegment( start, end );

				} else if ( end.z < 0.0 && start.z >= 0.0 ) {

					trimSegment( end, start );

				}

			}

			// clip space
			vec4 clipStart = projectionMatrix * start;
			vec4 clipEnd = projectionMatrix * end;

			// ndc space
			vec3 ndcStart = clipStart.xyz / clipStart.w;
			vec3 ndcEnd = clipEnd.xyz / clipEnd.w;

			// direction
			vec2 dir = ndcEnd.xy - ndcStart.xy;

			// account for clip-space aspect ratio
			dir.x *= aspect;
			dir = normalize( dir );

			#ifdef WORLD_UNITS

				vec3 worldDir = normalize( end.xyz - start.xyz );
				vec3 tmpFwd = normalize( mix( start.xyz, end.xyz, 0.5 ) );
				vec3 worldUp = normalize( cross( worldDir, tmpFwd ) );
				vec3 worldFwd = cross( worldDir, worldUp );
				worldPos = position.y < 0.5 ? start: end;

				// height offset
				float hw = linewidth * 0.5;
				worldPos.xyz += position.x < 0.0 ? hw * worldUp : - hw * worldUp;

				// don't extend the line if we're rendering dashes because we
				// won't be rendering the endcaps
				#ifndef USE_DASH

					// cap extension
					worldPos.xyz += position.y < 0.5 ? - hw * worldDir : hw * worldDir;

					// add width to the box
					worldPos.xyz += worldFwd * hw;

					// endcaps
					if ( position.y > 1.0 || position.y < 0.0 ) {

						worldPos.xyz -= worldFwd * 2.0 * hw;

					}

				#endif

				// project the worldpos
				vec4 clip = projectionMatrix * worldPos;

				// shift the depth of the projected points so the line
				// segments overlap neatly
				vec3 clipPose = ( position.y < 0.5 ) ? ndcStart : ndcEnd;
				clip.z = clipPose.z * clip.w;

			#else

				vec2 offset = vec2( dir.y, - dir.x );
				// undo aspect ratio adjustment
				dir.x /= aspect;
				offset.x /= aspect;

				// sign flip
				if ( position.x < 0.0 ) offset *= - 1.0;

				// endcaps
				if ( position.y < 0.0 ) {

					offset += - dir;

				} else if ( position.y > 1.0 ) {

					offset += dir;

				}

				// adjust for linewidth
				offset *= linewidth;

				// adjust for clip-space to screen-space conversion // maybe resolution should be based on viewport ...
				offset /= resolution.y;

				// select end
				vec4 clip = ( position.y < 0.5 ) ? clipStart : clipEnd;

				// back to clip space
				offset *= clip.w;

				clip.xy += offset;

			#endif

			gl_Position = clip;

			vec4 mvPosition = ( position.y < 0.5 ) ? start : end; // this is an approximation

			#include <logdepthbuf_vertex>
			#include <clipping_planes_vertex>
			#include <fog_vertex>

		}
		`,fragmentShader:`
		uniform vec3 diffuse;
		uniform float opacity;
		uniform float linewidth;

		#ifdef USE_DASH

			uniform float dashOffset;
			uniform float dashSize;
			uniform float gapSize;

		#endif

		varying float vLineDistance;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#include <common>
		#include <color_pars_fragment>
		#include <fog_pars_fragment>
		#include <logdepthbuf_pars_fragment>
		#include <clipping_planes_pars_fragment>

		vec2 closestLineToLine(vec3 p1, vec3 p2, vec3 p3, vec3 p4) {

			float mua;
			float mub;

			vec3 p13 = p1 - p3;
			vec3 p43 = p4 - p3;

			vec3 p21 = p2 - p1;

			float d1343 = dot( p13, p43 );
			float d4321 = dot( p43, p21 );
			float d1321 = dot( p13, p21 );
			float d4343 = dot( p43, p43 );
			float d2121 = dot( p21, p21 );

			float denom = d2121 * d4343 - d4321 * d4321;

			float numer = d1343 * d4321 - d1321 * d4343;

			mua = numer / denom;
			mua = clamp( mua, 0.0, 1.0 );
			mub = ( d1343 + d4321 * ( mua ) ) / d4343;
			mub = clamp( mub, 0.0, 1.0 );

			return vec2( mua, mub );

		}

		void main() {

			#include <clipping_planes_fragment>

			#ifdef USE_DASH

				if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard; // discard endcaps

				if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard; // todo - FIX

			#endif

			float alpha = opacity;

			#ifdef WORLD_UNITS

				// Find the closest points on the view ray and the line segment
				vec3 rayEnd = normalize( worldPos.xyz ) * 1e5;
				vec3 lineDir = worldEnd - worldStart;
				vec2 params = closestLineToLine( worldStart, worldEnd, vec3( 0.0, 0.0, 0.0 ), rayEnd );

				vec3 p1 = worldStart + lineDir * params.x;
				vec3 p2 = rayEnd * params.y;
				vec3 delta = p1 - p2;
				float len = length( delta );
				float norm = len / linewidth;

				#ifndef USE_DASH

					#ifdef USE_ALPHA_TO_COVERAGE

						float dnorm = fwidth( norm );
						alpha = 1.0 - smoothstep( 0.5 - dnorm, 0.5 + dnorm, norm );

					#else

						if ( norm > 0.5 ) {

							discard;

						}

					#endif

				#endif

			#else

				#ifdef USE_ALPHA_TO_COVERAGE

					// artifacts appear on some hardware if a derivative is taken within a conditional
					float a = vUv.x;
					float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
					float len2 = a * a + b * b;
					float dlen = fwidth( len2 );

					if ( abs( vUv.y ) > 1.0 ) {

						alpha = 1.0 - smoothstep( 1.0 - dlen, 1.0 + dlen, len2 );

					}

				#else

					if ( abs( vUv.y ) > 1.0 ) {

						float a = vUv.x;
						float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
						float len2 = a * a + b * b;

						if ( len2 > 1.0 ) discard;

					}

				#endif

			#endif

			vec4 diffuseColor = vec4( diffuse, alpha );

			#include <logdepthbuf_fragment>
			#include <color_fragment>

			gl_FragColor = vec4( diffuseColor.rgb, alpha );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>
			#include <fog_fragment>
			#include <premultiplied_alpha_fragment>

		}
		`},new j,new B,new B,new j,new j,new j,new B,new z,new ue,new B,new M,new A,new j,u(`<!> <!> <!>`,1),u(`<!> <!>`,1),u(`<!> <!>`,1),u(`<!> <!>`,1),u(`<!> <!> <!>`,1),new z,new z,new P,R.shadowmap_pars_fragment.includes(`unpackRGBAToDepth`),u(`<!> <!> <!>`,1),`${R.logdepthbuf_pars_vertex}${R.fog_pars_vertex}${R.logdepthbuf_vertex}${R.fog_vertex}`,u(`<!> <!>`,1),`${R.tonemapping_fragment}${R.colorspace_fragment}`,u(`<!> <!>`,1),u(`<!> <!>`,1),`${R.tonemapping_fragment}${R.colorspace_fragment}`,u(`<!> <!> <!>`,1),u(`<!> <!>`,1),`${R.tonemapping_fragment}${R.colorspace_fragment}`,u(`<!> <!>`,1),new M,u(`<!> <!>`,1),typeof window<`u`&&document.createElement(`div`),u(`<!> <!>`,1),new S;var ze=/\bvoid\s+main\s*\(\s*\)\s*{/g;function Be(e){let t=/^[ \t]*#include +<([\w\d./]+)>/gm;function n(e,t){let n=R[t];return n?Be(n):e}return e.replace(t,n)}var G=[];for(let e=0;e<256;e++)G[e]=(e<16?`0`:``)+e.toString(16);function Ve(){let e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,n=Math.random()*4294967295|0,r=Math.random()*4294967295|0;return(G[e&255]+G[e>>8&255]+G[e>>16&255]+G[e>>24&255]+`-`+G[t&255]+G[t>>8&255]+`-`+G[t>>16&15|64]+G[t>>24&255]+`-`+G[n&63|128]+G[n>>8&255]+`-`+G[n>>16&255]+G[n>>24&255]+G[r&255]+G[r>>8&255]+G[r>>16&255]+G[r>>24&255]).toUpperCase()}var K=Object.assign||function(){let e=arguments[0];for(let t=1,n=arguments.length;t<n;t++){let n=arguments[t];if(n)for(let t in n)Object.prototype.hasOwnProperty.call(n,t)&&(e[t]=n[t])}return e},He=Date.now(),Ue=new WeakMap,We=new Map,Ge=1e10;function Ke(e,t){let n=Qe(t),r=Ue.get(e);if(r||Ue.set(e,r=Object.create(null)),r[n])return new r[n];let i=`_onBeforeCompile${n}`,a=function(r,a){e.onBeforeCompile.call(this,r,a);let o=this.customProgramCacheKey()+`|`+r.vertexShader+`|`+r.fragmentShader,s=We[o];s||=We[o]=qe(this,r,t,n),r.vertexShader=s.vertexShader,r.fragmentShader=s.fragmentShader,K(r.uniforms,this.uniforms),t.timeUniform&&(r.uniforms[t.timeUniform]={get value(){return Date.now()-He}}),this[i]&&this[i](r)},o=function(){return s(t.chained?e:e.clone())},s=function(r){let i=Object.create(r,c);return Object.defineProperty(i,"baseMaterial",{value:e}),Object.defineProperty(i,"id",{value:Ge++}),i.uuid=Ve(),i.uniforms=K({},r.uniforms,t.uniforms),i.defines=K({},r.defines,t.defines),i.defines[`TROIKA_DERIVED_MATERIAL_${n}`]=``,i.extensions=K({},r.extensions,t.extensions),i._listeners=void 0,i},c={constructor:{value:o},isDerivedMaterial:{value:!0},type:{get:()=>e.type,set:t=>{e.type=t}},isDerivedFrom:{writable:!0,configurable:!0,value:function(e){let t=this.baseMaterial;return e===t||t.isDerivedMaterial&&t.isDerivedFrom(e)||!1}},customProgramCacheKey:{writable:!0,configurable:!0,value:function(){return e.customProgramCacheKey()+`|`+n}},onBeforeCompile:{get(){return a},set(e){this[i]=e}},copy:{writable:!0,configurable:!0,value:function(t){return e.copy.call(this,t),!e.isShaderMaterial&&!e.isDerivedMaterial&&(K(this.extensions,t.extensions),K(this.defines,t.defines),K(this.uniforms,pe.clone(t.uniforms))),this}},clone:{writable:!0,configurable:!0,value:function(){return s(new e.constructor).copy(this)}},getDepthMaterial:{writable:!0,configurable:!0,value:function(){let n=this._depthMaterial;return n||(n=this._depthMaterial=Ke(e.isDerivedMaterial?e.getDepthMaterial():new le({depthPacking:3201}),t),n.defines.IS_DEPTH_MATERIAL=``,n.uniforms=this.uniforms),n}},getDistanceMaterial:{writable:!0,configurable:!0,value:function(){let n=this._distanceMaterial;return n||(n=this._distanceMaterial=Ke(e.isDerivedMaterial?e.getDistanceMaterial():new k,t),n.defines.IS_DISTANCE_MATERIAL=``,n.uniforms=this.uniforms),n}},dispose:{writable:!0,configurable:!0,value(){let{_depthMaterial:t,_distanceMaterial:n}=this;t&&t.dispose(),n&&n.dispose(),e.dispose.call(this)}}};return r[n]=o,new o}function qe(e,{vertexShader:t,fragmentShader:n},r,i){let{vertexDefs:a,vertexMainIntro:o,vertexMainOutro:s,vertexTransform:c,fragmentDefs:l,fragmentMainIntro:u,fragmentMainOutro:d,fragmentColorTransform:f,customRewriter:p,timeUniform:m}=r;if(a||=``,o||=``,s||=``,l||=``,u||=``,d||=``,(c||p)&&(t=Be(t)),(f||p)&&(n=n.replace(/^[ \t]*#include <((?:tonemapping|encodings|colorspace|fog|premultiplied_alpha|dithering)_fragment)>/gm,`
//!BEGIN_POST_CHUNK $1
$&
//!END_POST_CHUNK
`),n=Be(n)),p){let e=p({vertexShader:t,fragmentShader:n});t=e.vertexShader,n=e.fragmentShader}if(f){let e=[];n=n.replace(/^\/\/!BEGIN_POST_CHUNK[^]+?^\/\/!END_POST_CHUNK/gm,t=>(e.push(t),``)),d=`${f}
${e.join(`
`)}
${d}`}if(m){let e=`
uniform float ${m};
`;a=e+a,l=e+l}return c&&(t=`vec3 troika_position_${i};
vec3 troika_normal_${i};
vec2 troika_uv_${i};
${t}
`,a=`${a}
void troikaVertexTransform${i}(inout vec3 position, inout vec3 normal, inout vec2 uv) {
  ${c}
}
`,o=`
troika_position_${i} = vec3(position);
troika_normal_${i} = vec3(normal);
troika_uv_${i} = vec2(uv);
troikaVertexTransform${i}(troika_position_${i}, troika_normal_${i}, troika_uv_${i});
${o}
`,t=t.replace(/\b(position|normal|uv)\b/g,(e,t,n,r)=>/\battribute\s+vec[23]\s+$/.test(r.substr(0,n))?t:`troika_${t}_${i}`),e.map&&e.map.channel>0||(t=t.replace(/\bMAP_UV\b/g,`troika_uv_${i}`))),t=Je(t,i,a,o,s),n=Je(n,i,l,u,d),{vertexShader:t,fragmentShader:n}}function Je(e,t,n,r,i){return(r||i||n)&&(e=e.replace(ze,`
${n}
void troikaOrigMain${t}() {`),e+=`
void main() {
  ${r}
  troikaOrigMain${t}();
  ${i}
}`),e}function Ye(e,t){return e===`uniforms`?void 0:typeof t==`function`?t.toString():t}var Xe=0,Ze=new Map;function Qe(e){let t=JSON.stringify(e,Ye),n=Ze.get(t);return n??Ze.set(t,n=++Xe),n}new T(-1,1,1,-1,0,1),new class extends se{constructor(){super(),this.setAttribute(`position`,new I([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute(`uv`,new I([0,2,0,0,2,0],2))}};var $e={exports:{}};$e.exports=et,$e.exports.default=et;function et(e,t,n){n||=2;var r=t&&t.length,i=r?t[0]*n:e.length,a=tt(e,0,i,n,!0),o=[];if(!a||a.next===a.prev)return o;var s,c,l,u,d,f,p;if(r&&(a=ot(e,t,a,n)),e.length>80*n){s=l=e[0],c=u=e[1];for(var m=n;m<i;m+=n)d=e[m],f=e[m+1],d<s&&(s=d),f<c&&(c=f),d>l&&(l=d),f>u&&(u=f);p=Math.max(l-s,u-c),p=p===0?0:32767/p}return J(a,o,n,s,c,p,0),o}function tt(e,t,n,r,i){var a,o;if(i===Tt(e,t,n,r)>0)for(a=t;a<n;a+=r)o=Ct(a,e[a],e[a+1],o);else for(a=n-r;a>=t;a-=r)o=Ct(a,e[a],e[a+1],o);return o&&gt(o,o.next)&&(Q(o),o=o.next),o}function q(e,t){if(!e)return e;t||=e;var n=e,r;do if(r=!1,!n.steiner&&(gt(n,n.next)||X(n.prev,n,n.next)===0)){if(Q(n),n=t=n.prev,n===n.next)break;r=!0}else n=n.next;while(r||n!==t);return t}function J(e,t,n,r,i,a,o){if(e){!o&&a&&dt(e,r,i,a);for(var s=e,c,l;e.prev!==e.next;){if(c=e.prev,l=e.next,a?rt(e,r,i,a):nt(e)){t.push(c.i/n|0),t.push(e.i/n|0),t.push(l.i/n|0),Q(e),e=l.next,s=l.next;continue}if(e=l,e===s){o?o===1?(e=it(q(e),t,n),J(e,t,n,r,i,a,2)):o===2&&at(e,t,n,r,i,a):J(q(e),t,n,r,i,a,1);break}}}}function nt(e){var t=e.prev,n=e,r=e.next;if(X(t,n,r)>=0)return!1;for(var i=t.x,a=n.x,o=r.x,s=t.y,c=n.y,l=r.y,u=i<a?i<o?i:o:a<o?a:o,d=s<c?s<l?s:l:c<l?c:l,f=i>a?i>o?i:o:a>o?a:o,p=s>c?s>l?s:l:c>l?c:l,m=r.next;m!==t;){if(m.x>=u&&m.x<=f&&m.y>=d&&m.y<=p&&Y(i,s,a,c,o,l,m.x,m.y)&&X(m.prev,m,m.next)>=0)return!1;m=m.next}return!0}function rt(e,t,n,r){var i=e.prev,a=e,o=e.next;if(X(i,a,o)>=0)return!1;for(var s=i.x,c=a.x,l=o.x,u=i.y,d=a.y,f=o.y,p=s<c?s<l?s:l:c<l?c:l,m=u<d?u<f?u:f:d<f?d:f,h=s>c?s>l?s:l:c>l?c:l,g=u>d?u>f?u:f:d>f?d:f,_=pt(p,m,t,n,r),v=pt(h,g,t,n,r),y=e.prevZ,b=e.nextZ;y&&y.z>=_&&b&&b.z<=v;){if(y.x>=p&&y.x<=h&&y.y>=m&&y.y<=g&&y!==i&&y!==o&&Y(s,u,c,d,l,f,y.x,y.y)&&X(y.prev,y,y.next)>=0||(y=y.prevZ,b.x>=p&&b.x<=h&&b.y>=m&&b.y<=g&&b!==i&&b!==o&&Y(s,u,c,d,l,f,b.x,b.y)&&X(b.prev,b,b.next)>=0))return!1;b=b.nextZ}for(;y&&y.z>=_;){if(y.x>=p&&y.x<=h&&y.y>=m&&y.y<=g&&y!==i&&y!==o&&Y(s,u,c,d,l,f,y.x,y.y)&&X(y.prev,y,y.next)>=0)return!1;y=y.prevZ}for(;b&&b.z<=v;){if(b.x>=p&&b.x<=h&&b.y>=m&&b.y<=g&&b!==i&&b!==o&&Y(s,u,c,d,l,f,b.x,b.y)&&X(b.prev,b,b.next)>=0)return!1;b=b.nextZ}return!0}function it(e,t,n){var r=e;do{var i=r.prev,a=r.next.next;!gt(i,a)&&_t(i,r,r.next,a)&&Z(i,a)&&Z(a,i)&&(t.push(i.i/n|0),t.push(r.i/n|0),t.push(a.i/n|0),Q(r),Q(r.next),r=e=a),r=r.next}while(r!==e);return q(r)}function at(e,t,n,r,i,a){var o=e;do{for(var s=o.next.next;s!==o.prev;){if(o.i!==s.i&&ht(o,s)){var c=St(o,s);o=q(o,o.next),c=q(c,c.next),J(o,t,n,r,i,a,0),J(c,t,n,r,i,a,0);return}s=s.next}o=o.next}while(o!==e)}function ot(e,t,n,r){var i=[],a,o,s,c,l;for(a=0,o=t.length;a<o;a++)s=t[a]*r,c=a<o-1?t[a+1]*r:e.length,l=tt(e,s,c,r,!1),l===l.next&&(l.steiner=!0),i.push(mt(l));for(i.sort(st),a=0;a<i.length;a++)n=ct(i[a],n);return n}function st(e,t){return e.x-t.x}function ct(e,t){var n=lt(e,t);if(!n)return t;var r=St(n,e);return q(r,r.next),q(n,n.next)}function lt(e,t){var n=t,r=e.x,i=e.y,a=-1/0,o;do{if(i<=n.y&&i>=n.next.y&&n.next.y!==n.y){var s=n.x+(i-n.y)*(n.next.x-n.x)/(n.next.y-n.y);if(s<=r&&s>a&&(a=s,o=n.x<n.next.x?n:n.next,s===r))return o}n=n.next}while(n!==t);if(!o)return null;var c=o,l=o.x,u=o.y,d=1/0,f;n=o;do r>=n.x&&n.x>=l&&r!==n.x&&Y(i<u?r:a,i,l,u,i<u?a:r,i,n.x,n.y)&&(f=Math.abs(i-n.y)/(r-n.x),Z(n,e)&&(f<d||f===d&&(n.x>o.x||n.x===o.x&&ut(o,n)))&&(o=n,d=f)),n=n.next;while(n!==c);return o}function ut(e,t){return X(e.prev,e,t.prev)<0&&X(t.next,e,e.next)<0}function dt(e,t,n,r){var i=e;do i.z===0&&(i.z=pt(i.x,i.y,t,n,r)),i.prevZ=i.prev,i.nextZ=i.next,i=i.next;while(i!==e);i.prevZ.nextZ=null,i.prevZ=null,ft(i)}function ft(e){var t,n,r,i,a,o,s,c,l=1;do{for(n=e,e=null,a=null,o=0;n;){for(o++,r=n,s=0,t=0;t<l&&(s++,r=r.nextZ,r);t++);for(c=l;s>0||c>0&&r;)s!==0&&(c===0||!r||n.z<=r.z)?(i=n,n=n.nextZ,s--):(i=r,r=r.nextZ,c--),a?a.nextZ=i:e=i,i.prevZ=a,a=i;n=r}a.nextZ=null,l*=2}while(o>1);return e}function pt(e,t,n,r,i){return e=(e-n)*i|0,t=(t-r)*i|0,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,t=(t|t<<8)&16711935,t=(t|t<<4)&252645135,t=(t|t<<2)&858993459,t=(t|t<<1)&1431655765,e|t<<1}function mt(e){var t=e,n=e;do(t.x<n.x||t.x===n.x&&t.y<n.y)&&(n=t),t=t.next;while(t!==e);return n}function Y(e,t,n,r,i,a,o,s){return(i-o)*(t-s)>=(e-o)*(a-s)&&(e-o)*(r-s)>=(n-o)*(t-s)&&(n-o)*(a-s)>=(i-o)*(r-s)}function ht(e,t){return e.next.i!==t.i&&e.prev.i!==t.i&&!bt(e,t)&&(Z(e,t)&&Z(t,e)&&xt(e,t)&&(X(e.prev,e,t.prev)||X(e,t.prev,t))||gt(e,t)&&X(e.prev,e,e.next)>0&&X(t.prev,t,t.next)>0)}function X(e,t,n){return(t.y-e.y)*(n.x-t.x)-(t.x-e.x)*(n.y-t.y)}function gt(e,t){return e.x===t.x&&e.y===t.y}function _t(e,t,n,r){var i=yt(X(e,t,n)),a=yt(X(e,t,r)),o=yt(X(n,r,e)),s=yt(X(n,r,t));return!!(i!==a&&o!==s||i===0&&vt(e,n,t)||a===0&&vt(e,r,t)||o===0&&vt(n,e,r)||s===0&&vt(n,t,r))}function vt(e,t,n){return t.x<=Math.max(e.x,n.x)&&t.x>=Math.min(e.x,n.x)&&t.y<=Math.max(e.y,n.y)&&t.y>=Math.min(e.y,n.y)}function yt(e){return e>0?1:e<0?-1:0}function bt(e,t){var n=e;do{if(n.i!==e.i&&n.next.i!==e.i&&n.i!==t.i&&n.next.i!==t.i&&_t(n,n.next,e,t))return!0;n=n.next}while(n!==e);return!1}function Z(e,t){return X(e.prev,e,e.next)<0?X(e,t,e.next)>=0&&X(e,e.prev,t)>=0:X(e,t,e.prev)<0||X(e,e.next,t)<0}function xt(e,t){var n=e,r=!1,i=(e.x+t.x)/2,a=(e.y+t.y)/2;do n.y>a!=n.next.y>a&&n.next.y!==n.y&&i<(n.next.x-n.x)*(a-n.y)/(n.next.y-n.y)+n.x&&(r=!r),n=n.next;while(n!==e);return r}function St(e,t){var n=new wt(e.i,e.x,e.y),r=new wt(t.i,t.x,t.y),i=e.next,a=t.prev;return e.next=t,t.prev=e,n.next=i,i.prev=n,r.next=n,n.prev=r,a.next=r,r.prev=a,r}function Ct(e,t,n,r){var i=new wt(e,t,n);return r?(i.next=r.next,i.prev=r,r.next.prev=i,r.next=i):(i.prev=i,i.next=i),i}function Q(e){e.next.prev=e.prev,e.prev.next=e.next,e.prevZ&&(e.prevZ.nextZ=e.nextZ),e.nextZ&&(e.nextZ.prevZ=e.prevZ)}function wt(e,t,n){this.i=e,this.x=t,this.y=n,this.prev=null,this.next=null,this.z=0,this.prevZ=null,this.nextZ=null,this.steiner=!1}et.deviation=function(e,t,n,r){var i=t&&t.length,a=i?t[0]*n:e.length,o=Math.abs(Tt(e,0,a,n));if(i)for(var s=0,c=t.length;s<c;s++){var l=t[s]*n,u=s<c-1?t[s+1]*n:e.length;o-=Math.abs(Tt(e,l,u,n))}var d=0;for(s=0;s<r.length;s+=3){var f=r[s]*n,p=r[s+1]*n,m=r[s+2]*n;d+=Math.abs((e[f]-e[m])*(e[p+1]-e[f+1])-(e[f]-e[p])*(e[m+1]-e[f+1]))}return o===0&&d===0?0:Math.abs((d-o)/o)};function Tt(e,t,n,r){for(var i=0,a=t,o=n-r;a<n;a+=r)i+=(e[o]-e[a])*(e[a+1]+e[o+1]),o=a;return i}et.flatten=function(e){for(var t=e[0][0].length,n={vertices:[],holes:[],dimensions:t},r=0,i=0;i<e.length;i++){for(var a=0;a<e[i].length;a++)for(var o=0;o<t;o++)n.vertices.push(e[i][a][o]);i>0&&(r+=e[i-1].length,n.holes.push(r))}return n},$e.exports,new E,new E;var Et;(e=>{function t(t){let n=t.slice();return n.sort(e.POINT_COMPARATOR),e.makeHullPresorted(n)}e.makeHull=t;function n(e){if(e.length<=1)return e.slice();let t=[];for(let n=0;n<e.length;n++){let r=e[n];for(;t.length>=2;){let e=t[t.length-1],n=t[t.length-2];if((e.x-n.x)*(r.y-n.y)>=(e.y-n.y)*(r.x-n.x))t.pop();else break}t.push(r)}t.pop();let n=[];for(let t=e.length-1;t>=0;t--){let r=e[t];for(;n.length>=2;){let e=n[n.length-1],t=n[n.length-2];if((e.x-t.x)*(r.y-t.y)>=(e.y-t.y)*(r.x-t.x))n.pop();else break}n.push(r)}return n.pop(),t.length==1&&n.length==1&&t[0].x==n[0].x&&t[0].y==n[0].y?t:t.concat(n)}e.makeHullPresorted=n;function r(e,t){return e.x<t.x?-1:e.x>t.x?1:e.y<t.y?-1:+(e.y>t.y)}e.POINT_COMPARATOR=r})(Et||={}),new N,new B,new z,new ce,new A,new M,new B,new B;var Dt=class{supported;device=null;adapter=null;depthPyramidPipeline=null;cullMeshletsPipeline=null;depthPyramidBindGroupLayout=null;cullMeshletsBindGroupLayout=null;constructor(){this.supported=typeof navigator<`u`&&navigator.gpu!==void 0,this.supported||console.warn(`[NaniteEngine] WebGPU not available — running in fallback mode`)}async init(){if(this.supported)try{let e=await navigator.gpu.requestAdapter();if(!e){console.warn(`[NaniteEngine] No WebGPU adapter found`),this.supported=!1;return}this.adapter=e;let t=await e.requestDevice();this.device=t,console.log(`[NaniteEngine] WebGPU initialized successfully`)}catch(e){console.warn(`[NaniteEngine] Failed to initialize WebGPU:`,e),this.supported=!1}}async buildDepthPyramid(e){if(!this.supported||!this.device)return console.warn(`[NaniteEngine] WebGPU not available, returning default depth`),new Float32Array([1]);let t=this.device,n=e.image?.width||e.source?.data?.width||1024,r=e.image?.height||e.source?.data?.height||1024,i;if(e.isDataTexture&&e.image?.data)i=new Float32Array(e.image.data.buffer,e.image.data.byteOffset,e.image.data.byteLength/4);else return console.warn(`[NaniteEngine] Cannot read depth texture data directly, using fallback`),new Float32Array([1]);let a=navigator.gpu,o=t.createTexture({size:{width:n,height:r},format:`r32float`,usage:a.GPUTextureUsage.STORAGE_BINDING|a.GPUTextureUsage.COPY_DST,mipLevelCount:1}),s=n*4;t.queue.writeTexture({texture:o},i.buffer,{bytesPerRow:s,rowsPerImage:r},{width:n,height:r});let c=t.createTexture({size:{width:1,height:1},format:`r32float`,usage:a.GPUTextureUsage.STORAGE_BINDING|a.GPUTextureUsage.COPY_SRC,mipLevelCount:1}),l=t.createBuffer({size:4,usage:a.GPUBufferUsage.MAP_READ|a.GPUBufferUsage.COPY_DST}),u=t.createShaderModule({code:`
        @group(0) @binding(0) var srcTex: texture_storage_2d<r32float, read>;
        @group(0) @binding(1) var dstTex: texture_storage_2d<r32float, write>;

        @compute @workgroup_size(1, 1, 1)
        fn main(@builtin(global_invocation_id) id: vec3<u32>) {
          if (id.x > 0u || id.y > 0u) { return; }

          // Read all source pixels and find max depth
          let srcSize = textureDimensions(srcTex);
          var maxDepth = 0.0;
          for (var y = 0u; y < srcSize.y; y++) {
            for (var x = 0u; x < srcSize.x; x++) {
              let d = textureLoad(srcTex, vec2<i32>(i32(x), i32(y)));
              maxDepth = max(maxDepth, d.r);
            }
          }
          textureStore(dstTex, vec2<i32>(0, 0), vec4<f32>(maxDepth));
        }
      `}),d=t.createComputePipeline({layout:`auto`,compute:{module:u,entryPoint:`main`}}),f=t.createBindGroup({layout:d.getBindGroupLayout(0),entries:[{binding:0,resource:o.createView()},{binding:1,resource:c.createView()}]}),p=t.createCommandEncoder(),m=p.beginComputePass();m.setPipeline(d),m.setBindGroup(0,f),m.dispatchWorkgroups(1,1),m.end(),p.copyTextureToBuffer({texture:c,mipLevel:0},{buffer:l,bytesPerRow:4,rowsPerImage:1},{width:1,height:1}),t.queue.submit([p.finish()]),await l.mapAsync(a.GPUMapMode.READ);let h=new Float32Array(l.getMappedRange().slice(0));return l.unmap(),o.destroy(),c.destroy(),l.destroy(),h}async cullMeshlets(e,t,n){if(!this.supported||!this.device){if(e.instanceCount===0)return new Uint32Array;let t=e.meshletBounds.length/8;return new Uint32Array(Array.from({length:t},(e,t)=>t))}let r=this.device,i=navigator.gpu,a=Math.floor(e.meshletBounds.length/8)*e.instanceCount;if(a===0)return new Uint32Array;let o=r.createBuffer({size:e.meshletBounds.byteLength,usage:i.GPUBufferUsage.STORAGE|i.GPUBufferUsage.COPY_DST});r.queue.writeBuffer(o,0,e.meshletBounds.buffer);let s=r.createBuffer({size:64,usage:i.GPUBufferUsage.UNIFORM|i.GPUBufferUsage.COPY_DST});r.queue.writeBuffer(s,0,t.buffer);let c=Math.max(a,1),l=r.createBuffer({size:c*4,usage:i.GPUBufferUsage.STORAGE|i.GPUBufferUsage.COPY_SRC|i.GPUBufferUsage.COPY_DST}),u=new Uint32Array(c);r.queue.writeBuffer(l,0,u.buffer);let d=r.createBuffer({size:4,usage:i.GPUBufferUsage.STORAGE|i.GPUBufferUsage.COPY_SRC|i.GPUBufferUsage.COPY_DST});r.queue.writeBuffer(d,0,new Uint32Array([0]).buffer);let f=4+c*4,p=r.createBuffer({size:f,usage:i.GPUBufferUsage.MAP_READ|i.GPUBufferUsage.COPY_DST}),m=r.createShaderModule({code:`
        struct VpUniform {
          viewProj: mat4x4<f32>,
        };

        @group(0) @binding(0) var<uniform> vpUniform: VpUniform;
        @group(0) @binding(1) var<storage, read> meshletData: array<vec4<f32>>;
        @group(0) @binding(2) var<storage, read_write> outputIds: array<u32>;
        @group(0) @binding(3) var<storage, read_write> counter: atomic<u32>;

        @compute @workgroup_size(64, 1, 1)
        fn main(@builtin(global_invocation_id) id: vec3<u32>) {
          let totalMeshlets = arrayLength(&meshletData) / 2u;
          let flatId = id.x;
          let meshletId = flatId % totalMeshlets;

          if (meshletId >= totalMeshlets) { return; }

          // Load bounding sphere: [cx,cy,cz,radius]
          let sphere = meshletData[meshletId * 2u];
          let center = sphere.xyz;
          let radius = sphere.w;

          // Simple frustum test using transformed sphere
          let clipPos = vpUniform.viewProj * vec4<f32>(center, 1.0);
          let ndc = clipPos.xyz / clipPos.w;

          // Check if behind camera or outside viewport
          if (ndc.z < 0.0 || ndc.z > 1.0) { return; }
          if (ndc.x < -1.0 || ndc.x > 1.0) { return; }
          if (ndc.y < -1.0 || ndc.y > 1.0) { return; }

          // Visible: append to output
          let idx = atomicAdd(&counter, 1u);
          if (idx < arrayLength(&outputIds)) {
            outputIds[idx] = meshletId;
          }
        }
      `}),h=r.createComputePipeline({layout:`auto`,compute:{module:m}}),g=r.createBindGroup({layout:h.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:s,size:64}},{binding:1,resource:{buffer:o}},{binding:2,resource:{buffer:l}},{binding:3,resource:{buffer:d}}]}),_=Math.ceil(a/64),v=r.createCommandEncoder(),y=v.beginComputePass();y.setPipeline(h),y.setBindGroup(0,g),y.dispatchWorkgroups(_),y.end(),v.copyBufferToBuffer(d,0,p,0,4),v.copyBufferToBuffer(l,0,p,4,c*4),r.queue.submit([v.finish()]),await p.mapAsync(i.GPUMapMode.READ);let b=p.getMappedRange(),ee=new Uint32Array(b.slice(0,4))[0],te=Math.min(ee,c),x=new Uint32Array(b.slice(4,4+te*4));return p.unmap(),o.destroy(),s.destroy(),l.destroy(),d.destroy(),p.destroy(),x}computePass(e){if(!this.supported||!this.device){console.warn(`[NaniteEngine] WebGPU not available, skipping compute pass`);return}let t=e(this.device);this.device.queue.submit([t])}dispose(){this.depthPyramidPipeline=null,this.cullMeshletsPipeline=null,this.depthPyramidBindGroupLayout=null,this.cullMeshletsBindGroupLayout=null,this.device?.destroy(),this.device=null,this.adapter=null}};function Ot(e,n){t(n,!0);let r=null,i=0;h(()=>(r=new Dt,r.init().then(()=>{if(!r?.supported){console.log(`[NaniteRenderer] WebGPU unavailable, skipping`);return}console.log(`[NaniteRenderer] WebGPU ready — starting compute loop`);function e(){if(!(!r||!n.sceneRef)){i++;try{let e=0;n.sceneRef.traverse(t=>{if(t.userData?.naniteData){e++;let i=new Float32Array(16);if(n.cameraRef){let e=n.cameraRef.projectionMatrix.clone().multiply(n.cameraRef.matrixWorldInverse);i.set(e.elements)}r.cullMeshlets(t.userData.naniteData,i)}}),i%60==0&&e>0&&console.log(`[NaniteRenderer] Active: ${e} nanite objects, frame ${i}`)}catch{}requestAnimationFrame(e)}}requestAnimationFrame(e)}),()=>{r?.dispose(),r=null})),ne()}async function kt(e,t){let n=`.`+e.name.split(`.`).pop()?.toLowerCase(),r=URL.createObjectURL(e);try{let i,a;if(n===`.glb`||n===`.gltf`){a=`gltf`;let e=new ge;try{let t=new _e;t.setDecoderPath(`/draco/`),e.setDRACOLoader(t)}catch{}let t=await e.loadAsync(r);i=new O,i.add(t.scene),t.scene.traverse(e=>{e instanceof P&&(e.castShadow=!0,e.receiveShadow=!0)})}else if(n===`.fbx`){a=`fbx`;let e=await new Te().loadAsync(r);i=new O,i.add(e),e.traverse(e=>{e instanceof P&&(e.castShadow=!0,e.receiveShadow=!0)})}else if(n===`.obj`){a=`obj`;let e=await new ye().loadAsync(r);i=new O,i.add(e),e.traverse(e=>{e instanceof P&&(e.castShadow=!0,e.receiveShadow=!0)})}else if(n===`.stl`){a=`stl`;let e=new P(await new Ee().loadAsync(r),new de({color:13421772,metalness:.3,roughness:.6}));e.castShadow=!0,e.receiveShadow=!0,i=new O,i.add(e)}else return URL.revokeObjectURL(r),null;let o=new M().setFromObject(i),s=o.getSize(new B).length(),c=o.getCenter(new B);if(s>0){let e=5/s;i.position.copy(c.clone().multiplyScalar(-e)),i.scale.setScalar(e),i.position.y+=.5}return i.userData.modelUrl=r,i.userData.modelName=e.name,t.add(i),{kind:a,name:e.name,url:r,group:i}}catch(e){return console.error(`[loadFile] Failed:`,e),URL.revokeObjectURL(r),null}}var At=u(`<div class="loading-overlay svelte-1hqivs8"><div class="loading-text svelte-1hqivs8">✦ The Sanctum is crystallizing...</div></div>`),jt=u(`<div class="wish-scrim svelte-1hqivs8" role="dialog" aria-modal="true"><div class="wish-prompt svelte-1hqivs8"><div class="wish-head svelte-1hqivs8">✦ MAKE A WISH</div> <input type="text" placeholder="what do you desire?" class="svelte-1hqivs8"/> <div class="wish-row svelte-1hqivs8"><button class="wish-btn cancel svelte-1hqivs8">CANCEL</button> <button class="wish-btn ok svelte-1hqivs8">WISH</button></div></div></div>`),$=u(`<!> <!>`,1),Mt=u(`<!> <!> <!> <!>`,1),Nt=u(`<!> <!> <!> <!>  <!> <!>  <!> <!> <!> <!> <!>`,1),Pt=u(`<div class="sanctum-shell svelte-1hqivs8"><!> <a href="/" class="exit-btn svelte-1hqivs8">⊟ EXIT</a> <button class="load-btn svelte-1hqivs8" title="Open 3D model file">📂 LOAD FILE</button> <!> <!> <!> <!> <!> <!> <!> <!></div>`);function Ft(e,u){t(u,!0);let p=n(!0),S=n(!1),C=n(``),T=n(null),E=n(null),D=n(null);n(``);let O=new Float32Array(500*3),k=new Float32Array(500*3),A=[new F(16765503),new F(16737996),new F(65416),new F(16746564),new F(11184895)];for(let e=0;e<500;e++){let t=15+Math.random()*25,n=Math.random()*Math.PI*2,r=Math.acos(2*Math.random()-1);O[e*3]=t*Math.sin(r)*Math.cos(n),O[e*3+1]=t*Math.cos(r),O[e*3+2]=t*Math.sin(r)*Math.sin(n);let i=A[Math.floor(Math.random()*A.length)];k[e*3]=i.r,k[e*3+1]=i.g,k[e*3+2]=i.b}let j=new se;j.setAttribute(`position`,new oe(O,3)),j.setAttribute(`color`,new oe(k,3));let M=new Float32Array(240);for(let e=0;e<80;e++){let t=Math.random()*Math.PI*2,n=Math.random()*.6;M[e*3]=Math.cos(t)*n,M[e*3+1]=Math.random()*.5,M[e*3+2]=Math.sin(t)*n}let ce=new se;ce.setAttribute(`position`,new oe(M,3));let N=n(null),P=n(null),le=n(0),ue=n(0),I=n(0);h(()=>{let e=setTimeout(()=>{x(p,!1)},1500),t,n=performance.now();function r(e){let i=Math.min((e-n)/1e3,.05);if(n=e,x(I,c(I)+i),x(le,c(le)+i*.02),c(N)&&(c(N).rotation.y=c(le)),c(P)){x(ue,c(ue)+i);let e=c(P).geometry.attributes.position;if(e){for(let t=0;t<80;t++){let n=t*3,r=Math.cos(t*.8)*(.2+t%5*.08),i=Math.sin(t*.8)*(.2+t%5*.08);e.array[n]=r,e.array[n+1]=.15+Math.sin(c(ue)*.5+t)*.1,e.array[n+2]=i}e.needsUpdate=!0}}t=requestAnimationFrame(r)}t=requestAnimationFrame(r);let i=()=>{if(!c(P))return;let e=c(P).geometry.attributes.position;if(e){for(let t=0;t<80;t++){let n=t*3;e.array[n]=(Math.random()-.5)*1.5,e.array[n+1]=Math.random()*1.2,e.array[n+2]=(Math.random()-.5)*1.5}e.needsUpdate=!0}},a=e=>{x(D,e.detail.id,!0)};return window.addEventListener(`sanctum-object-selected`,a),window.addEventListener(`sanctum-wish`,i),()=>{clearTimeout(e),cancelAnimationFrame(t),window.removeEventListener(`sanctum-object-selected`,a),window.removeEventListener(`sanctum-wish`,i)}});function L(){let e=document.createElement(`input`);e.type=`file`,e.accept=`.glb,.gltf,.fbx,.obj,.stl`,e.onchange=async()=>{let t=e.files?.[0];if(t&&c(T)){let e=await kt(t,c(T));e&&ie.add(e.kind,{modelUrl:e.url,modelName:e.name})}},e.click()}async function de(){let e=c(C).trim();if(!e)return;let{wishlist:t}=await re(async()=>{let{wishlist:e}=await import(`../chunks/Bi-NQrsx.js`).then(e=>e.r);return{wishlist:e}},__vite__mapDeps([0,1]),import.meta.url);t.add(`sanctum`,e,3),x(C,``),x(S,!1),window.dispatchEvent(new CustomEvent(`sanctum-wish`))}var fe=Pt();i(`1hqivs8`,e=>{ee(()=>{g.title=`Sanctum · DingDong Cabinet`})});var pe=b(fe),R=e=>{o(e,At())};d(pe,e=>{c(p)&&e(R)});var z=v(pe,4),me=v(z,2);ve(me,{get sceneRef(){return c(T)}});var B=v(me,2),ge=e=>{var t=jt(),n=b(t),r=v(b(n),2);m(r),te(r,!0);var i=v(r,2),a=b(i),s=v(a,2);l(i),l(n),l(t),f(`click`,t,()=>x(S,!1)),f(`click`,n,e=>e.stopPropagation()),f(`keydown`,r,e=>e.key===`Enter`&&de()),_(r,()=>c(C),e=>x(C,e)),f(`click`,a,()=>x(S,!1)),f(`click`,s,de),o(e,t)};d(B,e=>{c(S)&&e(ge)});var _e=v(B,2);Ce(_e,{});var ye=v(_e,2);xe(ye,{get sceneRef(){return c(T)}});var Te=v(ye,2);Se(Te,{get sceneRef(){return c(T)}});var Ee=v(Te,2);be(Ee,{get sceneRef(){return c(T)}});var De=v(Ee,2);we(De,{get sceneRef(){return c(T)}}),ae(v(De,2),{alpha:!1,gl:{antialias:!0},camera:{position:[0,6,12],fov:55,near:.5,far:100},oncreate:({scene:e,camera:t})=>{e.background=new F(`#050008`),e.fog=new he(327688,.025),x(T,e,!0),x(E,t,!0)},children:(e,t)=>{var n=Nt(),i=y(n);r(i,()=>w.AmbientLight,(e,t)=>{t(e,{args:[3351040,.15]})});var l=v(i,2);r(l,()=>w.DirectionalLight,(e,t)=>{t(e,{args:[16765503,.6],position:[5,12,8]})});var u=v(l,2),f=e=>{SanctumLoaderLOD(e,{get sceneRef(){return c(T)}})};d(u,e=>{c(T)&&e(f)});var p=v(u,2),m=e=>{Ot(e,{get sceneRef(){return c(T)},get cameraRef(){return c(E)}})};d(p,e=>{c(T)&&c(E)&&e(m)});var h=v(p,2);r(h,()=>w.Mesh,(e,t)=>{t(e,{rotation:[-Math.PI/2,0,0],position:[0,-.1,0],children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.CircleGeometry,(e,t)=>{t(e,{args:[10,64]})}),r(v(i,2),()=>w.MeshStandardMaterial,(e,t)=>{t(e,{color:3351040,emissive:16765503,emissiveIntensity:.08,roughness:.7,metalness:.3,get side(){return 2}})}),o(e,n)},$$slots:{default:!0}})});var g=v(h,2);r(g,()=>w.Group,(e,t)=>{t(e,{position:[0,0,0],children:(e,t)=>{var n=Mt(),i=y(n);r(i,()=>w.Mesh,(e,t)=>{t(e,{position:[0,.6,0],children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.CylinderGeometry,(e,t)=>{t(e,{args:[.15,.25,1.2,8]})}),r(v(i,2),()=>w.MeshStandardMaterial,(e,t)=>{t(e,{color:4863264,roughness:.9})}),o(e,n)},$$slots:{default:!0}})});var a=v(i,2);r(a,()=>w.Mesh,(e,t)=>{t(e,{position:[0,1.5,0],children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.ConeGeometry,(e,t)=>{t(e,{args:[1.2,1,8]})}),r(v(i,2),()=>w.MeshStandardMaterial,(e,t)=>{t(e,{color:6702114,emissive:16765503,emissiveIntensity:.15,roughness:.4,metalness:.2})}),o(e,n)},$$slots:{default:!0}})});var s=v(a,2);r(s,()=>w.Mesh,(e,t)=>{t(e,{position:[0,2.2,0],children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.ConeGeometry,(e,t)=>{t(e,{args:[.9,.8,8]})}),r(v(i,2),()=>w.MeshStandardMaterial,(e,t)=>{t(e,{color:8934707,emissive:16753920,emissiveIntensity:.12,roughness:.4,metalness:.2})}),o(e,n)},$$slots:{default:!0}})}),r(v(s,2),()=>w.Mesh,(e,t)=>{t(e,{position:[0,2.8,0],children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.ConeGeometry,(e,t)=>{t(e,{args:[.6,.6,8]})}),r(v(i,2),()=>w.MeshStandardMaterial,(e,t)=>{t(e,{color:11167300,emissive:16765503,emissiveIntensity:.2,roughness:.3,metalness:.1})}),o(e,n)},$$slots:{default:!0}})}),o(e,n)},$$slots:{default:!0}})});var _=v(g,2);{let e=a(()=>[-3+Math.sin(c(I)*.8)*.3,2+Math.sin(c(I)*.8)*.3,0]);r(_,()=>w.Group,(t,n)=>{n(t,{get position(){return c(e)},children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.Mesh,(e,t)=>{t(e,{children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.SphereGeometry,(e,t)=>{t(e,{args:[.5,32,32]})}),r(v(i,2),()=>w.MeshStandardMaterial,(e,t)=>{t(e,{color:16737996,emissive:16737996,emissiveIntensity:.6,transparent:!0,opacity:.85})}),o(e,n)},$$slots:{default:!0}})}),r(v(i,2),()=>w.PointLight,(e,t)=>{t(e,{args:[16737996,2,8]})}),o(e,n)},$$slots:{default:!0}})})}var b=v(_,2);{let e=a(()=>[3+Math.sin(c(I)*.9)*.3,2+Math.sin(c(I)*.9+1)*.3,0]);r(b,()=>w.Group,(t,n)=>{n(t,{get position(){return c(e)},children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.Mesh,(e,t)=>{t(e,{children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.SphereGeometry,(e,t)=>{t(e,{args:[.5,32,32]})}),r(v(i,2),()=>w.MeshStandardMaterial,(e,t)=>{t(e,{color:65416,emissive:65416,emissiveIntensity:.6,transparent:!0,opacity:.85})}),o(e,n)},$$slots:{default:!0}})}),r(v(i,2),()=>w.PointLight,(e,t)=>{t(e,{args:[65416,2,8]})}),o(e,n)},$$slots:{default:!0}})})}var ee=v(b,2);{let e=a(()=>[Math.sin(c(I)*.65)*.3,4+Math.sin(c(I)*.65+2)*.35,-2]);r(ee,()=>w.Group,(t,n)=>{n(t,{get position(){return c(e)},children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.Mesh,(e,t)=>{t(e,{children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.SphereGeometry,(e,t)=>{t(e,{args:[.6,32,32]})}),r(v(i,2),()=>w.MeshStandardMaterial,(e,t)=>{t(e,{color:16765503,emissive:16765503,emissiveIntensity:.7,transparent:!0,opacity:.85})}),o(e,n)},$$slots:{default:!0}})}),r(v(i,2),()=>w.PointLight,(e,t)=>{t(e,{args:[16765503,2.5,8]})}),o(e,n)},$$slots:{default:!0}})})}var te=v(ee,2);r(te,()=>w.Group,(e,t)=>{t(e,{position:[0,.2,3],children:(e,t)=>{var n=Mt(),i=y(n);r(i,()=>w.Mesh,(e,t)=>{t(e,{rotation:[-Math.PI/2,0,0],children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.RingGeometry,(e,t)=>{t(e,{args:[.8,1.2,64]})}),r(v(i,2),()=>w.MeshStandardMaterial,(e,t)=>{t(e,{color:16765503,emissive:16765503,emissiveIntensity:.4,transparent:!0,opacity:.7,get side(){return 2}})}),o(e,n)},$$slots:{default:!0}})});var a=v(i,2);r(a,()=>w.Mesh,(e,t)=>{t(e,{rotation:[-Math.PI/2,0,0],onclick:()=>x(S,!0),children:(e,t)=>{var n=$(),i=y(n);r(i,()=>w.CircleGeometry,(e,t)=>{t(e,{args:[.8,64]})}),r(v(i,2),()=>w.MeshStandardMaterial,(e,t)=>{t(e,{color:5583633,emissive:16765503,emissiveIntensity:.25,transparent:!0,opacity:.6})}),o(e,n)},$$slots:{default:!0}})});var l=v(a,2);r(l,()=>w.PointLight,(e,t)=>{t(e,{args:[16765503,.8,5],position:[0,.5,0]})}),r(v(l,2),()=>w.Points,(e,t)=>{t(e,{get geometry(){return ce},position:[0,.3,0],get ref(){return c(P)},set ref(e){x(P,e,!0)},children:(e,t)=>{var n=s();r(y(n),()=>w.PointsMaterial,(e,t)=>{t(e,{color:16765503,size:.04,transparent:!0,opacity:.7,sizeAttenuation:!0,depthWrite:!1,get blending(){return 2}})}),o(e,n)},$$slots:{default:!0}})}),o(e,n)},$$slots:{default:!0}})}),r(v(te,2),()=>w.Points,(e,t)=>{t(e,{get geometry(){return j},get ref(){return c(N)},set ref(e){x(N,e,!0)},children:(e,t)=>{var n=s();r(y(n),()=>w.PointsMaterial,(e,t)=>{t(e,{size:.08,vertexColors:!0,transparent:!0,opacity:.8,sizeAttenuation:!0,depthWrite:!1,get blending(){return 2}})}),o(e,n)},$$slots:{default:!0}})}),o(e,n)},$$slots:{default:!0}}),l(fe),f(`click`,z,L),o(e,fe),ne()}e([`click`,`keydown`]);export{Ft as component,De as universal};