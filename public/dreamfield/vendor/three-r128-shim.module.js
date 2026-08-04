/* three-r128-shim.module.js — let an ES-module three.js addon run against the page's r128 GLOBAL build.
 *
 * Master asked for EXR support. The only EXRLoader on this box is an ES module from three ~0.184 that imports
 * from the bare specifier 'three'. Two ways to satisfy that, and only one is safe:
 *
 *   WRONG: add an import map pointing 'three' at a module build. That loads a SECOND three.js, so there would
 *          be two independent THREE instances — a texture made by one is not usable by the other's renderer,
 *          and the failure is silent and baffling.
 *   RIGHT: re-export the symbols the addon needs from the ONE THREE the page already has. One instance, no
 *          duplicate library, and the addon file itself is left as upstream shipped it apart from its import
 *          line.
 *
 * VERIFIED AGAINST r128 BEFORE THIS WAS WRITTEN: of the nine symbols EXRLoader imports, r128 has eight —
 * DataTextureLoader, DataUtils (with toHalfFloat), FloatType, HalfFloatType, LinearFilter, RedFormat,
 * RGFormat, RGBAFormat. The ninth, LinearSRGBColorSpace, is an r152+ colour-space constant that r128 predates;
 * r128 expresses the same thing as LinearEncoding, so that is what it maps to. The loader only assigns it to
 * texture.colorSpace, which r128 ignores in favour of texture.encoding — which field-hdri.js sets explicitly.
 */
const T = (typeof window !== 'undefined' && window.THREE) ? window.THREE : null;
if (!T) throw new Error('three-r128-shim: window.THREE is not present — load three.js first');

export const DataTextureLoader = T.DataTextureLoader;
export const DataUtils = T.DataUtils;
export const FloatType = T.FloatType;
export const HalfFloatType = T.HalfFloatType;
export const LinearFilter = T.LinearFilter;
export const RedFormat = T.RedFormat;
export const RGFormat = T.RGFormat;
export const RGBAFormat = T.RGBAFormat;
// r128 has no colour-space constants; LinearEncoding is its equivalent statement.
export const LinearSRGBColorSpace = (T.LinearSRGBColorSpace !== undefined)
  ? T.LinearSRGBColorSpace : T.LinearEncoding;
