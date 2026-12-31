import { importShared } from './__federation_fn_import-XWDrd14C.js';

/*!
fflate - fast JavaScript compression/decompression
<https://101arrowz.github.io/fflate>
Licensed under MIT. https://github.com/101arrowz/fflate/blob/master/LICENSE
version 0.8.3
*/
var u8 = Uint8Array, u16 = Uint16Array, i32 = Int32Array;
var fleb = new u8([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0,
  /* unused */
  0,
  0,
  /* impossible */
  0
]);
var fdeb = new u8([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13,
  /* unused */
  0,
  0
]);
var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
var freb = function(eb, start) {
  var b = new u16(31);
  for (var i = 0; i < 31; ++i) {
    b[i] = start += 1 << eb[i - 1];
  }
  var r = new i32(b[30]);
  for (var i = 1; i < 30; ++i) {
    for (var j = b[i]; j < b[i + 1]; ++j) {
      r[j] = j - b[i] << 5 | i;
    }
  }
  return { b, r };
};
var _a = freb(fleb, 2), fl = _a.b, revfl = _a.r;
fl[28] = 258, revfl[258] = 28;
var _b = freb(fdeb, 0), fd = _b.b;
var rev = new u16(32768);
for (var i = 0; i < 32768; ++i) {
  var x = (i & 43690) >> 1 | (i & 21845) << 1;
  x = (x & 52428) >> 2 | (x & 13107) << 2;
  x = (x & 61680) >> 4 | (x & 3855) << 4;
  rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
}
var hMap = (function(cd, mb, r) {
  var s = cd.length;
  var i = 0;
  var l = new u16(mb);
  for (; i < s; ++i) {
    if (cd[i])
      ++l[cd[i] - 1];
  }
  var le = new u16(mb);
  for (i = 1; i < mb; ++i) {
    le[i] = le[i - 1] + l[i - 1] << 1;
  }
  var co;
  if (r) {
    co = new u16(1 << mb);
    var rvb = 15 - mb;
    for (i = 0; i < s; ++i) {
      if (cd[i]) {
        var sv = i << 4 | cd[i];
        var r_1 = mb - cd[i];
        var v = le[cd[i] - 1]++ << r_1;
        for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
          co[rev[v] >> rvb] = sv;
        }
      }
    }
  } else {
    co = new u16(s);
    for (i = 0; i < s; ++i) {
      if (cd[i]) {
        co[i] = rev[le[cd[i] - 1]++] >> 15 - cd[i];
      }
    }
  }
  return co;
});
var flt = new u8(288);
for (var i = 0; i < 144; ++i)
  flt[i] = 8;
for (var i = 144; i < 256; ++i)
  flt[i] = 9;
for (var i = 256; i < 280; ++i)
  flt[i] = 7;
for (var i = 280; i < 288; ++i)
  flt[i] = 8;
var fdt = new u8(32);
for (var i = 0; i < 32; ++i)
  fdt[i] = 5;
var flrm = /* @__PURE__ */ hMap(flt, 9, 1);
var fdrm = /* @__PURE__ */ hMap(fdt, 5, 1);
var max = function(a) {
  var m = a[0];
  for (var i = 1; i < a.length; ++i) {
    if (a[i] > m)
      m = a[i];
  }
  return m;
};
var bits = function(d, p, m) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8) >> (p & 7) & m;
};
var bits16 = function(d, p) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8 | d[o + 2] << 16) >> (p & 7);
};
var shft = function(p) {
  return (p + 7) / 8 | 0;
};
var slc = function(v, s, e) {
  if (e == null || e > v.length)
    e = v.length;
  return new u8(v.subarray(s, e));
};
var ec = [
  "unexpected EOF",
  "invalid block type",
  "invalid length/literal",
  "invalid distance",
  "stream finished",
  "no stream handler",
  ,
  // determined by compression function
  "no callback",
  "invalid UTF-8 data",
  "extra field too long",
  "date not in range 1980-2099",
  "filename too long",
  "stream finishing",
  "invalid zip data"
  // determined by unknown compression method
];
var err = function(ind, msg, nt) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt)
    throw e;
  return e;
};
var inflt = function(dat, st, buf, dict) {
  var sl = dat.length, dl = 0;
  if (!sl || st.f && !st.l)
    return buf || new u8(0);
  var noBuf = !buf;
  var resize = noBuf || st.i != 2;
  var noSt = st.i;
  if (noBuf)
    buf = new u8(sl * 3);
  var cbuf = function(l2) {
    var bl = buf.length;
    if (l2 > bl) {
      var nbuf = new u8(Math.max(bl * 2, l2));
      nbuf.set(buf);
      buf = nbuf;
    }
  };
  var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
  var tbts = sl * 8;
  do {
    if (!lm) {
      final = bits(dat, pos, 1);
      var type = bits(dat, pos + 1, 3);
      pos += 3;
      if (!type) {
        var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
        if (t > sl) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + l);
        buf.set(dat.subarray(s, t), bt);
        st.b = bt += l, st.p = pos = t * 8, st.f = final;
        continue;
      } else if (type == 1)
        lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
      else if (type == 2) {
        var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
        var tl = hLit + bits(dat, pos + 5, 31) + 1;
        pos += 14;
        var ldt = new u8(tl);
        var clt = new u8(19);
        for (var i = 0; i < hcLen; ++i) {
          clt[clim[i]] = bits(dat, pos + i * 3, 7);
        }
        pos += hcLen * 3;
        var clb = max(clt), clbmsk = (1 << clb) - 1;
        var clm = hMap(clt, clb, 1);
        for (var i = 0; i < tl; ) {
          var r = clm[bits(dat, pos, clbmsk)];
          pos += r & 15;
          var s = r >> 4;
          if (s < 16) {
            ldt[i++] = s;
          } else {
            var c = 0, n = 0;
            if (s == 16)
              n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i - 1];
            else if (s == 17)
              n = 3 + bits(dat, pos, 7), pos += 3;
            else if (s == 18)
              n = 11 + bits(dat, pos, 127), pos += 7;
            while (n--)
              ldt[i++] = c;
          }
        }
        var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
        lbt = max(lt);
        dbt = max(dt);
        lm = hMap(lt, lbt, 1);
        dm = hMap(dt, dbt, 1);
      } else
        err(1);
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
    }
    if (resize)
      cbuf(bt + 131072);
    var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
    var lpos = pos;
    for (; ; lpos = pos) {
      var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
      pos += c & 15;
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
      if (!c)
        err(2);
      if (sym < 256)
        buf[bt++] = sym;
      else if (sym == 256) {
        lpos = pos, lm = null;
        break;
      } else {
        var add = sym - 254;
        if (sym > 264) {
          var i = sym - 257, b = fleb[i];
          add = bits(dat, pos, (1 << b) - 1) + fl[i];
          pos += b;
        }
        var d = dm[bits16(dat, pos) & dms], dsym = d >> 4;
        if (!d)
          err(3);
        pos += d & 15;
        var dt = fd[dsym];
        if (dsym > 3) {
          var b = fdeb[dsym];
          dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
        }
        if (pos > tbts) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + 131072);
        var end = bt + add;
        if (bt < dt) {
          var shift = dl - dt, dend = Math.min(dt, end);
          if (shift + bt < 0)
            err(3);
          for (; bt < dend; ++bt)
            buf[bt] = dict[shift + bt];
        }
        for (; bt < end; ++bt)
          buf[bt] = buf[bt - dt];
      }
    }
    st.l = lm, st.p = lpos, st.b = bt, st.f = final;
    if (lm)
      final = 1, st.m = lbt, st.d = dm, st.n = dbt;
  } while (!final);
  return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
};
var et = /* @__PURE__ */ new u8(0);
var zls = function(d, dict) {
  if ((d[0] & 15) != 8 || d[0] >> 4 > 7 || (d[0] << 8 | d[1]) % 31)
    err(6, "invalid zlib data");
  if ((d[1] >> 5 & 1) == 1)
    err(6, "invalid zlib data: " + (d[1] & 32 ? "need" : "unexpected") + " dictionary");
  return (d[1] >> 3 & 4) + 2;
};
function unzlibSync(data, opts) {
  return inflt(data.subarray(zls(data), -4), { i: 2 }, opts, opts);
}
var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
var tds = 0;
try {
  td.decode(et, { stream: true });
  tds = 1;
} catch (e) {
}

const {DataTextureLoader: DataTextureLoader$1,DataUtils: DataUtils$1,FloatType: FloatType$1,HalfFloatType: HalfFloatType$1,LinearFilter: LinearFilter$2,LinearSRGBColorSpace: LinearSRGBColorSpace$4,RedFormat,RGFormat,RGBAFormat} = await importShared('three');

// Referred to the original Industrial Light & Magic OpenEXR implementation and the TinyEXR / Syoyo Fujita
// implementation, so I have preserved their copyright notices.

// /*
// Copyright (c) 2014 - 2017, Syoyo Fujita
// All rights reserved.

// Redistribution and use in source and binary forms, with or without
// modification, are permitted provided that the following conditions are met:
//     * Redistributions of source code must retain the above copyright
//       notice, this list of conditions and the following disclaimer.
//     * Redistributions in binary form must reproduce the above copyright
//       notice, this list of conditions and the following disclaimer in the
//       documentation and/or other materials provided with the distribution.
//     * Neither the name of the Syoyo Fujita nor the
//       names of its contributors may be used to endorse or promote products
//       derived from this software without specific prior written permission.

// THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
// ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
// WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
// DISCLAIMED. IN NO EVENT SHALL <COPYRIGHT HOLDER> BE LIABLE FOR ANY
// DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
// (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
// LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
// ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
// (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
// SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
// */

// // TinyEXR contains some OpenEXR code, which is licensed under ------------

// ///////////////////////////////////////////////////////////////////////////
// //
// // Copyright (c) 2002, Industrial Light & Magic, a division of Lucas
// // Digital Ltd. LLC
// //
// // All rights reserved.
// //
// // Redistribution and use in source and binary forms, with or without
// // modification, are permitted provided that the following conditions are
// // met:
// // *       Redistributions of source code must retain the above copyright
// // notice, this list of conditions and the following disclaimer.
// // *       Redistributions in binary form must reproduce the above
// // copyright notice, this list of conditions and the following disclaimer
// // in the documentation and/or other materials provided with the
// // distribution.
// // *       Neither the name of Industrial Light & Magic nor the names of
// // its contributors may be used to endorse or promote products derived
// // from this software without specific prior written permission.
// //
// // THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
// // "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
// // LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
// // A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
// // OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
// // SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
// // LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
// // DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
// // THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
// // (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
// // OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
// //
// ///////////////////////////////////////////////////////////////////////////

// // End of OpenEXR license -------------------------------------------------


/**
 * A loader for the OpenEXR texture format.
 *
 * `EXRLoader` currently supports uncompressed, ZIP(S), RLE, PIZ, B44/A and DWA/B compression.
 * Supports reading as UnsignedByte, HalfFloat and Float type data texture.
 *
 * ```js
 * const loader = new EXRLoader();
 * const texture = await loader.loadAsync( 'textures/memorial.exr' );
 * ```
 *
 * @augments DataTextureLoader
 * @three_import import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
 */
class EXRLoader extends DataTextureLoader$1 {

	/**
	 * Constructs a new EXR loader.
	 *
	 * @param {LoadingManager} [manager] - The loading manager.
	 */
	constructor( manager ) {

		super( manager );

		/**
		 * The texture type.
		 *
		 * @type {(HalfFloatType|FloatType)}
		 * @default HalfFloatType
		 */
		this.type = HalfFloatType$1;

		/**
		 * Texture output format.
		 *
		 * @type {(RGBAFormat|RGFormat|RedFormat)}
		 * @default RGBAFormat
		 */
		this.outputFormat = RGBAFormat;

		/**
		 * For multi-part EXR files, the index of the part to load.
		 *
		 * @type {number}
		 * @default 0
		 */
		this.part = 0;

	}

	/**
	 * Parses the given EXR texture data.
	 *
	 * @param {ArrayBuffer} buffer - The raw texture data.
	 * @return {DataTextureLoader~TexData} An object representing the parsed texture data.
	 */
	parse( buffer ) {

		const USHORT_RANGE = ( 1 << 16 );
		const BITMAP_SIZE = ( USHORT_RANGE >> 3 );

		const HUF_ENCBITS = 16; // literal (value) bit length
		const HUF_DECBITS = 14; // decoding bit size (>= 8)

		const HUF_ENCSIZE = ( 1 << HUF_ENCBITS ) + 1; // encoding table size
		const HUF_DECSIZE = 1 << HUF_DECBITS; // decoding table size
		const HUF_DECMASK = HUF_DECSIZE - 1;

		const NBITS = 16;
		const A_OFFSET = 1 << ( NBITS - 1 );
		const MOD_MASK = ( 1 << NBITS ) - 1;

		const SHORT_ZEROCODE_RUN = 59;
		const LONG_ZEROCODE_RUN = 63;
		const SHORTEST_LONG_RUN = 2 + LONG_ZEROCODE_RUN - SHORT_ZEROCODE_RUN;

		const ULONG_SIZE = 8;
		const FLOAT32_SIZE = 4;
		const INT32_SIZE = 4;
		const INT16_SIZE = 2;
		const INT8_SIZE = 1;

		const STATIC_HUFFMAN = 0;
		const DEFLATE = 1;

		const UNKNOWN = 0;
		const LOSSY_DCT = 1;
		const RLE = 2;

		const logBase = Math.pow( 2.7182818, 2.2 );

		let b44LogTable = null; // lazily initialized for pLinear B44 channels
		let dwaToLinearTable = null; // lazily initialized for DWA lossy DCT channels

		function reverseLutFromBitmap( bitmap, lut ) {

			let k = 0;

			for ( let i = 0; i < USHORT_RANGE; ++ i ) {

				if ( ( i == 0 ) || ( bitmap[ i >> 3 ] & ( 1 << ( i & 7 ) ) ) ) {

					lut[ k ++ ] = i;

				}

			}

			const n = k - 1;

			while ( k < USHORT_RANGE ) lut[ k ++ ] = 0;

			return n;

		}

		function hufClearDecTable( hdec ) {

			for ( let i = 0; i < HUF_DECSIZE; i ++ ) {

				hdec[ i ] = {};
				hdec[ i ].len = 0;
				hdec[ i ].lit = 0;
				hdec[ i ].p = null;

			}

		}

		const getBitsReturn = { l: 0, c: 0, lc: 0 };

		function getBits( nBits, c, lc, uInt8Array, inOffset ) {

			while ( lc < nBits ) {

				c = ( c << 8 ) | parseUint8Array( uInt8Array, inOffset );
				lc += 8;

			}

			lc -= nBits;

			getBitsReturn.l = ( c >> lc ) & ( ( 1 << nBits ) - 1 );
			getBitsReturn.c = c;
			getBitsReturn.lc = lc;

		}

		const hufTableBuffer = new Array( 59 );

		function hufCanonicalCodeTable( hcode ) {

			for ( let i = 0; i <= 58; ++ i ) hufTableBuffer[ i ] = 0;
			for ( let i = 0; i < HUF_ENCSIZE; ++ i ) hufTableBuffer[ hcode[ i ] ] += 1;

			let c = 0;

			for ( let i = 58; i > 0; -- i ) {

				const nc = ( ( c + hufTableBuffer[ i ] ) >> 1 );
				hufTableBuffer[ i ] = c;
				c = nc;

			}

			for ( let i = 0; i < HUF_ENCSIZE; ++ i ) {

				const l = hcode[ i ];
				if ( l > 0 ) hcode[ i ] = l | ( hufTableBuffer[ l ] ++ << 6 );

			}

		}

		function hufUnpackEncTable( uInt8Array, inOffset, ni, im, iM, hcode ) {

			const p = inOffset;
			let c = 0;
			let lc = 0;

			for ( ; im <= iM; im ++ ) {

				if ( p.value - inOffset.value > ni ) return false;

				getBits( 6, c, lc, uInt8Array, p );

				const l = getBitsReturn.l;
				c = getBitsReturn.c;
				lc = getBitsReturn.lc;

				hcode[ im ] = l;

				if ( l == LONG_ZEROCODE_RUN ) {

					if ( p.value - inOffset.value > ni ) {

						throw new Error( 'THREE.EXRLoader: Something wrong with hufUnpackEncTable' );

					}

					getBits( 8, c, lc, uInt8Array, p );

					let zerun = getBitsReturn.l + SHORTEST_LONG_RUN;
					c = getBitsReturn.c;
					lc = getBitsReturn.lc;

					if ( im + zerun > iM + 1 ) {

						throw new Error( 'THREE.EXRLoader: Something wrong with hufUnpackEncTable' );

					}

					while ( zerun -- ) hcode[ im ++ ] = 0;

					im --;

				} else if ( l >= SHORT_ZEROCODE_RUN ) {

					let zerun = l - SHORT_ZEROCODE_RUN + 2;

					if ( im + zerun > iM + 1 ) {

						throw new Error( 'THREE.EXRLoader: Something wrong with hufUnpackEncTable' );

					}

					while ( zerun -- ) hcode[ im ++ ] = 0;

					im --;

				}

			}

			hufCanonicalCodeTable( hcode );

		}

		function hufLength( code ) {

			return code & 63;

		}

		function hufCode( code ) {

			return code >> 6;

		}

		function hufBuildDecTable( hcode, im, iM, hdecod ) {

			for ( ; im <= iM; im ++ ) {

				const c = hufCode( hcode[ im ] );
				const l = hufLength( hcode[ im ] );

				if ( c >> l ) {

					throw new Error( 'THREE.EXRLoader: Invalid table entry' );

				}

				if ( l > HUF_DECBITS ) {

					const pl = hdecod[ ( c >> ( l - HUF_DECBITS ) ) ];

					if ( pl.len ) {

						throw new Error( 'THREE.EXRLoader: Invalid table entry' );

					}

					pl.lit ++;

					if ( pl.p ) {

						const p = pl.p;
						pl.p = new Array( pl.lit );

						for ( let i = 0; i < pl.lit - 1; ++ i ) {

							pl.p[ i ] = p[ i ];

						}

					} else {

						pl.p = new Array( 1 );

					}

					pl.p[ pl.lit - 1 ] = im;

				} else if ( l ) {

					let plOffset = 0;

					for ( let i = 1 << ( HUF_DECBITS - l ); i > 0; i -- ) {

						const pl = hdecod[ ( c << ( HUF_DECBITS - l ) ) + plOffset ];

						if ( pl.len || pl.p ) {

							throw new Error( 'THREE.EXRLoader: Invalid table entry' );

						}

						pl.len = l;
						pl.lit = im;

						plOffset ++;

					}

				}

			}

			return true;

		}

		const getCharReturn = { c: 0, lc: 0 };

		function getChar( c, lc, uInt8Array, inOffset ) {

			c = ( c << 8 ) | parseUint8Array( uInt8Array, inOffset );
			lc += 8;

			getCharReturn.c = c;
			getCharReturn.lc = lc;

		}

		const getCodeReturn = { c: 0, lc: 0 };

		function getCode( po, rlc, c, lc, uInt8Array, inOffset, outBuffer, outBufferOffset, outBufferEndOffset ) {

			if ( po == rlc ) {

				if ( lc < 8 ) {

					getChar( c, lc, uInt8Array, inOffset );
					c = getCharReturn.c;
					lc = getCharReturn.lc;

				}

				lc -= 8;

				let cs = ( c >> lc );
				cs = new Uint8Array( [ cs ] )[ 0 ];

				if ( outBufferOffset.value + cs > outBufferEndOffset ) {

					return false;

				}

				const s = outBuffer[ outBufferOffset.value - 1 ];

				while ( cs -- > 0 ) {

					outBuffer[ outBufferOffset.value ++ ] = s;

				}

			} else if ( outBufferOffset.value < outBufferEndOffset ) {

				outBuffer[ outBufferOffset.value ++ ] = po;

			} else {

				return false;

			}

			getCodeReturn.c = c;
			getCodeReturn.lc = lc;

		}

		function UInt16( value ) {

			return ( value & 0xFFFF );

		}

		function Int16( value ) {

			const ref = UInt16( value );
			return ( ref > 0x7FFF ) ? ref - 0x10000 : ref;

		}

		const wdec14Return = { a: 0, b: 0 };

		function wdec14( l, h ) {

			const ls = Int16( l );
			const hs = Int16( h );

			const hi = hs;
			const ai = ls + ( hi & 1 ) + ( hi >> 1 );

			const as = ai;
			const bs = ai - hi;

			wdec14Return.a = as;
			wdec14Return.b = bs;

		}

		function wdec16( l, h ) {

			const m = UInt16( l );
			const d = UInt16( h );

			const bb = ( m - ( d >> 1 ) ) & MOD_MASK;
			const aa = ( d + bb - A_OFFSET ) & MOD_MASK;

			wdec14Return.a = aa;
			wdec14Return.b = bb;

		}

		function wav2Decode( buffer, j, nx, ox, ny, oy, mx ) {

			const w14 = mx < ( 1 << 14 );
			const n = ( nx > ny ) ? ny : nx;
			let p = 1;
			let p2;
			let py;

			while ( p <= n ) p <<= 1;

			p >>= 1;
			p2 = p;
			p >>= 1;

			while ( p >= 1 ) {

				py = 0;
				const ey = py + oy * ( ny - p2 );
				const oy1 = oy * p;
				const oy2 = oy * p2;
				const ox1 = ox * p;
				const ox2 = ox * p2;
				let i00, i01, i10, i11;

				for ( ; py <= ey; py += oy2 ) {

					let px = py;
					const ex = py + ox * ( nx - p2 );

					for ( ; px <= ex; px += ox2 ) {

						const p01 = px + ox1;
						const p10 = px + oy1;
						const p11 = p10 + ox1;

						if ( w14 ) {

							wdec14( buffer[ px + j ], buffer[ p10 + j ] );

							i00 = wdec14Return.a;
							i10 = wdec14Return.b;

							wdec14( buffer[ p01 + j ], buffer[ p11 + j ] );

							i01 = wdec14Return.a;
							i11 = wdec14Return.b;

							wdec14( i00, i01 );

							buffer[ px + j ] = wdec14Return.a;
							buffer[ p01 + j ] = wdec14Return.b;

							wdec14( i10, i11 );

							buffer[ p10 + j ] = wdec14Return.a;
							buffer[ p11 + j ] = wdec14Return.b;

						} else {

							wdec16( buffer[ px + j ], buffer[ p10 + j ] );

							i00 = wdec14Return.a;
							i10 = wdec14Return.b;

							wdec16( buffer[ p01 + j ], buffer[ p11 + j ] );

							i01 = wdec14Return.a;
							i11 = wdec14Return.b;

							wdec16( i00, i01 );

							buffer[ px + j ] = wdec14Return.a;
							buffer[ p01 + j ] = wdec14Return.b;

							wdec16( i10, i11 );

							buffer[ p10 + j ] = wdec14Return.a;
							buffer[ p11 + j ] = wdec14Return.b;


						}

					}

					if ( nx & p ) {

						const p10 = px + oy1;

						if ( w14 )
							wdec14( buffer[ px + j ], buffer[ p10 + j ] );
						else
							wdec16( buffer[ px + j ], buffer[ p10 + j ] );

						i00 = wdec14Return.a;
						buffer[ p10 + j ] = wdec14Return.b;

						buffer[ px + j ] = i00;

					}

				}

				if ( ny & p ) {

					let px = py;
					const ex = py + ox * ( nx - p2 );

					for ( ; px <= ex; px += ox2 ) {

						const p01 = px + ox1;

						if ( w14 )
							wdec14( buffer[ px + j ], buffer[ p01 + j ] );
						else
							wdec16( buffer[ px + j ], buffer[ p01 + j ] );

						i00 = wdec14Return.a;
						buffer[ p01 + j ] = wdec14Return.b;

						buffer[ px + j ] = i00;

					}

				}

				p2 = p;
				p >>= 1;

			}

			return py;

		}

		function hufDecode( encodingTable, decodingTable, uInt8Array, inOffset, ni, rlc, no, outBuffer, outOffset ) {

			let c = 0;
			let lc = 0;
			const outBufferEndOffset = no;
			const inOffsetEnd = Math.trunc( inOffset.value + ( ni + 7 ) / 8 );

			while ( inOffset.value < inOffsetEnd ) {

				getChar( c, lc, uInt8Array, inOffset );

				c = getCharReturn.c;
				lc = getCharReturn.lc;

				while ( lc >= HUF_DECBITS ) {

					const index = ( c >> ( lc - HUF_DECBITS ) ) & HUF_DECMASK;
					const pl = decodingTable[ index ];

					if ( pl.len ) {

						lc -= pl.len;

						getCode( pl.lit, rlc, c, lc, uInt8Array, inOffset, outBuffer, outOffset, outBufferEndOffset );

						c = getCodeReturn.c;
						lc = getCodeReturn.lc;

					} else {

						if ( ! pl.p ) {

							throw new Error( 'THREE.EXRLoader: hufDecode issues' );

						}

						let j;

						for ( j = 0; j < pl.lit; j ++ ) {

							const l = hufLength( encodingTable[ pl.p[ j ] ] );

							while ( lc < l && inOffset.value < inOffsetEnd ) {

								getChar( c, lc, uInt8Array, inOffset );

								c = getCharReturn.c;
								lc = getCharReturn.lc;

							}

							if ( lc >= l ) {

								if ( hufCode( encodingTable[ pl.p[ j ] ] ) == ( ( c >> ( lc - l ) ) & ( ( 1 << l ) - 1 ) ) ) {

									lc -= l;

									getCode( pl.p[ j ], rlc, c, lc, uInt8Array, inOffset, outBuffer, outOffset, outBufferEndOffset );

									c = getCodeReturn.c;
									lc = getCodeReturn.lc;

									break;

								}

							}

						}

						if ( j == pl.lit ) {

							throw new Error( 'THREE.EXRLoader: hufDecode issues' );

						}

					}

				}

			}

			const i = ( 8 - ni ) & 7;

			c >>= i;
			lc -= i;

			while ( lc > 0 ) {

				const pl = decodingTable[ ( c << ( HUF_DECBITS - lc ) ) & HUF_DECMASK ];

				if ( pl.len ) {

					lc -= pl.len;

					getCode( pl.lit, rlc, c, lc, uInt8Array, inOffset, outBuffer, outOffset, outBufferEndOffset );

					c = getCodeReturn.c;
					lc = getCodeReturn.lc;

				} else {

					throw new Error( 'THREE.EXRLoader: hufDecode issues' );

				}

			}

			return true;

		}

		function hufUncompress( uInt8Array, inDataView, inOffset, nCompressed, outBuffer, nRaw ) {

			const outOffset = { value: 0 };
			const initialInOffset = inOffset.value;

			const im = parseUint32( inDataView, inOffset );
			const iM = parseUint32( inDataView, inOffset );

			inOffset.value += 4;

			const nBits = parseUint32( inDataView, inOffset );

			inOffset.value += 4;

			if ( im < 0 || im >= HUF_ENCSIZE || iM < 0 || iM >= HUF_ENCSIZE ) {

				throw new Error( 'THREE.EXRLoader: Something wrong with HUF_ENCSIZE' );

			}

			const freq = new Array( HUF_ENCSIZE );
			const hdec = new Array( HUF_DECSIZE );

			hufClearDecTable( hdec );

			const ni = nCompressed - ( inOffset.value - initialInOffset );

			hufUnpackEncTable( uInt8Array, inOffset, ni, im, iM, freq );

			if ( nBits > 8 * ( nCompressed - ( inOffset.value - initialInOffset ) ) ) {

				throw new Error( 'THREE.EXRLoader: Something wrong with hufUncompress' );

			}

			hufBuildDecTable( freq, im, iM, hdec );

			hufDecode( freq, hdec, uInt8Array, inOffset, nBits, iM, nRaw, outBuffer, outOffset );

		}

		function applyLut( lut, data, nData ) {

			for ( let i = 0; i < nData; ++ i ) {

				data[ i ] = lut[ data[ i ] ];

			}

		}

		function predictor( source ) {

			for ( let t = 1; t < source.length; t ++ ) {

				const d = source[ t - 1 ] + source[ t ] - 128;
				source[ t ] = d;

			}

		}

		function interleaveScalar( source, out ) {

			let t1 = 0;
			let t2 = Math.floor( ( source.length + 1 ) / 2 );
			let s = 0;
			const stop = source.length - 1;

			while ( true ) {

				if ( s > stop ) break;
				out[ s ++ ] = source[ t1 ++ ];

				if ( s > stop ) break;
				out[ s ++ ] = source[ t2 ++ ];

			}

		}

		function decodeRunLength( source ) {

			let size = source.byteLength;
			const out = new Array();
			let p = 0;

			const reader = new DataView( source );

			while ( size > 0 ) {

				const l = reader.getInt8( p ++ );

				if ( l < 0 ) {

					const count = - l;
					size -= count + 1;

					for ( let i = 0; i < count; i ++ ) {

						out.push( reader.getUint8( p ++ ) );

					}


				} else {

					const count = l;
					size -= 2;

					const value = reader.getUint8( p ++ );

					for ( let i = 0; i < count + 1; i ++ ) {

						out.push( value );

					}

				}

			}

			return out;

		}

		function lossyDctDecode( cscSet, rowPtrs, channelData, acBuffer, dcBuffer, outBuffer ) {

			let dataView = new DataView( outBuffer.buffer );

			const width = channelData[ cscSet.idx[ 0 ] ].width;
			const height = channelData[ cscSet.idx[ 0 ] ].height;

			const numComp = 3;

			const numFullBlocksX = Math.floor( width / 8.0 );
			const numBlocksX = Math.ceil( width / 8.0 );
			const numBlocksY = Math.ceil( height / 8.0 );
			const leftoverX = width - ( numBlocksX - 1 ) * 8;
			const leftoverY = height - ( numBlocksY - 1 ) * 8;

			const currAcComp = { value: 0 };
			const currDcComp = new Array( numComp );
			const dctData = new Array( numComp );
			const halfZigBlock = new Array( numComp );
			const rowBlock = new Array( numComp );
			const rowOffsets = new Array( numComp );

			for ( let comp = 0; comp < numComp; ++ comp ) {

				rowOffsets[ comp ] = rowPtrs[ cscSet.idx[ comp ] ];
				currDcComp[ comp ] = ( comp < 1 ) ? 0 : currDcComp[ comp - 1 ] + numBlocksX * numBlocksY;
				dctData[ comp ] = new Float32Array( 64 );
				halfZigBlock[ comp ] = new Uint16Array( 64 );
				rowBlock[ comp ] = new Uint16Array( numBlocksX * 64 );

			}

			for ( let blocky = 0; blocky < numBlocksY; ++ blocky ) {

				let maxY = 8;

				if ( blocky == numBlocksY - 1 )
					maxY = leftoverY;

				let maxX = 8;

				for ( let blockx = 0; blockx < numBlocksX; ++ blockx ) {

					if ( blockx == numBlocksX - 1 )
						maxX = leftoverX;

					for ( let comp = 0; comp < numComp; ++ comp ) {

						halfZigBlock[ comp ].fill( 0 );

						// set block DC component
						halfZigBlock[ comp ][ 0 ] = dcBuffer[ currDcComp[ comp ] ++ ];
						// set block AC components
						unRleAC( currAcComp, acBuffer, halfZigBlock[ comp ] );

						// UnZigZag block to float
						unZigZag( halfZigBlock[ comp ], dctData[ comp ] );
						// decode float dct
						dctInverse( dctData[ comp ] );

					}

					{

						csc709Inverse( dctData );

					}

					for ( let comp = 0; comp < numComp; ++ comp ) {

						convertToHalf( dctData[ comp ], rowBlock[ comp ], blockx * 64 );

					}

				} // blockx

				let offset = 0;

				for ( let comp = 0; comp < numComp; ++ comp ) {

					const type = channelData[ cscSet.idx[ comp ] ].type;

					for ( let y = 8 * blocky; y < 8 * blocky + maxY; ++ y ) {

						offset = rowOffsets[ comp ][ y ];

						for ( let blockx = 0; blockx < numFullBlocksX; ++ blockx ) {

							const src = blockx * 64 + ( ( y & 0x7 ) * 8 );

							dataView.setUint16( offset + 0 * INT16_SIZE * type, rowBlock[ comp ][ src + 0 ], true );
							dataView.setUint16( offset + 1 * INT16_SIZE * type, rowBlock[ comp ][ src + 1 ], true );
							dataView.setUint16( offset + 2 * INT16_SIZE * type, rowBlock[ comp ][ src + 2 ], true );
							dataView.setUint16( offset + 3 * INT16_SIZE * type, rowBlock[ comp ][ src + 3 ], true );

							dataView.setUint16( offset + 4 * INT16_SIZE * type, rowBlock[ comp ][ src + 4 ], true );
							dataView.setUint16( offset + 5 * INT16_SIZE * type, rowBlock[ comp ][ src + 5 ], true );
							dataView.setUint16( offset + 6 * INT16_SIZE * type, rowBlock[ comp ][ src + 6 ], true );
							dataView.setUint16( offset + 7 * INT16_SIZE * type, rowBlock[ comp ][ src + 7 ], true );

							offset += 8 * INT16_SIZE * type;

						}

					}

					// handle partial X blocks
					if ( numFullBlocksX != numBlocksX ) {

						for ( let y = 8 * blocky; y < 8 * blocky + maxY; ++ y ) {

							const offset = rowOffsets[ comp ][ y ] + 8 * numFullBlocksX * INT16_SIZE * type;
							const src = numFullBlocksX * 64 + ( ( y & 0x7 ) * 8 );

							for ( let x = 0; x < maxX; ++ x ) {

								dataView.setUint16( offset + x * INT16_SIZE * type, rowBlock[ comp ][ src + x ], true );

							}

						}

					}

				} // comp

			} // blocky

			const halfRow = new Uint16Array( width );
			dataView = new DataView( outBuffer.buffer );

			// convert channels back to float, if needed
			for ( let comp = 0; comp < numComp; ++ comp ) {

				channelData[ cscSet.idx[ comp ] ].decoded = true;
				const type = channelData[ cscSet.idx[ comp ] ].type;

				if ( channelData[ comp ].type != 2 ) continue;

				for ( let y = 0; y < height; ++ y ) {

					const offset = rowOffsets[ comp ][ y ];

					for ( let x = 0; x < width; ++ x ) {

						halfRow[ x ] = dataView.getUint16( offset + x * INT16_SIZE * type, true );

					}

					for ( let x = 0; x < width; ++ x ) {

						dataView.setFloat32( offset + x * INT16_SIZE * type, DataUtils$1.fromHalfFloat( halfRow[ x ] ), true );

					}

				}

			}

		}

		function lossyDctChannelDecode( channelIndex, rowPtrs, channelData, acBuffer, dcBuffer, outBuffer ) {

			const dataView = new DataView( outBuffer.buffer );
			const cd = channelData[ channelIndex ];
			const width = cd.width;
			const height = cd.height;

			const numBlocksX = Math.ceil( width / 8.0 );
			const numBlocksY = Math.ceil( height / 8.0 );
			const numFullBlocksX = Math.floor( width / 8.0 );
			const leftoverX = width - ( numBlocksX - 1 ) * 8;
			const leftoverY = height - ( numBlocksY - 1 ) * 8;

			const currAcComp = { value: 0 };
			let currDcComp = 0;
			const dctData = new Float32Array( 64 );
			const halfZigBlock = new Uint16Array( 64 );
			const rowBlock = new Uint16Array( numBlocksX * 64 );

			for ( let blocky = 0; blocky < numBlocksY; ++ blocky ) {

				let maxY = 8;

				if ( blocky == numBlocksY - 1 ) maxY = leftoverY;

				for ( let blockx = 0; blockx < numBlocksX; ++ blockx ) {

					halfZigBlock.fill( 0 );
					halfZigBlock[ 0 ] = dcBuffer[ currDcComp ++ ];
					unRleAC( currAcComp, acBuffer, halfZigBlock );
					unZigZag( halfZigBlock, dctData );
					dctInverse( dctData );
					convertToHalf( dctData, rowBlock, blockx * 64 );

				}

				// Write decoded data to output buffer
				for ( let y = 8 * blocky; y < 8 * blocky + maxY; ++ y ) {

					let offset = rowPtrs[ channelIndex ][ y ];

					for ( let blockx = 0; blockx < numFullBlocksX; ++ blockx ) {

						const src = blockx * 64 + ( ( y & 0x7 ) * 8 );

						for ( let x = 0; x < 8; ++ x ) {

							dataView.setUint16( offset + x * INT16_SIZE * cd.type, rowBlock[ src + x ], true );

						}

						offset += 8 * INT16_SIZE * cd.type;

					}

					if ( numBlocksX != numFullBlocksX ) {

						const src = numFullBlocksX * 64 + ( ( y & 0x7 ) * 8 );

						for ( let x = 0; x < leftoverX; ++ x ) {

							dataView.setUint16( offset + x * INT16_SIZE * cd.type, rowBlock[ src + x ], true );

						}

					}

				}

			}

			cd.decoded = true;

		}

		function unRleAC( currAcComp, acBuffer, halfZigBlock ) {

			let acValue;
			let dctComp = 1;

			while ( dctComp < 64 ) {

				acValue = acBuffer[ currAcComp.value ];

				if ( acValue == 0xff00 ) {

					dctComp = 64;

				} else if ( acValue >> 8 == 0xff ) {

					dctComp += acValue & 0xff;

				} else {

					halfZigBlock[ dctComp ] = acValue;
					dctComp ++;

				}

				currAcComp.value ++;

			}

		}

		function unZigZag( src, dst ) {

			dst[ 0 ] = DataUtils$1.fromHalfFloat( src[ 0 ] );
			dst[ 1 ] = DataUtils$1.fromHalfFloat( src[ 1 ] );
			dst[ 2 ] = DataUtils$1.fromHalfFloat( src[ 5 ] );
			dst[ 3 ] = DataUtils$1.fromHalfFloat( src[ 6 ] );
			dst[ 4 ] = DataUtils$1.fromHalfFloat( src[ 14 ] );
			dst[ 5 ] = DataUtils$1.fromHalfFloat( src[ 15 ] );
			dst[ 6 ] = DataUtils$1.fromHalfFloat( src[ 27 ] );
			dst[ 7 ] = DataUtils$1.fromHalfFloat( src[ 28 ] );
			dst[ 8 ] = DataUtils$1.fromHalfFloat( src[ 2 ] );
			dst[ 9 ] = DataUtils$1.fromHalfFloat( src[ 4 ] );

			dst[ 10 ] = DataUtils$1.fromHalfFloat( src[ 7 ] );
			dst[ 11 ] = DataUtils$1.fromHalfFloat( src[ 13 ] );
			dst[ 12 ] = DataUtils$1.fromHalfFloat( src[ 16 ] );
			dst[ 13 ] = DataUtils$1.fromHalfFloat( src[ 26 ] );
			dst[ 14 ] = DataUtils$1.fromHalfFloat( src[ 29 ] );
			dst[ 15 ] = DataUtils$1.fromHalfFloat( src[ 42 ] );
			dst[ 16 ] = DataUtils$1.fromHalfFloat( src[ 3 ] );
			dst[ 17 ] = DataUtils$1.fromHalfFloat( src[ 8 ] );
			dst[ 18 ] = DataUtils$1.fromHalfFloat( src[ 12 ] );
			dst[ 19 ] = DataUtils$1.fromHalfFloat( src[ 17 ] );

			dst[ 20 ] = DataUtils$1.fromHalfFloat( src[ 25 ] );
			dst[ 21 ] = DataUtils$1.fromHalfFloat( src[ 30 ] );
			dst[ 22 ] = DataUtils$1.fromHalfFloat( src[ 41 ] );
			dst[ 23 ] = DataUtils$1.fromHalfFloat( src[ 43 ] );
			dst[ 24 ] = DataUtils$1.fromHalfFloat( src[ 9 ] );
			dst[ 25 ] = DataUtils$1.fromHalfFloat( src[ 11 ] );
			dst[ 26 ] = DataUtils$1.fromHalfFloat( src[ 18 ] );
			dst[ 27 ] = DataUtils$1.fromHalfFloat( src[ 24 ] );
			dst[ 28 ] = DataUtils$1.fromHalfFloat( src[ 31 ] );
			dst[ 29 ] = DataUtils$1.fromHalfFloat( src[ 40 ] );

			dst[ 30 ] = DataUtils$1.fromHalfFloat( src[ 44 ] );
			dst[ 31 ] = DataUtils$1.fromHalfFloat( src[ 53 ] );
			dst[ 32 ] = DataUtils$1.fromHalfFloat( src[ 10 ] );
			dst[ 33 ] = DataUtils$1.fromHalfFloat( src[ 19 ] );
			dst[ 34 ] = DataUtils$1.fromHalfFloat( src[ 23 ] );
			dst[ 35 ] = DataUtils$1.fromHalfFloat( src[ 32 ] );
			dst[ 36 ] = DataUtils$1.fromHalfFloat( src[ 39 ] );
			dst[ 37 ] = DataUtils$1.fromHalfFloat( src[ 45 ] );
			dst[ 38 ] = DataUtils$1.fromHalfFloat( src[ 52 ] );
			dst[ 39 ] = DataUtils$1.fromHalfFloat( src[ 54 ] );

			dst[ 40 ] = DataUtils$1.fromHalfFloat( src[ 20 ] );
			dst[ 41 ] = DataUtils$1.fromHalfFloat( src[ 22 ] );
			dst[ 42 ] = DataUtils$1.fromHalfFloat( src[ 33 ] );
			dst[ 43 ] = DataUtils$1.fromHalfFloat( src[ 38 ] );
			dst[ 44 ] = DataUtils$1.fromHalfFloat( src[ 46 ] );
			dst[ 45 ] = DataUtils$1.fromHalfFloat( src[ 51 ] );
			dst[ 46 ] = DataUtils$1.fromHalfFloat( src[ 55 ] );
			dst[ 47 ] = DataUtils$1.fromHalfFloat( src[ 60 ] );
			dst[ 48 ] = DataUtils$1.fromHalfFloat( src[ 21 ] );
			dst[ 49 ] = DataUtils$1.fromHalfFloat( src[ 34 ] );

			dst[ 50 ] = DataUtils$1.fromHalfFloat( src[ 37 ] );
			dst[ 51 ] = DataUtils$1.fromHalfFloat( src[ 47 ] );
			dst[ 52 ] = DataUtils$1.fromHalfFloat( src[ 50 ] );
			dst[ 53 ] = DataUtils$1.fromHalfFloat( src[ 56 ] );
			dst[ 54 ] = DataUtils$1.fromHalfFloat( src[ 59 ] );
			dst[ 55 ] = DataUtils$1.fromHalfFloat( src[ 61 ] );
			dst[ 56 ] = DataUtils$1.fromHalfFloat( src[ 35 ] );
			dst[ 57 ] = DataUtils$1.fromHalfFloat( src[ 36 ] );
			dst[ 58 ] = DataUtils$1.fromHalfFloat( src[ 48 ] );
			dst[ 59 ] = DataUtils$1.fromHalfFloat( src[ 49 ] );

			dst[ 60 ] = DataUtils$1.fromHalfFloat( src[ 57 ] );
			dst[ 61 ] = DataUtils$1.fromHalfFloat( src[ 58 ] );
			dst[ 62 ] = DataUtils$1.fromHalfFloat( src[ 62 ] );
			dst[ 63 ] = DataUtils$1.fromHalfFloat( src[ 63 ] );

		}

		function dctInverse( data ) {

			const a = 0.5 * Math.cos( 3.14159 / 4.0 );
			const b = 0.5 * Math.cos( 3.14159 / 16.0 );
			const c = 0.5 * Math.cos( 3.14159 / 8.0 );
			const d = 0.5 * Math.cos( 3.0 * 3.14159 / 16.0 );
			const e = 0.5 * Math.cos( 5.0 * 3.14159 / 16.0 );
			const f = 0.5 * Math.cos( 3.0 * 3.14159 / 8.0 );
			const g = 0.5 * Math.cos( 7.0 * 3.14159 / 16.0 );

			const alpha = new Array( 4 );
			const beta = new Array( 4 );
			const theta = new Array( 4 );
			const gamma = new Array( 4 );

			for ( let row = 0; row < 8; ++ row ) {

				const rowPtr = row * 8;

				alpha[ 0 ] = c * data[ rowPtr + 2 ];
				alpha[ 1 ] = f * data[ rowPtr + 2 ];
				alpha[ 2 ] = c * data[ rowPtr + 6 ];
				alpha[ 3 ] = f * data[ rowPtr + 6 ];

				beta[ 0 ] = b * data[ rowPtr + 1 ] + d * data[ rowPtr + 3 ] + e * data[ rowPtr + 5 ] + g * data[ rowPtr + 7 ];
				beta[ 1 ] = d * data[ rowPtr + 1 ] - g * data[ rowPtr + 3 ] - b * data[ rowPtr + 5 ] - e * data[ rowPtr + 7 ];
				beta[ 2 ] = e * data[ rowPtr + 1 ] - b * data[ rowPtr + 3 ] + g * data[ rowPtr + 5 ] + d * data[ rowPtr + 7 ];
				beta[ 3 ] = g * data[ rowPtr + 1 ] - e * data[ rowPtr + 3 ] + d * data[ rowPtr + 5 ] - b * data[ rowPtr + 7 ];

				theta[ 0 ] = a * ( data[ rowPtr + 0 ] + data[ rowPtr + 4 ] );
				theta[ 3 ] = a * ( data[ rowPtr + 0 ] - data[ rowPtr + 4 ] );
				theta[ 1 ] = alpha[ 0 ] + alpha[ 3 ];
				theta[ 2 ] = alpha[ 1 ] - alpha[ 2 ];

				gamma[ 0 ] = theta[ 0 ] + theta[ 1 ];
				gamma[ 1 ] = theta[ 3 ] + theta[ 2 ];
				gamma[ 2 ] = theta[ 3 ] - theta[ 2 ];
				gamma[ 3 ] = theta[ 0 ] - theta[ 1 ];

				data[ rowPtr + 0 ] = gamma[ 0 ] + beta[ 0 ];
				data[ rowPtr + 1 ] = gamma[ 1 ] + beta[ 1 ];
				data[ rowPtr + 2 ] = gamma[ 2 ] + beta[ 2 ];
				data[ rowPtr + 3 ] = gamma[ 3 ] + beta[ 3 ];

				data[ rowPtr + 4 ] = gamma[ 3 ] - beta[ 3 ];
				data[ rowPtr + 5 ] = gamma[ 2 ] - beta[ 2 ];
				data[ rowPtr + 6 ] = gamma[ 1 ] - beta[ 1 ];
				data[ rowPtr + 7 ] = gamma[ 0 ] - beta[ 0 ];

			}

			for ( let column = 0; column < 8; ++ column ) {

				alpha[ 0 ] = c * data[ 16 + column ];
				alpha[ 1 ] = f * data[ 16 + column ];
				alpha[ 2 ] = c * data[ 48 + column ];
				alpha[ 3 ] = f * data[ 48 + column ];

				beta[ 0 ] = b * data[ 8 + column ] + d * data[ 24 + column ] + e * data[ 40 + column ] + g * data[ 56 + column ];
				beta[ 1 ] = d * data[ 8 + column ] - g * data[ 24 + column ] - b * data[ 40 + column ] - e * data[ 56 + column ];
				beta[ 2 ] = e * data[ 8 + column ] - b * data[ 24 + column ] + g * data[ 40 + column ] + d * data[ 56 + column ];
				beta[ 3 ] = g * data[ 8 + column ] - e * data[ 24 + column ] + d * data[ 40 + column ] - b * data[ 56 + column ];

				theta[ 0 ] = a * ( data[ column ] + data[ 32 + column ] );
				theta[ 3 ] = a * ( data[ column ] - data[ 32 + column ] );

				theta[ 1 ] = alpha[ 0 ] + alpha[ 3 ];
				theta[ 2 ] = alpha[ 1 ] - alpha[ 2 ];

				gamma[ 0 ] = theta[ 0 ] + theta[ 1 ];
				gamma[ 1 ] = theta[ 3 ] + theta[ 2 ];
				gamma[ 2 ] = theta[ 3 ] - theta[ 2 ];
				gamma[ 3 ] = theta[ 0 ] - theta[ 1 ];

				data[ 0 + column ] = gamma[ 0 ] + beta[ 0 ];
				data[ 8 + column ] = gamma[ 1 ] + beta[ 1 ];
				data[ 16 + column ] = gamma[ 2 ] + beta[ 2 ];
				data[ 24 + column ] = gamma[ 3 ] + beta[ 3 ];

				data[ 32 + column ] = gamma[ 3 ] - beta[ 3 ];
				data[ 40 + column ] = gamma[ 2 ] - beta[ 2 ];
				data[ 48 + column ] = gamma[ 1 ] - beta[ 1 ];
				data[ 56 + column ] = gamma[ 0 ] - beta[ 0 ];

			}

		}

		function csc709Inverse( data ) {

			for ( let i = 0; i < 64; ++ i ) {

				const y = data[ 0 ][ i ];
				const cb = data[ 1 ][ i ];
				const cr = data[ 2 ][ i ];

				data[ 0 ][ i ] = y + 1.5747 * cr;
				data[ 1 ][ i ] = y - 0.1873 * cb - 0.4682 * cr;
				data[ 2 ][ i ] = y + 1.8556 * cb;

			}

		}

		const _f32 = new Float32Array( 1 );
		const _u32 = new Uint32Array( _f32.buffer );

		// float -> half bits with round-to-nearest-even, like Imath's float_to_half
		// (DataUtils.toHalfFloat truncates, which is what put DWA output 1-5 ulp off OpenEXR).
		function floatToHalfBits( f ) {

			_f32[ 0 ] = f;
			const x = _u32[ 0 ];
			const sign = ( x >>> 16 ) & 0x8000;
			const a = x & 0x7fffffff;

			if ( a >= 0x47800000 ) return sign | ( a > 0x7f800000 ? 0x7e00 : 0x7c00 ); // overflow, Inf, NaN

			if ( a < 0x38800000 ) { // subnormal or zero in half

				_f32[ 0 ] = Math.abs( f ) + 0.5; // 0.5 = 2^-1: forces rounding to a 2^-24 grid
				return sign | ( _u32[ 0 ] - 0x3f000000 );

			}

			const r = a + 0xfff + ( ( a >>> 13 ) & 1 );
			return sign | ( ( r - 0x38000000 ) >>> 13 );

		}

		function convertToHalf( src, dst, idx ) {

			if ( dwaToLinearTable === null ) {

				// Mirrors OpenEXR dwaLookups.cpp: gamma 2.2 below 1, log curve above,
				// applied to the half bits after rounding so results match bit for bit.

				dwaToLinearTable = new Uint16Array( 65536 );

				for ( let i = 1; i < 65536; ++ i ) {

					if ( ( i & 0x7c00 ) === 0x7c00 ) continue; // NaN / Inf -> 0

					const h = DataUtils$1.fromHalfFloat( i );
					const v = Math.abs( h );
					const linear = v <= 1 ? Math.pow( v, 2.2 ) : Math.pow( logBase, v - 1 );

					dwaToLinearTable[ i ] = floatToHalfBits( h < 0 ? - linear : linear );

				}

			}

			for ( let i = 0; i < 64; ++ i ) {

				dst[ idx + i ] = dwaToLinearTable[ floatToHalfBits( src[ i ] ) ];

			}

		}

		function uncompressRAW( info ) {

			return new DataView( info.array.buffer, info.offset.value, info.size );

		}

		function uncompressRLE( info ) {

			const compressed = info.viewer.buffer.slice( info.offset.value, info.offset.value + info.size );

			const rawBuffer = new Uint8Array( decodeRunLength( compressed ) );
			const tmpBuffer = new Uint8Array( rawBuffer.length );

			predictor( rawBuffer ); // revert predictor

			interleaveScalar( rawBuffer, tmpBuffer ); // interleave pixels

			return new DataView( tmpBuffer.buffer );

		}

		function uncompressZIP( info ) {

			const compressed = info.array.slice( info.offset.value, info.offset.value + info.size );

			const rawBuffer = unzlibSync( compressed );
			const tmpBuffer = new Uint8Array( rawBuffer.length );

			predictor( rawBuffer ); // revert predictor

			interleaveScalar( rawBuffer, tmpBuffer ); // interleave pixels

			return new DataView( tmpBuffer.buffer );

		}

		function uncompressPIZ( info ) {

			const inDataView = info.viewer;
			const inOffset = { value: info.offset.value };

			const outBuffer = new Uint16Array( info.columns * info.lines * ( info.inputChannels.length * info.type ) );
			const bitmap = new Uint8Array( BITMAP_SIZE );

			// Setup channel info
			let outBufferEnd = 0;
			const pizChannelData = new Array( info.inputChannels.length );
			for ( let i = 0, il = info.inputChannels.length; i < il; i ++ ) {

				pizChannelData[ i ] = {};
				pizChannelData[ i ][ 'start' ] = outBufferEnd;
				pizChannelData[ i ][ 'end' ] = pizChannelData[ i ][ 'start' ];
				pizChannelData[ i ][ 'nx' ] = info.columns;
				pizChannelData[ i ][ 'ny' ] = info.lines;
				pizChannelData[ i ][ 'size' ] = info.type;

				outBufferEnd += pizChannelData[ i ].nx * pizChannelData[ i ].ny * pizChannelData[ i ].size;

			}

			// Read range compression data

			const minNonZero = parseUint16( inDataView, inOffset );
			const maxNonZero = parseUint16( inDataView, inOffset );

			if ( maxNonZero >= BITMAP_SIZE ) {

				throw new Error( 'THREE.EXRLoader: Something is wrong with PIZ_COMPRESSION BITMAP_SIZE' );

			}

			if ( minNonZero <= maxNonZero ) {

				for ( let i = 0; i < maxNonZero - minNonZero + 1; i ++ ) {

					bitmap[ i + minNonZero ] = parseUint8( inDataView, inOffset );

				}

			}

			// Reverse LUT
			const lut = new Uint16Array( USHORT_RANGE );
			const maxValue = reverseLutFromBitmap( bitmap, lut );

			const length = parseUint32( inDataView, inOffset );

			// Huffman decoding
			hufUncompress( info.array, inDataView, inOffset, length, outBuffer, outBufferEnd );

			// Wavelet decoding
			for ( let i = 0; i < info.inputChannels.length; ++ i ) {

				const cd = pizChannelData[ i ];

				for ( let j = 0; j < pizChannelData[ i ].size; ++ j ) {

					wav2Decode(
						outBuffer,
						cd.start + j,
						cd.nx,
						cd.size,
						cd.ny,
						cd.nx * cd.size,
						maxValue
					);

				}

			}

			// Expand the pixel data to their original range
			applyLut( lut, outBuffer, outBufferEnd );

			// Rearrange the pixel data into the format expected by the caller.
			let tmpOffset = 0;
			const tmpBuffer = new Uint8Array( outBuffer.buffer.byteLength );
			for ( let y = 0; y < info.lines; y ++ ) {

				for ( let c = 0; c < info.inputChannels.length; c ++ ) {

					const cd = pizChannelData[ c ];

					const n = cd.nx * cd.size;
					const cp = new Uint8Array( outBuffer.buffer, cd.end * INT16_SIZE, n * INT16_SIZE );

					tmpBuffer.set( cp, tmpOffset );
					tmpOffset += n * INT16_SIZE;
					cd.end += n;

				}

			}

			return new DataView( tmpBuffer.buffer );

		}

		function uncompressPXR( info ) {

			const compressed = info.array.slice( info.offset.value, info.offset.value + info.size );

			const rawBuffer = unzlibSync( compressed );

			const byteSize = info.inputChannels.length * info.lines * info.columns * info.totalBytes;
			const tmpBuffer = new ArrayBuffer( byteSize );
			const viewer = new DataView( tmpBuffer );

			let tmpBufferEnd = 0;
			let writePtr = 0;
			const ptr = new Array( 4 );

			for ( let y = 0; y < info.lines; y ++ ) {

				for ( let c = 0; c < info.inputChannels.length; c ++ ) {

					let pixel = 0;

					const type = info.inputChannels[ c ].pixelType;
					switch ( type ) {

						case 1:

							ptr[ 0 ] = tmpBufferEnd;
							ptr[ 1 ] = ptr[ 0 ] + info.columns;
							tmpBufferEnd = ptr[ 1 ] + info.columns;

							for ( let j = 0; j < info.columns; ++ j ) {

								const diff = ( rawBuffer[ ptr[ 0 ] ++ ] << 8 ) | rawBuffer[ ptr[ 1 ] ++ ];

								pixel += diff;

								viewer.setUint16( writePtr, pixel, true );
								writePtr += 2;

							}

							break;

						case 2:

							ptr[ 0 ] = tmpBufferEnd;
							ptr[ 1 ] = ptr[ 0 ] + info.columns;
							ptr[ 2 ] = ptr[ 1 ] + info.columns;
							tmpBufferEnd = ptr[ 2 ] + info.columns;

							for ( let j = 0; j < info.columns; ++ j ) {

								const diff = ( rawBuffer[ ptr[ 0 ] ++ ] << 24 ) | ( rawBuffer[ ptr[ 1 ] ++ ] << 16 ) | ( rawBuffer[ ptr[ 2 ] ++ ] << 8 );

								pixel += diff;

								viewer.setUint32( writePtr, pixel, true );
								writePtr += 4;

							}

							break;

					}

				}

			}

			return viewer;

		}

		function uncompressB44( info ) {

			const src = info.array;
			let srcOffset = info.offset.value;

			const width = info.columns;
			const height = info.lines;
			const channels = info.inputChannels;
			const totalBytes = info.totalBytes;

			// B44A allows 3-byte flat blocks; B44 always uses 14-byte blocks
			const isB44A = EXRHeader.compression === 'B44A_COMPRESSION';

			// Output buffer organised as:
			// for each scanline y: [ ch0 pixels (w×2 bytes) | ch1 pixels | … ]
			const outBuffer = new Uint8Array( height * width * totalBytes );

			// Reusable 4×4 block buffer
			const block = new Uint16Array( 16 );

			// chByteOffset mirrors channelByteOffsets accumulation in setupDecoder
			let chByteOffset = 0;

			for ( let c = 0; c < channels.length; c ++ ) {

				const channel = channels[ c ];
				const pixelSize = channel.pixelType * 2; // HALF=2, FLOAT=4

				// Effective dimensions for this channel (subsampled channels are smaller)
				const chanWidth = Math.ceil( width / channel.xSampling );
				const chanHeight = Math.ceil( height / channel.ySampling );
				const isFullRes = channel.xSampling === 1 && channel.ySampling === 1;

				if ( channel.pixelType !== 1 ) {

					// Non-HALF channels are stored raw, scanline by scanline
					for ( let y = 0; y < chanHeight; y ++ ) {

						if ( isFullRes ) {

							const lineBase = y * width * totalBytes + chByteOffset * width;
							for ( let x = 0; x < chanWidth * pixelSize; x ++ ) {

								outBuffer[ lineBase + x ] = src[ srcOffset ++ ];

							}

						} else {

							srcOffset += chanWidth * pixelSize;

						}

					}

					chByteOffset += pixelSize;
					continue;

				}

				// HALF channel — process 4×4 blocks at effective channel dimensions
				const numBlocksX = Math.ceil( chanWidth / 4 );
				const numBlocksY = Math.ceil( chanHeight / 4 );

				for ( let by = 0; by < numBlocksY; by ++ ) {

					for ( let bx = 0; bx < numBlocksX; bx ++ ) {

						// B44A only: flat-block when shift ≥ 13 (byte[2] ≥ 52)
						if ( isB44A && src[ srcOffset + 2 ] >= 52 ) {

							// 3-byte flat block — all 16 pixels share one value
							const t = ( src[ srcOffset ] << 8 ) | src[ srcOffset + 1 ];
							const h = ( t & 0x8000 ) ? ( t & 0x7fff ) : ( ( ~ t ) & 0xffff );
							block.fill( h );
							srcOffset += 3;

						} else {

							// 14-byte B44 block
							const s0 = ( src[ srcOffset ] << 8 ) | src[ srcOffset + 1 ];
							const shift = src[ srcOffset + 2 ] >> 2;
							const bias = 0x20 << shift;

							// Reconstruct 16 ordered-magnitude values from 6-bit running deltas.
							// Prediction structure (row = 4 pixels wide):
							//   column 0 top-to-bottom: s0 → s4 → s8  → s12
							//   then row-wise:          s0 → s1 → s2  → s3
							//                           s4 → s5 → s6  → s7  etc.

							const s4 = ( s0 + ( ( ( src[ srcOffset + 2 ] << 4 ) | ( src[ srcOffset + 3 ] >> 4 ) ) & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;
							const s8 = ( s4 + ( ( ( src[ srcOffset + 3 ] << 2 ) | ( src[ srcOffset + 4 ] >> 6 ) ) & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;
							const s12 = ( s8 + ( src[ srcOffset + 4 ] & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;

							const s1 = ( s0 + ( ( src[ srcOffset + 5 ] >> 2 ) & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;
							const s5 = ( s4 + ( ( ( src[ srcOffset + 5 ] << 4 ) | ( src[ srcOffset + 6 ] >> 4 ) ) & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;
							const s9 = ( s8 + ( ( ( src[ srcOffset + 6 ] << 2 ) | ( src[ srcOffset + 7 ] >> 6 ) ) & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;
							const s13 = ( s12 + ( src[ srcOffset + 7 ] & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;

							const s2 = ( s1 + ( ( src[ srcOffset + 8 ] >> 2 ) & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;
							const s6 = ( s5 + ( ( ( src[ srcOffset + 8 ] << 4 ) | ( src[ srcOffset + 9 ] >> 4 ) ) & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;
							const s10 = ( s9 + ( ( ( src[ srcOffset + 9 ] << 2 ) | ( src[ srcOffset + 10 ] >> 6 ) ) & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;
							const s14 = ( s13 + ( src[ srcOffset + 10 ] & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;

							const s3 = ( s2 + ( ( src[ srcOffset + 11 ] >> 2 ) & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;
							const s7 = ( s6 + ( ( ( src[ srcOffset + 11 ] << 4 ) | ( src[ srcOffset + 12 ] >> 4 ) ) & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;
							const s11 = ( s10 + ( ( ( src[ srcOffset + 12 ] << 2 ) | ( src[ srcOffset + 13 ] >> 6 ) ) & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;
							const s15 = ( s14 + ( src[ srcOffset + 13 ] & 0x3f ) * ( 1 << shift ) - bias ) & 0xffff;

							// Convert ordered-magnitude → half-float:
							// positive (bit15=1): clear sign bit; negative (bit15=0): invert all bits
							const t = [ s0, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12, s13, s14, s15 ];
							for ( let i = 0; i < 16; i ++ ) {

								block[ i ] = ( t[ i ] & 0x8000 ) ? ( t[ i ] & 0x7fff ) : ( ( ~ t[ i ] ) & 0xffff );

							}

							srcOffset += 14;

						}

						// pLinear channels: data was stored as exp(x/8), convert back with 8·log(x)
						if ( channel.pLinear ) {

							if ( b44LogTable === null ) {

								b44LogTable = new Uint16Array( 65536 );
								for ( let i = 0; i < 65536; i ++ ) {

									if ( ( i & 0x7c00 ) === 0x7c00 || i > 0x8000 ) {

										b44LogTable[ i ] = 0;

									} else {

										const f = DataUtils$1.fromHalfFloat( i );
										b44LogTable[ i ] = ( f <= 0 ) ? 0 : DataUtils$1.toHalfFloat( 8 * Math.log( f ) );

									}

								}

							}

							for ( let i = 0; i < 16; i ++ ) block[ i ] = b44LogTable[ block[ i ] ];

						}

						// Scatter the 16 pixels into the scanline-interleaved output buffer.
						// For subsampled channels (e.g. RY/BY with xSampling=ySampling=2) each decoded
						// pixel is replicated across its xSampling×ySampling footprint so the output
						// buffer has uniform full-resolution scanlines that parseScanline can read directly.
						for ( let py = 0; py < 4; py ++ ) {

							const chanY = by * 4 + py;
							if ( chanY >= chanHeight ) continue;

							for ( let px = 0; px < 4; px ++ ) {

								const chanX = bx * 4 + px;
								if ( chanX >= chanWidth ) continue;

								const val = block[ py * 4 + px ];

								for ( let dy = 0; dy < channel.ySampling; dy ++ ) {

									const fullY = chanY * channel.ySampling + dy;
									if ( fullY >= height ) continue;

									for ( let dx = 0; dx < channel.xSampling; dx ++ ) {

										const fullX = chanX * channel.xSampling + dx;
										if ( fullX >= width ) continue;

										const outIdx = fullY * width * totalBytes + chByteOffset * width + fullX * 2;
										outBuffer[ outIdx ] = val & 0xff;
										outBuffer[ outIdx + 1 ] = ( val >> 8 ) & 0xff;

									}

								}

							}

						}

					}

				}

				chByteOffset += 2; // HALF = 2 bytes per pixel

			}

			return new DataView( outBuffer.buffer );

		}

		function uncompressDWA( info ) {

			const inDataView = info.viewer;
			const inOffset = { value: info.offset.value };
			const outBuffer = new Uint8Array( info.columns * info.lines * ( info.inputChannels.length * info.type * INT16_SIZE ) );

			// Read compression header information
			const dwaHeader = {

				version: parseInt64( inDataView, inOffset ),
				unknownUncompressedSize: parseInt64( inDataView, inOffset ),
				unknownCompressedSize: parseInt64( inDataView, inOffset ),
				acCompressedSize: parseInt64( inDataView, inOffset ),
				dcCompressedSize: parseInt64( inDataView, inOffset ),
				rleCompressedSize: parseInt64( inDataView, inOffset ),
				rleUncompressedSize: parseInt64( inDataView, inOffset ),
				rleRawSize: parseInt64( inDataView, inOffset ),
				totalAcUncompressedCount: parseInt64( inDataView, inOffset ),
				totalDcUncompressedCount: parseInt64( inDataView, inOffset ),
				acCompression: parseInt64( inDataView, inOffset )

			};

			if ( dwaHeader.version < 2 )
				throw new Error( 'THREE.EXRLoader: ' + EXRHeader.compression + ' version ' + dwaHeader.version + ' is unsupported' );

			// Read channel ruleset information
			const channelRules = new Array();
			let ruleSize = parseUint16( inDataView, inOffset ) - INT16_SIZE;

			while ( ruleSize > 0 ) {

				const name = parseNullTerminatedString( inDataView.buffer, inOffset );
				const value = parseUint8( inDataView, inOffset );
				const compression = ( value >> 2 ) & 3;
				const csc = ( value >> 4 ) - 1;
				const index = new Int8Array( [ csc ] )[ 0 ];
				const type = parseUint8( inDataView, inOffset );

				channelRules.push( {
					name: name,
					index: index,
					type: type,
					compression: compression,
				} );

				ruleSize -= name.length + 3;

			}

			// Classify channels
			const channels = EXRHeader.channels;
			const channelData = new Array( info.inputChannels.length );

			for ( let i = 0; i < info.inputChannels.length; ++ i ) {

				const cd = channelData[ i ] = {};
				const channel = channels[ i ];

				cd.name = channel.name;
				cd.compression = UNKNOWN;
				cd.decoded = false;
				cd.type = channel.pixelType;
				cd.pLinear = channel.pLinear;
				cd.width = info.columns;
				cd.height = info.lines;

			}

			const cscSet = {
				idx: new Array( 3 )
			};

			for ( let offset = 0; offset < info.inputChannels.length; ++ offset ) {

				const cd = channelData[ offset ];

				const dotIndex = cd.name.lastIndexOf( '.' );
				const suffix = dotIndex >= 0 ? cd.name.substring( dotIndex + 1 ) : cd.name;

				for ( let i = 0; i < channelRules.length; ++ i ) {

					const rule = channelRules[ i ];

					if ( suffix === rule.name && cd.type === rule.type ) {

						cd.compression = rule.compression;

						if ( rule.index >= 0 ) {

							cscSet.idx[ rule.index ] = offset;

						}

						cd.offset = offset;

					}

				}

			}

			let acBuffer, dcBuffer, rleBuffer;

			// Read DCT - AC component data
			if ( dwaHeader.acCompressedSize > 0 ) {

				switch ( dwaHeader.acCompression ) {

					case STATIC_HUFFMAN:

						acBuffer = new Uint16Array( dwaHeader.totalAcUncompressedCount );
						hufUncompress( info.array, inDataView, inOffset, dwaHeader.acCompressedSize, acBuffer, dwaHeader.totalAcUncompressedCount );
						break;

					case DEFLATE:

						const compressed = info.array.slice( inOffset.value, inOffset.value + dwaHeader.totalAcUncompressedCount );
						const data = unzlibSync( compressed );
						acBuffer = new Uint16Array( data.buffer );
						inOffset.value += dwaHeader.totalAcUncompressedCount;
						break;

				}


			}

			// Read DCT - DC component data
			if ( dwaHeader.dcCompressedSize > 0 ) {

				const zlibInfo = {
					array: info.array,
					offset: inOffset,
					size: dwaHeader.dcCompressedSize
				};
				dcBuffer = new Uint16Array( uncompressZIP( zlibInfo ).buffer );
				inOffset.value += dwaHeader.dcCompressedSize;

			}

			// Read RLE compressed data
			if ( dwaHeader.rleRawSize > 0 ) {

				const compressed = info.array.slice( inOffset.value, inOffset.value + dwaHeader.rleCompressedSize );
				const data = unzlibSync( compressed );
				rleBuffer = decodeRunLength( data.buffer );

				inOffset.value += dwaHeader.rleCompressedSize;

			}

			// Prepare outbuffer data offset
			let outBufferEnd = 0;
			const rowOffsets = new Array( channelData.length );
			for ( let i = 0; i < rowOffsets.length; ++ i ) {

				rowOffsets[ i ] = new Array();

			}

			for ( let y = 0; y < info.lines; ++ y ) {

				for ( let chan = 0; chan < channelData.length; ++ chan ) {

					rowOffsets[ chan ].push( outBufferEnd );
					outBufferEnd += channelData[ chan ].width * info.type * INT16_SIZE;

				}

			}

			// Decode lossy DCT data if we have a valid color space conversion set with the first RGB channel present
			if ( cscSet.idx[ 0 ] !== undefined && channelData[ cscSet.idx[ 0 ] ] ) {

				lossyDctDecode( cscSet, rowOffsets, channelData, acBuffer, dcBuffer, outBuffer );

			}

			// Decode other channels
			for ( let i = 0; i < channelData.length; ++ i ) {

				const cd = channelData[ i ];

				if ( cd.decoded ) continue;

				switch ( cd.compression ) {

					case RLE:

						let row = 0;
						let rleOffset = 0;

						for ( let y = 0; y < info.lines; ++ y ) {

							let rowOffsetBytes = rowOffsets[ i ][ row ];

							for ( let x = 0; x < cd.width; ++ x ) {

								for ( let byte = 0; byte < INT16_SIZE * cd.type; ++ byte ) {

									outBuffer[ rowOffsetBytes ++ ] = rleBuffer[ rleOffset + byte * cd.width * cd.height ];

								}

								rleOffset ++;

							}

							row ++;

						}

						break;

					case LOSSY_DCT:

						lossyDctChannelDecode( i, rowOffsets, channelData, acBuffer, dcBuffer, outBuffer );

						break;

					default:
						throw new Error( 'THREE.EXRLoader: unsupported channel compression' );

				}

			}

			return new DataView( outBuffer.buffer );

		}

		function parseNullTerminatedString( buffer, offset ) {

			const uintBuffer = new Uint8Array( buffer );
			let endOffset = 0;

			while ( uintBuffer[ offset.value + endOffset ] != 0 ) {

				endOffset += 1;

			}

			const stringValue = new TextDecoder().decode(
				uintBuffer.slice( offset.value, offset.value + endOffset )
			);

			offset.value = offset.value + endOffset + 1;

			return stringValue;

		}

		function parseFixedLengthString( buffer, offset, size ) {

			const stringValue = new TextDecoder().decode(
				new Uint8Array( buffer ).slice( offset.value, offset.value + size )
			);

			offset.value = offset.value + size;

			return stringValue;

		}

		function parseRational( dataView, offset ) {

			const x = parseInt32( dataView, offset );
			const y = parseUint32( dataView, offset );

			return [ x, y ];

		}

		function parseTimecode( dataView, offset ) {

			const x = parseUint32( dataView, offset );
			const y = parseUint32( dataView, offset );

			return [ x, y ];

		}

		function parseInt32( dataView, offset ) {

			const Int32 = dataView.getInt32( offset.value, true );

			offset.value = offset.value + INT32_SIZE;

			return Int32;

		}

		function parseUint32( dataView, offset ) {

			const Uint32 = dataView.getUint32( offset.value, true );

			offset.value = offset.value + INT32_SIZE;

			return Uint32;

		}

		function parseUint8Array( uInt8Array, offset ) {

			const Uint8 = uInt8Array[ offset.value ];

			offset.value = offset.value + INT8_SIZE;

			return Uint8;

		}

		function parseUint8( dataView, offset ) {

			const Uint8 = dataView.getUint8( offset.value );

			offset.value = offset.value + INT8_SIZE;

			return Uint8;

		}

		const parseInt64 = function ( dataView, offset ) {

			const int = Number( dataView.getBigInt64( offset.value, true ) );

			offset.value += ULONG_SIZE;

			return int;

		};

		function parseFloat32( dataView, offset ) {

			const float = dataView.getFloat32( offset.value, true );

			offset.value += FLOAT32_SIZE;

			return float;

		}

		function decodeFloat32( dataView, offset ) {

			return DataUtils$1.toHalfFloat( parseFloat32( dataView, offset ) );

		}

		function parseUint16( dataView, offset ) {

			const Uint16 = dataView.getUint16( offset.value, true );

			offset.value += INT16_SIZE;

			return Uint16;

		}

		function parseFloat16( buffer, offset ) {

			return DataUtils$1.fromHalfFloat( parseUint16( buffer, offset ) );

		}

		function parseChlist( dataView, buffer, offset, size ) {

			const startOffset = offset.value;
			const channels = [];

			while ( offset.value < ( startOffset + size - 1 ) ) {

				const name = parseNullTerminatedString( buffer, offset );
				const pixelType = parseInt32( dataView, offset );
				const pLinear = parseUint8( dataView, offset );
				offset.value += 3; // reserved, three chars
				const xSampling = parseInt32( dataView, offset );
				const ySampling = parseInt32( dataView, offset );

				channels.push( {
					name: name,
					pixelType: pixelType,
					pLinear: pLinear,
					xSampling: xSampling,
					ySampling: ySampling
				} );

			}

			offset.value += 1;

			return channels;

		}

		function parseChromaticities( dataView, offset ) {

			const redX = parseFloat32( dataView, offset );
			const redY = parseFloat32( dataView, offset );
			const greenX = parseFloat32( dataView, offset );
			const greenY = parseFloat32( dataView, offset );
			const blueX = parseFloat32( dataView, offset );
			const blueY = parseFloat32( dataView, offset );
			const whiteX = parseFloat32( dataView, offset );
			const whiteY = parseFloat32( dataView, offset );

			return { redX: redX, redY: redY, greenX: greenX, greenY: greenY, blueX: blueX, blueY: blueY, whiteX: whiteX, whiteY: whiteY };

		}

		function parseCompression( dataView, offset ) {

			const compressionCodes = [
				'NO_COMPRESSION',
				'RLE_COMPRESSION',
				'ZIPS_COMPRESSION',
				'ZIP_COMPRESSION',
				'PIZ_COMPRESSION',
				'PXR24_COMPRESSION',
				'B44_COMPRESSION',
				'B44A_COMPRESSION',
				'DWAA_COMPRESSION',
				'DWAB_COMPRESSION'
			];

			const compression = parseUint8( dataView, offset );

			return compressionCodes[ compression ];

		}

		function parseBox2i( dataView, offset ) {

			const xMin = parseInt32( dataView, offset );
			const yMin = parseInt32( dataView, offset );
			const xMax = parseInt32( dataView, offset );
			const yMax = parseInt32( dataView, offset );

			return { xMin: xMin, yMin: yMin, xMax: xMax, yMax: yMax };

		}

		function parseLineOrder( dataView, offset ) {

			const lineOrders = [
				'INCREASING_Y',
				'DECREASING_Y',
				'RANDOM_Y',
			];

			const lineOrder = parseUint8( dataView, offset );

			return lineOrders[ lineOrder ];

		}

		function parseEnvmap( dataView, offset ) {

			const envmaps = [
				'ENVMAP_LATLONG',
				'ENVMAP_CUBE'
			];

			const envmap = parseUint8( dataView, offset );

			return envmaps[ envmap ];

		}

		function parseTiledesc( dataView, offset ) {

			const levelModes = [
				'ONE_LEVEL',
				'MIPMAP_LEVELS',
				'RIPMAP_LEVELS',
			];

			const roundingModes = [
				'ROUND_DOWN',
				'ROUND_UP',
			];

			const xSize = parseUint32( dataView, offset );
			const ySize = parseUint32( dataView, offset );
			const modes = parseUint8( dataView, offset );

			return {
				xSize: xSize,
				ySize: ySize,
				levelMode: levelModes[ modes & 0xf ],
				roundingMode: roundingModes[ modes >> 4 ]
			};

		}

		function parseV2f( dataView, offset ) {

			const x = parseFloat32( dataView, offset );
			const y = parseFloat32( dataView, offset );

			return [ x, y ];

		}

		function parseV3f( dataView, offset ) {

			const x = parseFloat32( dataView, offset );
			const y = parseFloat32( dataView, offset );
			const z = parseFloat32( dataView, offset );

			return [ x, y, z ];

		}

		function parseValue( dataView, buffer, offset, type, size ) {

			if ( type === 'string' || type === 'stringvector' || type === 'iccProfile' ) {

				return parseFixedLengthString( buffer, offset, size );

			} else if ( type === 'chlist' ) {

				return parseChlist( dataView, buffer, offset, size );

			} else if ( type === 'chromaticities' ) {

				return parseChromaticities( dataView, offset );

			} else if ( type === 'compression' ) {

				return parseCompression( dataView, offset );

			} else if ( type === 'box2i' ) {

				return parseBox2i( dataView, offset );

			} else if ( type === 'envmap' ) {

				return parseEnvmap( dataView, offset );

			} else if ( type === 'tiledesc' ) {

				return parseTiledesc( dataView, offset );

			} else if ( type === 'lineOrder' ) {

				return parseLineOrder( dataView, offset );

			} else if ( type === 'float' ) {

				return parseFloat32( dataView, offset );

			} else if ( type === 'v2f' ) {

				return parseV2f( dataView, offset );

			} else if ( type === 'v3f' ) {

				return parseV3f( dataView, offset );

			} else if ( type === 'int' ) {

				return parseInt32( dataView, offset );

			} else if ( type === 'rational' ) {

				return parseRational( dataView, offset );

			} else if ( type === 'timecode' ) {

				return parseTimecode( dataView, offset );

			} else if ( type === 'preview' || type === 'deepImageState' || type === 'idmanifest' ) {

				// Known metadata-only types: silently skip, they carry no pixel data.
				offset.value += size;
				return 'skipped';

			} else {

				offset.value += size;
				return undefined;

			}

		}

		function roundLog2( x, mode ) {

			const log2 = Math.log2( x );
			return mode == 'ROUND_DOWN' ? Math.floor( log2 ) : Math.ceil( log2 );

		}

		function calculateTileLevels( tiledesc, w, h ) {

			let num = 0;

			switch ( tiledesc.levelMode ) {

				case 'ONE_LEVEL':
					num = 1;
					break;

				case 'MIPMAP_LEVELS':
					num = roundLog2( Math.max( w, h ), tiledesc.roundingMode ) + 1;
					break;

				case 'RIPMAP_LEVELS':
					throw new Error( 'THREE.EXRLoader: RIPMAP_LEVELS tiles currently unsupported.' );

			}

			return num;

		}

		function calculateTiles( count, dataSize, size, roundingMode ) {

			const tiles = new Array( count );

			for ( let i = 0; i < count; i ++ ) {

				const b = ( 1 << i );
				let s = ( dataSize / b ) | 0;

				if ( roundingMode == 'ROUND_UP' && s * b < dataSize ) s += 1;

				const l = Math.max( s, 1 );

				tiles[ i ] = ( ( l + size - 1 ) / size ) | 0;

			}

			return tiles;

		}

		function parseTiles() {

			const EXRDecoder = this;
			const offset = EXRDecoder.offset;
			const tmpOffset = { value: 0 };

			for ( let tile = 0; tile < EXRDecoder.tileCount; tile ++ ) {

				const tileX = parseInt32( EXRDecoder.viewer, offset );
				const tileY = parseInt32( EXRDecoder.viewer, offset );
				offset.value += 8; // skip levels - only parsing top-level
				EXRDecoder.size = parseUint32( EXRDecoder.viewer, offset );

				const startX = tileX * EXRDecoder.blockWidth;
				const startY = tileY * EXRDecoder.blockHeight;
				EXRDecoder.columns = ( startX + EXRDecoder.blockWidth > EXRDecoder.width ) ? EXRDecoder.width - startX : EXRDecoder.blockWidth;
				EXRDecoder.lines = ( startY + EXRDecoder.blockHeight > EXRDecoder.height ) ? EXRDecoder.height - startY : EXRDecoder.blockHeight;

				const bytesBlockLine = EXRDecoder.columns * EXRDecoder.totalBytes;
				const isCompressed = EXRDecoder.size < EXRDecoder.lines * bytesBlockLine;
				const viewer = isCompressed ? EXRDecoder.uncompress( EXRDecoder ) : uncompressRAW( EXRDecoder );

				offset.value += EXRDecoder.size;

				for ( let line = 0; line < EXRDecoder.lines; line ++ ) {

					const lineOffset = line * EXRDecoder.columns * EXRDecoder.totalBytes;

					for ( let channelID = 0; channelID < EXRDecoder.inputChannels.length; channelID ++ ) {

						const name = EXRHeader.channels[ channelID ].name;
						const lOff = EXRDecoder.channelByteOffsets[ name ] * EXRDecoder.columns;
						const cOff = EXRDecoder.decodeChannels[ name ];

						if ( cOff === undefined ) continue;

						tmpOffset.value = lineOffset + lOff;
						const outLineOffset = ( EXRDecoder.height - ( 1 + startY + line ) ) * EXRDecoder.outLineWidth;

						for ( let x = 0; x < EXRDecoder.columns; x ++ ) {

							const outIndex = outLineOffset + ( x + startX ) * EXRDecoder.outputChannels + cOff;
							EXRDecoder.byteArray[ outIndex ] = EXRDecoder.getter( viewer, tmpOffset );

						}

					}

				}

			}

		}

		function parseScanline() {

			const EXRDecoder = this;
			const offset = EXRDecoder.offset;
			const tmpOffset = { value: 0 };

			for ( let scanlineBlockIdx = 0; scanlineBlockIdx < EXRDecoder.height / EXRDecoder.blockHeight; scanlineBlockIdx ++ ) {

				const line = parseInt32( EXRDecoder.viewer, offset ) - EXRHeader.dataWindow.yMin; // line_no
				EXRDecoder.size = parseUint32( EXRDecoder.viewer, offset ); // data_len
				EXRDecoder.lines = ( ( line + EXRDecoder.blockHeight > EXRDecoder.height ) ? ( EXRDecoder.height - line ) : EXRDecoder.blockHeight );

				const bytesPerLine = EXRDecoder.columns * EXRDecoder.totalBytes;
				const isCompressed = EXRDecoder.size < EXRDecoder.lines * bytesPerLine;
				const viewer = isCompressed ? EXRDecoder.uncompress( EXRDecoder ) : uncompressRAW( EXRDecoder );

				offset.value += EXRDecoder.size;

				for ( let line_y = 0; line_y < EXRDecoder.lines; line_y ++ ) {

					const true_y = line + line_y;

					const lineOffset = line_y * bytesPerLine;
					const outLineOffset = ( EXRDecoder.height - 1 - true_y ) * EXRDecoder.outLineWidth;

					for ( let channelID = 0; channelID < EXRDecoder.inputChannels.length; channelID ++ ) {

						const name = EXRHeader.channels[ channelID ].name;
						const lOff = EXRDecoder.channelByteOffsets[ name ] * EXRDecoder.columns;
						const cOff = EXRDecoder.decodeChannels[ name ];

						if ( cOff === undefined ) continue;

						tmpOffset.value = lineOffset + lOff;

						for ( let x = 0; x < EXRDecoder.columns; x ++ ) {

							const outIndex = outLineOffset + x * EXRDecoder.outputChannels + cOff;
							EXRDecoder.byteArray[ outIndex ] = EXRDecoder.getter( viewer, tmpOffset );

						}

					}

				}

			}

		}

		function parseMultiPartScanline() {

			const EXRDecoder = this;
			const chunkOffsets = EXRDecoder.chunkOffsets;
			const tmpOffset = { value: 0 };

			for ( let chunkIdx = 0; chunkIdx < chunkOffsets.length; chunkIdx ++ ) {

				const offset = { value: chunkOffsets[ chunkIdx ] };

				offset.value += INT32_SIZE; // skip part number

				const line = parseInt32( EXRDecoder.viewer, offset ) - EXRHeader.dataWindow.yMin;
				EXRDecoder.size = parseUint32( EXRDecoder.viewer, offset );
				EXRDecoder.lines = ( ( line + EXRDecoder.blockHeight > EXRDecoder.height ) ? ( EXRDecoder.height - line ) : EXRDecoder.blockHeight );

				const bytesPerLine = EXRDecoder.columns * EXRDecoder.totalBytes;
				const isCompressed = EXRDecoder.size < EXRDecoder.lines * bytesPerLine;

				const savedOffset = EXRDecoder.offset;
				EXRDecoder.offset = offset;
				const viewer = isCompressed ? EXRDecoder.uncompress( EXRDecoder ) : uncompressRAW( EXRDecoder );
				EXRDecoder.offset = savedOffset;

				for ( let line_y = 0; line_y < EXRDecoder.lines; line_y ++ ) {

					const true_y = line + line_y;

					const lineOffset = line_y * bytesPerLine;
					const outLineOffset = ( EXRDecoder.height - 1 - true_y ) * EXRDecoder.outLineWidth;

					for ( let channelID = 0; channelID < EXRDecoder.inputChannels.length; channelID ++ ) {

						const name = EXRHeader.channels[ channelID ].name;
						const lOff = EXRDecoder.channelByteOffsets[ name ] * EXRDecoder.columns;
						const cOff = EXRDecoder.decodeChannels[ name ];

						if ( cOff === undefined ) continue;

						tmpOffset.value = lineOffset + lOff;

						for ( let x = 0; x < EXRDecoder.columns; x ++ ) {

							const outIndex = outLineOffset + x * EXRDecoder.outputChannels + cOff;
							EXRDecoder.byteArray[ outIndex ] = EXRDecoder.getter( viewer, tmpOffset );

						}

					}

				}

			}

		}

		function decompressDeepData( array, compressedOffset, compressedSize, compression ) {

			if ( compressedSize === 0 ) return null;

			const compressed = array.slice( compressedOffset, compressedOffset + compressedSize );

			switch ( compression ) {

				case 'NO_COMPRESSION':
					return new DataView( compressed.buffer, compressed.byteOffset, compressed.byteLength );

				case 'RLE_COMPRESSION': {

					const rawBuffer = new Uint8Array( decodeRunLength( compressed.buffer.slice( compressed.byteOffset, compressed.byteOffset + compressed.byteLength ) ) );
					const tmpBuffer = new Uint8Array( rawBuffer.length );
					predictor( rawBuffer );
					interleaveScalar( rawBuffer, tmpBuffer );
					return new DataView( tmpBuffer.buffer );

				}

				case 'ZIPS_COMPRESSION': {

					const rawBuffer = unzlibSync( compressed );
					const tmpBuffer = new Uint8Array( rawBuffer.length );
					predictor( rawBuffer );
					interleaveScalar( rawBuffer, tmpBuffer );
					return new DataView( tmpBuffer.buffer );

				}

				default:
					throw new Error( 'THREE.EXRLoader: ' + compression + ' is unsupported for deep data' );

			}

		}

		function parseDeepScanline() {

			const EXRDecoder = this;
			const chunkOffsets = EXRDecoder.chunkOffsets;
			const width = EXRDecoder.width;
			const height = EXRDecoder.height;
			const deepChannels = EXRDecoder.deepChannels;
			const compression = EXRHeader.compression;
			const isMultiPart = EXRDecoder.multiPart;

			// Build a map from channel name to decode output slot
			const decodeChannels = EXRDecoder.decodeChannels;
			const outputChannels = EXRDecoder.outputChannels;
			const isHalfOutput = EXRDecoder.byteArray instanceof Uint16Array;

			// Find the alpha channel index in deepChannels (for compositing)
			let alphaChannelIdx = -1;

			for ( let i = 0; i < deepChannels.length; i ++ ) {

				if ( deepChannels[ i ].name === 'A' ) {

					alphaChannelIdx = i;
					break;

				}

			}

			for ( let chunkIdx = 0; chunkIdx < chunkOffsets.length; chunkIdx ++ ) {

				const chunkOffset = { value: chunkOffsets[ chunkIdx ] };

				// Multi-part files have a part number prefix per chunk
				if ( isMultiPart ) chunkOffset.value += INT32_SIZE;

				const line = parseInt32( EXRDecoder.viewer, chunkOffset ) - EXRHeader.dataWindow.yMin;

				// Read deep scanline sizes
				const sctCompressedSize = parseInt64( EXRDecoder.viewer, chunkOffset );
				const dataCompressedSize = parseInt64( EXRDecoder.viewer, chunkOffset );
				parseInt64( EXRDecoder.viewer, chunkOffset ); // uncompressed data size (unused)

				// Decompress sample count table
				const sctView = decompressDeepData( EXRDecoder.array, chunkOffset.value, sctCompressedSize, compression );
				chunkOffset.value += sctCompressedSize;

				if ( sctView === null ) continue;

				// Parse cumulative sample counts
				const cumulativeCounts = new Uint32Array( width );

				for ( let x = 0; x < width; x ++ ) {

					cumulativeCounts[ x ] = sctView.getUint32( x * 4, true );

				}

				const totalSamples = cumulativeCounts[ width - 1 ];

				if ( totalSamples === 0 ) {

					chunkOffset.value += dataCompressedSize;
					continue;

				}

				// Decompress pixel data
				const pixelView = decompressDeepData( EXRDecoder.array, chunkOffset.value, dataCompressedSize, compression );

				// Compute channel byte offsets within the decompressed pixel data.
				// Deep data layout: channels are contiguous, each has totalSamples values.
				const channelOffsets = [];
				let bytePos = 0;

				for ( let i = 0; i < deepChannels.length; i ++ ) {

					channelOffsets.push( bytePos );
					bytePos += totalSamples * deepChannels[ i ].bytesPerSample;

				}

				// Flatten deep samples: front-to-back composite with premultiplied alpha
				const outLineOffset = ( height - 1 - line ) * EXRDecoder.outLineWidth;

				for ( let x = 0; x < width; x ++ ) {

					const startSample = x === 0 ? 0 : cumulativeCounts[ x - 1 ];
					const endSample = cumulativeCounts[ x ];
					const numSamples = endSample - startSample;

					if ( numSamples === 0 ) continue;

					// Composite samples front-to-back (premultiplied alpha)
					const composited = new Float32Array( outputChannels );
					let compositedAlpha = 0;

					for ( let s = 0; s < numSamples; s ++ ) {

						const sampleIdx = startSample + s;
						const factor = 1 - compositedAlpha;

						if ( factor <= 0 ) break;

						// Read alpha for this sample
						let sampleAlpha = 1;

						if ( alphaChannelIdx >= 0 ) {

							const aBps = deepChannels[ alphaChannelIdx ].bytesPerSample;
							const aOff = channelOffsets[ alphaChannelIdx ] + sampleIdx * aBps;

							sampleAlpha = aBps === 2
								? DataUtils$1.fromHalfFloat( pixelView.getUint16( aOff, true ) )
								: pixelView.getFloat32( aOff, true );

						}

						// Read and composite each output channel
						for ( let ci = 0; ci < deepChannels.length; ci ++ ) {

							const ch = deepChannels[ ci ];
							const cOff = decodeChannels[ ch.name ];

							if ( cOff === undefined ) continue;

							const bps = ch.bytesPerSample;
							const dataOff = channelOffsets[ ci ] + sampleIdx * bps;

							const value = bps === 2
								? DataUtils$1.fromHalfFloat( pixelView.getUint16( dataOff, true ) )
								: pixelView.getFloat32( dataOff, true );

							composited[ cOff ] += value * factor;

						}

						compositedAlpha += sampleAlpha * factor;

					}

					// If alpha channel is being output, set it
					if ( decodeChannels[ 'A' ] !== undefined ) {

						composited[ decodeChannels[ 'A' ] ] = compositedAlpha;

					}

					// Write to output buffer
					const outIndex = outLineOffset + x * outputChannels;

					for ( let c = 0; c < outputChannels; c ++ ) {

						EXRDecoder.byteArray[ outIndex + c ] = isHalfOutput
							? DataUtils$1.toHalfFloat( composited[ c ] )
							: composited[ c ];

					}

				}

			}

		}

		function parsePartHeader( dataView, buffer, offset ) {

			const header = {};
			let hasAttributes = false;

			while ( true ) {

				const attributeName = parseNullTerminatedString( buffer, offset );

				if ( attributeName === '' ) break;

				hasAttributes = true;

				const attributeType = parseNullTerminatedString( buffer, offset );
				const attributeSize = parseUint32( dataView, offset );
				const attributeValue = parseValue( dataView, buffer, offset, attributeType, attributeSize );

				if ( attributeValue === undefined ) {

					console.warn( `THREE.EXRLoader: Skipped unknown header attribute type \'${attributeType}\'.` );

				} else {

					header[ attributeName ] = attributeValue;

				}

			}

			return hasAttributes ? header : null;

		}

		function parseHeader( dataView, buffer, offset ) {

			if ( dataView.getUint32( 0, true ) != 20000630 ) { // magic

				throw new Error( 'THREE.EXRLoader: Provided file doesn\'t appear to be in OpenEXR format.' );

			}

			const version = dataView.getUint8( 4 );

			const spec = dataView.getUint8( 5 ); // fullMask

			const flags = {
				singleTile: !! ( spec & 2 ),
				longName: !! ( spec & 4 ),
				deepFormat: !! ( spec & 8 ),
				multiPart: !! ( spec & 16 ),
			};

			// start of header

			offset.value = 8; // start at 8 - after pre-amble

			const headers = [];

			if ( flags.multiPart ) {

				// Multi-part files: parse all part headers.
				// Each part header ends with an empty attribute name (null byte).
				// The header section ends when a null byte is read with no preceding attributes.

				while ( true ) {

					const header = parsePartHeader( dataView, buffer, offset );
					if ( header === null ) break;

					header.version = version;
					header.spec = flags;
					headers.push( header );

				}

				if ( headers.length === 0 ) {

					throw new Error( 'THREE.EXRLoader: No valid part headers found.' );

				}

			} else {

				// Single-part (standard or deep): one header

				const header = parsePartHeader( dataView, buffer, offset );
				header.version = version;
				header.spec = flags;
				headers.push( header );

			}

			return headers;

		}

		function setupDecoder( EXRHeader, dataView, uInt8Array, offset, outputType, outputFormat ) {

			const EXRDecoder = {
				size: 0,
				viewer: dataView,
				array: uInt8Array,
				offset: offset,
				width: EXRHeader.dataWindow.xMax - EXRHeader.dataWindow.xMin + 1,
				height: EXRHeader.dataWindow.yMax - EXRHeader.dataWindow.yMin + 1,
				inputChannels: EXRHeader.channels,
				channelByteOffsets: {},
				shouldExpand: false,
				yCbCr: false,
				totalBytes: null,
				columns: null,
				lines: null,
				type: null,
				uncompress: null,
				getter: null,
				format: null,
				colorSpace: LinearSRGBColorSpace$4,
			};

			switch ( EXRHeader.compression ) {

				case 'NO_COMPRESSION':
					EXRDecoder.blockHeight = 1;
					EXRDecoder.uncompress = uncompressRAW;
					break;

				case 'RLE_COMPRESSION':
					EXRDecoder.blockHeight = 1;
					EXRDecoder.uncompress = uncompressRLE;
					break;

				case 'ZIPS_COMPRESSION':
					EXRDecoder.blockHeight = 1;
					EXRDecoder.uncompress = uncompressZIP;
					break;

				case 'ZIP_COMPRESSION':
					EXRDecoder.blockHeight = 16;
					EXRDecoder.uncompress = uncompressZIP;
					break;

				case 'PIZ_COMPRESSION':
					EXRDecoder.blockHeight = 32;
					EXRDecoder.uncompress = uncompressPIZ;
					break;

				case 'PXR24_COMPRESSION':
					EXRDecoder.blockHeight = 16;
					EXRDecoder.uncompress = uncompressPXR;
					break;

				case 'B44_COMPRESSION':
				case 'B44A_COMPRESSION':
					EXRDecoder.blockHeight = 32;
					EXRDecoder.uncompress = uncompressB44;
					break;

				case 'DWAA_COMPRESSION':
					EXRDecoder.blockHeight = 32;
					EXRDecoder.uncompress = uncompressDWA;
					break;

				case 'DWAB_COMPRESSION':
					EXRDecoder.blockHeight = 256;
					EXRDecoder.uncompress = uncompressDWA;
					break;

				default:
					throw new Error( 'THREE.EXRLoader: ' + EXRHeader.compression + ' is unsupported' );

			}

			const channels = {};
			for ( const channel of EXRHeader.channels ) {

				switch ( channel.name ) {

					case 'BY':
					case 'RY':
					case 'Y':
					case 'R':
					case 'G':
					case 'B':
					case 'A':
						channels[ channel.name ] = true;
						EXRDecoder.type = channel.pixelType;

				}

			}

			// RGB images will be converted to RGBA format, preventing software emulation in select devices.
			let fillAlpha = false;
			let invalidOutput = false;

			// Validate if input texture contain supported channels
			if ( channels.Y && channels.RY && channels.BY ) {

				EXRDecoder.outputChannels = 4;
				EXRDecoder.yCbCr = true;

			} else if ( channels.R && channels.G && channels.B ) {

				EXRDecoder.outputChannels = 4;

			} else if ( channels.Y ) {

				EXRDecoder.outputChannels = 1;

			} else {

				throw new Error( 'THREE.EXRLoader: file contains unsupported data channels.' );

			}

			// Setup output texture configuration
			switch ( EXRDecoder.outputChannels ) {

				case 4:

					if ( outputFormat == RGBAFormat ) {

						fillAlpha = ! channels.A;
						EXRDecoder.format = RGBAFormat;
						EXRDecoder.colorSpace = LinearSRGBColorSpace$4;
						EXRDecoder.outputChannels = 4;
						EXRDecoder.decodeChannels = { R: 0, G: 1, B: 2, A: 3 };

					} else if ( outputFormat == RGFormat ) {

						EXRDecoder.format = RGFormat;
						EXRDecoder.colorSpace = LinearSRGBColorSpace$4;
						EXRDecoder.outputChannels = 2;
						EXRDecoder.decodeChannels = { R: 0, G: 1 };

					} else if ( outputFormat == RedFormat ) {

						EXRDecoder.format = RedFormat;
						EXRDecoder.colorSpace = LinearSRGBColorSpace$4;
						EXRDecoder.outputChannels = 1;
						EXRDecoder.decodeChannels = { R: 0 };

					} else {

						invalidOutput = true;

					}

					break;

				case 1:

					if ( outputFormat == RGBAFormat ) {

						fillAlpha = true;
						EXRDecoder.format = RGBAFormat;
						EXRDecoder.colorSpace = LinearSRGBColorSpace$4;
						EXRDecoder.outputChannels = 4;
						EXRDecoder.shouldExpand = true;
						EXRDecoder.decodeChannels = { Y: 0 };

					} else if ( outputFormat == RGFormat ) {

						EXRDecoder.format = RGFormat;
						EXRDecoder.colorSpace = LinearSRGBColorSpace$4;
						EXRDecoder.outputChannels = 2;
						EXRDecoder.shouldExpand = true;
						EXRDecoder.decodeChannels = { Y: 0 };

					} else if ( outputFormat == RedFormat ) {

						EXRDecoder.format = RedFormat;
						EXRDecoder.colorSpace = LinearSRGBColorSpace$4;
						EXRDecoder.outputChannels = 1;
						EXRDecoder.decodeChannels = { Y: 0 };

					} else {

						invalidOutput = true;

					}

					break;

				default:

					invalidOutput = true;

			}

			if ( invalidOutput ) throw new Error( 'THREE.EXRLoader: invalid output format for specified file.' );

			// Luminance/chroma images always decode to RGBA; override whatever the output-format switch selected.
			if ( EXRDecoder.yCbCr ) {

				EXRDecoder.format = RGBAFormat;
				EXRDecoder.outputChannels = 4;
				EXRDecoder.decodeChannels = { Y: 0, RY: 1, BY: 2 };
				fillAlpha = true;

			}

			if ( EXRDecoder.type == 1 ) {

				// half
				switch ( outputType ) {

					case FloatType$1:
						EXRDecoder.getter = parseFloat16;
						break;

					case HalfFloatType$1:
						EXRDecoder.getter = parseUint16;
						break;

				}

			} else if ( EXRDecoder.type == 2 ) {

				// float
				switch ( outputType ) {

					case FloatType$1:
						EXRDecoder.getter = parseFloat32;
						break;

					case HalfFloatType$1:
						EXRDecoder.getter = decodeFloat32;

				}

			} else {

				throw new Error( 'THREE.EXRLoader: unsupported pixelType ' + EXRDecoder.type + ' for ' + EXRHeader.compression + '.' );

			}

			EXRDecoder.columns = EXRDecoder.width;
			const size = EXRDecoder.width * EXRDecoder.height * EXRDecoder.outputChannels;

			switch ( outputType ) {

				case FloatType$1:
					EXRDecoder.byteArray = new Float32Array( size );

					// Fill initially with 1s for the alpha value if the texture is not RGBA, RGB values will be overwritten
					if ( fillAlpha )
						EXRDecoder.byteArray.fill( 1, 0, size );

					break;

				case HalfFloatType$1:
					EXRDecoder.byteArray = new Uint16Array( size );

					if ( fillAlpha )
						EXRDecoder.byteArray.fill( 0x3C00, 0, size ); // Uint16Array holds half float data, 0x3C00 is 1

					break;

				default:
					console.error( 'THREE.EXRLoader: unsupported type: ', outputType );
					break;

			}

			let byteOffset = 0;
			for ( const channel of EXRHeader.channels ) {

				if ( EXRDecoder.decodeChannels[ channel.name ] !== undefined ) {

					EXRDecoder.channelByteOffsets[ channel.name ] = byteOffset;

				}

				byteOffset += channel.pixelType * 2;

			}

			EXRDecoder.totalBytes = byteOffset;
			EXRDecoder.outLineWidth = EXRDecoder.width * EXRDecoder.outputChannels;

			if ( EXRHeader.spec.deepFormat ) {

				// Deep format: offset tables are already parsed in the main flow.
				// Compute per-channel byte sizes for the deep pixel data layout.

				EXRDecoder.deepChannels = [];
				let deepBytesPerSample = 0;

				for ( const channel of EXRHeader.channels ) {

					// UINT=0→4bytes, HALF=1→2bytes, FLOAT=2→4bytes
					const bytesPerSample = channel.pixelType === 0 ? 4 : channel.pixelType * 2;
					EXRDecoder.deepChannels.push( {
						name: channel.name,
						pixelType: channel.pixelType,
						bytesPerSample: bytesPerSample,
					} );
					deepBytesPerSample += bytesPerSample;

				}

				EXRDecoder.deepBytesPerSample = deepBytesPerSample;
				EXRDecoder.chunkOffsets = EXRHeader._chunkOffsets;
				EXRDecoder.multiPart = EXRHeader.spec.multiPart;
				EXRDecoder.decode = parseDeepScanline.bind( EXRDecoder );

			} else if ( EXRHeader.spec.singleTile ) {

				EXRDecoder.blockHeight = EXRHeader.tiles.ySize;
				EXRDecoder.blockWidth = EXRHeader.tiles.xSize;

				const numXLevels = calculateTileLevels( EXRHeader.tiles, EXRDecoder.width, EXRDecoder.height );
				// const numYLevels = calculateTileLevels( EXRHeader.tiles, EXRDecoder.width, EXRDecoder.height );

				const numXTiles = calculateTiles( numXLevels, EXRDecoder.width, EXRHeader.tiles.xSize, EXRHeader.tiles.roundingMode );
				const numYTiles = calculateTiles( numXLevels, EXRDecoder.height, EXRHeader.tiles.ySize, EXRHeader.tiles.roundingMode );

				EXRDecoder.tileCount = numXTiles[ 0 ] * numYTiles[ 0 ];

				for ( let l = 0; l < numXLevels; l ++ )
					for ( let y = 0; y < numYTiles[ l ]; y ++ )
						for ( let x = 0; x < numXTiles[ l ]; x ++ )
							parseInt64( dataView, offset ); // tileOffset

				EXRDecoder.decode = parseTiles.bind( EXRDecoder );

			} else if ( EXRHeader.spec.multiPart ) {

				// Multi-part scanline: offsets already parsed in main flow.
				EXRDecoder.blockWidth = EXRDecoder.width;
				EXRDecoder.chunkOffsets = EXRHeader._chunkOffsets;
				EXRDecoder.decode = parseMultiPartScanline.bind( EXRDecoder );

			} else {

				EXRDecoder.blockWidth = EXRDecoder.width;
				const blockCount = Math.ceil( EXRDecoder.height / EXRDecoder.blockHeight );

				for ( let i = 0; i < blockCount; i ++ )
					parseInt64( dataView, offset ); // scanlineOffset

				EXRDecoder.decode = parseScanline.bind( EXRDecoder );

			}

			return EXRDecoder;

		}

		// start parsing file [START]
		const offset = { value: 0 };
		const bufferDataView = new DataView( buffer );
		const uInt8Array = new Uint8Array( buffer );

		// get header information and validate format.
		const EXRHeaders = parseHeader( bufferDataView, buffer, offset );

		// select part to decode
		const partIndex = Math.max( 0, Math.min( this.part, EXRHeaders.length - 1 ) );
		const EXRHeader = EXRHeaders[ partIndex ];

		// for multi-part deep files, skip offset tables for other parts
		if ( EXRHeader.spec.multiPart || EXRHeader.spec.deepFormat ) {

			for ( let p = 0; p < EXRHeaders.length; p ++ ) {

				const chunkCount = EXRHeaders[ p ].chunkCount;

				if ( p === partIndex ) {

					// store offset table for the selected part
					EXRHeader._chunkOffsets = [];

					for ( let i = 0; i < chunkCount; i ++ )
						EXRHeader._chunkOffsets.push( parseInt64( bufferDataView, offset ) );

				} else {

					// skip other parts' offset tables
					for ( let i = 0; i < chunkCount; i ++ )
						parseInt64( bufferDataView, offset );

				}

			}

		}

		// get input compression information and prepare decoding.
		const EXRDecoder = setupDecoder( EXRHeader, bufferDataView, uInt8Array, offset, this.type, this.outputFormat );

		// parse input data
		EXRDecoder.decode();

		// output texture post-processing
		if ( EXRDecoder.shouldExpand ) {

			const byteArray = EXRDecoder.byteArray;

			if ( this.outputFormat == RGBAFormat ) {

				for ( let i = 0; i < byteArray.length; i += 4 )
					byteArray[ i + 2 ] = ( byteArray[ i + 1 ] = byteArray[ i ] );

			} else if ( this.outputFormat == RGFormat ) {

				for ( let i = 0; i < byteArray.length; i += 2 )
					byteArray[ i + 1 ] = byteArray[ i ];

			}

		}

		// Luminance/chroma → RGB conversion (second pass).
		// Y/RY/BY were decoded into output slots 0/1/2; convert in-place using Rec.709 coefficients:
		//   R = ( 1 + RY ) * Y,  B = ( 1 + BY ) * Y,  G = ( Y − R·0.2126 − B·0.0722 ) / 0.7152
		if ( EXRDecoder.yCbCr ) {

			const byteArray = EXRDecoder.byteArray;
			const nPixels = EXRDecoder.width * EXRDecoder.height;

			if ( this.type === HalfFloatType$1 ) {

				for ( let i = 0; i < nPixels; i ++ ) {

					const base = i * 4;
					const Y = DataUtils$1.fromHalfFloat( byteArray[ base ] );
					const RY = DataUtils$1.fromHalfFloat( byteArray[ base + 1 ] );
					const BY = DataUtils$1.fromHalfFloat( byteArray[ base + 2 ] );
					const R = ( 1 + RY ) * Y;
					const B = ( 1 + BY ) * Y;
					const G = ( Y - R * 0.2126 - B * 0.0722 ) / 0.7152;
					byteArray[ base ] = DataUtils$1.toHalfFloat( Math.max( 0, R ) );
					byteArray[ base + 1 ] = DataUtils$1.toHalfFloat( Math.max( 0, G ) );
					byteArray[ base + 2 ] = DataUtils$1.toHalfFloat( Math.max( 0, B ) );

				}

			} else {

				for ( let i = 0; i < nPixels; i ++ ) {

					const base = i * 4;
					const Y = byteArray[ base ];
					const RY = byteArray[ base + 1 ];
					const BY = byteArray[ base + 2 ];
					const R = ( 1 + RY ) * Y;
					const B = ( 1 + BY ) * Y;
					byteArray[ base ] = Math.max( 0, R );
					byteArray[ base + 1 ] = Math.max( 0, ( Y - R * 0.2126 - B * 0.0722 ) / 0.7152 );
					byteArray[ base + 2 ] = Math.max( 0, B );

				}

			}

		}

		return {
			header: EXRHeader,
			width: EXRDecoder.width,
			height: EXRDecoder.height,
			data: EXRDecoder.byteArray,
			format: EXRDecoder.format,
			colorSpace: EXRDecoder.colorSpace,
			type: this.type,
			minFilter: LinearFilter$2,
			magFilter: LinearFilter$2,
			generateMipmaps: false,
			flipY: false,
		};

	}

	/**
	 * Sets the texture type.
	 *
	 * @param {(HalfFloatType|FloatType)} value - The texture type to set.
	 * @return {EXRLoader} A reference to this loader.
	 */
	setDataType( value ) {

		this.type = value;
		return this;

	}

	/**
	 * Sets texture output format. Defaults to `RGBAFormat`.
	 *
	 * @param {(RGBAFormat|RGFormat|RedFormat)} value - Texture output format.
	 * @return {EXRLoader} A reference to this loader.
	 */
	setOutputFormat( value ) {

		this.outputFormat = value;
		return this;

	}

	/**
	 * For multi-part EXR files, sets which part to load.
	 *
	 * @param {number} value - The part index to load.
	 * @return {EXRLoader} A reference to this loader.
	 */
	setPart( value ) {

		this.part = value;
		return this;

	}

}

const {DataTextureLoader,DataUtils,FloatType,HalfFloatType,LinearFilter: LinearFilter$1,LinearSRGBColorSpace: LinearSRGBColorSpace$3} = await importShared('three');


/**
 * A loader for the RGBE HDR texture format.
 *
 * ```js
 * const loader = new HDRLoader();
 * const envMap = await loader.loadAsync( 'textures/equirectangular/blouberg_sunrise_2_1k.hdr' );
 * envMap.mapping = THREE.EquirectangularReflectionMapping;
 *
 * scene.environment = envMap;
 * ```
 *
 * @augments DataTextureLoader
 * @three_import import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
 */
class HDRLoader extends DataTextureLoader {

	/**
     * Constructs a new RGBE/HDR loader.
     *
     * @param {LoadingManager} [manager] - The loading manager.
     */
	constructor( manager ) {

		super( manager );

		/**
         * The texture type.
         *
         * @type {(HalfFloatType|FloatType)}
         * @default HalfFloatType
         */
		this.type = HalfFloatType;

	}

	/**
     * Parses the given RGBE texture data.
     *
     * @param {ArrayBuffer} buffer - The raw texture data.
     * @return {DataTextureLoader~TexData} An object representing the parsed texture data.
     */
	parse( buffer ) {

		// adapted from http://www.graphics.cornell.edu/~bjw/rgbe.html

		const
			/* default error routine.  change this to change error handling */
			rgbe_read_error = 1,
			rgbe_write_error = 2,
			rgbe_format_error = 3,
			rgbe_memory_error = 4,
			rgbe_error = function ( rgbe_error_code, msg ) {

				switch ( rgbe_error_code ) {

					case rgbe_read_error: throw new Error( 'THREE.HDRLoader: Read Error: ' + ( msg || '' ) );
					case rgbe_write_error: throw new Error( 'THREE.HDRLoader: Write Error: ' + ( msg || '' ) );
					case rgbe_format_error: throw new Error( 'THREE.HDRLoader: Bad File Format: ' + ( msg || '' ) );
					default:
					case rgbe_memory_error: throw new Error( 'THREE.HDRLoader: Memory Error: ' + ( msg || '' ) );

				}

			},

			/* offsets to red, green, and blue components in a data (float) pixel */
			//RGBE_DATA_RED = 0,
			//RGBE_DATA_GREEN = 1,
			//RGBE_DATA_BLUE = 2,

			/* number of floats per pixel, use 4 since stored in rgba image format */
			//RGBE_DATA_SIZE = 4,

			/* flags indicating which fields in an rgbe_header_info are valid */
			RGBE_VALID_PROGRAMTYPE = 1,
			RGBE_VALID_FORMAT = 2,
			RGBE_VALID_DIMENSIONS = 4,

			NEWLINE = '\n',

			fgets = function ( buffer, lineLimit, consume ) {

				const chunkSize = 128;

				lineLimit = ! lineLimit ? 1024 : lineLimit;
				let p = buffer.pos,
					i = -1, len = 0, s = '',
					chunk = String.fromCharCode.apply( null, new Uint16Array( buffer.subarray( p, p + chunkSize ) ) );

				while ( ( 0 > ( i = chunk.indexOf( NEWLINE ) ) ) && ( len < lineLimit ) && ( p < buffer.byteLength ) ) {

					s += chunk; len += chunk.length;
					p += chunkSize;
					chunk = String.fromCharCode.apply( null, new Uint16Array( buffer.subarray( p, p + chunkSize ) ) );

				}

				if ( -1 < i ) {

					/*for (i=l-1; i>=0; i--) {
                        byteCode = m.charCodeAt(i);
                        if (byteCode > 0x7f && byteCode <= 0x7ff) byteLen++;
                        else if (byteCode > 0x7ff && byteCode <= 0xffff) byteLen += 2;
                        if (byteCode >= 0xDC00 && byteCode <= 0xDFFF) i--; //trail surrogate
                    }*/
					buffer.pos += len + i + 1;
					return s + chunk.slice( 0, i );

				}

				return false;

			},

			/* minimal header reading.  modify if you want to parse more information */
			RGBE_ReadHeader = function ( buffer ) {


				// regexes to parse header info fields
				const magic_token_re = /^#\?(\S+)/,
					gamma_re = /^\s*GAMMA\s*=\s*(\d+(\.\d+)?)\s*$/,
					exposure_re = /^\s*EXPOSURE\s*=\s*(\d+(\.\d+)?)\s*$/,
					format_re = /^\s*FORMAT=(\S+)\s*$/,
					dimensions_re = /^\s*\-Y\s+(\d+)\s+\+X\s+(\d+)\s*$/,

					// RGBE format header struct
					header = {

						valid: 0, /* indicate which fields are valid */

						string: '', /* the actual header string */

						comments: '', /* comments found in header */

						programtype: 'RGBE', /* listed at beginning of file to identify it after "#?". defaults to "RGBE" */

						format: '', /* RGBE format, default 32-bit_rle_rgbe */

						gamma: 1.0, /* image has already been gamma corrected with given gamma. defaults to 1.0 (no correction) */

						exposure: 1.0, /* a value of 1.0 in an image corresponds to <exposure> watts/steradian/m^2. defaults to 1.0 */

						width: 0, height: 0 /* image dimensions, width/height */

					};

				let line, match;

				if ( buffer.pos >= buffer.byteLength || ! ( line = fgets( buffer ) ) ) {

					rgbe_error( rgbe_read_error, 'no header found' );

				}

				/* if you want to require the magic token then uncomment the next line */
				if ( ! ( match = line.match( magic_token_re ) ) ) {

					rgbe_error( rgbe_format_error, 'bad initial token' );

				}

				header.valid |= RGBE_VALID_PROGRAMTYPE;
				header.programtype = match[ 1 ];
				header.string += line + '\n';

				while ( true ) {

					line = fgets( buffer );
					if ( false === line ) break;
					header.string += line + '\n';

					if ( '#' === line.charAt( 0 ) ) {

						header.comments += line + '\n';
						continue; // comment line

					}

					if ( match = line.match( gamma_re ) ) {

						header.gamma = parseFloat( match[ 1 ] );

					}

					if ( match = line.match( exposure_re ) ) {

						header.exposure = parseFloat( match[ 1 ] );

					}

					if ( match = line.match( format_re ) ) {

						header.valid |= RGBE_VALID_FORMAT;
						header.format = match[ 1 ];//'32-bit_rle_rgbe';

					}

					if ( match = line.match( dimensions_re ) ) {

						header.valid |= RGBE_VALID_DIMENSIONS;
						header.height = parseInt( match[ 1 ], 10 );
						header.width = parseInt( match[ 2 ], 10 );

					}

					if ( ( header.valid & RGBE_VALID_FORMAT ) && ( header.valid & RGBE_VALID_DIMENSIONS ) ) break;

				}

				if ( ! ( header.valid & RGBE_VALID_FORMAT ) ) {

					rgbe_error( rgbe_format_error, 'missing format specifier' );

				}

				if ( ! ( header.valid & RGBE_VALID_DIMENSIONS ) ) {

					rgbe_error( rgbe_format_error, 'missing image size specifier' );

				}

				return header;

			},

			RGBE_ReadPixels_RLE = function ( buffer, w, h ) {

				const scanline_width = w;

				if (
				// run length encoding is not allowed so read flat
					( ( scanline_width < 8 ) || ( scanline_width > 0x7fff ) ) ||
                    // this file is not run length encoded
                    ( ( 2 !== buffer[ 0 ] ) || ( 2 !== buffer[ 1 ] ) || ( buffer[ 2 ] & 0x80 ) )
				) {

					// return the flat buffer
					return new Uint8Array( buffer );

				}

				if ( scanline_width !== ( ( buffer[ 2 ] << 8 ) | buffer[ 3 ] ) ) {

					rgbe_error( rgbe_format_error, 'wrong scanline width' );

				}

				const data_rgba = new Uint8Array( 4 * w * h );

				if ( ! data_rgba.length ) {

					rgbe_error( rgbe_memory_error, 'unable to allocate buffer space' );

				}

				let offset = 0, pos = 0;

				const ptr_end = 4 * scanline_width;
				const rgbeStart = new Uint8Array( 4 );
				const scanline_buffer = new Uint8Array( ptr_end );
				let num_scanlines = h;

				// read in each successive scanline
				while ( ( num_scanlines > 0 ) && ( pos < buffer.byteLength ) ) {

					if ( pos + 4 > buffer.byteLength ) {

						rgbe_error( rgbe_read_error );

					}

					rgbeStart[ 0 ] = buffer[ pos ++ ];
					rgbeStart[ 1 ] = buffer[ pos ++ ];
					rgbeStart[ 2 ] = buffer[ pos ++ ];
					rgbeStart[ 3 ] = buffer[ pos ++ ];

					if ( ( 2 != rgbeStart[ 0 ] ) || ( 2 != rgbeStart[ 1 ] ) || ( ( ( rgbeStart[ 2 ] << 8 ) | rgbeStart[ 3 ] ) != scanline_width ) ) {

						rgbe_error( rgbe_format_error, 'bad rgbe scanline format' );

					}

					// read each of the four channels for the scanline into the buffer
					// first red, then green, then blue, then exponent
					let ptr = 0, count;

					while ( ( ptr < ptr_end ) && ( pos < buffer.byteLength ) ) {

						count = buffer[ pos ++ ];
						const isEncodedRun = count > 128;
						if ( isEncodedRun ) count -= 128;

						if ( ( 0 === count ) || ( ptr + count > ptr_end ) ) {

							rgbe_error( rgbe_format_error, 'bad scanline data' );

						}

						if ( isEncodedRun ) {

							// a (encoded) run of the same value
							const byteValue = buffer[ pos ++ ];
							for ( let i = 0; i < count; i ++ ) {

								scanline_buffer[ ptr ++ ] = byteValue;

							}
							//ptr += count;

						} else {

							// a literal-run
							scanline_buffer.set( buffer.subarray( pos, pos + count ), ptr );
							ptr += count; pos += count;

						}

					}


					// now convert data from buffer into rgba
					// first red, then green, then blue, then exponent (alpha)
					const l = scanline_width; //scanline_buffer.byteLength;
					for ( let i = 0; i < l; i ++ ) {

						let off = 0;
						data_rgba[ offset ] = scanline_buffer[ i + off ];
						off += scanline_width; //1;
						data_rgba[ offset + 1 ] = scanline_buffer[ i + off ];
						off += scanline_width; //1;
						data_rgba[ offset + 2 ] = scanline_buffer[ i + off ];
						off += scanline_width; //1;
						data_rgba[ offset + 3 ] = scanline_buffer[ i + off ];
						offset += 4;

					}

					num_scanlines --;

				}

				return data_rgba;

			};

		const RGBEByteToRGBFloat = function ( sourceArray, sourceOffset, destArray, destOffset ) {

			const e = sourceArray[ sourceOffset + 3 ];
			const scale = Math.pow( 2.0, e - 128.0 ) / 255.0;

			destArray[ destOffset + 0 ] = sourceArray[ sourceOffset + 0 ] * scale;
			destArray[ destOffset + 1 ] = sourceArray[ sourceOffset + 1 ] * scale;
			destArray[ destOffset + 2 ] = sourceArray[ sourceOffset + 2 ] * scale;
			destArray[ destOffset + 3 ] = 1;

		};

		const RGBEByteToRGBHalf = function ( sourceArray, sourceOffset, destArray, destOffset ) {

			const e = sourceArray[ sourceOffset + 3 ];
			const scale = Math.pow( 2.0, e - 128.0 ) / 255.0;

			// clamping to 65504, the maximum representable value in float16
			destArray[ destOffset + 0 ] = DataUtils.toHalfFloat( Math.min( sourceArray[ sourceOffset + 0 ] * scale, 65504 ) );
			destArray[ destOffset + 1 ] = DataUtils.toHalfFloat( Math.min( sourceArray[ sourceOffset + 1 ] * scale, 65504 ) );
			destArray[ destOffset + 2 ] = DataUtils.toHalfFloat( Math.min( sourceArray[ sourceOffset + 2 ] * scale, 65504 ) );
			destArray[ destOffset + 3 ] = DataUtils.toHalfFloat( 1 );

		};

		const byteArray = new Uint8Array( buffer );
		byteArray.pos = 0;
		const rgbe_header_info = RGBE_ReadHeader( byteArray );

		const w = rgbe_header_info.width,
			h = rgbe_header_info.height,
			image_rgba_data = RGBE_ReadPixels_RLE( byteArray.subarray( byteArray.pos ), w, h );


		let data, type;
		let numElements;

		switch ( this.type ) {

			case FloatType:

				numElements = image_rgba_data.length / 4;
				const floatArray = new Float32Array( numElements * 4 );

				for ( let j = 0; j < numElements; j ++ ) {

					RGBEByteToRGBFloat( image_rgba_data, j * 4, floatArray, j * 4 );

				}

				data = floatArray;
				type = FloatType;
				break;

			case HalfFloatType:

				numElements = image_rgba_data.length / 4;
				const halfArray = new Uint16Array( numElements * 4 );

				for ( let j = 0; j < numElements; j ++ ) {

					RGBEByteToRGBHalf( image_rgba_data, j * 4, halfArray, j * 4 );

				}

				data = halfArray;
				type = HalfFloatType;
				break;

			default:

				throw new Error( 'THREE.HDRLoader: Unsupported type: ' + this.type );

		}

		return {
			width: w, height: h,
			data: data,
			header: rgbe_header_info.string,
			gamma: rgbe_header_info.gamma,
			exposure: rgbe_header_info.exposure,
			type: type,
			colorSpace: LinearSRGBColorSpace$3,
			minFilter: LinearFilter$1,
			magFilter: LinearFilter$1,
			generateMipmaps: false,
			flipY: true
		};

	}

	/**
     * Sets the texture type.
     *
     * @param {(HalfFloatType|FloatType)} value - The texture type to set.
     * @return {HDRLoader} A reference to this loader.
     */
	setDataType( value ) {

		this.type = value;
		return this;

	}

}

/** Shared with the compiler, which also runs without a DOM in a Worker. */
const XRIFT_SCENE_SKYBOX_USER_DATA_KEY = "xriftSceneSkybox";

const {jsx:_jsx$5,jsxs:_jsxs$2} = await importShared('react/jsx-runtime');

/**
 * Scene-wide state a behavior graph can change, and the named events it sends.
 *
 * The screen fade, the compositor, fog, ambient light, the sky and the camera
 * belong to no Entity, so they cannot go through the per-Entity bridges the
 * other targets use. They are held here, on one bridge attached to the Scene
 * root, and applied by a component both Studio Play and a published world
 * mount.
 *
 * They are owner-ordered overrides rather than commands on purpose: a fade is a
 * state, so releasing the trigger that set it puts the authored look back —
 * which is what Play Stop has to do.
 *
 * Everything here is client-local. A graph runs inside each viewer's own
 * runtime, so a「画質を上げる」button changes the picture for whoever pressed it
 * and leaves every other viewer alone. Nothing is synchronised and nothing is
 * saved: the authored Scene settings are what a fresh viewer sees.
 */
const {createContext: createContext$2,useContext: useContext$2,useEffect: useEffect$4,useMemo: useMemo$5,useRef: useRef$5,useState: useState$1} = await importShared('react');

const {useFrame: useFrame$5,useThree: useThree$3} = await importShared('@react-three/fiber');

const {AmbientLight: AmbientLight$1,Color: Color$3,EquirectangularReflectionMapping,Fog: Fog$1,Group,LinearSRGBColorSpace: LinearSRGBColorSpace$2,PerspectiveCamera,DoubleSide,ShaderMaterial: ShaderMaterial$1,SRGBColorSpace: SRGBColorSpace$3,TextureLoader: TextureLoader$1} = await importShared('three');
const XRIFT_SCENE_RUNTIME_USER_DATA_KEY = "xriftSceneRuntime";
/**
 * The authored compositor values, published for whoever needs to read them.
 *
 * `xrift/toggleProperty` has to know what「今ON/OFFどちらか」is before it can
 * flip it, and for bloom or AO the answer lives in the Scene settings the
 * compositor was handed — not in the scene graph, where fog and the sky can be
 * read straight off the objects. Publishing it beside the bridge is what lets
 * a toggle work on the first press instead of guessing the world was already
 * bright.
 */
const XRIFT_SCENE_POSTPROCESSING_BASELINE_USER_DATA_KEY = "xriftScenePostprocessingBaseline";
function publishXriftScenePostprocessingBaseline(root, baseline) {
    const holder = root.userData;
    holder[XRIFT_SCENE_POSTPROCESSING_BASELINE_USER_DATA_KEY] = baseline;
    return () => {
        delete holder[XRIFT_SCENE_POSTPROCESSING_BASELINE_USER_DATA_KEY];
    };
}
function readXriftScenePostprocessingBaseline(root) {
    const candidate = root.userData[XRIFT_SCENE_POSTPROCESSING_BASELINE_USER_DATA_KEY];
    return typeof candidate === "object" && candidate !== null
        ? candidate
        : null;
}
const IDLE_STATE = {
    revision: 0,
    exposure: null,
    fade: 0,
    fadeColor: [1, 1, 1],
    postprocessing: null,
    bloom: null,
    bloomStrength: null,
    bloomRadius: null,
    bloomThreshold: null,
    ao: null,
    grading: null,
    fog: null,
    fogColor: null,
    fogNear: null,
    fogFar: null,
    ambient: null,
    ambientColor: null,
    ambientIntensity: null,
    skybox: null,
    skyboxIbl: null,
    skyboxExposure: null,
    skyboxRotation: null,
    skyboxImage: null,
    cameraFov: null,
};
const clamp$1 = (value, lower, upper) => Math.min(upper, Math.max(lower, value));
function createXriftSceneRuntimeBridge() {
    const owners = new Map();
    let state = IDLE_STATE;
    const resolve = () => {
        const next = { ...IDLE_STATE, revision: state.revision + 1 };
        const ordered = [...owners.values()].sort((left, right) => left.order - right.order || left.key.localeCompare(right.key));
        for (const owner of ordered) {
            const overrides = owner.overrides;
            if (overrides.exposure !== undefined) {
                next.exposure = clamp$1(overrides.exposure, 0, 16);
            }
            if (overrides.fade !== undefined)
                next.fade = clamp$1(overrides.fade, 0, 1);
            if (overrides.fadeColor !== undefined)
                next.fadeColor = overrides.fadeColor;
            if (overrides.postprocessing !== undefined) {
                next.postprocessing = overrides.postprocessing;
            }
            if (overrides.bloom !== undefined)
                next.bloom = overrides.bloom;
            if (overrides.bloomStrength !== undefined) {
                next.bloomStrength = clamp$1(overrides.bloomStrength, 0, 5);
            }
            if (overrides.bloomRadius !== undefined) {
                next.bloomRadius = clamp$1(overrides.bloomRadius, 0, 1);
            }
            if (overrides.bloomThreshold !== undefined) {
                next.bloomThreshold = clamp$1(overrides.bloomThreshold, 0, 1);
            }
            if (overrides.ao !== undefined)
                next.ao = overrides.ao;
            if (overrides.grading !== undefined)
                next.grading = overrides.grading;
            if (overrides.fog !== undefined)
                next.fog = overrides.fog;
            if (overrides.fogColor !== undefined)
                next.fogColor = overrides.fogColor;
            if (overrides.fogNear !== undefined) {
                next.fogNear = Math.max(0, overrides.fogNear);
            }
            if (overrides.fogFar !== undefined) {
                next.fogFar = Math.max(0, overrides.fogFar);
            }
            if (overrides.ambient !== undefined)
                next.ambient = overrides.ambient;
            if (overrides.ambientColor !== undefined) {
                next.ambientColor = overrides.ambientColor;
            }
            if (overrides.ambientIntensity !== undefined) {
                next.ambientIntensity = clamp$1(overrides.ambientIntensity, 0, 10);
            }
            if (overrides.skybox !== undefined)
                next.skybox = overrides.skybox;
            if (overrides.skyboxIbl !== undefined)
                next.skyboxIbl = overrides.skyboxIbl;
            if (overrides.skyboxExposure !== undefined) {
                next.skyboxExposure = clamp$1(overrides.skyboxExposure, 0, 8);
            }
            if (overrides.skyboxRotation !== undefined) {
                next.skyboxRotation = overrides.skyboxRotation;
            }
            if (overrides.skyboxImage !== undefined) {
                next.skyboxImage = overrides.skyboxImage;
            }
            if (overrides.cameraFov !== undefined) {
                next.cameraFov = clamp$1(overrides.cameraFov, 1, 179);
            }
        }
        state = next;
    };
    return {
        setOwner(owner, order, key, overrides) {
            owners.set(owner, {
                order,
                key,
                overrides: { ...owners.get(owner)?.overrides, ...overrides },
            });
            resolve();
        },
        removeOwner(owner) {
            if (!owners.delete(owner))
                return;
            resolve();
        },
        read() {
            return state;
        },
    };
}
function isXriftSceneRuntimeBridge(value) {
    const candidate = value;
    return (typeof candidate === "object" &&
        candidate !== null &&
        typeof candidate.setOwner === "function" &&
        typeof candidate.removeOwner === "function" &&
        typeof candidate.read === "function");
}
function findXriftSceneRuntimeBridge(root) {
    const candidate = root.userData[XRIFT_SCENE_RUNTIME_USER_DATA_KEY];
    return isXriftSceneRuntimeBridge(candidate) ? candidate : null;
}
/**
 * The object one running world, or one Item, keeps its shared state on.
 *
 * A graph and a Script reach everything outside their own Entity by starting
 * from this object: another Entity is found below it, the bridges are read off
 * it, and a named event is heard by whoever else names it. Asking React Three
 * Fiber for the scene answers that only where nothing is portalled. Inside
 * `createPortal` the scene it hands back is the object the portal was opened
 * on, and a world published from the browser mounts every trigger and Script
 * on its Entity that way. The search then began at that Entity, so a button
 * could recolour itself and nothing else, fog included.
 *
 * Whoever mounts the content names the object instead. A world names the scene
 * it was mounted in. An Item names its own root: everything above that belongs
 * to the world it was placed in, and the Item leaves it alone.
 */
const XriftRuntimeScopeContext = createContext$2(null);
function XriftRuntimeScope({ root, children, }) {
    return (_jsx$5(XriftRuntimeScopeContext.Provider, { value: root, children: children }));
}
/** The object a surface named with `XriftRuntimeScope`, or `null` without one. */
function useXriftProvidedRuntimeScope() {
    return useContext$2(XriftRuntimeScopeContext);
}
/**
 * The object to start from.
 *
 * Studio's Play and a generated world mount triggers and Scripts in place,
 * with no portal and no provider, and for them the renderer's scene is the
 * answer it always was.
 */
function useXriftRuntimeScope() {
    const provided = useContext$2(XriftRuntimeScopeContext);
    const scene = useThree$3((state) => state.scene);
    return provided ?? scene;
}
const defaultEventScope = {};
const sceneEventScopes = new WeakMap();
function eventHandlers(scope) {
    let handlers = sceneEventScopes.get(scope);
    if (!handlers) {
        handlers = new Map();
        sceneEventScopes.set(scope, handlers);
    }
    return handlers;
}
function subscribeXriftSceneEvent(name, handler, scope = defaultEventScope) {
    const sceneEventHandlers = eventHandlers(scope);
    const existing = sceneEventHandlers.get(name) ?? new Set();
    existing.add(handler);
    sceneEventHandlers.set(name, existing);
    return () => {
        const current = sceneEventHandlers.get(name);
        if (!current)
            return;
        current.delete(handler);
        if (current.size === 0)
            sceneEventHandlers.delete(name);
    };
}
function emitXriftSceneEvent(name, payload, scope = defaultEventScope) {
    const sceneEventHandlers = eventHandlers(scope);
    const handlers = sceneEventHandlers.get(name);
    if (!handlers)
        return;
    for (const handler of [...handlers])
        handler(payload);
}
/** Script-facing signals: isolate callback errors and release every listener. */
function createScriptGraphEvents(scope, isActive, onError) {
    const subscriptions = new Set();
    let disposed = false;
    let depth = 0;
    const active = () => !disposed && isActive();
    return {
        graph: {
            on(event, handler) {
                if (!active())
                    return () => { };
                const off = subscribeXriftSceneEvent(event, () => {
                    if (!active())
                        return;
                    try {
                        const result = handler();
                        if (result)
                            void Promise.resolve(result).catch((error) => { if (active())
                                onError(error); });
                    }
                    catch (error) {
                        onError(error);
                    }
                }, scope);
                const unsubscribe = () => { off(); subscriptions.delete(unsubscribe); };
                subscriptions.add(unsubscribe);
                return unsubscribe;
            },
            emit(event) {
                if (!active())
                    return;
                // A Script can react synchronously. Stop an accidental signal cycle
                // before it overflows the stack; Graph receivers use a frame queue.
                if (depth >= 32)
                    throw new Error("Graph event recursion limit exceeded");
                depth += 1;
                try {
                    emitXriftSceneEvent(event, new Map(), scope);
                }
                finally {
                    depth -= 1;
                }
            },
        },
        dispose() {
            disposed = true;
            for (const off of [...subscriptions])
                off();
        },
    };
}
/** Snapshot delivery prevents a receiving Graph from recursively running itself. */
function createXriftGraphEventQueue(scope, names, receive) {
    let pending = [];
    let disposed = false;
    const subscriptions = [...new Set(names)].map((name) => subscribeXriftSceneEvent(name, () => {
        if (disposed)
            return;
        if (pending.length >= 1024)
            throw new Error("Graph event queue limit exceeded");
        pending.push(name);
    }, scope));
    return {
        flush() {
            const batch = pending;
            pending = [];
            for (const name of batch) {
                if (!disposed)
                    receive(name);
            }
        },
        dispose() { disposed = true; pending = []; subscriptions.forEach((off) => off()); },
    };
}
const isAmbientLight = (object) => object.isAmbientLight === true;
const isAuthoredSky = (object) => object.userData[XRIFT_SCENE_SKYBOX_USER_DATA_KEY] === true;
const linearColor$1 = (rgb) => new Color$3().setRGB(rgb[0], rgb[1], rgb[2], LinearSRGBColorSpace$2);
async function loadEquirectangularTexture(asset) {
    const format = asset.sourceFormat;
    let texture;
    if (format === "hdr" || format === "exr") {
        const Loader = format === "hdr" ? HDRLoader : EXRLoader;
        texture = await new Loader().loadAsync(asset.url);
    }
    else {
        texture = await new TextureLoader$1().loadAsync(asset.url);
        texture.colorSpace = SRGBColorSpace$3;
    }
    texture.name = asset.name ? `${asset.name} (skybox)` : "xrift-scene-skybox";
    texture.flipY = asset.flipY ?? false;
    texture.mapping = EquirectangularReflectionMapping;
    texture.needsUpdate = true;
    return texture;
}
/**
 * Starts or drops the sky image a graph asked for.
 *
 * An Asset the surface did not hand over is left alone rather than replaced
 * with a stand-in sky: an image nobody published cannot be drawn, and drawing
 * something else in its place would hide that from the author.
 */
function syncSkyboxImage(state, assets, current, onLoaded) {
    const wanted = state.skyboxImage;
    const asset = wanted ? assets?.[wanted] : undefined;
    if ((current.current?.assetId ?? null) === wanted &&
        (current.current?.assetUrl ?? undefined) === asset?.url) {
        return;
    }
    current.current?.texture?.dispose();
    if (!wanted) {
        current.current = null;
        return;
    }
    const entry = {
        assetId: wanted,
        assetUrl: asset?.url,
        texture: null,
    };
    current.current = entry;
    if (!asset)
        return;
    void loadEquirectangularTexture(asset)
        .then((texture) => {
        if (current.current !== entry) {
            texture.dispose();
            return;
        }
        entry.texture = texture;
        onLoaded();
    })
        .catch(() => {
        // A failed decode leaves the authored sky in place, which is the same
        // thing the Scene shows when the Asset is missing.
    });
}
function applyFog(scene, state, authored) {
    const touched = state.fog !== null ||
        state.fogColor !== null ||
        state.fogNear !== null ||
        state.fogFar !== null;
    if (!touched) {
        if ("fog" in authored) {
            scene.fog = authored.fog ?? null;
            delete authored.fog;
        }
        return;
    }
    if (!("fog" in authored))
        authored.fog = scene.fog;
    const base = authored.fog;
    const baseFog = base instanceof Fog$1 ? base : null;
    if (state.fog === false || (state.fog === null && !base)) {
        scene.fog = null;
        return;
    }
    const near = state.fogNear ?? baseFog?.near ?? 10;
    const far = Math.max(state.fogFar ?? baseFog?.far ?? 100, near + 0.001);
    const color = state.fogColor
        ? linearColor$1(state.fogColor)
        : (baseFog?.color.clone() ?? new Color$3(0xffffff));
    const live = scene.fog;
    if (live instanceof Fog$1 && live !== base) {
        live.color.copy(color);
        live.near = near;
        live.far = far;
        return;
    }
    scene.fog = new Fog$1(color, near, far);
}
function applyAmbient(scene, state, authored) {
    const touched = state.ambient !== null ||
        state.ambientColor !== null ||
        state.ambientIntensity !== null;
    if (!touched) {
        if (authored.ambient) {
            for (const [light, original] of authored.ambient) {
                light.visible = original.visible;
                light.intensity = original.intensity;
                light.color.copy(original.color);
            }
            delete authored.ambient;
        }
        if (authored.ownedAmbient) {
            authored.ownedAmbient.removeFromParent();
            authored.ownedAmbient.dispose();
            delete authored.ownedAmbient;
        }
        return;
    }
    const captured = authored.ambient ?? new Map();
    authored.ambient = captured;
    let found = false;
    scene.traverse((object) => {
        if (!isAmbientLight(object) || object === authored.ownedAmbient)
            return;
        found = true;
        if (!captured.has(object)) {
            captured.set(object, {
                visible: object.visible,
                intensity: object.intensity,
                color: object.color.clone(),
            });
        }
        const original = captured.get(object);
        object.visible = state.ambient ?? original.visible;
        object.intensity = state.ambientIntensity ?? original.intensity;
        object.color.copy(state.ambientColor ? linearColor$1(state.ambientColor) : original.color);
    });
    if (found) {
        if (authored.ownedAmbient) {
            authored.ownedAmbient.removeFromParent();
            authored.ownedAmbient.dispose();
            delete authored.ownedAmbient;
        }
        return;
    }
    // Nothing to turn on: the Scene has 環境光 off, which is exactly when a
    // 「明るくする」button is worth having.
    if (state.ambient === false) {
        if (authored.ownedAmbient)
            authored.ownedAmbient.visible = false;
        return;
    }
    const owned = authored.ownedAmbient ?? new AmbientLight$1(0xffffff, 1);
    if (!authored.ownedAmbient) {
        owned.name = "xrift-scene-runtime-ambient";
        scene.add(owned);
        authored.ownedAmbient = owned;
    }
    owned.visible = true;
    owned.intensity = state.ambientIntensity ?? 1;
    owned.color.copy(state.ambientColor ? linearColor$1(state.ambientColor) : new Color$3(0xffffff));
}
function applySky(scene, state, authored, override) {
    const touched = state.skybox !== null ||
        state.skyboxIbl !== null ||
        state.skyboxExposure !== null ||
        state.skyboxRotation !== null ||
        state.skyboxImage !== null;
    if (!touched) {
        if (authored.skyVisible) {
            for (const [object, visible] of authored.skyVisible) {
                object.visible = visible;
            }
            delete authored.skyVisible;
        }
        if (authored.skyUniforms) {
            for (const [material, saved] of authored.skyUniforms) {
                if (saved.exposure !== undefined && material.uniforms.uExposure) {
                    material.uniforms.uExposure.value = saved.exposure;
                }
                if (saved.rotation !== undefined && material.uniforms.uRotation) {
                    material.uniforms.uRotation.value = saved.rotation;
                }
            }
            delete authored.skyUniforms;
        }
        if ("background" in authored) {
            scene.background = authored.background ?? null;
            delete authored.background;
        }
        if ("environment" in authored) {
            scene.environment = authored.environment ?? null;
            delete authored.environment;
        }
        if (authored.backgroundIntensity !== undefined) {
            scene.backgroundIntensity = authored.backgroundIntensity;
            delete authored.backgroundIntensity;
        }
        if (authored.environmentIntensity !== undefined) {
            scene.environmentIntensity = authored.environmentIntensity;
            delete authored.environmentIntensity;
        }
        if (authored.backgroundRotation) {
            scene.backgroundRotation.copy(authored.backgroundRotation);
            delete authored.backgroundRotation;
        }
        if (authored.environmentRotation) {
            scene.environmentRotation.copy(authored.environmentRotation);
            delete authored.environmentRotation;
        }
        return;
    }
    if (!("background" in authored))
        authored.background = scene.background;
    if (!("environment" in authored))
        authored.environment = scene.environment;
    if (authored.backgroundIntensity === undefined) {
        authored.backgroundIntensity = scene.backgroundIntensity;
    }
    if (authored.environmentIntensity === undefined) {
        authored.environmentIntensity = scene.environmentIntensity;
    }
    if (!authored.backgroundRotation) {
        authored.backgroundRotation = scene.backgroundRotation.clone();
    }
    if (!authored.environmentRotation) {
        authored.environmentRotation = scene.environmentRotation.clone();
    }
    // A gradient, Box, Dome or Sky Shader sky is a mesh, so「背景を消す」is a
    // visibility change as well as a `scene.background` one.
    const skyVisible = authored.skyVisible ?? new Map();
    authored.skyVisible = skyVisible;
    const skyUniforms = authored.skyUniforms ??
        new Map();
    authored.skyUniforms = skyUniforms;
    const backgroundOn = state.skybox ?? true;
    scene.traverse((object) => {
        if (!isAuthoredSky(object))
            return;
        if (!skyVisible.has(object))
            skyVisible.set(object, object.visible);
        // A swapped image replaces a mesh sky too, so the mesh has to step aside.
        object.visible = backgroundOn && !override;
        const material = object.material;
        if (!(material instanceof ShaderMaterial$1))
            return;
        let saved = skyUniforms.get(material);
        if (!saved) {
            saved = {
                ...(typeof material.uniforms.uExposure?.value === "number"
                    ? { exposure: material.uniforms.uExposure.value }
                    : {}),
                ...(typeof material.uniforms.uRotation?.value === "number"
                    ? { rotation: material.uniforms.uRotation.value }
                    : {}),
            };
            skyUniforms.set(material, saved);
        }
        if (state.skyboxExposure !== null && material.uniforms.uExposure) {
            material.uniforms.uExposure.value = state.skyboxExposure;
        }
        else if (saved.exposure !== undefined && material.uniforms.uExposure) {
            material.uniforms.uExposure.value = saved.exposure;
        }
        if (state.skyboxRotation !== null && material.uniforms.uRotation) {
            material.uniforms.uRotation.value = (state.skyboxRotation * Math.PI) / 180;
        }
        else if (saved.rotation !== undefined && material.uniforms.uRotation) {
            material.uniforms.uRotation.value = saved.rotation;
        }
    });
    if (state.skybox === false) {
        scene.background = null;
    }
    else if (override) {
        scene.background = override;
    }
    else {
        // Revert to the authored background while a replacement loads or after
        // skyboxImage is cleared, so a disposed override texture never stays bound.
        scene.background = authored.background ?? null;
    }
    const iblOn = state.skyboxIbl;
    if (iblOn === false) {
        scene.environment = null;
    }
    else if (override) {
        scene.environment = override;
    }
    else {
        scene.environment = authored.environment ?? null;
    }
    if (state.skyboxExposure !== null) {
        scene.backgroundIntensity = state.skyboxExposure;
        scene.environmentIntensity = state.skyboxExposure;
    }
    if (state.skyboxRotation !== null) {
        const radians = (state.skyboxRotation * Math.PI) / 180;
        scene.backgroundRotation.set(0, radians, 0);
        scene.environmentRotation.set(0, radians, 0);
    }
}
function applyCamera(camera, state, authored) {
    if (!(camera instanceof PerspectiveCamera))
        return;
    if (state.cameraFov === null) {
        if (authored.cameraFov !== undefined) {
            camera.fov = authored.cameraFov;
            camera.updateProjectionMatrix();
            delete authored.cameraFov;
        }
        return;
    }
    if (authored.cameraFov === undefined)
        authored.cameraFov = camera.fov;
    if (camera.fov === state.cameraFov)
        return;
    camera.fov = state.cameraFov;
    camera.updateProjectionMatrix();
}
function applyEnvironment(scene, camera, state, authored, override) {
    applyFog(scene, state, authored);
    applyAmbient(scene, state, authored);
    applySky(scene, state, authored, override);
    applyCamera(camera, state, authored);
}
/** Puts every field a graph changed back, for Stop and unmount. */
function restoreAuthoredScene(scene, camera, authored) {
    applyFog(scene, IDLE_STATE, authored);
    applyAmbient(scene, IDLE_STATE, authored);
    applySky(scene, IDLE_STATE, authored, null);
    // The camera can already be gone when the whole Canvas unmounts; there is
    // nothing left to restore a field of view onto in that case.
    if (camera)
        applyCamera(camera, IDLE_STATE, authored);
}
/**
 * Applies the Scene bridge.
 *
 * Exposure and the fade are written every frame because the compositor also
 * writes exposure whenever its settings change; the last writer each frame is
 * what the viewer sees, and a graph's exposure has to be that. Everything else
 * is applied only when the bridge's revision changes, so a world whose graph
 * never touches the sky does no per-frame work for it.
 *
 * Bloom, AO and grading are deliberately absent: `ScenePostprocessing` owns
 * those passes and reads the same bridge itself, rather than having them
 * written into it from two places.
 */
function XriftSceneRuntime({ enabled = true, assets, }) {
    const scene = useThree$3((state) => state.scene);
    const bridge = useMemo$5(() => createXriftSceneRuntimeBridge(), []);
    const fadeRef = useRef$5(null);
    const authoredExposure = useRef$5(null);
    const appliedRevision = useRef$5(null);
    const appliedAssets = useRef$5(assets);
    const skyboxTexture = useRef$5(null);
    const authored = useRef$5({});
    const lastCamera = useRef$5(null);
    useEffect$4(() => {
        if (!enabled)
            return;
        const holder = scene.userData;
        holder[XRIFT_SCENE_RUNTIME_USER_DATA_KEY] = bridge;
        return () => {
            delete holder[XRIFT_SCENE_RUNTIME_USER_DATA_KEY];
        };
    }, [bridge, enabled, scene]);
    useEffect$4(() => {
        // Stop, unmount and hot reload all land here. Everything a graph changed is
        // runtime-only, so the authored Scene has to be back before the next frame
        // draws — the same contract a Script's overrides keep.
        const owned = authored;
        const texture = skyboxTexture;
        const camera = lastCamera;
        return () => {
            restoreAuthoredScene(scene, camera.current, owned.current);
            owned.current = {};
            texture.current?.texture?.dispose();
            texture.current = null;
            appliedRevision.current = null;
        };
    }, [scene]);
    useFrame$5(({ camera, gl }) => {
        lastCamera.current = camera;
        const state = bridge.read();
        if (state.exposure === null) {
            if (authoredExposure.current !== null) {
                gl.toneMappingExposure = authoredExposure.current;
                authoredExposure.current = null;
            }
        }
        else {
            if (authoredExposure.current === null) {
                authoredExposure.current = gl.toneMappingExposure;
            }
            gl.toneMappingExposure = state.exposure;
        }
        if (appliedRevision.current !== state.revision ||
            appliedAssets.current !== assets) {
            appliedRevision.current = state.revision;
            appliedAssets.current = assets;
            syncSkyboxImage(state, assets, skyboxTexture, () => {
                // An image that finishes decoding after its write has to be put up on
                // its own: the revision it belonged to is already applied, and waiting
                // for the next one would leave the old sky there indefinitely.
                applyEnvironment(scene, camera, bridge.read(), authored.current, skyboxTexture.current?.texture ?? null);
            });
            applyEnvironment(scene, camera, state, authored.current, skyboxTexture.current?.texture ?? null);
        }
        const mesh = fadeRef.current;
        if (!mesh)
            return;
        const visible = state.fade > 0.001;
        mesh.visible = visible;
        if (!visible)
            return;
        const material = mesh.material;
        material.opacity = state.fade;
        material.color.setRGB(state.fadeColor[0], state.fadeColor[1], state.fadeColor[2], LinearSRGBColorSpace$2);
    });
    if (!enabled)
        return null;
    return (_jsxs$2("mesh", { ref: fadeRef, renderOrder: 10000, frustumCulled: false, visible: false, children: [_jsx$5("planeGeometry", { args: [2, 2] }), _jsx$5("meshBasicMaterial", { side: DoubleSide, fog: false, onBeforeCompile: (shader) => {
                    shader.vertexShader = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";
                }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 })] }));
}

const {Fragment:_Fragment$1,jsx:_jsx$4,jsxs:_jsxs$1} = await importShared('react/jsx-runtime');

const {useLayoutEffect: useLayoutEffect$1,useMemo: useMemo$4,useRef: useRef$4} = await importShared('react');

const {useFrame: useFrame$4,useThree: useThree$2} = await importShared('@react-three/fiber');

const {AmbientLight,BasicShadowMap,DirectionalLight,HemisphereLight,Object3D,PCFShadowMap,PCFSoftShadowMap,PointLight,RectAreaLight,SpotLight,VSMShadowMap} = await importShared('three');

const XRIFT_LIGHT_RUNTIME_USER_DATA_KEY = "xriftLightRuntime";
function XriftShadowMapSettings({ type }) {
    const gl = useThree$2((state) => state.gl);
    const scene = useThree$2((state) => state.scene);
    const invalidate = useThree$2((state) => state.invalidate);
    useLayoutEffect$1(() => {
        const previous = gl.shadowMap.type;
        gl.shadowMap.type = type === "basic" ? BasicShadowMap : type === "pcfSoft" ? PCFSoftShadowMap : type === "vsm" ? VSMShadowMap : PCFShadowMap;
        gl.shadowMap.needsUpdate = true;
        if (previous !== gl.shadowMap.type) {
            scene.traverse((object) => {
                const material = object.material;
                for (const entry of Array.isArray(material) ? material : material ? [material] : [])
                    entry.needsUpdate = true;
            });
        }
        invalidate();
        return () => {
            const current = gl.shadowMap.type;
            gl.shadowMap.type = previous;
            gl.shadowMap.needsUpdate = true;
            if (current !== previous) {
                scene.traverse((object) => {
                    const material = object.material;
                    for (const entry of Array.isArray(material) ? material : material ? [material] : [])
                        entry.needsUpdate = true;
                });
            }
        };
    }, [gl, invalidate, scene, type]);
    return null;
}
const XRIFT_LIGHT_TYPES = [
    "ambient",
    "directional",
    "hemisphere",
    "point",
    "spot",
    "rectArea",
];
/**
 * Owner-ordered Light overrides shared by Studio Play and generated output.
 * The bridge is DOM-free so composition and cleanup can be fixture-tested.
 */
function createXriftLightRuntimeBridge(options) {
    const owners = new Map();
    let authored = normalizeLightRuntimeOverrides(options);
    let state = {
        revision: 0,
        componentId: options.componentId,
        lightType: options.lightType,
        enabled: authored.enabled ?? true,
        color: authored.color ?? "#ffffff",
        intensity: authored.intensity ?? 1,
        ...(authored.distance !== undefined
            ? { distance: authored.distance }
            : {}),
    };
    const recompute = () => {
        const next = {
            revision: state.revision + 1,
            componentId: options.componentId,
            lightType: options.lightType,
            enabled: authored.enabled ?? true,
            color: authored.color ?? "#ffffff",
            intensity: authored.intensity ?? 1,
            ...(authored.distance !== undefined
                ? { distance: authored.distance }
                : {}),
        };
        const ordered = [...owners.values()].sort((left, right) => left.order - right.order || left.key.localeCompare(right.key));
        for (const owner of ordered) {
            Object.assign(next, owner.overrides);
        }
        state = next;
    };
    return {
        setOwner(owner, order, key, overrides) {
            owners.set(owner, {
                order,
                key,
                overrides: normalizeLightRuntimeOverrides(overrides),
            });
            recompute();
        },
        removeOwner(owner) {
            if (!owners.delete(owner))
                return;
            recompute();
        },
        read: () => state,
        configure(next) {
            authored = {
                ...authored,
                ...normalizeLightRuntimeOverrides(next),
            };
            recompute();
        },
    };
}
/**
 * Creates the owner-scoped `ctx.lights` implementation without React. Keeping
 * discovery here lets the host and fixtures share exactly the same Entity
 * boundary and late-mounted Light behavior.
 */
function createXriftLightRuntimeResources({ object3d, entityId, componentId, order, }) {
    let disposed = false;
    let nextWriteRevision = 0;
    const ownerToken = {};
    const owned = new Set();
    const appliedKeys = new Map();
    const rootLayer = {
        selector: {},
        overrides: {},
        revisions: {},
    };
    const layers = new Map([
        [lightSelectorKey(rootLayer.selector), rootLayer],
    ]);
    const handles = new Map();
    const matchingBridges = (selector) => {
        if (disposed)
            return [];
        const matches = [];
        const seen = new Set();
        forEachOwnedLightBridge(object3d, entityId, (bridge) => {
            if (seen.has(bridge) || !lightSelectorMatches(selector, bridge.read())) {
                return;
            }
            seen.add(bridge);
            matches.push(bridge);
        });
        return matches;
    };
    const synchronize = (force = false) => {
        if (disposed)
            return;
        const current = new Set();
        forEachOwnedLightBridge(object3d, entityId, (bridge) => {
            if (current.has(bridge))
                return;
            current.add(bridge);
            const overrides = mergeLightLayers([...layers.values()], bridge.read());
            const key = JSON.stringify([
                overrides.enabled ?? null,
                overrides.color ?? null,
                overrides.intensity ?? null,
                overrides.distance ?? null,
            ]);
            if (Object.keys(overrides).length === 0) {
                if (owned.has(bridge))
                    bridge.removeOwner(ownerToken);
                owned.delete(bridge);
                appliedKeys.delete(bridge);
                return;
            }
            const newlyOwned = !owned.has(bridge);
            owned.add(bridge);
            if (force || newlyOwned || appliedKeys.get(bridge) !== key) {
                bridge.setOwner(ownerToken, order, componentId, overrides);
                appliedKeys.set(bridge, key);
            }
        });
        for (const bridge of [...owned]) {
            if (current.has(bridge))
                continue;
            bridge.removeOwner(ownerToken);
            owned.delete(bridge);
            appliedKeys.delete(bridge);
        }
    };
    const setOverride = (layer, key, value) => {
        if (disposed)
            return 0;
        layer.overrides[key] = value;
        nextWriteRevision += 1;
        layer.revisions[key] = nextWriteRevision;
        synchronize(true);
        return matchingBridges(layer.selector).length;
    };
    const resetLayer = (layer) => {
        layer.overrides = {};
        layer.revisions = {};
        synchronize(true);
    };
    const createHandle = (layer) => ({
        count: () => matchingBridges(layer.selector).length,
        setEnabled: (value) => setOverride(layer, "enabled", Boolean(value)),
        setColor: (value) => setOverride(layer, "color", normalizeScriptLightColor(value)),
        setIntensity: (value) => setOverride(layer, "intensity", clampNonNegative$2(value)),
        setDistance(value) {
            setOverride(layer, "distance", clampNonNegative$2(value));
            return matchingBridges(layer.selector).filter((bridge) => {
                const { lightType } = bridge.read();
                return lightType === "point" || lightType === "spot";
            }).length;
        },
        reset: () => resetLayer(layer),
    });
    const rootHandle = createHandle(rootLayer);
    const resetAll = () => {
        for (const layer of layers.values()) {
            layer.overrides = {};
            layer.revisions = {};
        }
        for (const bridge of owned)
            bridge.removeOwner(ownerToken);
        owned.clear();
        appliedKeys.clear();
    };
    return {
        lights: {
            ...rootHandle,
            list: () => matchingBridges({}).map((bridge) => lightRuntimeInfo(bridge.read())),
            select(selector) {
                const normalized = normalizeLightSelector(selector);
                const key = lightSelectorKey(normalized);
                if (key === lightSelectorKey(rootLayer.selector)) {
                    return rootHandle;
                }
                const cached = handles.get(key);
                if (cached)
                    return cached;
                const layer = {
                    selector: normalized,
                    overrides: {},
                    revisions: {},
                };
                layers.set(key, layer);
                const handle = createHandle(layer);
                handles.set(key, handle);
                return handle;
            },
            reset: resetAll,
        },
        update: () => synchronize(false),
        dispose() {
            if (disposed)
                return;
            resetAll();
            disposed = true;
            layers.clear();
            handles.clear();
        },
    };
}
/** ライトマップへ焼いたために描画で消しているライトの印。 */
const XRIFT_LIGHT_BAKED_USER_DATA_KEY = "xriftLightBaked";
/**
 * One authored Light implementation for Studio and classic JSX output.
 * Script hosts discover the bridge on the concrete Three.js Light object.
 */
function XriftScriptLight({ componentId, lightType, enabled, color, intensity, castShadow, targetPosition = [0, 0, -1], map = null, shadowIntensity = 1, shadowStyle = "soft", shadowMapSize = 256, shadowMapWidth = shadowMapSize, shadowMapHeight = shadowMapSize, shadowRadius = 2, shadowBias = -2e-4, shadowNormalBias = 0.35, shadowBlurSamples = 8, shadowAutoUpdate = true, shadowCameraNear, shadowCameraFar, shadowCameraLeft = -120, shadowCameraRight = 120, shadowCameraTop = 120, shadowCameraBottom = -120, shadowFocus = 1, shadowAspect = 1, groundColor = "#334155", distance = 0, decay = 2, angle = Math.PI / 3, penumbra = 0.5, width = 1, height = 1, baked = false, }) {
    const light = useMemo$4(() => createThreeLight(lightType), [lightType]);
    const target = useMemo$4(() => lightType === "directional" || lightType === "spot"
        ? new Object3D()
        : null, [lightType]);
    const bridge = useMemo$4(() => createXriftLightRuntimeBridge({
        componentId,
        lightType,
        enabled,
        color,
        intensity,
        ...(lightType === "point" || lightType === "spot"
            ? { distance }
            : {}),
    }), [componentId, lightType]);
    const appliedRevision = useRef$4(-1);
    useLayoutEffect$1(() => {
        const previous = light.userData[XRIFT_LIGHT_RUNTIME_USER_DATA_KEY];
        light.userData[XRIFT_LIGHT_RUNTIME_USER_DATA_KEY] = bridge;
        return () => {
            if (light.userData[XRIFT_LIGHT_RUNTIME_USER_DATA_KEY] !== bridge) {
                return;
            }
            if (previous === undefined) {
                delete light.userData[XRIFT_LIGHT_RUNTIME_USER_DATA_KEY];
            }
            else {
                light.userData[XRIFT_LIGHT_RUNTIME_USER_DATA_KEY] = previous;
            }
        };
    }, [bridge, light]);
    useLayoutEffect$1(() => () => {
        light.dispose();
    }, [light]);
    useLayoutEffect$1(() => {
        bridge.configure({
            enabled,
            color,
            intensity,
            ...(lightType === "point" || lightType === "spot"
                ? { distance }
                : {}),
        });
        configureThreeLight(light, target, {
            castShadow,
            shadowIntensity,
            shadowStyle,
            shadowMapWidth,
            shadowMapHeight,
            shadowRadius,
            shadowBias,
            shadowNormalBias,
            shadowBlurSamples,
            shadowAutoUpdate,
            shadowCameraNear,
            shadowCameraFar,
            shadowCameraLeft,
            shadowCameraRight,
            shadowCameraTop,
            shadowCameraBottom,
            shadowFocus,
            shadowAspect,
            map,
            groundColor,
            distance,
            decay,
            angle,
            penumbra,
            width,
            height,
        });
        const state = bridge.read();
        applyLightRuntimeState(light, state, baked);
        appliedRevision.current = state.revision;
    }, [
        angle,
        baked,
        bridge,
        castShadow,
        shadowIntensity,
        shadowStyle,
        shadowMapSize,
        shadowMapWidth,
        shadowMapHeight,
        shadowRadius,
        shadowBias,
        shadowNormalBias,
        shadowBlurSamples,
        shadowAutoUpdate,
        shadowCameraNear,
        shadowCameraFar,
        shadowCameraLeft,
        shadowCameraRight,
        shadowCameraTop,
        shadowCameraBottom,
        shadowFocus,
        shadowAspect,
        map,
        color,
        decay,
        distance,
        enabled,
        groundColor,
        height,
        intensity,
        light,
        lightType,
        penumbra,
        target,
        width,
    ]);
    useFrame$4(() => {
        const state = bridge.read();
        if (state.revision === appliedRevision.current)
            return;
        applyLightRuntimeState(light, state, baked);
        appliedRevision.current = state.revision;
    });
    return (_jsxs$1(_Fragment$1, { children: [_jsx$4("primitive", { object: light }), target ? _jsx$4("primitive", { object: target, position: targetPosition }) : null] }));
}
function createThreeLight(lightType) {
    switch (lightType) {
        case "ambient":
            return new AmbientLight();
        case "directional":
            return new DirectionalLight();
        case "hemisphere":
            return new HemisphereLight();
        case "point":
            return new PointLight();
        case "spot":
            return new SpotLight();
        case "rectArea":
            return new RectAreaLight();
    }
}
function configureThreeLight(light, target, authored) {
    if (light instanceof DirectionalLight ||
        light instanceof PointLight ||
        light instanceof SpotLight) {
        light.castShadow = authored.castShadow;
        if (authored.castShadow) {
            // Three's defaults assume a tabletop scene: a directional shadow camera
            // spans ±5m and carries no bias. Over a Terrain that leaves a sharp
            // square where shadows exist inside and vanish outside, torn into moire
            // stripes of self-shadowing acne. The normal bias removes the acne; the
            // wide frustum removes the square.
            light.shadow.intensity = authored.shadowIntensity;
            const mapSizeChanged = light.shadow.mapSize.x !== authored.shadowMapWidth || light.shadow.mapSize.y !== authored.shadowMapHeight;
            light.shadow.mapSize.set(authored.shadowMapWidth, authored.shadowMapHeight);
            light.shadow.radius = authored.shadowStyle === "hard" ? 0 : authored.shadowRadius;
            light.shadow.bias = authored.shadowBias;
            light.shadow.normalBias = authored.shadowNormalBias;
            light.shadow.blurSamples = authored.shadowBlurSamples;
            light.shadow.autoUpdate = authored.shadowAutoUpdate;
            light.shadow.needsUpdate = true;
            if (light instanceof DirectionalLight) {
                light.shadow.camera.left = authored.shadowCameraLeft;
                light.shadow.camera.right = authored.shadowCameraRight;
                light.shadow.camera.top = authored.shadowCameraTop;
                light.shadow.camera.bottom = authored.shadowCameraBottom;
            }
            if (light instanceof SpotLight) {
                light.shadow.focus = authored.shadowFocus;
                light.shadow.aspect = authored.shadowAspect;
            }
            light.shadow.camera.near = authored.shadowCameraNear ?? (light instanceof DirectionalLight ? 1 : 0.5);
            light.shadow.camera.far = authored.shadowCameraFar ?? (light instanceof DirectionalLight ? 400 : 500);
            light.shadow.camera.updateProjectionMatrix();
            // The map may already exist at the old size when a light toggles.
            if (mapSizeChanged) {
                light.shadow.map?.dispose();
                light.shadow.map = null;
            }
        }
    }
    if (light instanceof HemisphereLight) {
        light.groundColor.set(authored.groundColor);
    }
    if (light instanceof PointLight || light instanceof SpotLight) {
        light.distance = clampNonNegative$2(authored.distance);
        light.decay = clampNonNegative$2(authored.decay);
    }
    if (light instanceof SpotLight) {
        light.angle = clamp(authored.angle, Number.EPSILON, Math.PI / 2);
        light.penumbra = clamp(authored.penumbra, 0, 1);
        light.map = authored.map;
    }
    if (light instanceof RectAreaLight) {
        light.width = clampNonNegative$2(authored.width);
        light.height = clampNonNegative$2(authored.height);
    }
    if (target &&
        (light instanceof DirectionalLight || light instanceof SpotLight)) {
        light.target = target;
        target.updateMatrixWorld();
    }
}
function applyLightRuntimeState(light, state, baked) {
    // 焼いたライトは、作者が有効にしていても描画では照らさない。
    light.visible = state.enabled && !baked;
    if (baked)
        light.userData[XRIFT_LIGHT_BAKED_USER_DATA_KEY] = true;
    else
        delete light.userData[XRIFT_LIGHT_BAKED_USER_DATA_KEY];
    light.color.set(state.color);
    light.intensity = clampNonNegative$2(state.intensity);
    if (state.distance !== undefined &&
        (light instanceof PointLight || light instanceof SpotLight)) {
        light.distance = clampNonNegative$2(state.distance);
    }
}
function normalizeLightRuntimeOverrides(value) {
    return {
        ...(value.enabled !== undefined ? { enabled: Boolean(value.enabled) } : {}),
        ...(value.color !== undefined ? { color: value.color } : {}),
        ...(value.intensity !== undefined
            ? { intensity: clampNonNegative$2(value.intensity) }
            : {}),
        ...(value.distance !== undefined
            ? { distance: clampNonNegative$2(value.distance) }
            : {}),
    };
}
function mergeLightLayers(layers, state) {
    const merged = {};
    const revisions = {};
    for (const layer of layers) {
        if (!lightSelectorMatches(layer.selector, state))
            continue;
        for (const field of [
            "enabled",
            "color",
            "intensity",
            "distance",
        ]) {
            const revision = layer.revisions[field];
            const value = layer.overrides[field];
            if ((field === "distance" &&
                state.lightType !== "point" &&
                state.lightType !== "spot") ||
                revision === undefined ||
                value === undefined ||
                revision < (revisions[field] ?? -1)) {
                continue;
            }
            revisions[field] = revision;
            Object.assign(merged, { [field]: value });
        }
    }
    return merged;
}
function normalizeLightSelector(selector) {
    return {
        ...(typeof selector.componentId === "string" &&
            selector.componentId.trim()
            ? { componentId: selector.componentId.trim() }
            : {}),
        ...(XRIFT_LIGHT_TYPES.includes(selector.lightType)
            ? { lightType: selector.lightType }
            : {}),
    };
}
function lightSelectorKey(selector) {
    return JSON.stringify([
        selector.componentId ?? null,
        selector.lightType ?? null,
    ]);
}
function lightSelectorMatches(selector, state) {
    return ((selector.componentId === undefined ||
        selector.componentId === state.componentId) &&
        (selector.lightType === undefined ||
            selector.lightType === state.lightType));
}
function lightRuntimeInfo(state) {
    return {
        componentId: state.componentId,
        lightType: state.lightType,
        enabled: state.enabled,
        color: typeof state.color === "string" || typeof state.color === "number"
            ? state.color
            : "#ffffff",
        intensity: clampNonNegative$2(state.intensity),
        ...(state.distance !== undefined
            ? { distance: clampNonNegative$2(state.distance) }
            : {}),
    };
}
function normalizeScriptLightColor(value) {
    if (typeof value === "number") {
        return Number.isFinite(value) ? value : 0xffffff;
    }
    const normalized = value.trim();
    return normalized || "#ffffff";
}
function forEachOwnedLightBridge(root, entityId, callback) {
    const visit = (object) => {
        if (object !== root) {
            const marker = lightEntityMarker(object);
            if (marker && marker !== entityId)
                return;
        }
        const candidate = object.userData[XRIFT_LIGHT_RUNTIME_USER_DATA_KEY];
        if (isLightRuntimeBridge(candidate))
            callback(candidate);
        for (const child of object.children)
            visit(child);
    };
    visit(root);
}
function isLightRuntimeBridge(value) {
    return (typeof value === "object" &&
        value !== null &&
        typeof value.setOwner === "function" &&
        typeof value.removeOwner === "function" &&
        typeof value.read === "function");
}
function lightEntityMarker(object) {
    const data = object.userData;
    const candidate = data.renderedEntityId ??
        data.xriftEntityId ??
        data.xriftStudioEntityId ??
        data.authoringEntityId;
    return typeof candidate === "string" ? candidate : undefined;
}
function clampNonNegative$2(value) {
    return Number.isFinite(value) ? Math.max(0, value) : 0;
}
function clamp(value, minimum, maximum) {
    return Number.isFinite(value)
        ? Math.min(maximum, Math.max(minimum, value))
        : minimum;
}

/**
 * Runtime overrides for a Text panel.
 *
 * A Text Component is typeset from one config object, so「押したら文字が変わる」
 * has nowhere to land unless something can change that object without editing
 * the Scene. This is that something: the same owner-ordered bridge Light,
 * Particle and Audio Source already use, parked on the panel object so a
 * behavior graph or a Script can find it through the Entity it belongs to.
 *
 * Overrides are runtime-only. Stop, a restart or a failure removes the owner
 * and the panel goes back to the authored text, exactly like every other
 * bridge — nothing here is ever written to the document.
 */
const XRIFT_TEXT_RUNTIME_USER_DATA_KEY = "xriftTextRuntime";
function createXriftTextRuntimeBridge(componentId) {
    const owners = new Map();
    let state = {
        revision: 0,
        componentId,
        enabled: null,
        overrides: {},
    };
    const resolve = () => {
        const merged = {};
        const ordered = [...owners.values()].sort((left, right) => left.order - right.order || left.key.localeCompare(right.key));
        // Later owners win field by field, so two Scripts changing different parts
        // of one sign compose instead of the second erasing the first.
        for (const owner of ordered)
            Object.assign(merged, owner.overrides);
        const { enabled = null, ...rest } = merged;
        state = {
            revision: state.revision + 1,
            componentId,
            enabled,
            overrides: rest,
        };
    };
    return {
        setOwner(owner, order, key, overrides) {
            owners.set(owner, {
                order,
                key,
                overrides: { ...owners.get(owner)?.overrides, ...overrides },
            });
            resolve();
        },
        removeOwner(owner) {
            if (!owners.delete(owner))
                return;
            resolve();
        },
        read() {
            return state;
        },
    };
}
function isXriftTextRuntimeBridge(value) {
    const candidate = value;
    return (typeof candidate === "object" &&
        candidate !== null &&
        typeof candidate.setOwner === "function" &&
        typeof candidate.removeOwner === "function" &&
        typeof candidate.read === "function");
}
/**
 * The config the panel should typeset, after this viewer's overrides.
 *
 * An absent override leaves the authored field alone, which is what lets a
 * graph change only the colour of a sign whose text an author is still editing.
 */
function applyXriftTextRuntimeOverrides(config, overrides) {
    const keys = Object.keys(overrides);
    if (keys.length === 0)
        return config;
    const next = { ...config };
    if (overrides.text !== undefined)
        next.text = overrides.text;
    if (overrides.color !== undefined)
        next.color = overrides.color;
    if (overrides.fontSize !== undefined) {
        next.fontSize = Math.max(0.001, overrides.fontSize);
    }
    if (overrides.fontWeight !== undefined) {
        next.fontWeight = Math.min(900, Math.max(100, overrides.fontWeight));
    }
    if (overrides.outlineWidth !== undefined) {
        next.outlineWidth = Math.max(0, overrides.outlineWidth);
    }
    if (overrides.outlineColor !== undefined) {
        next.outlineColor = overrides.outlineColor;
    }
    if (overrides.letterSpacing !== undefined) {
        next.letterSpacing = overrides.letterSpacing;
    }
    if (overrides.lineHeight !== undefined) {
        next.lineHeight = Math.max(0.1, overrides.lineHeight);
    }
    if (overrides.maxWidth !== undefined) {
        // 0 means「折り返さない」rather than a zero-width column, which would
        // typeset one character per line.
        next.maxWidth = overrides.maxWidth > 0 ? overrides.maxWidth : undefined;
    }
    if (overrides.textAlign !== undefined)
        next.textAlign = overrides.textAlign;
    if (overrides.fontId !== undefined) {
        // A catalog id replaces the catalog choice; the imported font file wins
        // over both, so switching faces means dropping it for this viewer.
        next.fontId = overrides.fontId;
        next.fontUrl = undefined;
    }
    return next;
}

/**
 * Runtime overrides for an Image quad.
 *
 * An Image Component is drawn from one config object, so「押したら写真が
 * 消える」or a fade has nowhere to land unless something can change that
 * object without editing the Scene. This is that something: the same
 * owner-ordered bridge Text, Light, Particle and Audio Source use, parked on
 * the quad object so a behavior graph can find it through the Entity it
 * belongs to.
 *
 * Overrides are runtime-only. Stop, a restart or a failure removes the owner
 * and the picture goes back to the authored look, exactly like every other
 * bridge — nothing here is ever written to the document.
 */
const XRIFT_IMAGE_RUNTIME_USER_DATA_KEY = "xriftImageRuntime";
function createXriftImageRuntimeBridge(componentId) {
    const owners = new Map();
    let state = {
        revision: 0,
        componentId,
        enabled: null,
        overrides: {},
    };
    const resolve = () => {
        const merged = {};
        const ordered = [...owners.values()].sort((left, right) => left.order - right.order || left.key.localeCompare(right.key));
        // Later owners win field by field, so two graphs changing different parts
        // of one picture compose instead of the second erasing the first.
        for (const owner of ordered)
            Object.assign(merged, owner.overrides);
        const { enabled = null, ...rest } = merged;
        state = {
            revision: state.revision + 1,
            componentId,
            enabled,
            overrides: rest,
        };
    };
    return {
        setOwner(owner, order, key, overrides) {
            owners.set(owner, {
                order,
                key,
                overrides: { ...owners.get(owner)?.overrides, ...overrides },
            });
            resolve();
        },
        removeOwner(owner) {
            if (!owners.delete(owner))
                return;
            resolve();
        },
        read() {
            return state;
        },
    };
}
function isXriftImageRuntimeBridge(value) {
    const candidate = value;
    return (typeof candidate === "object" &&
        candidate !== null &&
        typeof candidate.setOwner === "function" &&
        typeof candidate.removeOwner === "function" &&
        typeof candidate.read === "function");
}
/**
 * The config the quad should draw, after this viewer's overrides.
 *
 * An absent override leaves the authored field alone, which is what lets a
 * graph fade a picture whose tint an author is still editing.
 */
function applyXriftImageRuntimeOverrides(config, overrides) {
    if (Object.keys(overrides).length === 0)
        return config;
    const next = { ...config };
    if (overrides.color !== undefined)
        next.color = overrides.color;
    if (overrides.opacity !== undefined) {
        next.opacity = Math.min(1, Math.max(0, overrides.opacity));
    }
    return next;
}

const {jsx:_jsx$3} = await importShared('react/jsx-runtime');

const {useEffect: useEffect$3,useLayoutEffect,useMemo: useMemo$3,useRef: useRef$3} = await importShared('react');

const {useFrame: useFrame$3,useThree: useThree$1} = await importShared('@react-three/fiber');

const {Audio:ThreeAudio,AudioListener,AudioLoader,PositionalAudio} = await importShared('three');

const XRIFT_AUDIO_SOURCE_RUNTIME_USER_DATA_KEY = "xriftAudioSourceRuntime";
/**
 * DOM-free owner composition used by both Studio Play and generated output.
 * The React component merely connects a Three.js player to this state machine.
 */
function createXriftAudioSourceRuntimeBridge(options) {
    const owners = new Map();
    let authored = {
        enabled: options.enabled,
        sourceStatus: options.sourceStatus,
        volume: clampUnit$2(options.volume),
        loop: options.loop,
        autoplay: options.autoplay,
    };
    let controller = null;
    let playbackRevision = 0;
    let seekRevision = 0;
    let state = {
        revision: 0,
        componentId: options.componentId,
        audioAssetId: options.audioAssetId?.trim() ?? "",
        spatial: options.spatial,
        enabled: authored.enabled,
        status: initialStatus(authored),
        playing: false,
        currentTime: 0,
        duration: 0,
        volume: authored.volume,
        loop: authored.loop,
        playback: authored.autoplay ? "play" : "pause",
        playbackRevision,
        seekTime: 0,
        seekRevision,
    };
    let appliedPlaybackRevision = -1;
    let appliedSeekRevision = -1;
    const orderedOwners = () => [...owners.values()].sort((left, right) => left.order - right.order || left.key.localeCompare(right.key));
    const recompute = (commandChanged = false, seekChanged = false) => {
        let volume = authored.volume;
        let loop = authored.loop;
        let playback = authored.autoplay ? "play" : "pause";
        let seekTime = 0;
        for (const owner of orderedOwners()) {
            if (owner.overrides.volume !== undefined) {
                volume = clampUnit$2(owner.overrides.volume);
            }
            if (owner.overrides.loop !== undefined)
                loop = owner.overrides.loop;
            if (owner.playback !== undefined)
                playback = owner.playback;
            if (owner.seekTime !== undefined)
                seekTime = owner.seekTime;
        }
        if (commandChanged)
            playbackRevision += 1;
        if (seekChanged)
            seekRevision += 1;
        state = {
            ...state,
            revision: state.revision + 1,
            enabled: authored.enabled,
            volume,
            loop,
            playback,
            playbackRevision,
            seekTime,
            seekRevision,
            ...forcedAvailabilityState(authored),
        };
        return state;
    };
    const apply = async (force = false) => {
        const target = controller;
        const unavailable = forcedAvailabilityState(authored);
        if (unavailable.status) {
            if (target)
                target.stop();
            state = { ...state, ...unavailable };
            return false;
        }
        if (!target) {
            state = {
                ...state,
                status: "unavailable",
                playing: false,
            };
            return false;
        }
        target.setVolume(state.volume);
        target.setLoop(state.loop);
        if (state.seekTime !== undefined &&
            (force || appliedSeekRevision !== state.seekRevision)) {
            target.seek(state.seekTime);
            appliedSeekRevision = state.seekRevision;
        }
        if (!force && appliedPlaybackRevision === state.playbackRevision) {
            return state.playing;
        }
        appliedPlaybackRevision = state.playbackRevision;
        if (state.playback === "pause") {
            const paused = target.pause();
            state = {
                ...state,
                status: paused ? "paused" : "unavailable",
                playing: false,
            };
            return paused;
        }
        if (state.playback === "stop") {
            const stopped = target.stop();
            state = {
                ...state,
                status: stopped ? "stopped" : "unavailable",
                playing: false,
                currentTime: 0,
            };
            return stopped;
        }
        const requestedController = target;
        const requestedRevision = state.playbackRevision;
        try {
            const result = await target.play();
            if (controller !== requestedController ||
                state.playbackRevision !== requestedRevision ||
                state.playback !== "play" ||
                forcedAvailabilityState(authored).status) {
                // Loading and AudioContext.resume are asynchronous. A newer Stop,
                // Pause, reset, or unmount always wins over this stale completion.
                await apply(true);
                return false;
            }
            state = {
                ...state,
                status: result,
                playing: result === "playing",
            };
            return result === "playing";
        }
        catch {
            if (controller !== requestedController ||
                state.playbackRevision !== requestedRevision ||
                state.playback !== "play" ||
                forcedAvailabilityState(authored).status) {
                await apply(true);
                return false;
            }
            state = {
                ...state,
                status: "unavailable",
                playing: false,
            };
            return false;
        }
    };
    return {
        setOwner(owner, order, key, overrides) {
            owners.set(owner, {
                ...(owners.get(owner) ?? { order, key }),
                order,
                key,
                overrides: normalizeOverrides(overrides),
            });
            recompute();
            void apply();
        },
        removeOwner(owner) {
            const previous = owners.get(owner);
            if (!previous || !owners.delete(owner))
                return;
            recompute(previous.playback !== undefined, previous.seekTime !== undefined);
            void apply();
        },
        async command(owner, order, key, command) {
            const previous = owners.get(owner);
            const next = {
                order,
                key,
                overrides: previous?.overrides ?? {},
                ...(previous?.playback !== undefined
                    ? { playback: previous.playback }
                    : {}),
                ...(previous?.seekTime !== undefined
                    ? { seekTime: previous.seekTime }
                    : {}),
            };
            if (command.type === "seek") {
                next.seekTime = clampTime(command.time);
                owners.set(owner, next);
                recompute(false, true);
            }
            else {
                next.playback = command.type;
                owners.set(owner, next);
                recompute(true, false);
            }
            const applied = await apply();
            return command.type === "play" && state.playback !== "play"
                ? false
                : applied;
        },
        read: () => state,
        configure(next) {
            const normalized = {
                enabled: next.enabled,
                sourceStatus: next.sourceStatus,
                volume: clampUnit$2(next.volume),
                loop: next.loop,
                autoplay: next.autoplay,
            };
            const playbackChanged = authored.autoplay !== normalized.autoplay ||
                authored.enabled !== normalized.enabled ||
                authored.sourceStatus !== normalized.sourceStatus;
            authored = normalized;
            recompute(playbackChanged);
            void apply();
        },
        connect(nextController) {
            controller = nextController;
            appliedPlaybackRevision = -1;
            appliedSeekRevision = -1;
            nextController.setVolume(state.volume);
            nextController.setLoop(state.loop);
            return () => {
                if (controller !== nextController)
                    return;
                nextController.stop();
                controller = null;
                appliedPlaybackRevision = -1;
                appliedSeekRevision = -1;
            };
        },
        refresh: () => apply(true),
        observe(observation) {
            const forced = forcedAvailabilityState(authored);
            state = {
                ...state,
                ...observation,
                ...(forced.status ? forced : {}),
            };
        },
    };
}
/**
 * Shared Audio Source renderer. Edit mode decides whether to mount it; when
 * mounted it behaves identically in Studio Play and generated classic JSX.
 */
function XriftAudioSource({ componentId, audioAssetId, assetUrl, sourceStatus = assetUrl ? "available" : "missing", enabled, volume, loop, autoplay, spatial, refDistance, rolloffFactor, maxDistance, }) {
    const camera = useThree$1((fiberState) => fiberState.camera);
    const listener = useMemo$3(() => listenerForCamera(camera), [camera]);
    const sound = useMemo$3(() => spatial
        ? new PositionalAudio(listener)
        : new ThreeAudio(listener), [assetUrl, audioAssetId, listener, spatial]);
    const bridge = useMemo$3(() => createXriftAudioSourceRuntimeBridge({
        componentId,
        audioAssetId,
        spatial,
        enabled,
        sourceStatus,
        volume,
        loop,
        autoplay,
    }), [audioAssetId, componentId, spatial]);
    const loadingRef = useRef$3(Promise.resolve(false));
    useLayoutEffect(() => retainListener(camera, listener), [camera, listener]);
    useEffect$3(() => {
        bridge.configure({
            enabled,
            sourceStatus,
            volume,
            loop,
            autoplay,
        });
    }, [autoplay, bridge, enabled, loop, sourceStatus, volume]);
    useLayoutEffect(() => {
        const previous = sound.userData[XRIFT_AUDIO_SOURCE_RUNTIME_USER_DATA_KEY];
        sound.userData[XRIFT_AUDIO_SOURCE_RUNTIME_USER_DATA_KEY] = bridge;
        return () => {
            if (sound.userData[XRIFT_AUDIO_SOURCE_RUNTIME_USER_DATA_KEY] === bridge) {
                if (previous === undefined) {
                    delete sound.userData[XRIFT_AUDIO_SOURCE_RUNTIME_USER_DATA_KEY];
                }
                else {
                    sound.userData[XRIFT_AUDIO_SOURCE_RUNTIME_USER_DATA_KEY] = previous;
                }
            }
        };
    }, [bridge, sound]);
    useLayoutEffect(() => {
        let active = true;
        if (!enabled ||
            sourceStatus !== "available" ||
            !assetUrl?.trim()) {
            loadingRef.current = Promise.resolve(false);
            return () => {
                active = false;
            };
        }
        bridge.observe({
            status: "loading",
            playing: false,
            currentTime: 0,
            duration: 0,
        });
        const loading = new AudioLoader()
            .loadAsync(assetUrl)
            .then((buffer) => {
            if (!active)
                return false;
            sound.setBuffer(buffer);
            bridge.observe({
                status: "ready",
                playing: false,
                currentTime: 0,
                duration: buffer.duration,
            });
            return true;
        })
            .catch(() => {
            if (active) {
                bridge.observe({
                    status: "unavailable",
                    playing: false,
                    currentTime: 0,
                    duration: 0,
                });
            }
            return false;
        });
        loadingRef.current = loading;
        void loading.then((loaded) => {
            if (active && loaded)
                void bridge.refresh();
        });
        return () => {
            active = false;
        };
    }, [assetUrl, bridge, enabled, sound, sourceStatus]);
    useLayoutEffect(() => {
        const controller = createThreeAudioController(sound, listener, () => loadingRef.current);
        const disconnect = bridge.connect(controller);
        void bridge.refresh();
        return () => {
            disconnect();
            try {
                sound.disconnect();
            }
            catch {
                // A source that never started was never connected.
            }
            try {
                sound.gain.disconnect();
            }
            catch {
                // Web Audio nodes may already be disconnected during renderer teardown.
            }
        };
    }, [bridge, listener, sound]);
    useEffect$3(() => {
        if (!(sound instanceof PositionalAudio))
            return;
        sound.setRefDistance(clampNonNegative$1(refDistance));
        sound.setRolloffFactor(clampNonNegative$1(rolloffFactor));
        sound.setMaxDistance(clampNonNegative$1(maxDistance));
    }, [maxDistance, refDistance, rolloffFactor, sound]);
    useFrame$3(() => {
        bridge.observe(readThreeAudioObservation(sound, bridge.read().status));
    });
    return _jsx$3("primitive", { object: sound });
}
const listenersByCamera = new WeakMap();
function listenerForCamera(camera) {
    const existing = listenersByCamera.get(camera);
    if (existing)
        return existing.listener;
    const listener = new AudioListener();
    listenersByCamera.set(camera, { listener, users: 0 });
    return listener;
}
function retainListener(camera, listener) {
    const entry = listenersByCamera.get(camera);
    if (!entry || entry.listener !== listener)
        return () => { };
    entry.users += 1;
    if (listener.parent !== camera)
        camera.add(listener);
    return () => {
        entry.users = Math.max(0, entry.users - 1);
        if (entry.users > 0)
            return;
        if (listener.parent === camera)
            camera.remove(listener);
        listenersByCamera.delete(camera);
    };
}
function createThreeAudioController(sound, listener, loading) {
    return {
        setVolume(value) {
            sound.setVolume(clampUnit$2(value));
        },
        setLoop(value) {
            sound.setLoop(value);
        },
        async play() {
            if (!(await loading()) || !sound.buffer)
                return "unavailable";
            try {
                if (listener.context.state === "suspended") {
                    await listener.context.resume();
                }
                if (listener.context.state !== "running") {
                    return "autoplay-blocked";
                }
                if (!sound.isPlaying)
                    sound.play();
                return sound.isPlaying ? "playing" : "autoplay-blocked";
            }
            catch {
                return "autoplay-blocked";
            }
        },
        pause() {
            if (!sound.buffer)
                return false;
            try {
                sound.pause();
                return true;
            }
            catch {
                return false;
            }
        },
        stop() {
            try {
                sound.stop();
                sound.offset = 0;
                return true;
            }
            catch {
                return false;
            }
        },
        seek(time) {
            if (!sound.buffer)
                return false;
            const wasPlaying = sound.isPlaying;
            try {
                sound.stop();
                sound.offset = clampToDuration(time, sound.buffer.duration);
                if (wasPlaying)
                    sound.play();
                return true;
            }
            catch {
                return false;
            }
        },
    };
}
function readThreeAudioObservation(sound, previousStatus) {
    const duration = sound.buffer?.duration ?? 0;
    if (!sound.buffer) {
        return { playing: false, currentTime: 0, duration };
    }
    const internal = sound;
    const elapsed = sound.isPlaying
        ? Math.max(sound.context.currentTime - (internal._startedAt ?? 0), 0) *
            sound.playbackRate
        : 0;
    let currentTime = (internal._progress ?? 0) + sound.offset + elapsed;
    if (sound.loop && duration > 0)
        currentTime %= duration;
    else
        currentTime = clampToDuration(currentTime, duration);
    const status = sound.isPlaying
        ? "playing"
        : previousStatus === "playing"
            ? "stopped"
            : previousStatus;
    return {
        status,
        playing: sound.isPlaying,
        currentTime,
        duration,
    };
}
function normalizeOverrides(overrides) {
    return {
        ...(overrides.volume !== undefined
            ? { volume: clampUnit$2(overrides.volume) }
            : {}),
        ...(overrides.loop !== undefined ? { loop: overrides.loop } : {}),
    };
}
function initialStatus(authored) {
    if (!authored.enabled)
        return "disabled";
    if (authored.sourceStatus === "missing")
        return "missing";
    if (authored.sourceStatus === "unavailable")
        return "unavailable";
    return authored.sourceStatus === "loading" ? "loading" : "ready";
}
function forcedAvailabilityState(authored) {
    if (!authored.enabled) {
        return { status: "disabled", playing: false, currentTime: 0 };
    }
    if (authored.sourceStatus === "missing") {
        return { status: "missing", playing: false, currentTime: 0 };
    }
    if (authored.sourceStatus === "loading") {
        return { status: "loading", playing: false };
    }
    if (authored.sourceStatus === "unavailable") {
        return { status: "unavailable", playing: false, currentTime: 0 };
    }
    return {};
}
function clampUnit$2(value) {
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}
function clampNonNegative$1(value) {
    return Number.isFinite(value) ? Math.max(0, value) : 0;
}
function clampTime(value) {
    return Number.isFinite(value) ? Math.max(0, value) : 0;
}
function clampToDuration(value, duration) {
    return Math.min(clampTime(value), Math.max(0, duration));
}

/**
 * Owns asynchronous work for one Script instance.
 *
 * This stays separate from the React host so timer and disposal behavior can
 * be verified without mounting a renderer. The host supplies an error
 * callback already bound to the owning Entity, Component, and Script.
 */
function createScriptLifecycle(isActive, onError) {
    const controller = new AbortController();
    const timeouts = new Set();
    const intervals = new Set();
    const disposeCallbacks = new Set();
    let disposed = false;
    const normalizeDelay = (milliseconds) => Number.isFinite(milliseconds)
        ? Math.max(0, Math.min(2147483647, milliseconds))
        : 0;
    const reportError = (error) => {
        try {
            onError(error);
        }
        catch {
            // A reporting consumer must not create another unhandled rejection.
        }
    };
    const invoke = (callback) => {
        try {
            const result = callback();
            if (result && typeof result.then === "function") {
                void Promise.resolve(result).then(undefined, reportError);
            }
        }
        catch (error) {
            reportError(error);
        }
    };
    return {
        signal: controller.signal,
        onDispose(callback) {
            if (disposed || !isActive())
                return () => { };
            disposeCallbacks.add(callback);
            return () => {
                disposeCallbacks.delete(callback);
            };
        },
        timeout(callback, milliseconds) {
            if (disposed || !isActive())
                return () => { };
            const handle = setTimeout(() => {
                timeouts.delete(handle);
                if (disposed || !isActive())
                    return;
                invoke(callback);
            }, normalizeDelay(milliseconds));
            timeouts.add(handle);
            return () => {
                if (!timeouts.delete(handle))
                    return;
                clearTimeout(handle);
            };
        },
        interval(callback, milliseconds) {
            if (disposed || !isActive())
                return () => { };
            const handle = setInterval(() => {
                if (disposed || !isActive())
                    return;
                invoke(callback);
            }, normalizeDelay(milliseconds));
            intervals.add(handle);
            return () => {
                if (!intervals.delete(handle))
                    return;
                clearInterval(handle);
            };
        },
        async task(run) {
            if (disposed || !isActive())
                return undefined;
            try {
                const value = await run(controller.signal);
                return disposed || controller.signal.aborted || !isActive()
                    ? undefined
                    : value;
            }
            catch (error) {
                if (!disposed && !controller.signal.aborted && isActive()) {
                    reportError(error);
                }
                return undefined;
            }
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            controller.abort();
            for (const handle of timeouts)
                clearTimeout(handle);
            for (const handle of intervals)
                clearInterval(handle);
            timeouts.clear();
            intervals.clear();
            for (const callback of [...disposeCallbacks].reverse()) {
                invoke(callback);
            }
            disposeCallbacks.clear();
        },
    };
}

const {jsx:_jsx$2} = await importShared('react/jsx-runtime');

const {useEffect: useEffect$2,useMemo: useMemo$2,useRef: useRef$2} = await importShared('react');

const {useFrame: useFrame$2} = await importShared('@react-three/fiber');

const {AdditiveBlending,BufferAttribute,BufferGeometry,Color: Color$2,DynamicDrawUsage,Euler,Matrix3,Matrix4,NormalBlending,PointsMaterial,SRGBColorSpace: SRGBColorSpace$2,Vector3} = await importShared('three');

const XRIFT_PARTICLE_RUNTIME_USER_DATA_KEY = "xriftParticleRuntime";
function createXriftParticleRuntimeBridge(options = {}) {
  const owners = /* @__PURE__ */ new Map();
  const componentId = options.componentId ?? "";
  let state = { revision: 0, componentId };
  let restartRevision = 0;
  const recompute = () => {
    const next = {
      revision: state.revision + 1,
      componentId,
      ...restartRevision > 0 ? { restartRevision } : {}
    };
    const ordered = [...owners.values()].sort((left, right) => left.order - right.order || left.key.localeCompare(right.key));
    for (const owner of ordered) {
      const { restartRevision: _ownerCommand, ...overrides } = owner.overrides;
      Object.assign(next, overrides);
    }
    state = next;
  };
  return {
    setOwner(owner, order, key, overrides) {
      const previous = owners.get(owner);
      if (overrides.restartRevision !== void 0 && overrides.restartRevision !== previous?.overrides.restartRevision) {
        restartRevision += 1;
      }
      owners.set(owner, { order, key, overrides: { ...overrides } });
      recompute();
    },
    removeOwner(owner) {
      if (!owners.delete(owner))
        return;
      recompute();
    },
    read: () => state
  };
}
function createXriftParticleEmissionPlan(config, emissionRateOverride) {
  const capacity = Math.max(1, Math.min(1e4, config.maxParticles));
  const rate = Math.max(0, emissionRateOverride ?? config.emission.rateOverTime);
  const maximumLifetime = Math.max(0.01, config.startLifetime.min, config.startLifetime.max);
  const continuousSlotCount = rate <= 0 ? 0 : Math.min(capacity, Math.max(1, Math.ceil(rate * maximumLifetime)));
  const burstBirthTimes = emissionRateOverride === void 0 ? createBurstBirthTimes(config.emission.bursts, Math.max(0.01, config.duration), capacity - continuousSlotCount) : [];
  return {
    rate,
    continuousSlotCount,
    burstBirthTimes,
    activeCount: continuousSlotCount + burstBirthTimes.length,
    duration: Math.max(0.01, config.duration),
    looping: config.looping,
    prewarm: config.prewarm
  };
}
function resolveXriftParticleBirthTime(plan, index, elapsed, startDelay) {
  if (index < plan.continuousSlotCount) {
    const firstBirth2 = index / Math.max(plan.rate, 1e-4) + startDelay;
    const period = plan.continuousSlotCount / Math.max(plan.rate, 1e-4);
    const elapsedCycles2 = Math.floor((elapsed - firstBirth2) / period);
    if (elapsedCycles2 < 0 && !(plan.looping && plan.prewarm))
      return null;
    if (plan.looping) {
      return firstBirth2 + elapsedCycles2 * period;
    }
    const emissionEnd = startDelay + plan.duration;
    const finalCycle = Math.floor((emissionEnd - 1e-9 - firstBirth2) / period);
    if (finalCycle < 0)
      return null;
    return firstBirth2 + Math.min(elapsedCycles2, finalCycle) * period;
  }
  const burstIndex = index - plan.continuousSlotCount;
  const authoredBirth = plan.burstBirthTimes[burstIndex];
  if (authoredBirth === void 0)
    return null;
  const firstBirth = authoredBirth + startDelay;
  if (!plan.looping)
    return firstBirth;
  const elapsedCycles = Math.floor((elapsed - firstBirth) / plan.duration);
  if (elapsedCycles < 0 && !plan.prewarm)
    return null;
  return firstBirth + elapsedCycles * plan.duration;
}
function createXriftWorldSpaceParticleSlots(count) {
  const bornAt = new Float64Array(count);
  bornAt.fill(Number.NaN);
  return {
    bornAt,
    origins: new Float32Array(count * 3),
    velocities: new Float32Array(count * 3)
  };
}
function captureXriftWorldSpaceParticleSpawn(slots, index, bornAt, localStart, localVelocity, emitterMatrixWorld, emitterBasis, scratch) {
  slots.bornAt[index] = bornAt;
  const offset = index * 3;
  scratch.copy(localStart).applyMatrix4(emitterMatrixWorld);
  slots.origins[offset] = scratch.x;
  slots.origins[offset + 1] = scratch.y;
  slots.origins[offset + 2] = scratch.z;
  scratch.copy(localVelocity).applyMatrix3(emitterBasis);
  slots.velocities[offset] = scratch.x;
  slots.velocities[offset + 1] = scratch.y;
  slots.velocities[offset + 2] = scratch.z;
}
function evaluateXriftWorldSpaceParticleLocalPosition(slots, index, age, gravity, orbital, inverseEmitterMatrixWorld, orbitalRotation, target) {
  const offset = index * 3;
  const ox = slots.origins[offset];
  const oy = slots.origins[offset + 1];
  const oz = slots.origins[offset + 2];
  const vx = slots.velocities[offset];
  const vy = slots.velocities[offset + 1];
  const vz = slots.velocities[offset + 2];
  target.set(vx * age, vy * age, vz * age);
  if (orbital[0] !== 0 || orbital[1] !== 0 || orbital[2] !== 0) {
    orbitalRotation.set(orbital[0] * age, orbital[1] * age, orbital[2] * age);
    target.applyEuler(orbitalRotation);
  }
  const halfAgeSq = age * age * 0.5;
  target.set(ox + target.x + gravity[0] * halfAgeSq, oy + target.y + gravity[1] * halfAgeSq, oz + target.z + gravity[2] * halfAgeSq);
  return target.applyMatrix4(inverseEmitterMatrixWorld);
}
function evaluateXriftParticleSize(config, sizeSeed, normalizedAge) {
  const startSize = mix(config.startSize.min, config.startSize.max, sizeSeed);
  const lifeScale = mix(config.sizeOverLifetime.min, config.sizeOverLifetime.max, normalizedAge);
  return Math.max(1e-3, startSize * lifeScale);
}
function evaluateXriftParticleRotation(config, rotationSeed) {
  return mix(config.startRotation.min, config.startRotation.max, rotationSeed);
}
function sortXriftParticleEntries(entries, sortMode) {
  if (sortMode === "distance" || sortMode === "youngest") {
    entries.sort((left, right) => right.key - left.key);
  } else if (sortMode === "oldest") {
    entries.sort((left, right) => left.key - right.key);
  }
}
const XriftScriptParticleEmitter = ({ componentId, config, color, opacity, map, displayOpacityScale = 1 }) => {
  const count = Math.max(1, Math.min(1e4, config.maxParticles));
  const authoredEmissionPlan = useMemo$2(() => createXriftParticleEmissionPlan(config), [config]);
  const pointsRef = useRef$2(null);
  const elapsedRef = useRef$2(0);
  const restartRevisionRef = useRef$2(0);
  const runtimeBridge = useMemo$2(() => createXriftParticleRuntimeBridge({ componentId: componentId ?? "" }), [componentId]);
  const runtimeUserData = useMemo$2(() => ({ [XRIFT_PARTICLE_RUNTIME_USER_DATA_KEY]: runtimeBridge }), [runtimeBridge]);
  const geometry = useMemo$2(() => createGeometry(count), [count]);
  const material = useMemo$2(() => {
    const next = new PointsMaterial({
      color,
      map: map ?? null,
      size: 1,
      sizeAttenuation: true,
      transparent: true,
      opacity: clampUnit$1(opacity) * clampUnit$1(displayOpacityScale),
      vertexColors: true,
      alphaTest: map ? 0.01 : 0,
      depthWrite: config.renderer.blending !== "additive",
      blending: config.renderer.blending === "additive" ? AdditiveBlending : NormalBlending
    });
    next.customProgramCacheKey = () => "xrift-particle-points-v1";
    next.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace("uniform float size;", "attribute float aParticleSize;\nattribute float aParticleRotation;\nvarying float vParticleRotation;\nuniform float size;").replace("gl_PointSize = size;", "gl_PointSize = size * aParticleSize;\nvParticleRotation = aParticleRotation;");
      shader.fragmentShader = shader.fragmentShader.replace("uniform vec3 diffuse;", "varying float vParticleRotation;\nuniform vec3 diffuse;").replace("#include <map_particle_fragment>", `#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 centeredPointCoord = vec2( gl_PointCoord.x, 1.0 - gl_PointCoord.y ) - vec2( 0.5 );
		float cosRot = cos( vParticleRotation );
		float sinRot = sin( vParticleRotation );
		vec2 rotatedPointCoord = vec2(
			centeredPointCoord.x * cosRot - centeredPointCoord.y * sinRot,
			centeredPointCoord.x * sinRot + centeredPointCoord.y * cosRot
		) + vec2( 0.5 );
		vec2 uv = ( uvTransform * vec3( rotatedPointCoord, 1.0 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`);
    };
    return next;
  }, [color, config, displayOpacityScale, map, opacity]);
  const seeds = useMemo$2(() => Array.from({ length: count }, (_, index) => particleSeed(index)), [count]);
  const worldSlots = useMemo$2(() => createXriftWorldSpaceParticleSlots(count), [count]);
  const velocity = useMemo$2(() => new Vector3(), []);
  const start = useMemo$2(() => new Vector3(), []);
  const positionValue = useMemo$2(() => new Vector3(), []);
  const scratchVector = useMemo$2(() => new Vector3(), []);
  const orbitalRotation = useMemo$2(() => new Euler(), []);
  const currentColor = useMemo$2(() => new Color$2(), []);
  const emitterBasis = useMemo$2(() => new Matrix3(), []);
  const inverseEmitterMatrixWorld = useMemo$2(() => new Matrix4(), []);
  const cameraLocalPosition = useMemo$2(() => new Vector3(), []);
  const sortEntriesRef = useRef$2([]);
  useEffect$2(() => {
    elapsedRef.current = 0;
    restartRevisionRef.current = 0;
    worldSlots.bornAt.fill(Number.NaN);
  }, [config, worldSlots]);
  useEffect$2(() => () => geometry.dispose(), [geometry]);
  useEffect$2(() => () => material.dispose(), [material]);
  useFrame$2((state, delta) => {
    const runtime = runtimeBridge.read();
    const restartRevision = runtime.restartRevision ?? 0;
    if (restartRevisionRef.current !== restartRevision) {
      restartRevisionRef.current = restartRevision;
      elapsedRef.current = 0;
      worldSlots.bornAt.fill(Number.NaN);
    }
    material.size = Math.max(0, runtime.sizeMultiplier ?? 1);
    material.color.set(runtime.color ?? color);
    material.opacity = clampUnit$1(opacity) * clampUnit$1(displayOpacityScale) * clampUnit$1(runtime.opacity ?? 1);
    if (runtime.stopped) {
      elapsedRef.current = 0;
      worldSlots.bornAt.fill(Number.NaN);
      if (pointsRef.current)
        pointsRef.current.visible = false;
      clearGeometry(geometry, count);
      return;
    }
    if (runtime.playing === false)
      return;
    elapsedRef.current += Math.min(delta, 0.1);
    const elapsed = elapsedRef.current;
    const position = geometry.getAttribute("position");
    const colors = geometry.getAttribute("color");
    const sizes = geometry.getAttribute("aParticleSize");
    const rotations = geometry.getAttribute("aParticleRotation");
    const emissionPlan = runtime.emissionRate === void 0 ? authoredEmissionPlan : createXriftParticleEmissionPlan(config, runtime.emissionRate);
    const speedMultiplier = Math.max(0, runtime.speedMultiplier ?? 1);
    const points = pointsRef.current;
    const sortMode = config.renderer.sortMode;
    let useWorldSpace = false;
    let hasInverseEmitterMatrix = false;
    let emitterMatrixWorld = null;
    if ((config.simulationSpace === "world" || sortMode === "distance") && points) {
      points.updateWorldMatrix(true, false);
      if (Math.abs(points.matrixWorld.determinant()) > 1e-12) {
        emitterMatrixWorld = points.matrixWorld;
        inverseEmitterMatrixWorld.copy(emitterMatrixWorld).invert();
        hasInverseEmitterMatrix = true;
        if (config.simulationSpace === "world") {
          emitterBasis.setFromMatrix4(emitterMatrixWorld);
          useWorldSpace = true;
        }
      }
    }
    if (sortMode === "distance") {
      state.camera.getWorldPosition(cameraLocalPosition);
      if (hasInverseEmitterMatrix) {
        cameraLocalPosition.applyMatrix4(inverseEmitterMatrixWorld);
      }
    }
    const sortEntries = sortEntriesRef.current;
    sortEntries.length = 0;
    let visibleParticleCount = 0;
    for (let index = 0; index < count; index += 1) {
      if (index >= emissionPlan.activeCount) {
        worldSlots.bornAt[index] = Number.NaN;
        if (sortMode === "none")
          hideParticle(position, colors, sizes, rotations, index);
        continue;
      }
      const seed = seeds[index];
      const startDelay = mix(config.startDelay.min, config.startDelay.max, seed.c);
      const bornAt = resolveXriftParticleBirthTime(emissionPlan, index, elapsed, startDelay);
      if (bornAt === null) {
        worldSlots.bornAt[index] = Number.NaN;
        if (sortMode === "none")
          hideParticle(position, colors, sizes, rotations, index);
        continue;
      }
      const rawAge = elapsed - bornAt;
      const lifetime = Math.max(0.01, mix(config.startLifetime.min, config.startLifetime.max, seed.b));
      if (rawAge < 0 || rawAge > lifetime) {
        worldSlots.bornAt[index] = Number.NaN;
        if (sortMode === "none")
          hideParticle(position, colors, sizes, rotations, index);
        continue;
      }
      const age = rawAge;
      visibleParticleCount += 1;
      const normalizedAge = Math.max(0, Math.min(1, age / lifetime));
      if (useWorldSpace && emitterMatrixWorld) {
        if (worldSlots.bornAt[index] !== bornAt) {
          const speed = mix(config.startSpeed.min, config.startSpeed.max, seed.speed) * speedMultiplier;
          initialParticle(config.shape, seed, start, velocity);
          velocity.multiplyScalar(speed);
          velocity.set(velocity.x + config.velocityOverLifetime.linear[0], velocity.y + config.velocityOverLifetime.linear[1], velocity.z + config.velocityOverLifetime.linear[2]);
          captureXriftWorldSpaceParticleSpawn(worldSlots, index, bornAt, start, velocity, emitterMatrixWorld, emitterBasis, scratchVector);
        }
        evaluateXriftWorldSpaceParticleLocalPosition(worldSlots, index, age, config.gravity, config.velocityOverLifetime.orbital, inverseEmitterMatrixWorld, orbitalRotation, positionValue);
      } else {
        const speed = mix(config.startSpeed.min, config.startSpeed.max, seed.speed) * speedMultiplier;
        initialParticle(config.shape, seed, start, velocity);
        velocity.multiplyScalar(speed);
        positionValue.set(start.x + (velocity.x + config.velocityOverLifetime.linear[0]) * age + config.gravity[0] * age * age * 0.5, start.y + (velocity.y + config.velocityOverLifetime.linear[1]) * age + config.gravity[1] * age * age * 0.5, start.z + (velocity.z + config.velocityOverLifetime.linear[2]) * age + config.gravity[2] * age * age * 0.5);
        orbitalRotation.set(config.velocityOverLifetime.orbital[0] * age, config.velocityOverLifetime.orbital[1] * age, config.velocityOverLifetime.orbital[2] * age);
        positionValue.applyEuler(orbitalRotation);
      }
      const startColor = config.colorOverLifetime.start;
      const endColor = config.colorOverLifetime.end;
      currentColor.setRGB(mix(startColor[0], endColor[0], normalizedAge), mix(startColor[1], endColor[1], normalizedAge), mix(startColor[2], endColor[2], normalizedAge), SRGBColorSpace$2);
      const alpha = mix(startColor[3], endColor[3], normalizedAge);
      const particleSize = evaluateXriftParticleSize(config, seed.size, normalizedAge);
      const particleRotation = evaluateXriftParticleRotation(config, seed.rotation);
      if (sortMode === "none") {
        position.setXYZ(index, positionValue.x, positionValue.y, positionValue.z);
        colors.setXYZW(index, currentColor.r, currentColor.g, currentColor.b, alpha);
        sizes.setX(index, particleSize);
        rotations.setX(index, particleRotation);
      } else {
        const dx = positionValue.x - cameraLocalPosition.x;
        const dy = positionValue.y - cameraLocalPosition.y;
        const dz = positionValue.z - cameraLocalPosition.z;
        const key = sortMode === "distance" ? dx * dx + dy * dy + dz * dz : age;
        sortEntries.push({
          x: positionValue.x,
          y: positionValue.y,
          z: positionValue.z,
          r: currentColor.r,
          g: currentColor.g,
          b: currentColor.b,
          a: alpha,
          size: particleSize,
          rotation: particleRotation,
          key
        });
      }
    }
    if (sortMode !== "none") {
      sortXriftParticleEntries(sortEntries, sortMode);
      for (let i = 0; i < sortEntries.length; i += 1) {
        const entry = sortEntries[i];
        position.setXYZ(i, entry.x, entry.y, entry.z);
        colors.setXYZW(i, entry.r, entry.g, entry.b, entry.a);
        sizes.setX(i, entry.size);
        rotations.setX(i, entry.rotation);
      }
      for (let i = sortEntries.length; i < count; i += 1) {
        hideParticle(position, colors, sizes, rotations, i);
      }
    }
    position.needsUpdate = true;
    colors.needsUpdate = true;
    sizes.needsUpdate = true;
    rotations.needsUpdate = true;
    if (pointsRef.current) {
      pointsRef.current.visible = visibleParticleCount > 0;
    }
  });
  return _jsx$2("points", { ref: pointsRef, geometry, material, userData: runtimeUserData, frustumCulled: config.simulationSpace !== "world", castShadow: config.renderer.castShadow, receiveShadow: config.renderer.receiveShadow });
};
function createBurstBirthTimes(bursts, duration, capacity) {
  if (capacity <= 0)
    return [];
  const scheduled = [];
  for (const burst of bursts) {
    const cycles = Math.max(1, Math.floor(burst.cycles));
    const count = Math.max(0, Math.floor(burst.count));
    for (let cycle = 0; cycle < cycles; cycle += 1) {
      const time = Math.max(0, burst.time) + cycle * Math.max(0, burst.interval);
      if (time > duration)
        continue;
      scheduled.push({ time, count });
    }
  }
  scheduled.sort((left, right) => left.time - right.time);
  const birthTimes = [];
  for (const burst of scheduled) {
    for (let particle = 0; particle < burst.count && birthTimes.length < capacity; particle += 1) {
      birthTimes.push(burst.time);
    }
    if (birthTimes.length >= capacity)
      break;
  }
  return birthTimes;
}
function createGeometry(count) {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 4);
  const sizes = new Float32Array(count);
  const rotations = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    positions[index * 3 + 1] = -1e4;
  }
  const position = new BufferAttribute(positions, 3);
  const color = new BufferAttribute(colors, 4);
  const size = new BufferAttribute(sizes, 1);
  const rotation = new BufferAttribute(rotations, 1);
  position.setUsage(DynamicDrawUsage);
  color.setUsage(DynamicDrawUsage);
  size.setUsage(DynamicDrawUsage);
  rotation.setUsage(DynamicDrawUsage);
  geometry.setAttribute("position", position);
  geometry.setAttribute("color", color);
  geometry.setAttribute("aParticleSize", size);
  geometry.setAttribute("aParticleRotation", rotation);
  return geometry;
}
function clearGeometry(geometry, count) {
  const position = geometry.getAttribute("position");
  const colors = geometry.getAttribute("color");
  const sizes = geometry.getAttribute("aParticleSize");
  const rotations = geometry.getAttribute("aParticleRotation");
  for (let index = 0; index < count; index += 1) {
    hideParticle(position, colors, sizes, rotations, index);
  }
  position.needsUpdate = true;
  colors.needsUpdate = true;
  sizes.needsUpdate = true;
  rotations.needsUpdate = true;
}
function hideParticle(position, colors, sizes, rotations, index) {
  position.setXYZ(index, 0, -1e4, 0);
  colors.setXYZW(index, 0, 0, 0, 0);
  sizes.setX(index, 0);
  rotations.setX(index, 0);
}
function particleSeed(index) {
  return {
    a: hash(index * 6 + 1),
    b: hash(index * 6 + 2),
    c: hash(index * 6 + 3),
    speed: hash(index * 6 + 4),
    size: hash(index * 6 + 5),
    rotation: hash(index * 6 + 6)
  };
}
function hash(value) {
  const result = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
  return result - Math.floor(result);
}
function mix(start, end, amount) {
  return start + (end - start) * amount;
}
function initialParticle(shape, seed, start, direction) {
  start.set(0, 0, 0);
  if (shape.type === "sphere") {
    const theta = seed.a * Math.PI * 2;
    const phi = Math.acos(seed.b * 2 - 1);
    const radius = shape.radius * Math.cbrt(seed.c);
    direction.set(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));
    start.copy(direction).multiplyScalar(radius);
    return;
  }
  if (shape.type === "box") {
    start.set((seed.a - 0.5) * shape.size[0], (seed.b - 0.5) * shape.size[1], (seed.c - 0.5) * shape.size[2]);
    direction.set(0, 1, 0);
    return;
  }
  if (shape.type === "cone") {
    const theta = seed.a * Math.PI * 2;
    const radial = Math.sqrt(seed.b) * shape.radius;
    start.set(Math.cos(theta) * radial, 0, Math.sin(theta) * radial);
    const slope = Math.tan(shape.angle * Math.PI / 180);
    direction.set(Math.cos(theta) * slope, 1, Math.sin(theta) * slope).normalize();
    return;
  }
  direction.set(0, 1, 0);
}
function clampUnit$1(value) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

var __classPrivateFieldGet = function(receiver, state, kind, f) {
  if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
  return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var _ScriptMaterialTextureClonePool_entries;
const {Fragment:_Fragment,jsx:_jsx$1,jsxs:_jsxs} = await importShared('react/jsx-runtime');

const {Component,createContext: createContext$1,useCallback,useContext: useContext$1,useEffect: useEffect$1,useMemo: useMemo$1,useRef: useRef$1,useState} = await importShared('react');

const {useFrame: useFrame$1,useThree} = await importShared('@react-three/fiber');

const {ClampToEdgeWrapping,Color: Color$1,LinearFilter,LinearMipmapLinearFilter,LinearMipmapNearestFilter,LinearSRGBColorSpace: LinearSRGBColorSpace$1,Mesh,MirroredRepeatWrapping,NearestFilter,NearestMipmapLinearFilter,NearestMipmapNearestFilter,RawShaderMaterial,RepeatWrapping,SRGBColorSpace: SRGBColorSpace$1,ShaderMaterial,Texture,TextureLoader} = await importShared('three');
const MAX_FRAME_DELTA = 0.1;
const CONSECUTIVE_ERROR_LIMIT = 5;
const ScriptRootContext = createContext$1(null);
function XriftScriptRoot({ children, pressedKeys, assetBaseUrl }) {
  const registrations = useRef$1(/* @__PURE__ */ new Map());
  const listeners = useRef$1(/* @__PURE__ */ new Map());
  const keysRef = useRef$1(pressedKeys ?? /* @__PURE__ */ new Set());
  keysRef.current = pressedKeys ?? keysRef.current;
  useEffect$1(() => {
    if (pressedKeys)
      return;
    const localKeys = /* @__PURE__ */ new Set();
    keysRef.current = localKeys;
    const handleKeyDown = (event) => {
      localKeys.add(event.code);
    };
    const handleKeyUp = (event) => {
      localKeys.delete(event.code);
    };
    const handleBlur = () => {
      localKeys.clear();
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
      localKeys.clear();
    };
  }, [pressedKeys]);
  const value = useMemo$1(() => ({
    register(registration) {
      registrations.current.set(registration.componentId, registration);
      return () => {
        registrations.current.delete(registration.componentId);
      };
    },
    emit(event, payload) {
      for (const listener of listeners.current.get(event) ?? []) {
        invokeScriptEventHandler(listener.handler, payload, listener.onError);
      }
    },
    subscribe(event, handler, onError) {
      const existing = listeners.current.get(event) ?? /* @__PURE__ */ new Set();
      const listener = { handler, onError };
      existing.add(listener);
      listeners.current.set(event, existing);
      return () => {
        existing.delete(listener);
        if (existing.size === 0)
          listeners.current.delete(event);
      };
    },
    input: {
      isKeyDown: (code) => keysRef.current.has(code),
      pressedKeys: () => [...keysRef.current]
    },
    ...assetBaseUrl ? { assetBaseUrl } : {}
  }), [assetBaseUrl]);
  useFrame$1((_state, delta) => {
    const clamped = Math.min(delta, MAX_FRAME_DELTA);
    const ordered = [...registrations.current.values()].sort((left, right) => left.order - right.order);
    for (const registration of ordered) {
      if (!registration.update)
        continue;
      try {
        registration.update(clamped);
      } catch (error) {
        registration.onError("update", error);
      }
    }
  });
  useEffect$1(() => {
    const active = registrations.current;
    const events = listeners.current;
    return () => {
      active.clear();
      events.clear();
    };
  }, []);
  return _jsx$1(ScriptRootContext.Provider, { value, children });
}
class ScriptRenderBoundary extends Component {
  constructor() {
    super(...arguments);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error, _info) {
    this.props.onError(error);
  }
  componentDidUpdate(previous) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
function XriftScriptHost({ script, properties, entityId, entityName, componentId, order, assetReferences = [], entityReferences = [], resolveAsset, resolveAssetUrl, assetResolutionKey = "", resolveEntity, render: Render, children, previewOnly = false, onLog, onFailure }) {
  const root = useContext$1(ScriptRootContext);
  const anchorRef = useRef$1(null);
  const [ready, setReady] = useState(false);
  const [renderStopped, setRenderStopped] = useState(false);
  const [renderContext, setRenderContext] = useState(null);
  const lifecycleShutdownRef = useRef$1(void 0);
  const failedRenderRef = useRef$1(void 0);
  const propertiesRef = useRef$1(properties);
  propertiesRef.current = properties;
  const resolveAssetRef = useRef$1(resolveAsset);
  const resolveAssetUrlRef = useRef$1(resolveAssetUrl);
  const resolveEntityRef = useRef$1(resolveEntity);
  const onLogRef = useRef$1(onLog);
  const onFailureRef = useRef$1(onFailure);
  resolveAssetRef.current = resolveAsset;
  resolveAssetUrlRef.current = resolveAssetUrl;
  resolveEntityRef.current = resolveEntity;
  onLogRef.current = onLog;
  onFailureRef.current = onFailure;
  const assetReferenceKey = JSON.stringify(assetReferences);
  const entityReferenceKey = JSON.stringify(entityReferences);
  const fiberScene = useThree((state) => state.scene);
  const scope = useXriftProvidedRuntimeScope();
  const scene = scope ?? fiberScene;
  const camera = useThree((state) => state.camera);
  const renderer = useThree((state) => state.gl);
  const handleRenderError = useCallback((error) => {
    failedRenderRef.current = Render;
    setRenderStopped(true);
    lifecycleShutdownRef.current?.();
    onFailureRef.current?.({
      entityId,
      componentId,
      scriptName: script.name,
      phase: "render",
      message: error instanceof Error ? error.message : String(error),
      stopped: true
    });
  }, [Render, componentId, entityId, script.name]);
  useEffect$1(() => {
    if (anchorRef.current)
      setReady(true);
  }, []);
  useEffect$1(() => {
    if (!ready || !root)
      return;
    if (Render && failedRenderRef.current === Render)
      return;
    lifecycleShutdownRef.current = void 0;
    setRenderStopped(false);
    setRenderContext(null);
    const anchor = anchorRef.current;
    const object3d = anchor?.parent;
    if (!object3d)
      return;
    let consecutiveErrors = 0;
    let stopped = false;
    let active = true;
    let disposing = false;
    let shutdown;
    const unsubscribes = /* @__PURE__ */ new Set();
    const allowedAssetIds = new Set(JSON.parse(assetReferenceKey));
    const allowedEntityIds = new Set(JSON.parse(entityReferenceKey));
    const resources = createScriptResources({
      object3d,
      entityId,
      componentId,
      order,
      ...scope ? { sceneRoot: scope } : {},
      resolveAsset: (assetId) => {
        if (!allowedAssetIds.has(assetId))
          return null;
        const descriptor = resolveAssetRef.current?.(assetId) ?? scriptAssetDescriptorFromUrl(resolveAssetUrlRef.current?.(assetId) ?? null);
        return resolveScriptAssetDescriptor(descriptor, root.assetBaseUrl);
      }
    });
    const elapsedStart = performance.now();
    const time = { elapsed: 0, delta: 0 };
    const fail = (phase, error) => {
      consecutiveErrors += 1;
      const shouldStop = phase !== "update" || consecutiveErrors >= CONSECUTIVE_ERROR_LIMIT;
      if (shouldStop)
        stopped = true;
      onFailureRef.current?.({
        entityId,
        componentId,
        scriptName: script.name,
        phase,
        message: error instanceof Error ? error.message : String(error),
        stopped: shouldStop
      });
      if (shouldStop) {
        if (active)
          setRenderStopped(true);
        shutdown?.();
      }
    };
    const lifecycle = createScriptLifecycle(() => active, (error) => fail("async", error));
    const graphEvents = createScriptGraphEvents(scene, () => !previewOnly && active && !stopped, (error) => fail("event", error));
    unsubscribes.add(graphEvents.dispose);
    const context = {
      entity: { id: entityId, name: entityName, enabled: true },
      object3d,
      // The Scene, except inside an Item placed in a world: its root stands in
      // there, because the Scene above it is the world's.
      scene,
      camera,
      renderer,
      // The host is generic over every declaration, so the precise mapped type
      // only exists from the authoring side. Values are validated before here.
      props: resolveProps(script.props, propertiesRef.current),
      time,
      input: root.input,
      lifecycle,
      assets: resources.assets,
      audioSources: resources.audioSources,
      materials: resources.materials,
      lights: resources.lights,
      particles: resources.particles,
      viewer: resources.viewer,
      graph: graphEvents.graph,
      find: (targetId) => active && allowedEntityIds.has(targetId) ? resolveEntityRef.current?.(targetId) ?? findEntityObject$1(findScriptScope(object3d, scene, scope !== null), targetId) : null,
      getAssetUrl: (assetId) => resources.assets.url(assetId),
      on: (event, handler) => {
        if (!active || previewOnly)
          return () => {
          };
        const unsubscribeRoot = root.subscribe(event, handler, (error) => {
          if (active)
            fail("event", error);
        });
        let subscribed = true;
        const unsubscribe = () => {
          if (!subscribed)
            return;
          subscribed = false;
          unsubscribeRoot();
          unsubscribes.delete(unsubscribe);
        };
        unsubscribes.add(unsubscribe);
        return unsubscribe;
      },
      emit: (event, payload) => {
        if (!previewOnly && (active || disposing))
          root.emit(event, payload);
      },
      log: (...values) => {
        if (!active)
          return;
        onLogRef.current?.({
          entityId,
          componentId,
          scriptName: script.name,
          values
        });
      }
    };
    let instance;
    try {
      instance = previewOnly ? void 0 : script.start?.(context);
    } catch (error) {
      fail("start", error);
      active = false;
      for (const unsubscribe of [...unsubscribes])
        unsubscribe();
      disposing = true;
      lifecycle.dispose();
      disposing = false;
      resources.dispose();
      return;
    }
    if (stopped) {
      active = false;
      for (const unsubscribe of [...unsubscribes])
        unsubscribe();
      disposing = true;
      lifecycle.dispose();
      try {
        instance?.stop?.();
      } catch {
      }
      try {
        instance?.dispose?.();
      } catch {
      }
      disposing = false;
      resources.dispose();
      return;
    }
    setRenderContext(context);
    let lifecycleDisposed = false;
    let unregister;
    shutdown = () => {
      if (lifecycleDisposed)
        return;
      lifecycleDisposed = true;
      active = false;
      unregister?.();
      for (const unsubscribe of [...unsubscribes])
        unsubscribe();
      disposing = true;
      lifecycle.dispose();
      try {
        instance?.stop?.();
      } catch (error) {
        fail("stop", error);
      }
      try {
        instance?.dispose?.();
      } catch {
      }
      disposing = false;
      resources.dispose();
      setRenderContext(null);
    };
    lifecycleShutdownRef.current = shutdown;
    unregister = root.register({
      componentId,
      order,
      onError: (phase, error) => fail(phase, error),
      update: (delta) => {
        if (stopped)
          return;
        resources.update();
        if (previewOnly)
          return;
        time.delta = delta;
        time.elapsed = (performance.now() - elapsedStart) / 1e3;
        context.props = resolveProps(script.props, propertiesRef.current);
        if (instance?.update) {
          instance.update(delta);
        }
        consecutiveErrors = 0;
      }
    });
    return () => {
      active = false;
      if (lifecycleShutdownRef.current === shutdown) {
        lifecycleShutdownRef.current = void 0;
      }
      shutdown?.();
    };
  }, [
    ready,
    root,
    script,
    Render,
    entityId,
    entityName,
    componentId,
    order,
    assetReferenceKey,
    assetResolutionKey,
    entityReferenceKey,
    scene,
    scope,
    camera,
    renderer,
    previewOnly
  ]);
  if (renderContext) {
    renderContext.props = resolveProps(script.props, properties);
  }
  return _jsxs(_Fragment, { children: [_jsx$1("object3D", { ref: anchorRef, visible: false }), Render && renderContext && !renderStopped ? _jsx$1(ScriptRenderBoundary, { resetKey: Render, onError: handleRenderError, children: _jsx$1(Render, { ctx: renderContext, children }) }) : children ?? null] });
}
function invokeScriptEventHandler(handler, payload, onError) {
  const reportError = (error) => {
    try {
      onError?.(error);
    } catch {
    }
  };
  try {
    const result = handler(payload);
    if (result !== void 0) {
      void Promise.resolve(result).then(void 0, reportError);
    }
  } catch (error) {
    reportError(error);
  }
}
function linearRgb(value) {
  const color = new Color$1(value);
  return [color.r, color.g, color.b];
}
const MATERIAL_TEXTURE_TRANSFORM_FIELDS = [
  "offset",
  "repeat",
  "center",
  "rotation"
];
const materialStates = /* @__PURE__ */ new WeakMap();
function createScriptResources({ object3d, entityId, componentId, order, sceneRoot, resolveAsset }) {
  let disposed = false;
  const textureLoader = new TextureLoader();
  const texturePromises = /* @__PURE__ */ new Map();
  const textures = /* @__PURE__ */ new Set();
  const audioPromises = /* @__PURE__ */ new Map();
  const audioElements = /* @__PURE__ */ new Set();
  const audioSourceOwnerToken = {};
  const materialOwnerToken = {};
  const particleOwnerToken = {};
  const viewerOwnerToken = {};
  const ownedAudioSourceBridges = /* @__PURE__ */ new Set();
  const audioSourceAppliedStates = /* @__PURE__ */ new Map();
  const ownedMeshes = /* @__PURE__ */ new Set();
  const ownedParticleBridges = /* @__PURE__ */ new Set();
  let nextAudioSourceLayerId = 1;
  let nextAudioSourceWriteRevision = 0;
  let nextAudioSourceCommandRevision = 0;
  const rootAudioSourceLayer = createAudioSourceOverrideLayer(0, {});
  const audioSourceLayers = /* @__PURE__ */ new Map([
    [audioSourceSelectorKey(rootAudioSourceLayer.selector), rootAudioSourceLayer]
  ]);
  const audioSourceHandles = /* @__PURE__ */ new Map();
  let nextMaterialLayerId = 1;
  let nextMaterialWriteRevision = 0;
  const rootMaterialLayer = createMaterialOverrideLayer(0, {});
  const materialLayers = /* @__PURE__ */ new Map([
    [materialSelectorKey(rootMaterialLayer.selector), rootMaterialLayer]
  ]);
  const materialHandles = /* @__PURE__ */ new Map();
  const particleOverrides = {};
  const lightResources = createXriftLightRuntimeResources({
    object3d,
    entityId,
    componentId,
    order
  });
  const assets = {
    url: (assetId) => disposed ? null : resolveAsset(assetId)?.url ?? null,
    loadTexture(assetId, options = {}) {
      if (disposed)
        return Promise.resolve(null);
      const descriptor = resolveAsset(assetId);
      if (!descriptor?.url)
        return Promise.resolve(null);
      const normalized = normalizeScriptTextureOptions(descriptor.textureDefaults, options);
      const key = JSON.stringify([
        assetId,
        descriptor.url,
        normalized
      ]);
      const cached = texturePromises.get(key);
      if (cached) {
        return cached;
      }
      const loading = textureLoader.loadAsync(descriptor.url).then((texture) => {
        if (disposed) {
          texture.dispose();
          return null;
        }
        configureScriptTexture(texture, normalized);
        textures.add(texture);
        return texture;
      }).catch(() => null);
      texturePromises.set(key, loading);
      return loading;
    },
    loadAudio(assetId, options = {}) {
      if (disposed)
        return Promise.resolve(null);
      const url = resolveAsset(assetId)?.url ?? null;
      if (!url || typeof globalThis.Audio !== "function") {
        return Promise.resolve(null);
      }
      const normalized = normalizeScriptAudioOptions(options);
      const key = [
        assetId,
        url,
        normalized.volume,
        normalized.loop,
        normalized.playbackRate,
        normalized.preload
      ].join(":");
      const cached = audioPromises.get(key);
      if (cached)
        return cached;
      const element = new globalThis.Audio(url);
      element.volume = normalized.volume;
      element.loop = normalized.loop;
      element.playbackRate = normalized.playbackRate;
      element.preload = normalized.preload;
      audioElements.add(element);
      const player = createScriptAudioPlayer(element, () => disposed || !audioElements.has(element));
      const loaded = Promise.resolve(player);
      audioPromises.set(key, loaded);
      return loaded;
    }
  };
  const listMatchingAudioSourceBridges = (selector) => {
    if (disposed)
      return [];
    const matches = [];
    const seen = /* @__PURE__ */ new Set();
    forEachOwnedAudioSourceBridge(object3d, entityId, (bridge) => {
      if (seen.has(bridge))
        return;
      seen.add(bridge);
      if (audioSourceSelectorMatches(selector, bridge.read())) {
        matches.push(bridge);
      }
    });
    return matches;
  };
  const countAudioSources = (selector) => listMatchingAudioSourceBridges(selector).length;
  const listAudioSources = () => listMatchingAudioSourceBridges({}).map((bridge) => scriptAudioSourceInfo(bridge.read()));
  const removeAudioSourceOwner = (bridge) => {
    bridge.removeOwner(audioSourceOwnerToken);
    ownedAudioSourceBridges.delete(bridge);
    audioSourceAppliedStates.delete(bridge);
  };
  const invokeAudioSourceCommand = (bridge, command) => {
    try {
      return Promise.resolve(bridge.command(audioSourceOwnerToken, order, componentId, command)).catch(() => false);
    } catch {
      return Promise.resolve(false);
    }
  };
  const synchronizeAudioSources = (forceScalar = false, rebuildCommands = false) => {
    const playbackResults = /* @__PURE__ */ new Map();
    if (disposed)
      return playbackResults;
    const currentBridges = /* @__PURE__ */ new Set();
    forEachOwnedAudioSourceBridge(object3d, entityId, (bridge) => {
      if (currentBridges.has(bridge))
        return;
      currentBridges.add(bridge);
      const state = bridge.read();
      const merged = mergeAudioSourceRuntimeState([...audioSourceLayers.values()], state);
      if (!hasAudioSourceRuntimeState(merged)) {
        if (ownedAudioSourceBridges.has(bridge)) {
          removeAudioSourceOwner(bridge);
        }
        return;
      }
      const scalarKey = JSON.stringify([
        state.componentId,
        state.audioAssetId,
        merged.overrides.volume ?? null,
        merged.overrides.loop ?? null
      ]);
      const previous = audioSourceAppliedStates.get(bridge);
      const newlyOwned = !ownedAudioSourceBridges.has(bridge);
      const commandsChanged = rebuildCommands || previous?.playbackRevision !== merged.playbackRevision || previous?.seekRevision !== merged.seekRevision;
      if (!newlyOwned && commandsChanged) {
        bridge.removeOwner(audioSourceOwnerToken);
      }
      ownedAudioSourceBridges.add(bridge);
      if (hasAudioSourceOverrides(merged.overrides) && (forceScalar || newlyOwned || commandsChanged || previous?.scalarKey !== scalarKey)) {
        bridge.setOwner(audioSourceOwnerToken, order, componentId, merged.overrides);
      } else if (!hasAudioSourceOverrides(merged.overrides) && !commandsChanged && previous?.scalarKey !== scalarKey) {
        bridge.setOwner(audioSourceOwnerToken, order, componentId, {});
      }
      if (newlyOwned || commandsChanged) {
        if (merged.seekTime !== void 0 && merged.seekRevision !== void 0) {
          void invokeAudioSourceCommand(bridge, {
            type: "seek",
            time: merged.seekTime,
            revision: merged.seekRevision
          });
        }
        if (merged.playback !== void 0 && merged.playbackRevision !== void 0) {
          playbackResults.set(bridge, invokeAudioSourceCommand(bridge, {
            type: merged.playback,
            revision: merged.playbackRevision
          }));
        }
      }
      audioSourceAppliedStates.set(bridge, {
        scalarKey,
        ...merged.playbackRevision !== void 0 ? { playbackRevision: merged.playbackRevision } : {},
        ...merged.seekRevision !== void 0 ? { seekRevision: merged.seekRevision } : {}
      });
    });
    for (const bridge of [...ownedAudioSourceBridges]) {
      if (currentBridges.has(bridge))
        continue;
      removeAudioSourceOwner(bridge);
    }
    return playbackResults;
  };
  const resetAudioSources = () => {
    for (const layer of audioSourceLayers.values()) {
      clearAudioSourceOverrideLayer(layer);
    }
    for (const bridge of [...ownedAudioSourceBridges]) {
      removeAudioSourceOwner(bridge);
    }
  };
  const resetAudioSourceLayer = (layer) => {
    clearAudioSourceOverrideLayer(layer);
    synchronizeAudioSources(true, true);
  };
  const commandAudioSources = (layer, type, time) => {
    if (disposed)
      return 0;
    if (type === "seek") {
      layer.seekTime = Math.max(0, time ?? 0);
      layer.revisions.seek = ++nextAudioSourceCommandRevision;
    } else {
      layer.playback = type;
      layer.revisions.playback = ++nextAudioSourceCommandRevision;
    }
    synchronizeAudioSources();
    return countAudioSources(layer.selector);
  };
  const createAudioSourceHandle = (layer, reset) => ({
    count: () => countAudioSources(layer.selector),
    async play() {
      if (disposed)
        return 0;
      const bridges = listMatchingAudioSourceBridges(layer.selector);
      layer.playback = "play";
      layer.revisions.playback = ++nextAudioSourceCommandRevision;
      const playbackResults = synchronizeAudioSources();
      const results = await Promise.all(bridges.map((bridge) => playbackResults.get(bridge) ?? Promise.resolve(false)));
      return results.filter(Boolean).length;
    },
    pause: () => commandAudioSources(layer, "pause"),
    stop: () => commandAudioSources(layer, "stop"),
    seek(seconds) {
      if (!Number.isFinite(seconds)) {
        return countAudioSources(layer.selector);
      }
      return commandAudioSources(layer, "seek", Math.max(0, seconds));
    },
    setVolume(volume) {
      if (disposed)
        return 0;
      if (Number.isFinite(volume)) {
        layer.overrides.volume = clampUnit(volume);
        layer.revisions.volume = ++nextAudioSourceWriteRevision;
        synchronizeAudioSources();
      }
      return countAudioSources(layer.selector);
    },
    setLoop(loop) {
      if (disposed)
        return 0;
      layer.overrides.loop = Boolean(loop);
      layer.revisions.loop = ++nextAudioSourceWriteRevision;
      synchronizeAudioSources();
      return countAudioSources(layer.selector);
    },
    reset
  });
  const rootAudioSourceHandle = createAudioSourceHandle(rootAudioSourceLayer, resetAudioSources);
  const audioSources = {
    ...rootAudioSourceHandle,
    list: listAudioSources,
    select(selector) {
      const normalized = normalizeAudioSourceSelector(selector);
      const key = audioSourceSelectorKey(normalized);
      if (key === audioSourceSelectorKey(rootAudioSourceLayer.selector)) {
        return audioSources;
      }
      const existing = audioSourceHandles.get(key);
      if (existing)
        return existing;
      const layer = audioSourceLayers.get(key) ?? createAudioSourceOverrideLayer(nextAudioSourceLayerId++, normalized);
      audioSourceLayers.set(key, layer);
      const handle = createAudioSourceHandle(layer, () => {
        if (disposed)
          return;
        resetAudioSourceLayer(layer);
      });
      audioSourceHandles.set(key, handle);
      return handle;
    },
    reset: resetAudioSources
  };
  const synchronizeMaterials = (force) => {
    if (disposed)
      return;
    const activeLayers = [...materialLayers.values()].filter(materialLayerIsActive);
    const currentMeshes = /* @__PURE__ */ new Set();
    forEachOwnedMesh(object3d, entityId, (mesh, meshIndex) => {
      const materialCount = materialArray(mesh.material).length;
      const matchingLayers = activeLayers.filter((layer) => materialLayerMatchesMesh(layer, mesh.name, meshIndex, materialCount) && materialLayerReachesMesh(layer, mesh));
      if (matchingLayers.length === 0)
        return;
      currentMeshes.add(mesh);
      const previousState = materialStates.get(mesh);
      const nextLayerKey = matchingLayers.map((layer) => layer.id).join(":");
      const previousOwner = previousState?.owners.find((owner2) => owner2.token === materialOwnerToken);
      const ownerWasCurrent = Boolean(previousState && sameMaterialAssignment(mesh.material, previousState.assigned) && previousOwner?.layerKey === nextLayerKey);
      const { owner, state } = ensureMaterialOwner(mesh, materialOwnerToken, order, componentId);
      ownedMeshes.add(mesh);
      owner.layers = matchingLayers;
      owner.layerKey = nextLayerKey;
      if (force || !ownerWasCurrent)
        applyMaterialState(state);
      else
        followMaterialUniforms(state);
    });
    for (const mesh of [...ownedMeshes]) {
      if (currentMeshes.has(mesh))
        continue;
      removeMaterialOwner(mesh, materialOwnerToken);
      ownedMeshes.delete(mesh);
    }
  };
  const listMaterials = () => {
    if (disposed)
      return [];
    const entries = [];
    forEachOwnedMesh(object3d, entityId, (mesh, meshIndex) => {
      materialArray(mesh.material).forEach((material, materialIndex) => {
        entries.push({
          meshName: mesh.name,
          meshIndex,
          materialIndex,
          materialName: material.name
        });
      });
    });
    return entries;
  };
  const countMaterials = (selector, supports = () => true) => {
    if (disposed)
      return 0;
    let supported = 0;
    forEachOwnedMesh(object3d, entityId, (mesh, meshIndex) => {
      if (!materialSelectorMatchesMesh(selector, mesh.name, meshIndex))
        return;
      materialArray(mesh.material).forEach((material, materialIndex) => {
        if (materialSelectorMatchesSlot(selector, materialIndex) && supports(material)) {
          supported += 1;
        }
      });
    });
    return supported;
  };
  const countUniformTargets = (selector, name, override) => {
    if (disposed)
      return 0;
    let targets = 0;
    forEachOwnedMesh(object3d, entityId, (mesh, meshIndex) => {
      if (!materialSelectorMatchesMesh(selector, mesh.name, meshIndex))
        return;
      const state = materialStates.get(mesh);
      const sources = state && sameMaterialAssignment(mesh.material, state.assigned) ? state.original : mesh.material;
      const slots = Array.isArray(sources) ? sources.length : 1;
      for (let materialIndex = 0; materialIndex < slots; materialIndex += 1) {
        if (!materialSelectorMatchesSlot(selector, materialIndex))
          continue;
        const uniforms = customShaderUniforms(Array.isArray(sources) ? sources[materialIndex] : sources);
        if (!uniforms || !hasOwnUniform(uniforms, name))
          continue;
        if (override) {
          assertMaterialUniformFits(name, meshIndex, materialIndex, uniforms[name]?.value, override);
        }
        targets += 1;
      }
    });
    return targets;
  };
  const refreshMaterialUniform = (name) => {
    for (const mesh of ownedMeshes) {
      const state = materialStates.get(mesh);
      if (!state || !sameMaterialAssignment(mesh.material, state.assigned)) {
        continue;
      }
      for (let index = 0; index < state.uniforms.length; index += 1) {
        bindMaterialUniform(state, index, name);
      }
    }
  };
  const resetMaterials = () => {
    for (const layer of materialLayers.values()) {
      clearMaterialOverrideLayer(layer);
    }
    for (const mesh of ownedMeshes) {
      removeMaterialOwner(mesh, materialOwnerToken);
    }
    ownedMeshes.clear();
  };
  const createMaterialHandle = (layer, reset) => {
    const commit = (supports) => {
      if (disposed)
        return 0;
      synchronizeMaterials(true);
      return countMaterials(layer.selector, supports);
    };
    return {
      count: () => countMaterials(layer.selector),
      setColor(value) {
        if (disposed)
          return 0;
        layer.overrides.color = value;
        layer.revisions.color = ++nextMaterialWriteRevision;
        return commit((material) => Boolean(scriptMaterial(material).color));
      },
      setOpacity(value) {
        if (disposed)
          return 0;
        layer.overrides.opacity = clampUnit(value);
        layer.revisions.opacity = ++nextMaterialWriteRevision;
        return commit(() => true);
      },
      setEmissive(value, intensity) {
        if (disposed)
          return 0;
        const resolvedIntensity = intensity !== void 0 && Number.isFinite(intensity) ? Math.max(0, intensity) : void 0;
        layer.overrides.emissive = {
          value,
          intensity: resolvedIntensity
        };
        layer.revisions.emissive = ++nextMaterialWriteRevision;
        return commit((material) => Boolean(scriptMaterial(material).emissive));
      },
      setMetalness(value) {
        if (disposed)
          return 0;
        layer.overrides.metalness = clampUnit(value);
        layer.revisions.metalness = ++nextMaterialWriteRevision;
        return commit((material) => typeof scriptMaterial(material).metalness === "number");
      },
      setRoughness(value) {
        if (disposed)
          return 0;
        layer.overrides.roughness = clampUnit(value);
        layer.revisions.roughness = ++nextMaterialWriteRevision;
        return commit((material) => typeof scriptMaterial(material).roughness === "number");
      },
      setTexture(slot, texture) {
        if (disposed)
          return 0;
        const resolved = texture instanceof Texture || texture?.isTexture === true ? texture : null;
        layer.overrides.textures[slot] = resolved;
        layer.revisions.textures[slot] = ++nextMaterialWriteRevision;
        return commit((material) => supportsMaterialTexture(material, slot));
      },
      setTextureTransform(slot, transform) {
        if (disposed)
          return 0;
        const normalized = normalizeMaterialTextureTransform(transform);
        const fields = Object.keys(normalized);
        if (fields.length > 0) {
          const current = {
            ...layer.overrides.textureTransforms[slot]
          };
          const revisions = {
            ...layer.revisions.textureTransforms[slot]
          };
          for (const field of fields) {
            assignMaterialTextureTransformField(current, field, normalized[field]);
            revisions[field] = ++nextMaterialWriteRevision;
          }
          layer.overrides.textureTransforms[slot] = current;
          layer.revisions.textureTransforms[slot] = revisions;
        }
        return commit((material) => supportsMaterialTexture(material, slot));
      },
      resetTextureTransform(slot) {
        if (disposed)
          return 0;
        delete layer.overrides.textureTransforms[slot];
        delete layer.revisions.textureTransforms[slot];
        synchronizeMaterials(true);
        return countMaterials(layer.selector, (material) => supportsMaterialTexture(material, slot));
      },
      setUniform(name, value) {
        if (disposed)
          return 0;
        if (typeof name !== "string" || name.length === 0) {
          throw new TypeError("ctx.materials.setUniform: uniformの名前は空でない文字列で指定してください。");
        }
        const incoming = MATERIAL_UNIFORM_SCRATCH;
        try {
          let override = layer.uniforms.get(name);
          readMaterialUniformValue(name, value, incoming, override);
          const targets = countUniformTargets(layer.selector, name, incoming);
          const added = !override;
          if (!override) {
            override = createMaterialUniformOverride();
            layer.uniforms.set(name, override);
          }
          copyMaterialUniformOverride(override, incoming);
          override.revision = ++nextMaterialWriteRevision;
          if (added)
            synchronizeMaterials(false);
          refreshMaterialUniform(name);
          return targets;
        } finally {
          incoming.texture = null;
        }
      },
      resetUniform(name) {
        if (disposed || typeof name !== "string")
          return 0;
        if (layer.uniforms.delete(name))
          synchronizeMaterials(true);
        return countUniformTargets(layer.selector, name);
      },
      reset
    };
  };
  const rootMaterialHandle = createMaterialHandle(rootMaterialLayer, resetMaterials);
  const materials = {
    ...rootMaterialHandle,
    list: listMaterials,
    select(selector) {
      const normalized = normalizeMaterialSelector(selector);
      const key = materialSelectorKey(normalized);
      if (key === materialSelectorKey(rootMaterialLayer.selector)) {
        return materials;
      }
      const existing = materialHandles.get(key);
      if (existing)
        return existing;
      const layer = materialLayers.get(key) ?? createMaterialOverrideLayer(nextMaterialLayerId++, normalized);
      materialLayers.set(key, layer);
      const handle = createMaterialHandle(layer, () => {
        if (disposed)
          return;
        clearMaterialOverrideLayer(layer);
        synchronizeMaterials(true);
      });
      materialHandles.set(key, handle);
      return handle;
    },
    reset: resetMaterials
  };
  const countParticles = () => {
    if (disposed)
      return 0;
    const bridges = /* @__PURE__ */ new Set();
    forEachOwnedParticleBridge(object3d, entityId, (bridge) => {
      bridges.add(bridge);
    });
    return bridges.size;
  };
  const resetParticles = () => {
    for (const bridge of ownedParticleBridges) {
      bridge.removeOwner(particleOwnerToken);
    }
    ownedParticleBridges.clear();
    for (const key of Object.keys(particleOverrides)) {
      delete particleOverrides[key];
    }
  };
  const synchronizeParticles = (force) => {
    if (disposed || Object.keys(particleOverrides).length === 0)
      return;
    const current = /* @__PURE__ */ new Set();
    forEachOwnedParticleBridge(object3d, entityId, (bridge) => {
      current.add(bridge);
      const newlyOwned = !ownedParticleBridges.has(bridge);
      ownedParticleBridges.add(bridge);
      if (force || newlyOwned) {
        bridge.setOwner(particleOwnerToken, order, componentId, particleOverrides);
      }
    });
    for (const bridge of [...ownedParticleBridges]) {
      if (current.has(bridge))
        continue;
      bridge.removeOwner(particleOwnerToken);
      ownedParticleBridges.delete(bridge);
    }
  };
  const setParticleOverride = (key, value) => {
    if (disposed || Object.is(particleOverrides[key], value)) {
      return countParticles();
    }
    particleOverrides[key] = value;
    synchronizeParticles(true);
    return countParticles();
  };
  let particleRestartRevision = 0;
  const particles = {
    count: countParticles,
    play() {
      particleOverrides.stopped = false;
      return setParticleOverride("playing", true);
    },
    pause() {
      particleOverrides.stopped = false;
      return setParticleOverride("playing", false);
    },
    stop() {
      particleOverrides.playing = false;
      return setParticleOverride("stopped", true);
    },
    restart() {
      particleOverrides.playing = true;
      particleOverrides.stopped = false;
      particleRestartRevision += 1;
      return setParticleOverride("restartRevision", particleRestartRevision);
    },
    setEmissionRate(value) {
      return setParticleOverride("emissionRate", clampNonNegative(value));
    },
    setSpeedMultiplier(value) {
      return setParticleOverride("speedMultiplier", clampNonNegative(value));
    },
    setSizeMultiplier(value) {
      return setParticleOverride("sizeMultiplier", clampNonNegative(value));
    },
    setColor: (value) => setParticleOverride("color", value),
    setOpacity: (value) => setParticleOverride("opacity", clampUnit(value)),
    reset: resetParticles
  };
  const sceneBridge = () => {
    if (sceneRoot)
      return findXriftSceneRuntimeBridge(sceneRoot);
    let root = object3d;
    while (root.parent)
      root = root.parent;
    return findXriftSceneRuntimeBridge(root);
  };
  const writeViewer = (overrides) => {
    if (disposed)
      return;
    sceneBridge()?.setOwner(viewerOwnerToken, order, componentId, overrides);
  };
  const resetViewer = () => {
    sceneBridge()?.removeOwner(viewerOwnerToken);
  };
  const viewer = {
    setPostprocessing: (enabled) => writeViewer({ postprocessing: enabled }),
    setBloom: (options) => writeViewer({
      ...options.enabled === void 0 ? {} : { bloom: options.enabled },
      ...options.strength === void 0 ? {} : { bloomStrength: options.strength },
      ...options.radius === void 0 ? {} : { bloomRadius: options.radius },
      ...options.threshold === void 0 ? {} : { bloomThreshold: options.threshold }
    }),
    setAmbientOcclusion: (enabled) => writeViewer({ ao: enabled }),
    setColorGrading: (enabled) => writeViewer({ grading: enabled }),
    setExposure: (value) => writeViewer({ exposure: value }),
    setFog: (options) => writeViewer({
      ...options.enabled === void 0 ? {} : { fog: options.enabled },
      ...options.color === void 0 ? {} : { fogColor: linearRgb(options.color) },
      ...options.near === void 0 ? {} : { fogNear: options.near },
      ...options.far === void 0 ? {} : { fogFar: options.far }
    }),
    setAmbient: (options) => writeViewer({
      ...options.enabled === void 0 ? {} : { ambient: options.enabled },
      ...options.color === void 0 ? {} : { ambientColor: linearRgb(options.color) },
      ...options.intensity === void 0 ? {} : { ambientIntensity: options.intensity }
    }),
    setSkybox: (options) => writeViewer({
      ...options.enabled === void 0 ? {} : { skybox: options.enabled },
      ...options.ibl === void 0 ? {} : { skyboxIbl: options.ibl },
      ...options.exposure === void 0 ? {} : { skyboxExposure: options.exposure },
      ...options.rotationDegrees === void 0 ? {} : { skyboxRotation: options.rotationDegrees }
    }),
    setCameraFov: (degrees) => writeViewer({ cameraFov: degrees }),
    reset: resetViewer
  };
  return {
    assets,
    audioSources,
    materials,
    lights: lightResources.lights,
    particles,
    viewer,
    update() {
      synchronizeAudioSources(false);
      synchronizeMaterials(false);
      lightResources.update();
      synchronizeParticles(false);
    },
    dispose() {
      if (disposed)
        return;
      resetAudioSources();
      resetMaterials();
      lightResources.dispose();
      resetParticles();
      resetViewer();
      disposed = true;
      for (const texture of textures)
        texture.dispose();
      textures.clear();
      texturePromises.clear();
      for (const element of audioElements) {
        releaseScriptAudioElement(element);
      }
      audioElements.clear();
      audioPromises.clear();
    }
  };
}
const SAFE_SCRIPT_TEXTURE_OPTIONS = {
  colorSpace: "auto",
  wrapS: "clamp-to-edge",
  wrapT: "clamp-to-edge",
  magFilter: "linear",
  minFilter: "linear-mipmap-linear",
  generateMipmaps: true,
  flipY: true
};
function normalizeScriptTextureOptions(assetDefaults, options = {}) {
  const normalized = { ...SAFE_SCRIPT_TEXTURE_OPTIONS };
  mergeValidScriptTextureOptions(normalized, assetDefaults);
  mergeValidScriptTextureOptions(normalized, options);
  if (!normalized.generateMipmaps && normalized.minFilter.includes("-mipmap-")) {
    normalized.minFilter = "linear";
  }
  return normalized;
}
function mergeValidScriptTextureOptions(target, source) {
  if (!source)
    return;
  if (source.colorSpace === "auto" || source.colorSpace === "srgb" || source.colorSpace === "linear") {
    target.colorSpace = source.colorSpace;
  }
  if (source.wrapS === "repeat" || source.wrapS === "clamp-to-edge" || source.wrapS === "mirrored-repeat") {
    target.wrapS = source.wrapS;
  }
  if (source.wrapT === "repeat" || source.wrapT === "clamp-to-edge" || source.wrapT === "mirrored-repeat") {
    target.wrapT = source.wrapT;
  }
  if (source.magFilter === "nearest" || source.magFilter === "linear") {
    target.magFilter = source.magFilter;
  }
  if (source.minFilter === "nearest" || source.minFilter === "linear" || source.minFilter === "nearest-mipmap-nearest" || source.minFilter === "linear-mipmap-nearest" || source.minFilter === "nearest-mipmap-linear" || source.minFilter === "linear-mipmap-linear") {
    target.minFilter = source.minFilter;
  }
  if (typeof source.generateMipmaps === "boolean") {
    target.generateMipmaps = source.generateMipmaps;
  }
  if (typeof source.flipY === "boolean")
    target.flipY = source.flipY;
}
function normalizeScriptAudioOptions(options) {
  return {
    volume: typeof options.volume === "number" && Number.isFinite(options.volume) ? clampUnit(options.volume) : 1,
    loop: options.loop === true,
    playbackRate: typeof options.playbackRate === "number" && Number.isFinite(options.playbackRate) && options.playbackRate > 0 ? options.playbackRate : 1,
    preload: options.preload === "none" || options.preload === "metadata" || options.preload === "auto" ? options.preload : "auto"
  };
}
function createScriptAudioPlayer(element, unavailable) {
  return {
    async play() {
      if (unavailable())
        return;
      await element.play();
    },
    pause() {
      if (!unavailable())
        element.pause();
    },
    stop() {
      if (unavailable())
        return;
      element.pause();
      setScriptAudioCurrentTime(element, 0);
    },
    seek(seconds) {
      if (unavailable() || !Number.isFinite(seconds))
        return;
      const maximum = Number.isFinite(element.duration) && element.duration > 0 ? element.duration : Number.POSITIVE_INFINITY;
      setScriptAudioCurrentTime(element, Math.min(maximum, Math.max(0, seconds)));
    },
    setVolume(volume) {
      if (!unavailable() && Number.isFinite(volume)) {
        element.volume = clampUnit(volume);
      }
    },
    setLoop(loop) {
      if (!unavailable())
        element.loop = Boolean(loop);
    },
    setPlaybackRate(playbackRate) {
      if (!unavailable() && Number.isFinite(playbackRate) && playbackRate > 0) {
        element.playbackRate = playbackRate;
      }
    },
    get playing() {
      return !unavailable() && !element.paused && !element.ended;
    },
    get currentTime() {
      return unavailable() || !Number.isFinite(element.currentTime) ? 0 : element.currentTime;
    },
    get duration() {
      return unavailable() || !Number.isFinite(element.duration) ? 0 : element.duration;
    }
  };
}
function setScriptAudioCurrentTime(element, seconds) {
  try {
    element.currentTime = seconds;
  } catch {
  }
}
function releaseScriptAudioElement(element) {
  element.pause();
  setScriptAudioCurrentTime(element, 0);
  element.removeAttribute("src");
  element.load();
}
function createAudioSourceOverrideLayer(id, selector) {
  return {
    id,
    selector,
    overrides: {},
    revisions: {}
  };
}
function clearAudioSourceOverrideLayer(layer) {
  delete layer.overrides.volume;
  delete layer.overrides.loop;
  delete layer.playback;
  delete layer.seekTime;
  delete layer.revisions.volume;
  delete layer.revisions.loop;
  delete layer.revisions.playback;
  delete layer.revisions.seek;
}
function normalizeAudioSourceSelector(selector) {
  const normalized = {};
  if (typeof selector?.componentId === "string") {
    normalized.componentId = selector.componentId;
  }
  if (typeof selector?.audioAssetId === "string") {
    normalized.audioAssetId = selector.audioAssetId;
  }
  return normalized;
}
function audioSourceSelectorKey(selector) {
  return JSON.stringify([
    selector.componentId ?? null,
    selector.audioAssetId ?? null
  ]);
}
function audioSourceSelectorMatches(selector, state) {
  return (selector.componentId === void 0 || selector.componentId === state.componentId) && (selector.audioAssetId === void 0 || selector.audioAssetId === state.audioAssetId);
}
function mergeAudioSourceRuntimeState(layers, state) {
  const merged = { overrides: {} };
  let volumeRevision;
  let loopRevision;
  for (const layer of layers) {
    if (!audioSourceSelectorMatches(layer.selector, state))
      continue;
    if (layer.overrides.volume !== void 0 && layer.revisions.volume !== void 0 && (volumeRevision === void 0 || layer.revisions.volume > volumeRevision)) {
      merged.overrides.volume = layer.overrides.volume;
      volumeRevision = layer.revisions.volume;
    }
    if (layer.overrides.loop !== void 0 && layer.revisions.loop !== void 0 && (loopRevision === void 0 || layer.revisions.loop > loopRevision)) {
      merged.overrides.loop = layer.overrides.loop;
      loopRevision = layer.revisions.loop;
    }
    if (layer.playback !== void 0 && layer.revisions.playback !== void 0 && (merged.playbackRevision === void 0 || layer.revisions.playback > merged.playbackRevision)) {
      merged.playback = layer.playback;
      merged.playbackRevision = layer.revisions.playback;
    }
    if (layer.seekTime !== void 0 && layer.revisions.seek !== void 0 && (merged.seekRevision === void 0 || layer.revisions.seek > merged.seekRevision)) {
      merged.seekTime = layer.seekTime;
      merged.seekRevision = layer.revisions.seek;
    }
  }
  return merged;
}
function hasAudioSourceOverrides(overrides) {
  return overrides.volume !== void 0 || overrides.loop !== void 0;
}
function hasAudioSourceRuntimeState(state) {
  return hasAudioSourceOverrides(state.overrides) || state.playback !== void 0 || state.seekTime !== void 0;
}
function scriptAudioSourceInfo(state) {
  return {
    componentId: state.componentId,
    audioAssetId: state.audioAssetId,
    spatial: state.spatial,
    status: scriptAudioSourceStatus(state.status),
    playing: state.playing,
    currentTime: Number.isFinite(state.currentTime) && state.currentTime >= 0 ? state.currentTime : 0,
    duration: Number.isFinite(state.duration) && state.duration >= 0 ? state.duration : 0,
    volume: clampUnit(state.volume),
    loop: state.loop
  };
}
function scriptAudioSourceStatus(status) {
  return status;
}
function createMaterialOverrideLayer(id, selector) {
  return {
    id,
    selector,
    overrides: { textures: {}, textureTransforms: {} },
    revisions: { textures: {}, textureTransforms: {} },
    uniforms: /* @__PURE__ */ new Map()
  };
}
function clearMaterialOverrideLayer(layer) {
  layer.uniforms.clear();
  delete layer.overrides.color;
  delete layer.overrides.opacity;
  delete layer.overrides.emissive;
  delete layer.overrides.metalness;
  delete layer.overrides.roughness;
  layer.overrides.textures = {};
  layer.overrides.textureTransforms = {};
  delete layer.revisions.color;
  delete layer.revisions.opacity;
  delete layer.revisions.emissive;
  delete layer.revisions.metalness;
  delete layer.revisions.roughness;
  layer.revisions.textures = {};
  layer.revisions.textureTransforms = {};
}
function normalizeMaterialSelector(selector) {
  const normalized = {};
  if (typeof selector.meshName === "string") {
    normalized.meshName = selector.meshName;
  }
  if (selector.meshIndex !== void 0) {
    normalized.meshIndex = Number.isInteger(selector.meshIndex) && selector.meshIndex >= 0 ? selector.meshIndex : -1;
  }
  if (selector.materialIndex !== void 0) {
    normalized.materialIndex = Number.isInteger(selector.materialIndex) && selector.materialIndex >= 0 ? selector.materialIndex : -1;
  }
  return normalized;
}
function materialSelectorKey(selector) {
  return JSON.stringify([
    selector.meshName ?? null,
    selector.meshIndex ?? null,
    selector.materialIndex ?? null
  ]);
}
function materialSelectorMatchesMesh(selector, meshName, meshIndex) {
  return (selector.meshName === void 0 || selector.meshName === meshName) && (selector.meshIndex === void 0 || selector.meshIndex === meshIndex);
}
function materialSelectorMatchesSlot(selector, materialIndex) {
  return selector.materialIndex === void 0 || selector.materialIndex === materialIndex;
}
function materialLayerMatchesMesh(layer, meshName, meshIndex, materialCount) {
  return materialSelectorMatchesMesh(layer.selector, meshName, meshIndex) && (layer.selector.materialIndex === void 0 || layer.selector.materialIndex < materialCount);
}
function materialLayerIsActive(layer) {
  return hasMaterialOverrides(layer.overrides) || layer.uniforms.size > 0;
}
function materialLayerReachesMesh(layer, mesh) {
  if (hasMaterialOverrides(layer.overrides))
    return true;
  const materials = mesh.material;
  if (!Array.isArray(materials)) {
    return materialSelectorMatchesSlot(layer.selector, 0) && materialDeclaresUniform(materials, layer.uniforms);
  }
  return materials.some((material, materialIndex) => materialSelectorMatchesSlot(layer.selector, materialIndex) && materialDeclaresUniform(material, layer.uniforms));
}
function materialDeclaresUniform(material, names) {
  const uniforms = customShaderUniforms(material);
  if (!uniforms)
    return false;
  for (const name of names.keys()) {
    if (hasOwnUniform(uniforms, name))
      return true;
  }
  return false;
}
function ensureMaterialOwner(mesh, token, order, key) {
  let state = materialStates.get(mesh);
  if (state && !sameMaterialAssignment(mesh.material, state.assigned)) {
    disposeMaterialState(state);
    materialStates.delete(mesh);
    state = void 0;
  }
  if (!state) {
    const original = mesh.material;
    const originals = materialArray(original);
    const clones = originals.map((material) => material.clone());
    const assigned = Array.isArray(original) ? clones : clones[0];
    state = {
      original,
      clones,
      assigned,
      owners: [],
      textureClones: new ScriptMaterialTextureClonePool(),
      uniforms: clones.map((clone, index) => customShaderUniforms(originals[index]) ? {
        uniforms: clone.uniforms,
        owned: /* @__PURE__ */ new Map()
      } : null)
    };
    materialStates.set(mesh, state);
    mesh.material = assigned;
  }
  let owner = state.owners.find((candidate) => candidate.token === token);
  if (!owner) {
    owner = {
      token,
      order,
      key,
      layerKey: "",
      layers: []
    };
    state.owners.push(owner);
    state.owners.sort((left, right) => left.order - right.order || left.key.localeCompare(right.key));
  }
  return { owner, state };
}
function removeMaterialOwner(mesh, token) {
  const state = materialStates.get(mesh);
  if (!state)
    return;
  const ownerIndex = state.owners.findIndex((owner) => owner.token === token);
  if (ownerIndex < 0)
    return;
  state.owners.splice(ownerIndex, 1);
  if (state.owners.length > 0) {
    applyMaterialState(state);
    return;
  }
  if (sameMaterialAssignment(mesh.material, state.assigned)) {
    mesh.material = state.original;
  }
  disposeMaterialState(state);
  materialStates.delete(mesh);
}
function applyMaterialState(state) {
  const originals = materialArray(state.original);
  const previousTextureUsage = state.clones.map(materialTextureUsage);
  const activeTextureCloneKeys = /* @__PURE__ */ new Set();
  state.clones.forEach((clone, index) => {
    clone.copy(originals[index] ?? originals[0]);
    const binding = state.uniforms[index];
    if (binding) {
      clone.uniforms = binding.uniforms;
    }
    const overrides = mergeMaterialOverrides(state.owners, index);
    applyMaterialOverrides(clone, overrides);
    applyMaterialTextureTransforms(state, index, clone, overrides.textureTransforms, activeTextureCloneKeys);
    bindMaterialUniforms(state, index);
  });
  state.textureClones.releaseUnused(activeTextureCloneKeys);
  state.clones.forEach((clone, index) => {
    if (materialTextureUsage(clone) !== previousTextureUsage[index]) {
      clone.needsUpdate = true;
    }
  });
}
function mergeMaterialOverrides(owners, materialIndex) {
  const merged = {
    textures: {},
    textureTransforms: {}
  };
  for (const owner of owners) {
    const overrides = mergeMaterialOwnerLayers(owner.layers, materialIndex);
    if (overrides.color !== void 0)
      merged.color = overrides.color;
    if (overrides.opacity !== void 0)
      merged.opacity = overrides.opacity;
    if (overrides.emissive !== void 0) {
      merged.emissive = { ...overrides.emissive };
    }
    if (overrides.metalness !== void 0) {
      merged.metalness = overrides.metalness;
    }
    if (overrides.roughness !== void 0) {
      merged.roughness = overrides.roughness;
    }
    Object.assign(merged.textures, overrides.textures);
    mergeMaterialTextureTransforms(merged.textureTransforms, overrides.textureTransforms);
  }
  return merged;
}
function mergeMaterialOwnerLayers(layers, materialIndex) {
  const merged = {
    textures: {},
    textureTransforms: {}
  };
  const revisions = {
    textures: {},
    textureTransforms: {}
  };
  for (const layer of layers) {
    if (!materialSelectorMatchesSlot(layer.selector, materialIndex))
      continue;
    if (layer.overrides.color !== void 0 && newerMaterialRevision(layer.revisions.color, revisions.color)) {
      merged.color = layer.overrides.color;
      revisions.color = layer.revisions.color;
    }
    if (layer.overrides.opacity !== void 0 && newerMaterialRevision(layer.revisions.opacity, revisions.opacity)) {
      merged.opacity = layer.overrides.opacity;
      revisions.opacity = layer.revisions.opacity;
    }
    if (layer.overrides.emissive !== void 0 && newerMaterialRevision(layer.revisions.emissive, revisions.emissive)) {
      merged.emissive = { ...layer.overrides.emissive };
      revisions.emissive = layer.revisions.emissive;
    }
    if (layer.overrides.metalness !== void 0 && newerMaterialRevision(layer.revisions.metalness, revisions.metalness)) {
      merged.metalness = layer.overrides.metalness;
      revisions.metalness = layer.revisions.metalness;
    }
    if (layer.overrides.roughness !== void 0 && newerMaterialRevision(layer.revisions.roughness, revisions.roughness)) {
      merged.roughness = layer.overrides.roughness;
      revisions.roughness = layer.revisions.roughness;
    }
    for (const slot of Object.keys(layer.revisions.textures)) {
      const revision = layer.revisions.textures[slot];
      if (revision !== void 0 && newerMaterialRevision(revision, revisions.textures[slot])) {
        merged.textures[slot] = layer.overrides.textures[slot] ?? null;
        revisions.textures[slot] = revision;
      }
    }
    for (const slot of Object.keys(layer.revisions.textureTransforms)) {
      const fieldRevisions = layer.revisions.textureTransforms[slot];
      if (!fieldRevisions)
        continue;
      for (const field of MATERIAL_TEXTURE_TRANSFORM_FIELDS) {
        const revision = fieldRevisions[field];
        const currentRevision = revisions.textureTransforms[slot]?.[field];
        if (revision === void 0 || !newerMaterialRevision(revision, currentRevision)) {
          continue;
        }
        const value = layer.overrides.textureTransforms[slot]?.[field];
        if (value === void 0)
          continue;
        const transform = merged.textureTransforms[slot] ?? {};
        assignMaterialTextureTransformField(transform, field, value);
        merged.textureTransforms[slot] = transform;
        const mergedRevisions = revisions.textureTransforms[slot] ?? {};
        mergedRevisions[field] = revision;
        revisions.textureTransforms[slot] = mergedRevisions;
      }
    }
  }
  return merged;
}
function newerMaterialRevision(candidate, current) {
  return candidate !== void 0 && (current === void 0 || candidate > current);
}
function mergeMaterialTextureTransforms(target, source) {
  for (const slot of Object.keys(source)) {
    const sourceTransform = source[slot];
    if (!sourceTransform)
      continue;
    const targetTransform = target[slot] ?? {};
    for (const field of MATERIAL_TEXTURE_TRANSFORM_FIELDS) {
      const value = sourceTransform[field];
      if (value === void 0)
        continue;
      assignMaterialTextureTransformField(targetTransform, field, value);
    }
    target[slot] = targetTransform;
  }
}
function normalizeMaterialTextureTransform(transform) {
  const normalized = {};
  if (isFiniteScriptVec2(transform?.offset)) {
    normalized.offset = [...transform.offset];
  }
  if (isFiniteScriptVec2(transform?.repeat)) {
    normalized.repeat = [...transform.repeat];
  }
  if (isFiniteScriptVec2(transform?.center)) {
    normalized.center = [...transform.center];
  }
  if (typeof transform?.rotation === "number" && Number.isFinite(transform.rotation)) {
    normalized.rotation = transform.rotation;
  }
  return normalized;
}
function assignMaterialTextureTransformField(target, field, value) {
  if (field === "rotation") {
    if (typeof value === "number" && Number.isFinite(value)) {
      target.rotation = value;
    }
    return;
  }
  if (!isFiniteScriptVec2(value))
    return;
  if (field === "offset")
    target.offset = [...value];
  else if (field === "repeat")
    target.repeat = [...value];
  else
    target.center = [...value];
}
function isFiniteScriptVec2(value) {
  return Array.isArray(value) && value.length === 2 && value.every((entry) => typeof entry === "number" && Number.isFinite(entry));
}
function applyMaterialOverrides(material, overrides) {
  const target = scriptMaterial(material);
  if (overrides.color !== void 0)
    target.color?.set(overrides.color);
  if (overrides.opacity !== void 0) {
    material.opacity = overrides.opacity;
    material.transparent = overrides.opacity < 1;
    if (overrides.opacity < 1)
      material.depthWrite = false;
  }
  if (overrides.emissive) {
    target.emissive?.set(overrides.emissive.value);
    if (target.emissive && overrides.emissive.intensity !== void 0 && typeof target.emissiveIntensity === "number") {
      target.emissiveIntensity = overrides.emissive.intensity;
    }
  }
  if (overrides.metalness !== void 0 && typeof target.metalness === "number") {
    target.metalness = overrides.metalness;
  }
  if (overrides.roughness !== void 0 && typeof target.roughness === "number") {
    target.roughness = overrides.roughness;
  }
  for (const [slot, texture] of Object.entries(overrides.textures)) {
    assignMaterialTexture(material, slot, texture ?? null);
  }
}
class ScriptMaterialTextureClonePool {
  constructor() {
    _ScriptMaterialTextureClonePool_entries.set(this, /* @__PURE__ */ new Map());
  }
  get size() {
    return __classPrivateFieldGet(this, _ScriptMaterialTextureClonePool_entries, "f").size;
  }
  resolve(key, source, transform) {
    let entry = __classPrivateFieldGet(this, _ScriptMaterialTextureClonePool_entries, "f").get(key);
    if (!entry || entry.source !== source) {
      entry?.clone.dispose();
      entry = {
        source,
        clone: source.clone()
      };
      __classPrivateFieldGet(this, _ScriptMaterialTextureClonePool_entries, "f").set(key, entry);
    }
    resetTextureTransformFromSource(entry.clone, source);
    applyMaterialTextureTransform(entry.clone, transform);
    return entry.clone;
  }
  releaseUnused(activeKeys) {
    for (const [key, entry] of __classPrivateFieldGet(this, _ScriptMaterialTextureClonePool_entries, "f")) {
      if (activeKeys.has(key))
        continue;
      entry.clone.dispose();
      __classPrivateFieldGet(this, _ScriptMaterialTextureClonePool_entries, "f").delete(key);
    }
  }
  dispose() {
    for (const entry of __classPrivateFieldGet(this, _ScriptMaterialTextureClonePool_entries, "f").values()) {
      entry.clone.dispose();
    }
    __classPrivateFieldGet(this, _ScriptMaterialTextureClonePool_entries, "f").clear();
  }
}
_ScriptMaterialTextureClonePool_entries = /* @__PURE__ */ new WeakMap();
function applyMaterialTextureTransforms(state, materialIndex, material, transforms, activeTextureCloneKeys) {
  for (const slot of Object.keys(transforms)) {
    const transform = transforms[slot];
    if (!transform || Object.keys(transform).length === 0)
      continue;
    const source = readMaterialTexture(material, slot);
    if (!source)
      continue;
    const key = `${materialIndex}:${slot}`;
    const clone = state.textureClones.resolve(key, source, transform);
    assignMaterialTexture(material, slot, clone);
    activeTextureCloneKeys.add(key);
  }
}
function resetTextureTransformFromSource(clone, source) {
  clone.offset.copy(source.offset);
  clone.repeat.copy(source.repeat);
  clone.center.copy(source.center);
  clone.rotation = source.rotation;
  clone.matrixAutoUpdate = source.matrixAutoUpdate;
}
function applyMaterialTextureTransform(texture, transform) {
  if (transform.offset) {
    texture.offset.set(transform.offset[0], transform.offset[1]);
  }
  if (transform.repeat) {
    texture.repeat.set(transform.repeat[0], transform.repeat[1]);
  }
  if (transform.center) {
    texture.center.set(transform.center[0], transform.center[1]);
  }
  if (transform.rotation !== void 0) {
    texture.rotation = transform.rotation;
  }
  texture.updateMatrix();
}
function customShaderUniforms(material) {
  if (!material)
    return null;
  const prototype = Object.getPrototypeOf(material);
  if (prototype !== ShaderMaterial.prototype && prototype !== RawShaderMaterial.prototype) {
    return null;
  }
  const uniforms = material.uniforms;
  return typeof uniforms === "object" && uniforms !== null ? uniforms : null;
}
function hasOwnUniform(uniforms, name) {
  return Object.prototype.hasOwnProperty.call(uniforms, name);
}
function createMaterialUniformOverride() {
  return {
    kind: "number",
    number: 0,
    numbers: [],
    texture: null,
    colorText: null,
    revision: 0
  };
}
const MATERIAL_UNIFORM_SCRATCH = createMaterialUniformOverride();
const MATERIAL_UNIFORM_COLOR = new Color$1();
function copyMaterialUniformOverride(target, source) {
  target.kind = source.kind;
  target.number = source.number;
  target.texture = source.texture;
  target.colorText = source.colorText;
  const length = source.kind === "numbers" ? source.numbers.length : 0;
  target.numbers.length = length;
  for (let index = 0; index < length; index += 1) {
    target.numbers[index] = source.numbers[index] ?? 0;
  }
}
function materialUniformError(name, reason) {
  return new TypeError(`ctx.materials.setUniform(${JSON.stringify(name)}): ${reason}`);
}
function isNumberList(value) {
  return Array.isArray(value) || ArrayBuffer.isView(value) && !(value instanceof DataView);
}
function uniformMathSize(value) {
  const math = value;
  if (math.isVector2 === true)
    return 2;
  if (math.isVector3 === true)
    return 3;
  if (math.isVector4 === true)
    return 4;
  if (math.isMatrix3 === true)
    return 9;
  if (math.isMatrix4 === true)
    return 16;
  return 0;
}
function isUniformColor(value) {
  return value.isColor === true;
}
function isUniformTexture(value) {
  return value instanceof Texture || value.isTexture === true;
}
function readMaterialUniformValue(name, value, target, previous) {
  target.texture = null;
  target.colorText = null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw materialUniformError(name, "NaNや無限大は渡せません。有限の数値を渡してください。");
    }
    target.kind = "number";
    target.number = value;
    return;
  }
  if (typeof value === "string") {
    target.kind = "numbers";
    target.colorText = value;
    target.numbers.length = 3;
    if (previous?.colorText === value) {
      for (let index = 0; index < 3; index += 1) {
        target.numbers[index] = previous.numbers[index] ?? 0;
      }
      return;
    }
    const color = MATERIAL_UNIFORM_COLOR;
    color.setRGB(Number.NaN, Number.NaN, Number.NaN).set(value);
    if (Number.isNaN(color.r + color.g + color.b)) {
      throw materialUniformError(name, `${JSON.stringify(value)}を色として読めません。"#rrggbb"や色の名前で指定してください。`);
    }
    color.toArray(target.numbers);
    return;
  }
  if (value === null) {
    target.kind = "texture";
    return;
  }
  if (typeof value === "object") {
    if (isUniformTexture(value)) {
      target.kind = "texture";
      target.texture = value;
      return;
    }
    const size = isNumberList(value) ? value.length : isUniformColor(value) ? 3 : uniformMathSize(value);
    if (isNumberList(value) && size === 0) {
      throw materialUniformError(name, "空の配列は渡せません。");
    }
    if (size > 0) {
      target.kind = "numbers";
      target.numbers.length = size;
      if (isNumberList(value)) {
        for (let index = 0; index < size; index += 1) {
          target.numbers[index] = value[index];
        }
      } else {
        value.toArray(target.numbers);
      }
      for (let index = 0; index < size; index += 1) {
        const entry = target.numbers[index];
        if (typeof entry !== "number" || !Number.isFinite(entry)) {
          throw materialUniformError(name, "配列やベクトルには有限の数値だけを入れてください。");
        }
      }
      return;
    }
  }
  if (typeof value === "boolean") {
    throw materialUniformError(name, "真偽値は渡せません。GLSLのboolには0か1を渡してください。");
  }
  throw materialUniformError(name, "数値、数値の配列、色、Vector2〜4、Matrix3、Matrix4、Color、テクスチャ、nullのいずれかを渡してください。");
}
function materialUniformKind(value) {
  if (typeof value === "number" || typeof value === "boolean")
    return "number";
  if (value === null || value === void 0)
    return "texture";
  if (typeof value !== "object")
    return "unsupported";
  if (isUniformTexture(value))
    return "texture";
  if (isUniformColor(value))
    return "color";
  if (uniformMathSize(value) > 0)
    return "math";
  if (isNumberList(value) && materialUniformArrayLength(value) >= 0) {
    return "array";
  }
  return "unsupported";
}
function materialUniformArrayLength(value) {
  if (value.length === 0)
    return 0;
  const first = value[0];
  if (typeof first === "number")
    return value.length;
  if (typeof first !== "object" || first === null)
    return -1;
  const size = isUniformColor(first) ? 3 : uniformMathSize(first);
  return size > 0 ? value.length * size : -1;
}
function materialUniformFits(authored, override) {
  const count = override.kind === "numbers" ? override.numbers.length : -1;
  switch (materialUniformKind(authored)) {
    case "number":
      return override.kind === "number";
    case "texture":
      return override.kind === "texture";
    case "color":
      return override.kind === "number" || count === 3;
    case "math":
      return count === uniformMathSize(authored);
    case "array": {
      const length = materialUniformArrayLength(authored);
      return count > 0 && (length === 0 || count === length);
    }
    default:
      return false;
  }
}
function assertMaterialUniformFits(name, meshIndex, materialIndex, authored, override) {
  if (materialUniformFits(authored, override))
    return;
  const kind = materialUniformKind(authored);
  const where = `（meshIndex ${meshIndex}、materialIndex ${materialIndex}のマテリアル）`;
  if (kind === "unsupported") {
    throw materialUniformError(name, `このuniformはsetUniformで扱えない種類の値を持っています${where}。`);
  }
  const length = kind === "math" ? uniformMathSize(authored) : kind === "array" ? materialUniformArrayLength(authored) : 0;
  const expected = kind === "number" ? "数値1個" : kind === "texture" ? "テクスチャかnull" : kind === "color" ? "色か数値3個" : length > 0 ? `数値${length}個` : "数値の配列";
  const received = override.kind === "number" ? "数値1個" : override.kind === "numbers" ? `数値${override.numbers.length}個` : override.texture ? "テクスチャ" : "null";
  throw materialUniformError(name, `このuniformは${expected}を受け取りますが、${received}が渡されました${where}。`);
}
function materialStateSource(state, index) {
  const original = state.original;
  return Array.isArray(original) ? original[index] ?? original[0] : original;
}
function createOwnedMaterialUniform(override) {
  const owned = {
    holder: {},
    override,
    kind: "number",
    storage: void 0
  };
  Object.defineProperty(owned.holder, "value", {
    configurable: true,
    enumerable: true,
    get: () => readOwnedMaterialUniform(owned),
    set: () => {
    }
  });
  return owned;
}
function readOwnedMaterialUniform(owned) {
  const { override, storage } = owned;
  switch (owned.kind) {
    case "texture":
      return override.texture;
    case "color": {
      const color = storage;
      return override.kind === "number" ? color.set(override.number) : color.fromArray(override.numbers);
    }
    case "math":
      return storage.fromArray(override.numbers);
    case "array": {
      const list = storage;
      const length = Math.min(list.length, override.numbers.length);
      for (let index = 0; index < length; index += 1) {
        list[index] = override.numbers[index] ?? 0;
      }
      return list;
    }
    default:
      return override.number;
  }
}
function shapeOwnedMaterialUniform(owned, authored) {
  const kind = materialUniformKind(authored);
  const current = owned.kind === kind ? owned.storage : void 0;
  if (kind === "color") {
    owned.storage = current ?? new Color$1();
  } else if (kind === "math") {
    const math = authored;
    owned.storage = current?.constructor === math.constructor ? current : math.clone();
  } else if (kind === "array") {
    const length = owned.override.numbers.length;
    const constructor = ArrayBuffer.isView(authored) ? authored.constructor : Array;
    const list = current;
    owned.storage = list && list.constructor === constructor && list.length === length ? list : new constructor(length);
  } else {
    owned.storage = void 0;
  }
  owned.kind = kind;
}
function bindMaterialUniform(state, index, name) {
  const binding = state.uniforms[index];
  if (!binding)
    return;
  const source = customShaderUniforms(materialStateSource(state, index));
  const authored = source && hasOwnUniform(source, name) ? source[name] : void 0;
  let winner;
  if (authored) {
    for (const owner of state.owners) {
      let latest;
      for (const layer of owner.layers) {
        if (!materialSelectorMatchesSlot(layer.selector, index))
          continue;
        const override = layer.uniforms.get(name);
        if (override && (!latest || override.revision > latest.revision) && materialUniformFits(authored.value, override)) {
          latest = override;
        }
      }
      if (latest)
        winner = latest;
    }
  }
  const owned = binding.owned.get(name);
  if (!authored || !winner) {
    if (owned)
      binding.owned.delete(name);
    if (authored)
      binding.uniforms[name] = authored;
    else if (owned)
      delete binding.uniforms[name];
    return;
  }
  const next = owned ?? createOwnedMaterialUniform(winner);
  next.override = winner;
  shapeOwnedMaterialUniform(next, authored.value);
  if (!owned)
    binding.owned.set(name, next);
  binding.uniforms[name] = next.holder;
}
function bindMaterialUniforms(state, index) {
  const binding = state.uniforms[index];
  if (!binding)
    return;
  const source = customShaderUniforms(materialStateSource(state, index));
  if (source) {
    for (const name in source)
      bindMaterialUniform(state, index, name);
  }
  for (const name of [...binding.owned.keys()]) {
    if (!source || !hasOwnUniform(source, name)) {
      bindMaterialUniform(state, index, name);
    }
  }
}
function followMaterialUniforms(state) {
  for (let index = 0; index < state.uniforms.length; index += 1) {
    const binding = state.uniforms[index];
    if (!binding)
      continue;
    const source = customShaderUniforms(materialStateSource(state, index));
    if (!source)
      continue;
    for (const name in source) {
      const authored = source[name];
      if (authored && hasOwnUniform(source, name) && !binding.owned.has(name) && binding.uniforms[name] !== authored) {
        binding.uniforms[name] = authored;
      }
    }
  }
}
function hasMaterialOverrides(overrides) {
  return overrides.color !== void 0 || overrides.opacity !== void 0 || overrides.emissive !== void 0 || overrides.metalness !== void 0 || overrides.roughness !== void 0 || Object.keys(overrides.textures).length > 0 || Object.keys(overrides.textureTransforms).length > 0;
}
function disposeMaterialState(state) {
  state.textureClones.dispose();
  for (const clone of state.clones)
    clone.dispose();
}
function materialTextureUsage(material) {
  const target = scriptMaterial(material);
  return [
    Boolean(target.map),
    Boolean(target.normalMap),
    Boolean(target.emissiveMap),
    Boolean(target.metalnessMap),
    Boolean(target.roughnessMap),
    Boolean(target.aoMap)
  ].join(":");
}
function materialArray(material) {
  return Array.isArray(material) ? material : [material];
}
function scriptMaterial(material) {
  return material;
}
function configureScriptTexture(texture, options) {
  if (options.colorSpace === "srgb")
    texture.colorSpace = SRGBColorSpace$1;
  else if (options.colorSpace === "linear") {
    texture.colorSpace = LinearSRGBColorSpace$1;
  }
  texture.wrapS = scriptTextureWrap(options.wrapS);
  texture.wrapT = scriptTextureWrap(options.wrapT);
  texture.magFilter = options.magFilter === "nearest" ? NearestFilter : LinearFilter;
  texture.minFilter = scriptTextureMinFilter(options.minFilter);
  texture.generateMipmaps = options.generateMipmaps;
  texture.flipY = options.flipY;
  texture.needsUpdate = true;
}
function scriptTextureWrap(wrap) {
  if (wrap === "repeat")
    return RepeatWrapping;
  if (wrap === "mirrored-repeat")
    return MirroredRepeatWrapping;
  return ClampToEdgeWrapping;
}
function scriptTextureMinFilter(filter) {
  if (filter === "nearest")
    return NearestFilter;
  if (filter === "linear")
    return LinearFilter;
  if (filter === "nearest-mipmap-nearest") {
    return NearestMipmapNearestFilter;
  }
  if (filter === "linear-mipmap-nearest") {
    return LinearMipmapNearestFilter;
  }
  if (filter === "nearest-mipmap-linear") {
    return NearestMipmapLinearFilter;
  }
  return LinearMipmapLinearFilter;
}
function assignMaterialTexture(material, slot, texture) {
  const target = scriptMaterial(material);
  if (slot === "baseColor" && "map" in target) {
    target.map = texture;
    return true;
  }
  if (slot === "normal" && "normalMap" in target) {
    target.normalMap = texture;
    return true;
  }
  if (slot === "emissive" && "emissiveMap" in target) {
    target.emissiveMap = texture;
    return true;
  }
  if (slot === "metallicRoughness") {
    let assigned = false;
    if ("metalnessMap" in target) {
      target.metalnessMap = texture;
      assigned = true;
    }
    if ("roughnessMap" in target) {
      target.roughnessMap = texture;
      assigned = true;
    }
    return assigned;
  }
  if (slot === "occlusion" && "aoMap" in target) {
    target.aoMap = texture;
    return true;
  }
  return false;
}
function readMaterialTexture(material, slot) {
  const target = scriptMaterial(material);
  if (slot === "baseColor")
    return target.map ?? null;
  if (slot === "normal")
    return target.normalMap ?? null;
  if (slot === "emissive")
    return target.emissiveMap ?? null;
  if (slot === "metallicRoughness") {
    return target.metalnessMap ?? target.roughnessMap ?? null;
  }
  return target.aoMap ?? null;
}
function supportsMaterialTexture(material, slot) {
  const target = scriptMaterial(material);
  if (slot === "metallicRoughness") {
    return "metalnessMap" in target || "roughnessMap" in target;
  }
  return {
    baseColor: "map",
    normal: "normalMap",
    emissive: "emissiveMap",
    occlusion: "aoMap"
  }[slot] in target;
}
function clampUnit(value) {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}
function clampNonNegative(value) {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}
function sameMaterialAssignment(current, assigned) {
  if (Array.isArray(current) && Array.isArray(assigned)) {
    return current.length === assigned.length && current.every((material, index) => material === assigned[index]);
  }
  return !Array.isArray(current) && !Array.isArray(assigned) && current === assigned;
}
function forEachOwnedMesh(root, entityId, callback) {
  let meshIndex = 0;
  const visit = (object) => {
    if (object !== root) {
      const marker = entityMarker$1(object);
      if (marker && marker !== entityId)
        return;
    }
    if (object instanceof Mesh) {
      callback(object, meshIndex);
      meshIndex += 1;
    }
    for (const child of object.children)
      visit(child);
  };
  visit(root);
}
function forEachOwnedParticleBridge(root, entityId, callback) {
  const visit = (object) => {
    if (object !== root) {
      const marker = entityMarker$1(object);
      if (marker && marker !== entityId)
        return;
    }
    const candidate = object.userData[XRIFT_PARTICLE_RUNTIME_USER_DATA_KEY];
    if (isParticleRuntimeBridge(candidate))
      callback(candidate);
    for (const child of object.children)
      visit(child);
  };
  visit(root);
}
function forEachOwnedAudioSourceBridge(root, entityId, callback) {
  const visit = (object) => {
    if (object !== root) {
      const marker = entityMarker$1(object);
      if (marker && marker !== entityId)
        return;
    }
    const candidate = object.userData[XRIFT_AUDIO_SOURCE_RUNTIME_USER_DATA_KEY];
    if (isAudioSourceRuntimeBridge(candidate))
      callback(candidate);
    for (const child of object.children)
      visit(child);
  };
  visit(root);
}
function isAudioSourceRuntimeBridge(value) {
  return typeof value === "object" && value !== null && typeof value.setOwner === "function" && typeof value.removeOwner === "function" && typeof value.command === "function" && typeof value.read === "function";
}
function isParticleRuntimeBridge(value) {
  return typeof value === "object" && value !== null && typeof value.setOwner === "function" && typeof value.removeOwner === "function" && typeof value.read === "function";
}
function entityMarker$1(object) {
  const data = object.userData;
  const candidate = data.renderedEntityId ?? data.xriftEntityId ?? data.xriftStudioEntityId ?? data.authoringEntityId;
  return typeof candidate === "string" ? candidate : void 0;
}
function findEntityObject$1(root, entityId) {
  let found = null;
  root.traverse((object) => {
    if (!found && entityMarker$1(object) === entityId)
      found = object;
  });
  return found;
}
function findScriptScope(object, scene, sceneIsScope = false) {
  let current = object;
  let sceneChild = object;
  while (current && current !== scene) {
    const data = current.userData;
    if (data.xriftScriptScope === true)
      return current;
    sceneChild = current;
    current = current.parent;
  }
  return sceneIsScope && current === scene ? scene : sceneChild;
}
function scriptAssetDescriptorFromUrl(value) {
  return value ? { url: value } : null;
}
function resolveScriptAssetDescriptor(descriptor, assetBaseUrl) {
  if (!descriptor)
    return null;
  const url = resolveScriptAssetUrl(descriptor.url, assetBaseUrl);
  if (!url)
    return null;
  return {
    url,
    ...descriptor.textureDefaults ? { textureDefaults: { ...descriptor.textureDefaults } } : {}
  };
}
function resolveScriptAssetUrl(value, assetBaseUrl) {
  if (!value || !assetBaseUrl || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(value)) {
    return value;
  }
  return `${assetBaseUrl.replace(/\/+$/, "")}/${value.replace(/^\/+/, "")}`;
}
function resolveProps(declaration, values) {
  if (!declaration)
    return { ...values };
  const resolved = {};
  for (const [name, definition] of Object.entries(declaration)) {
    const value = values[name];
    resolved[name] = isValidPropValue(definition, value) ? value : defaultFor(definition);
  }
  return resolved;
}
function defaultFor(definition) {
  if (isValidPropValue(definition, definition.default)) {
    return definition.default;
  }
  const numericFallback = Math.min(definition.max ?? Number.POSITIVE_INFINITY, Math.max(definition.min ?? Number.NEGATIVE_INFINITY, 0));
  switch (definition.kind) {
    case "number":
      return numericFallback;
    case "boolean":
      return false;
    case "vec2":
      return [numericFallback, numericFallback];
    case "vec3":
      return [numericFallback, numericFallback, numericFallback];
    case "color":
      return "#ffffff";
    case "enum":
      return definition.options?.[0] ?? "";
    default:
      return "";
  }
}
function isValidPropValue(definition, value) {
  const validNumber = (entry) => typeof entry === "number" && Number.isFinite(entry) && (definition.min === void 0 || entry >= definition.min) && (definition.max === void 0 || entry <= definition.max);
  switch (definition.kind) {
    case "string":
    case "asset":
    case "entity":
      return typeof value === "string";
    case "color":
      return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
    case "enum":
      return typeof value === "string" && (!definition.options || definition.options.includes(value));
    case "number":
      return validNumber(value);
    case "boolean":
      return typeof value === "boolean";
    case "vec2":
    case "vec3": {
      const length = definition.kind === "vec2" ? 2 : 3;
      return Array.isArray(value) && value.length === length && value.every(validNumber);
    }
  }
}

/**
 * The `xrift:script` authoring API.
 *
 * This module is the single source of truth for both the Studio's Play mode
 * and the code emitted into a published world. Do not fork it: the compiler
 * inlines this exact file into the staging project. See docs/SCRIPTING.md.
 *
 * Lifecycle names follow the `RuntimePlugin` contract in
 * docs/VISUAL_EDITOR_ARCHITECTURE.md 4.6.
 */
function assetProp(options = {}) {
    const { kind: assetKind, ...rest } = options;
    return { kind: "asset", ...rest, ...(assetKind ? { assetKind } : {}) };
}
/**
 * Property declarations. The Inspector renders fields from these, and the
 * values are stored on the Script Component as plain JSON.
 */
const prop = {
    string(options = {}) {
        return { kind: "string", ...options };
    },
    number(options = {}) {
        return { kind: "number", ...options };
    },
    boolean(options = {}) {
        return { kind: "boolean", ...options };
    },
    enum(options) {
        return { kind: "enum", ...options };
    },
    vec2(options = {}) {
        return { kind: "vec2", ...options };
    },
    vec3(options = {}) {
        return { kind: "vec3", ...options };
    },
    /** Stored as a `#rrggbb` string. */
    color(options = {}) {
        return { kind: "color", ...options };
    },
    /** Declares an Asset reference resolved through `ctx.assets`. */
    asset: assetProp,
    /** Resolved through `ctx.find`. */
    entity(options = {}) {
        return { kind: "entity", ...options };
    },
};
/**
 * Declares a script. The returned object is inert data plus the lifecycle
 * hooks; the host decides when to call them.
 */
function defineScript(definition) {
    return { ...definition, __xriftScript: true };
}
function isCompiledScript(value) {
    return (typeof value === "object" &&
        value !== null &&
        value.__xriftScript === true);
}

const {jsx:_jsx} = await importShared('react/jsx-runtime');

/**
 * Which placement of an Item this runtime belongs to.
 *
 * One Item can be set out many times in one world. Every placement is the same
 * upload, so they share its modules and every id the author gave an Entity or a
 * Component. XRift keys a grab, a seat, a screen and the room's state by those
 * ids, and Studio's own interaction bus is one module-level map, so two
 * placements used to be one thing: picking one up reported the hold to both,
 * ran both graphs twice, and moved whichever one registered last.
 *
 * XRift already tells them apart. Each placement is given an id that is the
 * same for everyone in the room and different from every other placement.
 * `XriftPlacement` reads it once, at the root of what an Item renders, and
 * everything here is built on that one id: the ids an Item hands the platform
 * carry it, and a report from an official Component is heard only by the
 * placement it came from.
 *
 * A world is not placed, and neither is an Item in Studio's Play. There the
 * placement is `null` and nothing here changes anything.
 *
 * Nothing here imports the SDK. The interaction runtime asks which placement it
 * is in, and the compiler's tests run that runtime under Node, where the SDK
 * cannot be loaded; `placement-host.tsx` is the one module that reaches for it.
 */
const {createContext,useContext} = await importShared('react');

const XriftPlacementContext = createContext(null);
/** Hands a placement's id to everything under it. `XriftPlacement` mounts it. */
const XriftPlacementProvider = XriftPlacementContext.Provider;
/** The id XRift gave this placement, or `null` where nothing was placed. */
function useXriftPlacementId() {
    return useContext(XriftPlacementContext);
}
/** An id the Item hands the platform, made this placement's own. */
function xriftPlacedId(placementId, id) {
    return placementId === null ? id : `${placementId}:${id}`;
}
let reportingPlacementId = null;
/** The placement whose official Component is reporting right now, if it said so. */
function xriftReportingPlacementId() {
    return reportingPlacementId;
}
/**
 * Runs an official Component's callback as this placement's own.
 *
 * The callback an official Component is given is a plain closure: the platform
 * calls it with what happened and nothing about where. Whoever listens asks
 * `xriftReportingPlacementId()` while the callback runs, which is how one press
 * stays with the placement that was pressed.
 */
function reportAsXriftPlacement(placementId, report) {
    const previous = reportingPlacementId;
    reportingPlacementId = placementId;
    try {
        return report();
    }
    finally {
        reportingPlacementId = previous;
    }
}
/**
 * An official Component as one placement of an Item renders it.
 *
 * `idField` is the prop XRift keys the Component by. It is given the
 * placement's id in front, and every `on…` callback reports as that placement.
 * Outside a placement the Component is rendered exactly as it was written.
 */
function withXriftPlacement(Component, idField) {
    return function XriftPlaced(props) {
        const placementId = useXriftPlacementId();
        if (placementId === null)
            return _jsx(Component, { ...props });
        const placed = { ...props };
        const fields = placed;
        const id = fields[idField];
        if (typeof id === "string")
            fields[idField] = xriftPlacedId(placementId, id);
        for (const [name, value] of Object.entries(fields)) {
            if (typeof value !== "function" || !/^on[A-Z]/.test(name))
                continue;
            const callback = value;
            fields[name] = (...values) => reportAsXriftPlacement(placementId, () => callback(...values));
        }
        return _jsx(Component, { ...placed });
    };
}

/**
 * A structural read of an untrusted `KHR_interactivity` document.
 *
 * The engine never touches raw JSON. Everything it needs — which operation a
 * node runs, where its inputs come from, where its flows go — is resolved once
 * here, so the execution code below can be about semantics instead of about
 * defending itself from a hostile document on every access.
 *
 * Nothing is discarded silently. A node whose declaration cannot be resolved
 * keeps its place in the array with an unresolvable operation name, because the
 * canonical JSON keeps it too and the author has to be told which node it was.
 */
const TYPE_SIGNATURES = new Set([
    "bool",
    "float",
    "float2",
    "float3",
    "float4",
    "float2x2",
    "float3x3",
    "float4x4",
    "int",
    "ref",
    "custom",
]);
/** How many scalars one signature holds. `null` means the type is opaque. */
function signatureLength(signature) {
    switch (signature) {
        case "bool":
        case "float":
        case "int":
        case "ref":
            return 1;
        case "float2":
            return 2;
        case "float3":
            return 3;
        case "float4":
        case "float2x2":
            return 4;
        case "float3x3":
            return 9;
        case "float4x4":
            return 16;
        case "custom":
            return null;
    }
}
function asRecord$1(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value)
        ? value
        : undefined;
}
function asArray(value) {
    return Array.isArray(value) ? value : [];
}
function asIndex(value) {
    return typeof value === "number" && Number.isInteger(value) && value >= 0
        ? value
        : null;
}
function asJsonValues(value) {
    if (!Array.isArray(value))
        return null;
    const collected = [];
    for (const entry of value) {
        if (entry === null ||
            typeof entry === "string" ||
            typeof entry === "boolean" ||
            (typeof entry === "number" && Number.isFinite(entry))) {
            collected.push(entry);
            continue;
        }
        // A non-scalar inside a typed value is not representable; the whole socket
        // is treated as unset rather than half-read.
        return null;
    }
    return collected;
}
function parseConfiguration(value) {
    const parsed = new Map();
    const record = asRecord$1(value);
    if (!record)
        return parsed;
    for (const [key, entry] of Object.entries(record)) {
        const values = asJsonValues(asRecord$1(entry)?.value);
        if (values)
            parsed.set(key, values);
    }
    return parsed;
}
function parseValues(value) {
    const parsed = new Map();
    const record = asRecord$1(value);
    if (!record)
        return parsed;
    for (const [socket, entry] of Object.entries(record)) {
        const source = asRecord$1(entry);
        if (!source)
            continue;
        const linked = asIndex(source.node);
        if (linked !== null) {
            const named = source.socket;
            parsed.set(socket, {
                kind: "link",
                node: linked,
                socket: typeof named === "string" && named ? named : "value",
            });
            continue;
        }
        parsed.set(socket, {
            kind: "inline",
            typeIndex: asIndex(source.type),
            value: asJsonValues(source.value),
        });
    }
    return parsed;
}
function parseFlows(value) {
    const parsed = new Map();
    const record = asRecord$1(value);
    if (!record)
        return parsed;
    for (const [socket, entry] of Object.entries(record)) {
        const target = asRecord$1(entry);
        const node = asIndex(target?.node);
        if (node === null)
            continue;
        const named = target?.socket;
        parsed.set(socket, {
            node,
            socket: typeof named === "string" && named ? named : "in",
        });
    }
    return parsed;
}
function parseGraph(value, index) {
    const record = asRecord$1(value);
    const declarations = asArray(record?.declarations);
    const types = [];
    for (const entry of asArray(record?.types)) {
        const signature = asRecord$1(entry)?.signature;
        types.push(typeof signature === "string" && TYPE_SIGNATURES.has(signature)
            ? signature
            : "custom");
    }
    const variables = [];
    for (const entry of asArray(record?.variables)) {
        const variable = asRecord$1(entry);
        variables.push({
            typeIndex: asIndex(variable?.type),
            value: asJsonValues(variable?.value),
        });
    }
    const events = [];
    for (const entry of asArray(record?.events)) {
        const id = asRecord$1(entry)?.id;
        events.push(typeof id === "string" && id ? id : null);
    }
    const nodes = [];
    for (const [nodeIndex, entry] of asArray(record?.nodes).entries()) {
        const node = asRecord$1(entry);
        const declarationIndex = asIndex(node?.declaration);
        const declaration = declarationIndex === null
            ? undefined
            : asRecord$1(declarations[declarationIndex]);
        const op = declaration?.op;
        const extension = declaration?.extension;
        nodes.push({
            index: nodeIndex,
            op: typeof op === "string" && op ? op : null,
            extension: typeof extension === "string" && extension ? extension : null,
            configuration: parseConfiguration(node?.configuration),
            values: parseValues(node?.values),
            flows: parseFlows(node?.flows),
        });
    }
    const name = asRecord$1(record)?.name;
    return {
        index,
        name: typeof name === "string" && name ? name : null,
        types,
        variables,
        events,
        nodes,
    };
}
/** Reads a whole `KHR_interactivity` extension object. */
function parseInteractivityExtension(value) {
    const record = asRecord$1(value);
    const graphs = asArray(record?.graphs).map((entry, index) => parseGraph(entry, index));
    const requested = asIndex(record?.graph) ?? 0;
    return {
        graphs,
        defaultGraphIndex: requested < graphs.length ? requested : 0,
    };
}

function precedes(left, right) {
    return left.dueAt < right.dueAt || (left.dueAt === right.dueAt && left.id < right.id);
}
/**
 * Earliest deadline first, with creation order breaking ties. Indexed removal
 * releases cancelled timers immediately: they must not occupy the engine's
 * pending-work budget or accumulate behind a far-future deadline.
 */
class TimerQueue {
    constructor() {
        this.heap = [];
        this.positions = new Map();
        this.idsByNode = new Map();
    }
    get size() { return this.heap.length; }
    peek() { return this.heap[0]; }
    push(timer) {
        const index = this.heap.length;
        this.heap.push(timer);
        this.positions.set(timer.id, index);
        let ids = this.idsByNode.get(timer.node);
        if (!ids) {
            ids = new Set();
            this.idsByNode.set(timer.node, ids);
        }
        ids.add(timer.id);
        this.siftUp(index);
    }
    pop() {
        const timer = this.peek();
        if (timer)
            this.remove(timer.id);
        return timer;
    }
    remove(id) {
        const index = this.positions.get(id);
        if (index === undefined)
            return;
        const timer = this.heap[index];
        const last = this.heap.pop();
        this.positions.delete(id);
        const ids = this.idsByNode.get(timer.node);
        ids.delete(id);
        if (ids.size === 0)
            this.idsByNode.delete(timer.node);
        if (index === this.heap.length)
            return;
        this.heap[index] = last;
        this.positions.set(last.id, index);
        const parent = (index - 1) >> 1;
        if (index > 0 && precedes(last, this.heap[parent]))
            this.siftUp(index);
        else
            this.siftDown(index);
    }
    removeNode(node) {
        const ids = this.idsByNode.get(node);
        if (!ids)
            return;
        // Set iteration permits removing the current item.
        for (const id of ids)
            this.remove(id);
    }
    clear() {
        this.heap.length = 0;
        this.positions.clear();
        this.idsByNode.clear();
    }
    swap(left, right) {
        const a = this.heap[left];
        const b = this.heap[right];
        this.heap[left] = b;
        this.heap[right] = a;
        this.positions.set(a.id, right);
        this.positions.set(b.id, left);
    }
    siftUp(start) {
        let index = start;
        while (index > 0) {
            const parent = (index - 1) >> 1;
            if (!precedes(this.heap[index], this.heap[parent]))
                break;
            this.swap(index, parent);
            index = parent;
        }
    }
    siftDown(start) {
        let index = start;
        while (index * 2 + 1 < this.heap.length) {
            const left = index * 2 + 1;
            const right = left + 1;
            const child = right < this.heap.length && precedes(this.heap[right], this.heap[left]) ? right : left;
            if (!precedes(this.heap[child], this.heap[index]))
                break;
            this.swap(index, child);
            index = child;
        }
    }
}

/**
 * The one value representation the engine passes between nodes.
 *
 * KHR types are all fixed-length arrays of scalars, so a signature and a data
 * array is enough. Keeping a single shape here is what lets a math operation
 * accept a float and a float3 without every operation re-deriving what it was
 * handed.
 */
const TRUE = { signature: "bool", data: [true] };
const FALSE = { signature: "bool", data: [false] };
function boolValue(value) {
    return value ? TRUE : FALSE;
}
/**
 * A computed float, non-finite included.
 *
 * `math/Inf` and `math/NaN` are constants the specification defines, so the
 * sanitising belongs at the JSON boundary ({@link fromJsonValue}) rather than
 * here — coercing a computed infinity to zero made `math/isInf` answer false
 * about the value produced one node earlier.
 */
function floatValue(value) {
    return { signature: "float", data: [value] };
}
function intValue(value) {
    return {
        signature: "int",
        data: [Number.isFinite(value) ? Math.trunc(value) : 0],
    };
}
function vectorValue(components) {
    const signature = components.length === 2
        ? "float2"
        : components.length === 3
            ? "float3"
            : components.length === 4
                ? "float4"
                : "float";
    return {
        signature,
        data: components.map((entry) => (Number.isFinite(entry) ? entry : 0)),
    };
}
/** The all-zero value of a signature, which the RC uses when nothing is set. */
function defaultValue(signature) {
    if (signature === "bool")
        return FALSE;
    const length = signatureLength(signature);
    if (length === null)
        return { signature, data: [] };
    return { signature, data: new Array(length).fill(0) };
}
/** Reads a JSON typed value into the engine's representation. */
function fromJsonValue(signature, value) {
    if (!value || value.length === 0)
        return defaultValue(signature);
    if (signature === "bool") {
        return boolValue(value[0] === true);
    }
    const length = signatureLength(signature);
    const size = length ?? value.length;
    const data = [];
    for (let index = 0; index < size; index += 1) {
        const entry = value[index];
        data.push(typeof entry === "number" && Number.isFinite(entry) ? entry : 0);
    }
    return { signature, data };
}
function asBoolean(value) {
    if (!value)
        return false;
    const first = value.data[0];
    if (typeof first === "boolean")
        return first;
    return typeof first === "number" && first !== 0;
}
function asNumber(value) {
    if (!value)
        return 0;
    const first = value.data[0];
    if (typeof first === "boolean")
        return first ? 1 : 0;
    // Non-finite numbers pass through. JSON cannot express one, so an infinity
    // here was computed — `math/Inf` is a constant the specification defines, and
    // coercing it to 0 made `math/isInf` answer false about its own value.
    return typeof first === "number" ? first : 0;
}
function asInteger(value) {
    return Math.trunc(asNumber(value));
}
/** Numeric components, padded with zeroes so callers can index safely. */
function asNumbers(value, length) {
    const components = [];
    for (let index = 0; index < length; index += 1) {
        const entry = value?.data[index];
        if (typeof entry === "number") {
            components.push(entry);
        }
        else if (typeof entry === "boolean") {
            components.push(entry ? 1 : 0);
        }
        else {
            components.push(0);
        }
    }
    return components;
}
/** How many scalars a value actually carries. */
function valueLength(value) {
    if (!value)
        return 0;
    return signatureLength(value.signature) ?? value.data.length;
}
/**
 * Linear blend between two values of the same shape.
 *
 * Interpolation is the whole point of a timed property write, so it lives
 * beside the value model rather than inside one operation: `variable/interpolate`,
 * `pointer/interpolate` and a timed Entity property write all use this.
 */
function mixValues(from, to, ratio) {
    // Not clamped to 0..1. An easing that overshoots hands a ratio above 1 on
    // purpose, and `math/mix` is defined as a plain blend, so pinning the ratio
    // here would quietly turn「少し行き過ぎて戻る」into a slow ease-out. Values
    // that must stay inside a range are clamped where they are written.
    const mix = Number.isFinite(ratio) ? ratio : 0;
    if (to.signature === "bool") {
        // A boolean has no midpoint; it flips once the blend reaches the end, so a
        // timed write of a switch still lands on a legal value.
        return mix < 1 ? from : to;
    }
    const length = Math.max(valueLength(from), valueLength(to));
    const start = asNumbers(from, length);
    const end = asNumbers(to, length);
    const blended = end.map((entry, index) => {
        const base = start[index] ?? 0;
        return base + (entry - base) * mix;
    });
    if (to.signature === "int") {
        return { signature: "int", data: blended.map((entry) => Math.round(entry)) };
    }
    return { signature: to.signature, data: blended };
}
const INTERACTIVITY_EASINGS = [
    "linear",
    "ease-in",
    "ease-out",
    "ease-in-out",
    "ease-in-strong",
    "ease-out-strong",
    "ease-out-back",
];
const EASINGS = new Set(INTERACTIVITY_EASINGS);
function parseEasing(value) {
    return typeof value === "string" && EASINGS.has(value)
        ? value
        : "linear";
}
/** Shapes a 0..1 progress ratio. Kept here so Play and publish ease alike. */
function applyEasing(ratio, easing) {
    const clamped = ratio <= 0 ? 0 : ratio >= 1 ? 1 : ratio;
    const back = 1 - clamped;
    switch (easing) {
        case "ease-in":
            return clamped * clamped;
        case "ease-out":
            return 1 - back * back;
        case "ease-in-out":
            return clamped < 0.5 ? 2 * clamped * clamped : 1 - 2 * back * back;
        case "ease-in-strong":
            return clamped * clamped * clamped;
        case "ease-out-strong":
            return 1 - back * back * back;
        case "ease-out-back": {
            // Overshoots by about ten percent and settles, which is what a lid or a
            // sign wants when it stops. The constants are the usual "back" pair, and
            // the returned ratio deliberately passes 1 before coming back — the
            // caller must not clamp it, or the curve is just a slow ease-out.
            const overshoot = 1.70158;
            return 1 - (overshoot + 1) * back * back * back + overshoot * back * back;
        }
        case "linear":
            return clamped;
    }
}

/**
 * The single interpreter for `KHR_interactivity` behavior graphs.
 *
 * Studio's Play preview and a published world both run this module, so a graph
 * cannot behave one way while authoring and another way after publishing. It
 * replaces two earlier static walks that only ever answered one question each
 * ("which clips start, and when" and "which properties an interaction writes"),
 * and could therefore not express waiting, repeating, branching on a computed
 * value, or anything continuous.
 *
 * Two evaluation directions live here and are deliberately kept apart:
 *
 * - values are pulled on demand, so a socket is only computed when a running
 *   node asks for it, and a cycle among values is a reported error;
 * - flows are pushed from an entry point, and a cycle among flows is a loop,
 *   which is legal and bounded by an activation budget rather than forbidden.
 *
 * Input is untrusted published JSON. Every read is structural (see `graph.ts`)
 * and every world write goes through {@link InteractivityHost}.
 */
const DEFAULT_ACTIVATION_BUDGET = 20000;
const DEFAULT_TRACE_LIMIT = 500;
const MAX_PENDING_TIMERS = 4096;
/**
 * How many distinct moments one frame may resolve.
 *
 * A frame is not one instant: a long one contains every wait that came due
 * inside it, in order. The cap is what keeps a graph that schedules zero-second
 * work from stepping forever without advancing the clock.
 */
const MAX_FRAME_STEPS = 4096;
/** Operations this engine executes. Anything else is reported, never guessed. */
const INTERACTIVITY_EXECUTED_OPERATIONS = new Set([
    "event/onStart",
    "event/onTick",
    "event/receive",
    "event/send",
    "flow/branch",
    "flow/switch",
    "flow/sequence",
    "flow/setDelay",
    "flow/cancelDelay",
    "flow/doN",
    "flow/multiGate",
    "flow/waitAll",
    "flow/throttle",
    "flow/for",
    "flow/while",
    "variable/get",
    "variable/set",
    "variable/interpolate",
    "pointer/get",
    "pointer/set",
    "pointer/interpolate",
    "animation/start",
    "animation/stop",
    "animation/stopAt",
    "debug/log",
    "xrift/onInteract",
    "xrift/onGrab",
    "xrift/onRelease",
    "xrift/onUseStart",
    "xrift/onUseEnd",
    "xrift/setProperty",
    "xrift/toggleProperty",
]);
/**
 * Entry points a player fires, rather than the clock or another graph.
 *
 * The engine does not decide when any of these happen: the host does, by
 * calling {@link InteractivityEngine.runEntry} when its own `Interactable` or
 * `Grabbable` reports the event. Naming them here is what keeps a caller from
 * using that method to jump into the middle of a flow.
 */
const INTERACTIVITY_PLAYER_ENTRY_OPERATIONS = new Set([
    "xrift/onInteract",
    "xrift/onGrab",
    "xrift/onRelease",
    "xrift/onUseStart",
    "xrift/onUseEnd",
]);
/**
 * Value operations the evaluator computes.
 *
 * Kept as data rather than derived from the switch below so the authoring side
 * can ask "will Play evaluate this" without importing the interpreter, and so a
 * fixture can prove the two agree.
 */
const INTERACTIVITY_VALUE_OPERATIONS = new Set([
    "math/E",
    "math/Pi",
    "math/Tau",
    "math/Inf",
    "math/NaN",
    "math/add",
    "math/sub",
    "math/mul",
    "math/div",
    "math/rem",
    "math/min",
    "math/max",
    "math/pow",
    "math/atan2",
    "math/neg",
    "math/abs",
    "math/sign",
    "math/floor",
    "math/ceil",
    "math/round",
    "math/trunc",
    "math/fract",
    "math/sqrt",
    "math/cbrt",
    "math/exp",
    "math/log",
    "math/log2",
    "math/log10",
    "math/sin",
    "math/cos",
    "math/tan",
    "math/asin",
    "math/acos",
    "math/atan",
    "math/rad",
    "math/deg",
    "math/saturate",
    "math/isInf",
    "math/isNaN",
    "math/clamp",
    "math/mix",
    "math/smoothStep",
    "math/random",
    "math/eq",
    "math/lt",
    "math/le",
    "math/gt",
    "math/ge",
    "math/and",
    "math/or",
    "math/xor",
    "math/not",
    "math/select",
    "math/length",
    "math/normalize",
    "math/dot",
    "math/cross",
    "math/combine2",
    "math/combine3",
    "math/combine4",
    "math/extract2",
    "math/extract3",
    "math/extract4",
    "ref/eq",
    "type/boolToFloat",
    "type/boolToInt",
    "type/floatToBool",
    "type/floatToInt",
    "type/intToBool",
    "type/intToFloat",
    "variable/get",
    "pointer/get",
]);
const A_INPUT = ["a", "0"];
const B_INPUT = ["b", "1"];
const C_INPUT = ["c", "2"];
function isPureOperation(op) {
    if (!op)
        return false;
    return (op.startsWith("math/") ||
        op.startsWith("type/") ||
        op === "variable/get" ||
        op === "pointer/get" ||
        op === "ref/eq");
}
/** Signature guessed from an inline value that carries no type index. */
function inferSignature(value) {
    if (!value || value.length === 0)
        return "float";
    if (typeof value[0] === "boolean")
        return "bool";
    switch (value.length) {
        case 2:
            return "float2";
        case 3:
            return "float3";
        case 4:
            return "float4";
        default:
            return "float";
    }
}
function componentWise(left, right, combine) {
    const leftLength = Math.max(1, valueLength(left));
    const rightLength = Math.max(1, valueLength(right));
    const length = Math.max(leftLength, rightLength);
    const a = asNumbers(left, leftLength);
    const b = asNumbers(right, rightLength);
    const data = [];
    for (let index = 0; index < length; index += 1) {
        // A scalar broadcasts over a vector, which is how "multiply this colour by
        // 0.5" is written without a combine node in front of it.
        const leftEntry = leftLength === 1 ? (a[0] ?? 0) : (a[index] ?? 0);
        const rightEntry = rightLength === 1 ? (b[0] ?? 0) : (b[index] ?? 0);
        const result = combine(leftEntry, rightEntry);
        data.push(Number.isFinite(result) ? result : 0);
    }
    const signature = (length === leftLength ? left?.signature : right?.signature) ??
        (length === 1 ? "float" : length === 2 ? "float2" : length === 3 ? "float3" : "float4");
    return { signature: signature === "bool" ? "float" : signature, data };
}
function mapComponents(value, transform) {
    const length = Math.max(1, valueLength(value));
    const components = asNumbers(value, length).map((entry) => {
        const result = transform(entry);
        return Number.isFinite(result) ? result : 0;
    });
    const signature = value?.signature ?? "float";
    return { signature: signature === "bool" ? "float" : signature, data: components };
}
/** Runs one behavior graph against one host. */
class InteractivityEngine {
    constructor(extension, host = {}, options = {}) {
        this.variables = [];
        this.outputs = new Map();
        this.loops = new Map();
        this.gateCursor = new Map();
        this.waitAllSeen = new Map();
        this.throttleUntil = new Map();
        this.timers = new TimerQueue();
        this.interpolations = [];
        this.issues = [];
        this.trace = [];
        /** First time each node ran. Uncapped, unlike the trace, so it is complete. */
        this.visited = new Map();
        this.timeSeconds = 0;
        this.lastTickSeconds = 0;
        this.activeNode = -1;
        this.nextTimerId = 1;
        this.budget = 0;
        this.started = false;
        const parsed = parseInteractivityExtension(extension);
        const index = options.graphIndex ?? parsed.defaultGraphIndex;
        this.graph = parsed.graphs[index] ?? null;
        this.graphIndex = this.graph?.index ?? index;
        this.host = host;
        this.activationBudget = options.activationBudget ?? DEFAULT_ACTIVATION_BUDGET;
        this.traceLimit = options.traceLimit ?? DEFAULT_TRACE_LIMIT;
        this.localEventDelivery = options.localEventDelivery ?? true;
        for (const variable of this.graph?.variables ?? []) {
            const signature = variable.typeIndex === null
                ? inferSignature(variable.value)
                : (this.graph?.types[variable.typeIndex] ?? "float");
            this.variables.push(fromJsonValue(signature, variable.value));
        }
    }
    /** Seconds since {@link start}, advanced by {@link update}. */
    get currentTime() {
        return this.timeSeconds;
    }
    /**
     * The node currently running, or -1 between activations.
     *
     * A host is called from inside one node's execution and otherwise has no way
     * to say which node asked for a write. The timeline needs that to send an
     * author from "at 35 s the light changes" back to the node that changed it.
     */
    get activeNodeIndex() {
        return this.activeNode;
    }
    getIssues() {
        return this.issues;
    }
    getTrace() {
        return this.trace;
    }
    /**
     * Every node that ran, and when it first did.
     *
     * The trace is bounded so a long run cannot grow without limit; this is not,
     * because "which nodes never ran" is the question an author asks about a
     * graph that does nothing, and a truncated answer would be wrong.
     */
    getVisitedNodes() {
        return this.visited;
    }
    /** True while a timer or an interpolation is still pending. */
    get hasPendingWork() {
        return (this.timers.size > 0 ||
            this.interpolations.some((entry) => !entry.cancelled));
    }
    /** Whether this graph reacts to every frame, which a dry run has to honour. */
    get usesTick() {
        return (this.graph?.nodes ?? []).some((node) => node.op === "event/onTick");
    }
    /** The next moment something is scheduled to happen, or `null`. */
    nextScheduledTime() {
        let next = this.timers.peek()?.dueAt ?? null;
        for (const entry of this.interpolations) {
            if (entry.cancelled)
                continue;
            const due = this.timeSeconds + Math.max(0, entry.duration - entry.elapsed);
            if (next === null || due < next)
                next = due;
        }
        return next;
    }
    /** Fires every `event/onStart`. Safe to call once. */
    start() {
        if (this.started || !this.graph)
            return;
        this.started = true;
        this.budget = this.activationBudget;
        for (const node of this.graph.nodes) {
            if (node.op !== "event/onStart")
                continue;
            this.runFrom(node.index, "out");
        }
    }
    /**
     * Advances the clock.
     *
     * Timers are processed at the time they were due rather than at the end of
     * the frame, so a chain of one-second waits lands on whole seconds instead of
     * drifting by a frame on every hop.
     */
    update(deltaSeconds) {
        if (!this.graph || !this.started)
            return;
        const delta = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? deltaSeconds : 0;
        const frameEnd = this.timeSeconds + delta;
        this.budget = this.activationBudget;
        // Walk the frame moment by moment rather than timer by timer. An
        // interpolation that finishes mid-frame continues into new waits, and one
        // of those can be due before a timer that was already pending. Jumping
        // straight to the earliest pending timer ran the later event first and then
        // set the clock back to run the earlier one — invisible at 60fps, plain in
        // any long frame: a tab returning from the background, a stall, or a dry
        // run stepping in whole seconds.
        for (let step = 0; step < MAX_FRAME_STEPS; step += 1) {
            const next = this.nextEventTime(frameEnd);
            if (next === null)
                break;
            this.advanceInterpolations(next);
            this.timeSeconds = next;
            // Interpolation continuations may have inserted or cancelled timers.
            // Read the queue after advancing them, preserving same-moment ordering.
            const due = this.timers.peek();
            if (!due || due.dueAt > next)
                continue;
            this.timers.pop();
            this.runOutput(due.node, due.socket);
        }
        this.advanceInterpolations(frameEnd);
        this.timeSeconds = frameEnd;
        for (const node of this.graph.nodes) {
            if (node.op !== "event/onTick")
                continue;
            this.runFrom(node.index, "out");
        }
        this.lastTickSeconds = this.timeSeconds;
    }
    /** Delivers a custom event to every matching `event/receive`. */
    receiveEvent(eventId) {
        if (!this.graph)
            return;
        this.budget = this.activationBudget;
        for (const node of this.graph.nodes) {
            if (node.op !== "event/receive")
                continue;
            if (this.configurationEventId(node) !== eventId)
                continue;
            this.runFrom(node.index, "out");
        }
    }
    /**
     * Runs every entry point of one player event, used by the Interaction Trigger.
     *
     * `op` is the entry operation itself - `xrift/onGrab` for a pick-up - so the
     * event a host reports and the node an author placed are the same string and
     * cannot be mapped wrongly in between. Anything that is not a player entry is
     * ignored.
     */
    runEntry(op) {
        if (!this.graph || !INTERACTIVITY_PLAYER_ENTRY_OPERATIONS.has(op))
            return;
        this.budget = this.activationBudget;
        for (const node of this.graph.nodes) {
            if (node.op !== op)
                continue;
            this.runFrom(node.index, "out");
        }
    }
    /** Runs every `xrift/onInteract`, the press of an official Interactable. */
    interact() {
        this.runEntry("xrift/onInteract");
    }
    /** Drops pending work so a stopped Play session leaves nothing running. */
    dispose() {
        this.timers.clear();
        this.interpolations = [];
        this.loops.clear();
    }
    // ---------------------------------------------------------------- flow
    /**
     * Continues from one of a node's flow outputs.
     *
     * A scheduled continuation names the socket that becomes ready, not a node to
     * re-enter: waking `flow/setDelay` at its own `done` socket would run the wait
     * a second time instead of continuing past it.
     */
    /**
     * Continues from one node's flow output, without re-entering the node.
     *
     * Used by everything that resumes later: a delay's `done`, and a local event
     * delivered to `event/receive`. The node is recorded even though it is not
     * stepped again, because it did run — without this the timeline reports a
     * receiver whose whole chain fired as 未到達.
     */
    runOutput(nodeIndex, socket) {
        const node = this.graph?.nodes[nodeIndex];
        if (!node)
            return;
        this.record(nodeIndex, node.op, socket);
        const target = node.flows.get(socket);
        if (!target)
            return;
        this.runFrom(target.node, target.socket);
    }
    runFrom(nodeIndex, socket) {
        const stack = [{ kind: "node", node: nodeIndex, socket }];
        while (stack.length > 0) {
            const frame = stack.pop();
            if (!frame)
                break;
            if (this.budget <= 0) {
                this.report(nodeIndex, null, "budget-exceeded");
                return;
            }
            this.budget -= 1;
            const next = frame.kind === "loop"
                ? this.stepLoop(frame.node)
                : this.stepNode(frame.node, frame.socket);
            // Pushed in reverse so the first target the operation named runs first.
            for (let index = next.length - 1; index >= 0; index -= 1) {
                const entry = next[index];
                if (entry)
                    stack.push(entry);
            }
        }
    }
    follow(node, socket) {
        const target = node.flows.get(socket);
        if (!target)
            return [];
        return [{ kind: "node", node: target.node, socket: target.socket }];
    }
    stepNode(nodeIndex, socket) {
        const node = this.graph?.nodes[nodeIndex];
        if (!node)
            return [];
        if (!node.op) {
            this.report(nodeIndex, null, "missing-declaration");
            return [];
        }
        this.record(nodeIndex, node.op, socket);
        this.activeNode = nodeIndex;
        const seen = new Set();
        switch (node.op) {
            case "event/onStart":
            case "event/onTick":
            case "event/receive":
            case "xrift/onInteract":
            case "xrift/onGrab":
            case "xrift/onRelease":
            case "xrift/onUseStart":
            case "xrift/onUseEnd":
                return this.follow(node, "out");
            case "event/send": {
                const name = this.configurationEventId(node);
                if (name && this.host.emitEvent) {
                    const payload = new Map();
                    for (const [key, source] of node.values) {
                        const value = this.readSocket(node, key, seen);
                        if (value)
                            payload.set(key, value);
                    }
                    this.host.emitEvent(name, payload);
                }
                // A graph can also address its own receivers, which is how two graphs
                // in one Asset are composed without a shared variable.
                const targets = this.follow(node, "out");
                if (name)
                    this.queueLocalEvent(name, targets);
                return targets;
            }
            case "flow/branch": {
                const condition = this.readSocket(node, "condition", seen);
                return this.follow(node, asBoolean(condition) ? "true" : "false");
            }
            case "flow/switch": {
                // A missing selection is not case 0. `asInteger(null)` is 0, so an
                // unwired node silently took the first case instead of the fallback the
                // author wired for exactly this.
                const selected = this.readSocket(node, "selection", seen);
                const named = selected !== null && node.flows.has(String(asInteger(selected)))
                    ? String(asInteger(selected))
                    : "default";
                return this.follow(node, named);
            }
            case "flow/sequence": {
                const sockets = [...node.flows.keys()].sort(compareFlowSocketNames);
                return sockets.flatMap((name) => this.follow(node, name));
            }
            case "flow/setDelay": {
                if (socket === "cancel") {
                    this.cancelTimersOf(nodeIndex);
                    return [];
                }
                const duration = asNumber(this.readSocket(node, "duration", seen));
                if (!Number.isFinite(duration) || duration < 0) {
                    this.report(nodeIndex, node.op, "invalid-input", "duration");
                    return this.follow(node, "err");
                }
                const timerId = this.schedule(nodeIndex, "done", duration);
                if (timerId === null) {
                    this.report(nodeIndex, node.op, "budget-exceeded", "pending delays");
                    return this.follow(node, "err");
                }
                this.setOutput(nodeIndex, "lastDelay", intValue(timerId));
                return this.follow(node, "out");
            }
            case "flow/cancelDelay": {
                const delayId = asInteger(this.readSocket(node, "delay", seen));
                this.timers.remove(delayId);
                return this.follow(node, "out");
            }
            case "flow/doN": {
                if (socket === "reset") {
                    this.setOutput(nodeIndex, "currentCount", intValue(0));
                    return [];
                }
                // `|| 1` turned an explicit 0 into 1, so「0回だけ通す」let one through.
                // Only an absent socket falls back to once.
                const declared = this.readSocket(node, "n", seen);
                const limit = declared === null ? 1 : Math.max(0, asInteger(declared));
                const current = asInteger(this.outputs.get(outputKey(nodeIndex, "currentCount")) ?? null);
                if (current >= limit)
                    return [];
                this.setOutput(nodeIndex, "currentCount", intValue(current + 1));
                return this.follow(node, "out");
            }
            case "flow/multiGate": {
                const sockets = [...node.flows.keys()]
                    .filter((name) => name !== "reset")
                    .sort(compareFlowSocketNames);
                if (socket === "reset" || sockets.length === 0) {
                    this.gateCursor.set(nodeIndex, 0);
                    return [];
                }
                const cursor = this.gateCursor.get(nodeIndex) ?? 0;
                const loop = this.configurationFlag(node, "isLoop", true);
                if (cursor >= sockets.length && !loop)
                    return [];
                const chosen = sockets[cursor % sockets.length];
                this.gateCursor.set(nodeIndex, cursor + 1);
                return chosen ? this.follow(node, chosen) : [];
            }
            case "flow/waitAll": {
                const expected = this.waitAllInputs(node);
                if (socket === "reset") {
                    this.waitAllSeen.delete(nodeIndex);
                    this.setOutput(nodeIndex, "remainingInputs", intValue(expected.length));
                    return [];
                }
                const seenInputs = this.waitAllSeen.get(nodeIndex) ?? new Set();
                seenInputs.add(socket);
                this.waitAllSeen.set(nodeIndex, seenInputs);
                const remaining = expected.filter((name) => !seenInputs.has(name)).length;
                this.setOutput(nodeIndex, "remainingInputs", intValue(remaining));
                const passthrough = this.follow(node, "out");
                if (remaining > 0)
                    return passthrough;
                this.waitAllSeen.delete(nodeIndex);
                return [...this.follow(node, "completed"), ...passthrough];
            }
            case "flow/throttle": {
                if (socket === "reset") {
                    this.throttleUntil.delete(nodeIndex);
                    return [];
                }
                const duration = asNumber(this.readSocket(node, "duration", seen));
                const openAt = this.throttleUntil.get(nodeIndex);
                if (openAt !== undefined && this.timeSeconds < openAt) {
                    this.setOutput(nodeIndex, "lastRemainingTime", floatValue(openAt - this.timeSeconds));
                    return this.follow(node, "err");
                }
                this.throttleUntil.set(nodeIndex, this.timeSeconds + Math.max(0, duration));
                this.setOutput(nodeIndex, "lastRemainingTime", floatValue(0));
                return this.follow(node, "out");
            }
            case "flow/for": {
                const start = asInteger(this.readSocket(node, "startIndex", seen));
                const end = asInteger(this.readSocket(node, "endIndex", seen));
                this.loops.set(nodeIndex, {
                    index: start,
                    end,
                    bodySocket: node.flows.has("loopBody") ? "loopBody" : "body",
                    completedSocket: "completed",
                    indexSocket: "index",
                    condition: true,
                });
                return [{ kind: "loop", node: nodeIndex }];
            }
            case "flow/while": {
                this.loops.set(nodeIndex, {
                    index: 0,
                    end: Number.POSITIVE_INFINITY,
                    bodySocket: node.flows.has("loopBody") ? "loopBody" : "body",
                    completedSocket: "completed",
                    indexSocket: null,
                    condition: false,
                });
                return [{ kind: "loop", node: nodeIndex }];
            }
            case "variable/set": {
                const index = this.configurationIndex(node, "variable");
                const value = this.readSocket(node, "value", seen) ??
                    this.readSocket(node, "0", seen) ??
                    this.readSocket(node, "a", seen);
                if (index !== null && value)
                    this.variables[index] = value;
                return this.follow(node, "out");
            }
            case "variable/interpolate": {
                const index = this.configurationIndex(node, "variable");
                const value = this.readSocket(node, "value", seen) ?? this.readSocket(node, "0", seen);
                const duration = asNumber(this.readSocket(node, "duration", seen));
                if (index === null || !value) {
                    this.report(nodeIndex, node.op, "invalid-input", "variable");
                    return this.follow(node, "err");
                }
                const from = this.variables[index] ?? defaultValue(value.signature);
                this.beginInterpolation({
                    node: nodeIndex,
                    kind: "variable",
                    variableIndex: index,
                    pointer: "",
                    target: null,
                    from,
                    to: value,
                    duration,
                    easing: this.readEasing(node, seen),
                });
                return this.follow(node, "out");
            }
            case "pointer/set": {
                const pointer = this.configurationString(node, "pointer");
                const value = this.readSocket(node, "value", seen);
                if (!pointer || !value) {
                    this.report(nodeIndex, node.op, "invalid-input", "pointer");
                    return this.follow(node, "err");
                }
                if (!this.host.writePointer) {
                    this.report(nodeIndex, node.op, "unsupported-by-host", pointer);
                    return this.follow(node, "err");
                }
                const written = this.host.writePointer(pointer, value);
                return this.follow(node, written ? "out" : "err");
            }
            case "pointer/interpolate": {
                const pointer = this.configurationString(node, "pointer");
                const value = this.readSocket(node, "value", seen);
                const duration = asNumber(this.readSocket(node, "duration", seen));
                if (!pointer || !value || !this.host.writePointer) {
                    this.report(nodeIndex, node.op, "unsupported-by-host", pointer ?? "pointer");
                    return this.follow(node, "err");
                }
                const from = this.host.readPointer?.(pointer) ?? defaultValue(value.signature);
                this.beginInterpolation({
                    node: nodeIndex,
                    kind: "pointer",
                    variableIndex: -1,
                    pointer,
                    target: null,
                    from,
                    to: value,
                    duration,
                    easing: this.readEasing(node, seen),
                });
                return this.follow(node, "out");
            }
            case "animation/start": {
                const animationIndex = asInteger(this.readSocket(node, "animation", seen));
                if (animationIndex < 0) {
                    this.report(nodeIndex, node.op, "invalid-input", "animation");
                    return this.follow(node, "err");
                }
                const startTime = asNumber(this.readSocket(node, "startTime", seen));
                const endSocket = this.readSocket(node, "endTime", seen);
                const endTime = endSocket === null ? null : asNumber(endSocket);
                const speedSocket = this.readSocket(node, "speed", seen);
                const speed = speedSocket === null ? 1 : asNumber(speedSocket) || 1;
                this.host.startAnimation?.({
                    animationIndex,
                    startTime,
                    // An unset or non-positive end plays the whole clip; the RC uses
                    // `math/Inf` for "do not stop", which arrives here as a non-finite
                    // number rather than as a separate socket shape. `asNumber` passes
                    // one through, so this is the check that decides, not a coercion.
                    endTime: endTime === null || !Number.isFinite(endTime) || endTime <= startTime
                        ? null
                        : endTime,
                    speed,
                });
                if (!this.host.startAnimation) {
                    this.report(nodeIndex, node.op, "unsupported-by-host", "startAnimation");
                }
                const finish = endTime !== null && Number.isFinite(endTime) && endTime > startTime
                    ? (endTime - startTime) / Math.abs(speed)
                    : null;
                // Restarting the same node replaces its pending completion instead of
                // stacking a second one, the same rule a timed write follows. A clip
                // retriggered every second otherwise left a queue of `done` flows that
                // all fired later, long after the play they belonged to had ended.
                this.cancelTimersOf(nodeIndex);
                if (finish !== null && node.flows.has("done")) {
                    this.schedule(nodeIndex, "done", finish);
                }
                return this.follow(node, "out");
            }
            case "animation/stop":
            case "animation/stopAt": {
                const animationIndex = asInteger(this.readSocket(node, "animation", seen));
                const stopAt = node.op === "animation/stopAt"
                    ? asNumber(this.readSocket(node, "stopTime", seen))
                    : null;
                if (!this.host.stopAnimation) {
                    this.report(nodeIndex, node.op, "unsupported-by-host", "stopAnimation");
                    return this.follow(node, "err");
                }
                this.host.stopAnimation({ animationIndex, atSeconds: stopAt });
                return this.follow(node, "out");
            }
            case "debug/log": {
                const message = this.configurationString(node, "message") ?? "";
                const value = this.readSocket(node, "value", seen);
                this.host.log?.({
                    nodeIndex,
                    timeSeconds: this.timeSeconds,
                    message: value ? `${message} ${JSON.stringify(value.data)}`.trim() : message,
                });
                return this.follow(node, "out");
            }
            case "xrift/setProperty":
            case "xrift/toggleProperty": {
                const target = this.actionTarget(node);
                if (!target) {
                    this.report(nodeIndex, node.op, "invalid-input", "target");
                    return this.follow(node, "err");
                }
                if (target.text !== undefined) {
                    // Text-valued: nothing in a socket, and no midpoint to ramp through.
                    if (!this.host.writeString) {
                        this.report(nodeIndex, node.op, "unsupported-by-host", "writeString");
                        return this.follow(node, "err");
                    }
                    if (!this.host.writeString(target, target.text)) {
                        return this.follow(node, "err");
                    }
                    return [...this.follow(node, "out"), ...this.follow(node, "done")];
                }
                if (target.assetId !== undefined) {
                    // An Asset-valued property: no socket to read, and no midpoint to
                    // interpolate through, so a duration on it is simply not honoured.
                    if (!this.host.writeAsset) {
                        this.report(nodeIndex, node.op, "unsupported-by-host", "writeAsset");
                        return this.follow(node, "err");
                    }
                    if (!this.host.writeAsset(target, target.assetId)) {
                        return this.follow(node, "err");
                    }
                    return [...this.follow(node, "out"), ...this.follow(node, "done")];
                }
                if (!this.host.writeProperty) {
                    this.report(nodeIndex, node.op, "unsupported-by-host", "writeProperty");
                    return this.follow(node, "err");
                }
                const current = this.host.readProperty?.(target) ?? null;
                const next = node.op === "xrift/toggleProperty"
                    ? boolValue(!asBoolean(current))
                    : this.readSocket(node, "value", seen);
                if (!next) {
                    this.report(nodeIndex, node.op, "invalid-input", "value");
                    return this.follow(node, "err");
                }
                const duration = asNumber(this.readSocket(node, "duration", seen));
                if (duration > 0) {
                    this.beginInterpolation({
                        node: nodeIndex,
                        kind: "property",
                        variableIndex: -1,
                        pointer: "",
                        target,
                        // A host that cannot report the current value still gets a ramp:
                        // starting from the signature's zero is what "fade this in" means,
                        // and it is predictable rather than silently instantaneous.
                        from: current ?? defaultValue(next.signature),
                        to: next,
                        duration,
                        easing: this.readEasing(node, seen),
                    });
                    return this.follow(node, "out");
                }
                const written = this.host.writeProperty(target, next);
                if (!written)
                    return this.follow(node, "err");
                // An immediate write completes immediately, so `done` fires now. A
                // sequence wired through `done` must not stall the day its author sets
                // the duration back to zero.
                return [...this.follow(node, "out"), ...this.follow(node, "done")];
            }
            default:
                this.report(nodeIndex, node.op, "unsupported-operation");
                return [];
        }
    }
    stepLoop(nodeIndex) {
        const node = this.graph?.nodes[nodeIndex];
        const state = this.loops.get(nodeIndex);
        if (!node || !state)
            return [];
        if (state.condition) {
            if (state.index >= state.end) {
                this.loops.delete(nodeIndex);
                return this.follow(node, state.completedSocket);
            }
            if (state.indexSocket) {
                this.setOutput(nodeIndex, state.indexSocket, intValue(state.index));
            }
            state.index += 1;
        }
        else {
            const condition = this.readSocket(node, "condition", new Set());
            if (!asBoolean(condition)) {
                this.loops.delete(nodeIndex);
                return this.follow(node, state.completedSocket);
            }
            state.index += 1;
            if (state.index > this.activationBudget) {
                this.loops.delete(nodeIndex);
                this.report(nodeIndex, node.op, "budget-exceeded", "flow/while");
                return [];
            }
        }
        // The loop frame goes back underneath the body, so the body's whole chain
        // runs before the next iteration is considered.
        return [
            ...this.follow(node, state.bodySocket),
            { kind: "loop", node: nodeIndex },
        ];
    }
    queueLocalEvent(name, exclude) {
        if (!this.localEventDelivery)
            return;
        for (const candidate of this.graph?.nodes ?? []) {
            if (candidate.op !== "event/receive")
                continue;
            if (this.configurationEventId(candidate) !== name)
                continue;
            // Scheduled at the current time rather than run inline: a receiver that
            // sends back to the sender would otherwise recurse inside one activation.
            this.schedule(candidate.index, "out", 0);
        }
    }
    // -------------------------------------------------------------- values
    readSocket(node, name, seen) {
        const socket = node.values.get(name);
        if (!socket)
            return null;
        if (socket.kind === "link") {
            return this.evaluate(socket.node, socket.socket, seen);
        }
        const signature = socket.typeIndex === null
            ? inferSignature(socket.value)
            : (this.graph?.types[socket.typeIndex] ?? inferSignature(socket.value));
        return fromJsonValue(signature, socket.value);
    }
    readAny(node, names, seen) {
        for (const name of names) {
            const value = this.readSocket(node, name, seen);
            if (value)
                return value;
        }
        return null;
    }
    readEasing(node, seen) {
        const configured = node.configuration.get("easing")?.[0];
        return parseEasing(configured);
    }
    evaluate(nodeIndex, socket, seen) {
        const node = this.graph?.nodes[nodeIndex];
        if (!node)
            return null;
        const key = outputKey(nodeIndex, socket);
        if (seen.has(key)) {
            this.report(nodeIndex, node.op, "value-cycle", socket);
            return null;
        }
        if (!isPureOperation(node.op)) {
            // A flow node's outputs are whatever its last activation produced. An
            // output that has not been produced yet is genuinely unknown, so it is
            // reported rather than substituted with a plausible zero.
            const stored = this.outputs.get(key);
            if (stored)
                return stored;
            if (node.op === "event/onTick") {
                if (socket === "timeSinceStart")
                    return floatValue(this.timeSeconds);
                if (socket === "timeSinceLastTick") {
                    return floatValue(this.timeSeconds - this.lastTickSeconds);
                }
            }
            return null;
        }
        seen.add(key);
        // A value node never enters the flow, so without this it would read as
        // never having run — which is the opposite of what an author needs to see
        // when they are looking for the node that is not being used.
        if (!this.visited.has(nodeIndex)) {
            this.visited.set(nodeIndex, this.timeSeconds);
        }
        const computed = this.evaluatePure(node, socket, seen);
        seen.delete(key);
        return computed;
    }
    evaluatePure(node, socket, seen) {
        const op = node.op ?? "";
        if (op === "variable/get") {
            const index = this.configurationIndex(node, "variable");
            if (socket === "isValid") {
                return boolValue(index !== null && this.variables[index] !== undefined);
            }
            return index === null ? null : (this.variables[index] ?? null);
        }
        if (op === "pointer/get") {
            const pointer = this.configurationString(node, "pointer");
            if (socket === "isValid")
                return boolValue(Boolean(pointer));
            if (!pointer)
                return null;
            return this.host.readPointer?.(pointer) ?? null;
        }
        if (op.startsWith("type/")) {
            const source = this.readAny(node, A_INPUT, seen);
            switch (op) {
                case "type/boolToFloat":
                    return floatValue(asBoolean(source) ? 1 : 0);
                case "type/boolToInt":
                    return intValue(asBoolean(source) ? 1 : 0);
                case "type/floatToBool":
                case "type/intToBool":
                    return boolValue(asNumber(source) !== 0);
                case "type/floatToInt":
                    return intValue(Math.trunc(asNumber(source)));
                case "type/intToFloat":
                    return floatValue(asNumber(source));
                default:
                    return null;
            }
        }
        if (op === "ref/eq") {
            const left = this.readAny(node, A_INPUT, seen);
            const right = this.readAny(node, B_INPUT, seen);
            return boolValue(asNumber(left) === asNumber(right));
        }
        return this.evaluateMath(op, node, socket, seen);
    }
    evaluateMath(op, node, socket, seen) {
        const a = () => this.readAny(node, A_INPUT, seen);
        const b = () => this.readAny(node, B_INPUT, seen);
        const c = () => this.readAny(node, C_INPUT, seen);
        switch (op) {
            case "math/E":
                return floatValue(Math.E);
            case "math/Pi":
                return floatValue(Math.PI);
            case "math/Tau":
                return floatValue(Math.PI * 2);
            case "math/Inf":
                return floatValue(Number.POSITIVE_INFINITY);
            case "math/NaN":
                return { signature: "float", data: [Number.NaN] };
            case "math/add":
                return componentWise(a(), b(), (left, right) => left + right);
            case "math/sub":
                return componentWise(a(), b(), (left, right) => left - right);
            case "math/mul":
                return componentWise(a(), b(), (left, right) => left * right);
            case "math/div":
                return componentWise(a(), b(), (left, right) => (right === 0 ? 0 : left / right));
            case "math/rem":
                return componentWise(a(), b(), (left, right) => (right === 0 ? 0 : left % right));
            case "math/min":
                return componentWise(a(), b(), Math.min);
            case "math/max":
                return componentWise(a(), b(), Math.max);
            case "math/pow":
                return componentWise(a(), b(), Math.pow);
            case "math/atan2":
                return componentWise(a(), b(), Math.atan2);
            case "math/neg":
                return mapComponents(a(), (entry) => -entry);
            case "math/abs":
                return mapComponents(a(), Math.abs);
            case "math/sign":
                return mapComponents(a(), Math.sign);
            case "math/floor":
                return mapComponents(a(), Math.floor);
            case "math/ceil":
                return mapComponents(a(), Math.ceil);
            case "math/round":
                return mapComponents(a(), Math.round);
            case "math/trunc":
                return mapComponents(a(), Math.trunc);
            case "math/fract":
                return mapComponents(a(), (entry) => entry - Math.floor(entry));
            case "math/sqrt":
                return mapComponents(a(), (entry) => (entry < 0 ? 0 : Math.sqrt(entry)));
            case "math/cbrt":
                return mapComponents(a(), Math.cbrt);
            case "math/exp":
                return mapComponents(a(), Math.exp);
            case "math/log":
                return mapComponents(a(), (entry) => (entry > 0 ? Math.log(entry) : 0));
            case "math/log2":
                return mapComponents(a(), (entry) => (entry > 0 ? Math.log2(entry) : 0));
            case "math/log10":
                return mapComponents(a(), (entry) => (entry > 0 ? Math.log10(entry) : 0));
            case "math/sin":
                return mapComponents(a(), Math.sin);
            case "math/cos":
                return mapComponents(a(), Math.cos);
            case "math/tan":
                return mapComponents(a(), Math.tan);
            case "math/asin":
                return mapComponents(a(), Math.asin);
            case "math/acos":
                return mapComponents(a(), Math.acos);
            case "math/atan":
                return mapComponents(a(), Math.atan);
            case "math/rad":
                return mapComponents(a(), (entry) => (entry * Math.PI) / 180);
            case "math/deg":
                return mapComponents(a(), (entry) => (entry * 180) / Math.PI);
            case "math/saturate":
                return mapComponents(a(), (entry) => Math.min(1, Math.max(0, entry)));
            case "math/isInf":
                return boolValue(!Number.isFinite(asNumber(a())) && !Number.isNaN(asNumber(a())));
            case "math/isNaN":
                return boolValue(Number.isNaN(asNumber(a())));
            case "math/clamp": {
                const value = a();
                const low = asNumber(b());
                const high = asNumber(c());
                return mapComponents(value, (entry) => Math.min(Math.max(entry, low), high));
            }
            case "math/mix": {
                const from = a();
                const to = b();
                return mixValues(from ?? floatValue(0), to ?? floatValue(0), asNumber(c()));
            }
            case "math/smoothStep": {
                const value = asNumber(a());
                const edge0 = asNumber(b());
                const edge1 = asNumber(c());
                const span = edge1 - edge0;
                const ratio = span === 0 ? 0 : Math.min(1, Math.max(0, (value - edge0) / span));
                return floatValue(ratio * ratio * (3 - 2 * ratio));
            }
            case "math/random":
                return floatValue((this.host.random ?? Math.random)());
            case "math/eq": {
                // Every component, not just the first: `(1,0,0)` and `(1,5,5)` are not
                // the same position. The ordering operations below stay scalar, which
                // is the only shape the specification defines them for.
                const left = a();
                const right = b();
                const length = Math.max(left ? left.data.length : 0, right ? right.data.length : 0, 1);
                const leftComponents = asNumbers(left, length);
                const rightComponents = asNumbers(right, length);
                return boolValue(leftComponents.every((entry, index) => entry === rightComponents[index]));
            }
            case "math/lt":
                return boolValue(asNumber(a()) < asNumber(b()));
            case "math/le":
                return boolValue(asNumber(a()) <= asNumber(b()));
            case "math/gt":
                return boolValue(asNumber(a()) > asNumber(b()));
            case "math/ge":
                return boolValue(asNumber(a()) >= asNumber(b()));
            case "math/and":
                return boolValue(asBoolean(a()) && asBoolean(b()));
            case "math/or":
                return boolValue(asBoolean(a()) || asBoolean(b()));
            case "math/xor":
                return boolValue(asBoolean(a()) !== asBoolean(b()));
            case "math/not":
                return boolValue(!asBoolean(a()));
            case "math/select":
                return asBoolean(c()) ? a() : b();
            case "math/length": {
                const value = a();
                const components = asNumbers(value, Math.max(1, valueLength(value)));
                return floatValue(Math.hypot(...components));
            }
            case "math/normalize": {
                const value = a();
                const length = Math.max(1, valueLength(value));
                const components = asNumbers(value, length);
                const magnitude = Math.hypot(...components);
                return magnitude === 0
                    ? vectorValue(components)
                    : vectorValue(components.map((entry) => entry / magnitude));
            }
            case "math/dot": {
                const left = asNumbers(a(), Math.max(1, valueLength(a())));
                const right = asNumbers(b(), left.length);
                return floatValue(left.reduce((total, entry, index) => total + entry * (right[index] ?? 0), 0));
            }
            case "math/cross": {
                const left = asNumbers(a(), 3);
                const right = asNumbers(b(), 3);
                return vectorValue([
                    (left[1] ?? 0) * (right[2] ?? 0) - (left[2] ?? 0) * (right[1] ?? 0),
                    (left[2] ?? 0) * (right[0] ?? 0) - (left[0] ?? 0) * (right[2] ?? 0),
                    (left[0] ?? 0) * (right[1] ?? 0) - (left[1] ?? 0) * (right[0] ?? 0),
                ]);
            }
            case "math/combine2":
                return vectorValue([asNumber(a()), asNumber(b())]);
            case "math/combine3":
                return vectorValue([asNumber(a()), asNumber(b()), asNumber(c())]);
            case "math/combine4":
                return vectorValue([
                    asNumber(a()),
                    asNumber(b()),
                    asNumber(c()),
                    asNumber(this.readAny(node, ["d", "3"], seen)),
                ]);
            case "math/extract2":
            case "math/extract3":
            case "math/extract4": {
                // Extract publishes one output per component, named by its index, so
                // the socket the caller asked for is what selects the component.
                const value = a();
                if (!value)
                    return null;
                const components = asNumbers(value, Math.max(1, valueLength(value)));
                const index = Number.isInteger(Number(socket)) ? Number(socket) : 0;
                return floatValue(components[index] ?? 0);
            }
            default:
                return null;
        }
    }
    // ------------------------------------------------------------ scheduling
    schedule(node, socket, delaySeconds) {
        if (this.timers.size >= MAX_PENDING_TIMERS)
            return null;
        const id = this.nextTimerId;
        this.nextTimerId += 1;
        this.timers.push({
            id,
            dueAt: this.timeSeconds + Math.max(0, delaySeconds),
            node,
            socket,
        });
        return id;
    }
    /**
     * The next moment inside this frame at which anything happens.
     *
     * Both kinds of pending work count: a wait that comes due, and an
     * interpolation that reaches its end and continues on `done`. Looking at only
     * one of them is what let the two run out of order.
     */
    nextEventTime(frameEnd) {
        let next = null;
        const consider = (time) => {
            const clamped = time < this.timeSeconds ? this.timeSeconds : time;
            if (clamped > frameEnd)
                return;
            if (next === null || clamped < next)
                next = clamped;
        };
        const timer = this.timers.peek();
        if (timer)
            consider(timer.dueAt);
        for (const entry of this.interpolations) {
            if (entry.cancelled)
                continue;
            consider(this.timeSeconds + Math.max(0, entry.duration - entry.elapsed));
        }
        return next;
    }
    cancelTimersOf(nodeIndex) {
        this.timers.removeNode(nodeIndex);
    }
    beginInterpolation(entry) {
        // Restarting the same node replaces its interpolation instead of stacking
        // two writers on one property.
        this.interpolations = this.interpolations.filter((candidate) => candidate.node !== entry.node);
        const duration = Number.isFinite(entry.duration) && entry.duration > 0 ? entry.duration : 0;
        const interpolation = {
            id: this.nextTimerId,
            node: entry.node,
            kind: entry.kind,
            variableIndex: entry.variableIndex,
            pointer: entry.pointer,
            target: entry.target,
            from: entry.from,
            to: entry.to,
            duration,
            easing: entry.easing,
            elapsed: 0,
            cancelled: false,
        };
        this.nextTimerId += 1;
        if (duration === 0) {
            this.applyInterpolation(interpolation, 1);
            this.schedule(entry.node, "done", 0);
            return;
        }
        if (entry.kind !== "variable") {
            this.host.beginTimedWrite?.({
                target: entry.target,
                pointer: entry.kind === "pointer" ? entry.pointer : null,
                from: entry.from,
                to: entry.to,
                durationSeconds: duration,
                easing: entry.easing,
            });
        }
        this.interpolations.push(interpolation);
    }
    /**
     * Advances every running interpolation up to `endTime`.
     *
     * A finished one continues at the instant it finished rather than at the end
     * of the frame that noticed. The difference is invisible at 60fps and is a
     * whole step in a dry run, where it would put「2秒かけて動かしてから次」on the
     * timeline at the wrong second.
     */
    advanceInterpolations(endTime) {
        const deltaSeconds = endTime - this.timeSeconds;
        if (deltaSeconds < 0 || this.interpolations.length === 0)
            return;
        const finished = [];
        for (const entry of this.interpolations) {
            if (entry.cancelled)
                continue;
            entry.elapsed += deltaSeconds;
            const ratio = entry.duration === 0 ? 1 : entry.elapsed / entry.duration;
            // A zero-length step still has to retire an entry that has nothing left
            // to run, but it must not re-write a value that has not moved.
            if (deltaSeconds > 0 || ratio >= 1)
                this.applyInterpolation(entry, ratio);
            if (ratio >= 1) {
                finished.push({ entry, at: endTime - Math.max(0, entry.elapsed - entry.duration) });
            }
        }
        if (finished.length === 0)
            return;
        const done = new Set(finished.map((candidate) => candidate.entry));
        this.interpolations = this.interpolations.filter((entry) => !done.has(entry) && !entry.cancelled);
        finished.sort((left, right) => left.at - right.at);
        const resume = this.timeSeconds;
        for (const { entry, at } of finished) {
            const node = this.graph?.nodes[entry.node];
            if (!node)
                continue;
            const target = node.flows.get("done");
            if (!target)
                continue;
            this.timeSeconds = at;
            this.runFrom(target.node, target.socket);
        }
        this.timeSeconds = resume;
    }
    applyInterpolation(entry, ratio) {
        const eased = applyEasing(ratio, entry.easing);
        const value = mixValues(entry.from, entry.to, eased);
        if (entry.kind === "variable") {
            this.variables[entry.variableIndex] = value;
            return;
        }
        if (entry.kind === "pointer") {
            this.host.writePointer?.(entry.pointer, value);
            return;
        }
        if (entry.target)
            this.host.writeProperty?.(entry.target, value);
    }
    // -------------------------------------------------------------- helpers
    setOutput(node, socket, value) {
        this.outputs.set(outputKey(node, socket), value);
    }
    configurationString(node, key) {
        const entry = node.configuration.get(key)?.[0];
        return typeof entry === "string" && entry ? entry : null;
    }
    configurationIndex(node, key) {
        const entry = node.configuration.get(key)?.[0];
        return typeof entry === "number" && Number.isInteger(entry) && entry >= 0
            ? entry
            : null;
    }
    configurationFlag(node, key, fallback) {
        const entry = node.configuration.get(key)?.[0];
        return typeof entry === "boolean" ? entry : fallback;
    }
    configurationEventId(node) {
        const named = this.configurationString(node, "event");
        if (named)
            return named;
        const index = this.configurationIndex(node, "event");
        if (index === null)
            return null;
        return this.graph?.events[index] ?? null;
    }
    waitAllInputs(node) {
        const declared = this.configurationIndex(node, "inputFlows");
        if (declared !== null && declared > 0) {
            return Array.from({ length: declared }, (_unused, index) => String(index));
        }
        // Without a declared count the node waits for every input another node
        // actually targets, which is what the editor writes when it connects one.
        const inputs = new Set();
        for (const candidate of this.graph?.nodes ?? []) {
            for (const target of candidate.flows.values()) {
                if (target.node === node.index && target.socket !== "reset") {
                    inputs.add(target.socket);
                }
            }
        }
        return [...inputs].sort(compareFlowSocketNames);
    }
    actionTarget(node) {
        const entityId = this.configurationString(node, "entity");
        const targetKind = this.configurationString(node, "targetKind");
        const property = this.configurationString(node, "property");
        if (!entityId || !targetKind || !property)
            return null;
        const componentId = this.configurationString(node, "component");
        const entityScoped = targetKind === "entity" ||
            targetKind === "transform" ||
            targetKind === "material" ||
            targetKind === "scene" ||
            targetKind === "player" ||
            targetKind === "animation";
        return {
            entityId,
            componentId: entityScoped ? null : componentId,
            targetKind,
            property,
            ...(this.configurationString(node, "shared") === "true"
                ? { shared: true }
                : {}),
            // Present-but-empty is meaningful — it names no Asset on purpose — so the
            // key's presence, not its value, is what marks an Asset-valued action.
            ...(node.configuration.has("asset")
                ? { assetId: this.configurationString(node, "asset") }
                : {}),
            ...(node.configuration.has("text")
                ? { text: this.configurationString(node, "text") ?? "" }
                : {}),
        };
    }
    record(nodeIndex, op, socket) {
        if (!this.visited.has(nodeIndex)) {
            this.visited.set(nodeIndex, this.timeSeconds);
        }
        this.trace.push({ timeSeconds: this.timeSeconds, nodeIndex, op, socket });
        if (this.trace.length > this.traceLimit)
            this.trace.shift();
    }
    report(nodeIndex, op, reason, detail) {
        const duplicate = this.issues.some((issue) => issue.nodeIndex === nodeIndex &&
            issue.reason === reason &&
            issue.detail === detail);
        if (duplicate)
            return;
        this.issues.push({
            graphIndex: this.graphIndex,
            nodeIndex,
            op,
            reason,
            ...(detail === undefined ? {} : { detail }),
        });
    }
}
function outputKey(node, socket) {
    return `${node}:${socket}`;
}
/** Orders `0`, `1`, `10` numerically, and anything else alphabetically. */
function compareFlowSocketNames(left, right) {
    const leftNumber = Number(left);
    const rightNumber = Number(right);
    const leftIsNumber = Number.isInteger(leftNumber);
    const rightIsNumber = Number.isInteger(rightNumber);
    if (leftIsNumber && rightIsNumber)
        return leftNumber - rightNumber;
    if (leftIsNumber)
        return -1;
    if (rightIsNumber)
        return 1;
    return left.localeCompare(right);
}

/**
 * Live control over one Entity's Animation playback.
 *
 * Studio's Play preview and a published world each own an `AnimationMixer`, and
 * until now each built a fixed list of actions once and never touched it again:
 * a clip could be started, but nothing could pause it, seek it, switch it, or
 * change its speed while the world was running. A behavior graph that says
 * "play for three seconds, then stop" needs exactly that.
 *
 * The bridge is the seam. It holds the resolved intent — which clip, playing or
 * not, how fast — and a controller supplied by whichever surface owns the mixer
 * applies it. Being DOM-free and renderer-free is what lets composition and
 * cleanup be fixture-tested without a canvas.
 */
const XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY = "xriftAnimationRuntime";
function clampSpeed(value) {
    if (!Number.isFinite(value))
        return 1;
    return Math.min(10, Math.max(0.01, value));
}
function clampIndex(value, length) {
    if (!Number.isInteger(value) || value < 0)
        return 0;
    return length === 0 ? 0 : Math.min(value, length - 1);
}
function createXriftAnimationRuntimeBridge(options) {
    const owners = new Map();
    let authored = {
        clipNames: [...options.clipNames],
        clipIndex: clampIndex(options.clipIndex, options.clipNames.length),
        autoplay: options.autoplay,
        speed: clampSpeed(options.speed),
        loop: options.loop,
    };
    let controller = null;
    // Commanded intent, separate from the authored one so removing a trigger's
    // overrides does not also undo a play it performed.
    let commandedClip = null;
    let commandedPlaying = null;
    let state = {
        revision: 0,
        componentId: options.componentId,
        clipNames: authored.clipNames,
        clipIndex: authored.clipIndex,
        playing: authored.autoplay,
        speed: authored.speed,
        loop: authored.loop,
        time: 0,
        duration: 0,
    };
    const orderedOwners = () => [...owners.values()].sort((left, right) => left.order - right.order || left.key.localeCompare(right.key));
    const resolve = () => {
        let speed = authored.speed;
        let loop = authored.loop;
        for (const owner of orderedOwners()) {
            if (owner.overrides.speed !== undefined) {
                speed = clampSpeed(owner.overrides.speed);
            }
            if (owner.overrides.loop !== undefined)
                loop = owner.overrides.loop;
        }
        state = {
            ...state,
            revision: state.revision + 1,
            clipNames: authored.clipNames,
            clipIndex: clampIndex(commandedClip ?? authored.clipIndex, authored.clipNames.length),
            playing: commandedPlaying ?? authored.autoplay,
            speed,
            loop,
        };
        return state;
    };
    const push = (seekTo, restart) => {
        const next = resolve();
        if (!controller)
            return;
        controller.select(next.clipIndex, next.loop);
        controller.setSpeed(next.speed);
        if (!next.playing) {
            if (seekTo !== null)
                controller.seek(seekTo);
            return;
        }
        if (restart || seekTo !== null)
            controller.play(seekTo);
    };
    return {
        setOwner(owner, order, key, overrides) {
            owners.set(owner, { order, key, overrides });
            push(null, false);
        },
        removeOwner(owner) {
            if (!owners.delete(owner))
                return;
            push(null, false);
        },
        command(owner, order, key, command) {
            owners.set(owner, {
                order,
                key,
                overrides: owners.get(owner)?.overrides ?? {},
            });
            switch (command.type) {
                case "play":
                    if (command.clipIndex !== undefined)
                        commandedClip = command.clipIndex;
                    commandedPlaying = true;
                    push(command.time ?? null, true);
                    return;
                case "pause":
                    commandedPlaying = false;
                    push(null, false);
                    controller?.pause();
                    return;
                case "stop":
                    commandedPlaying = false;
                    push(null, false);
                    controller?.stop();
                    return;
                case "seek":
                    push(command.time, false);
                    controller?.seek(command.time);
                    return;
                case "select":
                    commandedClip = command.clipIndex;
                    push(null, state.playing);
                    return;
                case "play-clip":
                    controller?.playClip?.(command.clipIndex, {
                        loop: command.loop,
                        speed: command.speed,
                        fromSeconds: command.time,
                    });
                    return;
                case "stop-clip":
                    controller?.stopClip?.(command.clipIndex);
                    return;
                case "stop-started-clips":
                    controller?.stopStartedClips?.();
                    return;
            }
        },
        read() {
            return state;
        },
        configure(next) {
            authored = {
                clipNames: [...next.clipNames],
                clipIndex: clampIndex(next.clipIndex, next.clipNames.length),
                autoplay: next.autoplay,
                speed: clampSpeed(next.speed),
                loop: next.loop,
            };
            push(null, false);
        },
        connect(next) {
            controller = next;
            push(null, state.playing);
            return () => {
                if (controller === next)
                    controller = null;
            };
        },
        sample() {
            if (!controller)
                return;
            const live = controller.sample();
            state = {
                ...state,
                playing: live.playing,
                time: live.time,
                duration: live.duration,
            };
        },
    };
}
function isXriftAnimationRuntimeBridge(value) {
    const candidate = value;
    return (typeof candidate === "object" &&
        candidate !== null &&
        typeof candidate.setOwner === "function" &&
        typeof candidate.command === "function" &&
        typeof candidate.read === "function" &&
        typeof candidate.connect === "function");
}

const XRIFT_PLAYER_RUNTIME_USER_DATA_KEY = "xriftPlayerRuntime";
function isXriftPlayerRuntimeBridge(value) {
    const candidate = value;
    return (typeof candidate === "object" &&
        candidate !== null &&
        typeof candidate.teleport === "function");
}
function findXriftPlayerRuntimeBridge(root) {
    const candidate = root.userData[XRIFT_PLAYER_RUNTIME_USER_DATA_KEY];
    return isXriftPlayerRuntimeBridge(candidate) ? candidate : null;
}

const XRIFT_INSTANCE_STATE_RUNTIME_USER_DATA_KEY = "xriftInstanceStateRuntime";
const XRIFT_INSTANCE_STATE_LISTENERS_USER_DATA_KEY = "xriftInstanceStateRuntimeListeners";
const ENTITY_SCOPED_SHARED_TARGETS = new Set([
    "entity",
    "transform",
    "material",
    "scene",
    "player",
    "animation",
]);
function isXriftInstanceStateRuntimeBridge(value) {
    const candidate = value;
    return (typeof candidate === "object" &&
        candidate !== null &&
        typeof candidate.send === "function" &&
        typeof candidate.entries === "function" &&
        typeof candidate.subscribe === "function");
}
function findXriftInstanceStateRuntimeBridge(root) {
    const candidate = root.userData[XRIFT_INSTANCE_STATE_RUNTIME_USER_DATA_KEY];
    return isXriftInstanceStateRuntimeBridge(candidate) ? candidate : null;
}
function getSubscriptionSet(root) {
    const holder = root.userData;
    const existing = holder[XRIFT_INSTANCE_STATE_LISTENERS_USER_DATA_KEY];
    if (existing instanceof Set)
        return existing;
    const created = new Set();
    holder[XRIFT_INSTANCE_STATE_LISTENERS_USER_DATA_KEY] = created;
    return created;
}
function attachSubscription(entry, bridge) {
    entry.unsubscribeBridge?.();
    entry.unsubscribeBridge = bridge.subscribe(entry.listener);
    for (const [stateId, payload] of bridge.entries()) {
        entry.listener(stateId, payload);
    }
}
/**
 * Registers the instance-state bridge on the runtime scope and connects any
 * trigger runtimes that mounted before the bridge did (e.g. JSX worlds or portals).
 */
function registerXriftInstanceStateRuntimeBridge(root, bridge) {
    const holder = root.userData;
    holder[XRIFT_INSTANCE_STATE_RUNTIME_USER_DATA_KEY] = bridge;
    const existing = holder[XRIFT_INSTANCE_STATE_LISTENERS_USER_DATA_KEY];
    if (existing instanceof Set) {
        for (const entry of existing) {
            attachSubscription(entry, bridge);
        }
    }
}
function unregisterXriftInstanceStateRuntimeBridge(root, bridge) {
    const holder = root.userData;
    if (holder[XRIFT_INSTANCE_STATE_RUNTIME_USER_DATA_KEY] === bridge) {
        delete holder[XRIFT_INSTANCE_STATE_RUNTIME_USER_DATA_KEY];
    }
    const existing = holder[XRIFT_INSTANCE_STATE_LISTENERS_USER_DATA_KEY];
    if (existing instanceof Set) {
        for (const entry of existing) {
            entry.unsubscribeBridge?.();
            entry.unsubscribeBridge = null;
        }
    }
}
/**
 * Subscribes to shared action state on the runtime scope regardless of whether
 * `XriftInstanceStateRuntime` mounts before or after the trigger runtime.
 */
function subscribeXriftInstanceStateRuntime(root, listener) {
    const subscriptions = getSubscriptionSet(root);
    const entry = { listener, unsubscribeBridge: null };
    subscriptions.add(entry);
    const bridge = findXriftInstanceStateRuntimeBridge(root);
    if (bridge) {
        attachSubscription(entry, bridge);
    }
    return () => {
        entry.unsubscribeBridge?.();
        entry.unsubscribeBridge = null;
        subscriptions.delete(entry);
        if (subscriptions.size === 0) {
            const holder = root.userData;
            if (holder[XRIFT_INSTANCE_STATE_LISTENERS_USER_DATA_KEY] === subscriptions) {
                delete holder[XRIFT_INSTANCE_STATE_LISTENERS_USER_DATA_KEY];
            }
        }
    };
}
/**
 * The id one shared action broadcasts under.
 *
 * Every viewer runs the same graph over the same Scene, so the id has to be
 * derived from what the action is - not from anything a runtime generates. Two
 * actions writing the same property of the same Component are the same shared
 * fact and deliberately collide: the last press wins for everyone, which is the
 * only answer that leaves the room agreeing.
 *
 * The Entity must already be resolved: `__xrift_self__` names a different
 * Entity in every graph that uses it, and an unresolved sentinel would make one
 * id mean several doors.
 */
function xriftSharedActionStateId(target) {
    const normalizedComponentId = ENTITY_SCOPED_SHARED_TARGETS.has(target.targetKind)
        ? ""
        : (target.componentId ?? "");
    return [
        "xrift-action",
        target.entityId,
        normalizedComponentId,
        target.targetKind,
        target.property,
    ].join(":");
}

/**
 * Interaction triggers: the XRift extension operations a KHR_interactivity
 * graph uses to answer "what happens when a player does something to this
 * Entity" - presses it, picks it up, puts it down, or uses it while holding it.
 *
 * The Studio editor, the Play preview and the published world all read this
 * module, for the same reason `interactivity-adapter.ts` is shared: a trigger
 * that behaves one way while authoring and another way after publishing is
 * worse than no trigger at all. Only the classification and the parse live
 * here; presentation belongs to the Editor and application to the runtime.
 *
 * Input is untrusted published JSON, so every read is structural and the graph
 * is never rewritten. An action this module does not understand is preserved
 * in the canonical JSON and simply does not run.
 */
/** glTF extension that defines the operations below. */
const XRIFT_INTERACTION_EXTENSION_NAME = "XRIFT_studio_interaction";
const XRIFT_INTERACTION_OPERATIONS = {
    onInteract: "xrift/onInteract",
    onGrab: "xrift/onGrab",
    onRelease: "xrift/onRelease",
    onUseStart: "xrift/onUseStart",
    onUseEnd: "xrift/onUseEnd",
    setProperty: "xrift/setProperty",
    toggleProperty: "xrift/toggleProperty",
};
const XRIFT_INTERACTION_EVENT_KINDS = [
    "interact",
    "grab",
    "release",
    "use-start",
    "use-end",
];
/** The entry operation each player event fires. */
const XRIFT_INTERACTION_EVENT_OPERATIONS = {
    interact: XRIFT_INTERACTION_OPERATIONS.onInteract,
    grab: XRIFT_INTERACTION_OPERATIONS.onGrab,
    release: XRIFT_INTERACTION_OPERATIONS.onRelease,
    "use-start": XRIFT_INTERACTION_OPERATIONS.onUseStart,
    "use-end": XRIFT_INTERACTION_OPERATIONS.onUseEnd,
};
const XRIFT_INTERACTION_EVENT_BY_OPERATION = new Map(XRIFT_INTERACTION_EVENT_KINDS.map((kind) => [
    XRIFT_INTERACTION_EVENT_OPERATIONS[kind],
    kind,
]));
/** The player event an entry operation answers, or `null` for any other node. */
function getXriftInteractionEventKind(op) {
    return op ? (XRIFT_INTERACTION_EVENT_BY_OPERATION.get(op) ?? null) : null;
}
/**
 * Whether an event comes from the official `Grabbable`.
 *
 * The distinction is what each surface needs to decide which official
 * Component an Entity must have: a press needs an `Interactable` on the Entity
 * itself, and everything else needs a `Grabbable` on it or above it.
 */
function isXriftGrabEventKind(kind) {
    return kind !== "interact";
}
/** How the Editor names each event when it describes what a graph answers. */
const XRIFT_INTERACTION_EVENT_LABELS = {
    interact: "押したとき",
    grab: "掴んだとき",
    release: "離したとき",
    "use-start": "使い始めたとき",
    "use-end": "使い終えたとき",
};
/**
 * Stand-in Entity id for Scene-wide targets.
 *
 * The screen fade, the compositor, fog, ambient light, the sky and the camera
 * belong to no Entity, but an action still needs something in the `entity`
 * slot: it is what the Editor's picker selects and what the trigger records as
 * a dependency. A reserved id keeps the shape of every other action instead of
 * making Scene actions a second format.
 *
 * Every `scene` property is **client-local**. A graph runs inside each
 * viewer's own runtime and these writes land on that viewer's renderer, so
 *「画質を上げる」changes the picture for whoever pressed it and nobody else.
 * That is what lets an author offer bloom without deciding for the person on
 * the slowest headset. Nothing here is synchronised, and Stop or re-entry puts
 * the Scene settings back.
 */
const XRIFT_INTERACTION_SCENE_ENTITY_ID = "__xrift_scene__";
/**
 * "Whatever Entity this graph is attached to."
 *
 * An action that names an Entity by id belongs to one Scene and one Entity, so
 * a graph is a one-off no matter how general its logic is. Pointing at the
 * owner instead makes the graph the reusable part: attach「押したら開く」to
 * every door and each one opens itself. An explicit id still wins, for the
 * cases where a switch over here moves a thing over there.
 */
const XRIFT_INTERACTION_SELF_ENTITY_ID = "__xrift_self__";
/**
 * Stand-in Entity id for the person playing.
 *
 * Like the Scene id, and for the same reason: the player belongs to no Entity
 * but an action still needs something in the `entity` slot. Also **client-local
 * in the same way** - a graph runs inside each viewer's own runtime, so
 *「押したら移動する」moves whoever pressed it and nobody else.
 *
 * The runtime reaches the player through the teleport implementation the host
 * provides, which is xrift-frontend's after upload and Studio's own player in
 * Play. Both go through `useTeleport()`, so a graph that moves the player here
 * moves them there.
 */
const XRIFT_INTERACTION_PLAYER_ENTITY_ID = "__xrift_player__";
/** The Entity an action names, with the owner substituted for the sentinel. */
function resolveXriftInteractionEntityId(entityId, selfEntityId) {
    return entityId === XRIFT_INTERACTION_SELF_ENTITY_ID && selfEntityId
        ? selfEntityId
        : entityId;
}
const XRIFT_INTERACTION_TARGET_KINDS = [
    "entity",
    "player",
    "transform",
    "animation",
    "audio-source",
    "light",
    "particle",
    "material",
    "text",
    "image",
    "scene",
];
/**
 * Targets that belong to one viewer by design, rather than by omission.
 *
 * The Scene target is the picture: post effects, fog, exposure, the sky, the
 * field of view, the screen fade. The player target is where this person is
 * standing. Synchronising either would decide for somebody else - the person on
 * the slowest headset, or a player who pressed nothing and is suddenly
 * somewhere new.
 *
 * Everything else is world content, and reaches one viewer only because
 * nothing synchronises it yet.
 */
const VIEWER_SCOPED_TARGETS = new Set([
    "scene",
    "player",
]);
function getXriftInteractionScope(target) {
    return VIEWER_SCOPED_TARGETS.has(target) ? "viewer" : "world";
}
/** Short label for the scope, for a badge beside a property. */
const XRIFT_INTERACTION_SCOPE_LABELS = {
    viewer: "この画面だけ",
    world: "操作した人だけ",
};
/** The sentence under the picker, which is where the surprise gets removed. */
const XRIFT_INTERACTION_SCOPE_NOTES = {
    viewer: "操作した人の画面や位置だけが変わります。ほかの人には反映されません。",
    world: "初期状態では操作した人にだけ反映されます。「同じ部屋の全員に反映する」を有効にすると、同じ部屋の参加者にも反映されます。",
};
const XRIFT_INTERACTION_TARGET_LABELS = {
    entity: "Entity",
    transform: "位置・回転・大きさ",
    animation: "Animation",
    "audio-source": "音源",
    light: "ライト",
    particle: "パーティクル",
    material: "マテリアル",
    text: "テキスト",
    image: "画像",
    scene: "シーン（この端末だけ）",
    player: "プレイヤー（この端末だけ）",
};
/**
 * Targets that belong to the Entity rather than to one of its Components.
 *
 * A Component target needs an id so two Audio Sources on one Entity stay
 * distinguishable; an Entity-scoped one has nothing to distinguish, so
 * requiring an id there would make a complete action look unfinished.
 */
const XRIFT_INTERACTION_ENTITY_SCOPED_TARGETS = new Set([
    "entity",
    "transform",
    "material",
    "scene",
    "player",
]);
function isXriftInteractionEntityScoped(target) {
    return XRIFT_INTERACTION_ENTITY_SCOPED_TARGETS.has(target);
}
/**
 * Targets no Component id can single out.
 *
 * The Entity-scoped ones have nothing to tell apart, and animation has had no
 * Component since v1: one Model has one mixer, addressed through its Entity.
 * Whatever id such an action carries, the applier ignores it.
 */
function xriftInteractionTargetHasNoComponent(target) {
    return isXriftInteractionEntityScoped(target) || target === "animation";
}
/**
 * Whether an action is complete without naming a Component.
 *
 * An id says which of several Components an Entity carries, so it can only be
 * asked for where the author could have known one. A graph pointed at
 * whichever Entity carries it has never seen that Entity's Components, and a
 * target with no Component has none to name. The applier takes whichever one
 * the Entity has in both cases.
 *
 * Asking for an id anyway reported a node that runs as one that does not, and
 * left it out of everything read from the graph's actions - so「掴んだら音を
 * 鳴らす」on the graph's own Entity looked unfinished however it was set up.
 */
function xriftInteractionAllowsUnnamedComponent(entityId, target) {
    return (xriftInteractionTargetHasNoComponent(target) ||
        entityId === XRIFT_INTERACTION_SELF_ENTITY_ID);
}
/**
 * Every property a trigger can write.
 *
 * Audio Source playback is an enum rather than a boolean because the runtime
 * bridge takes commands (`play` / `pause` / `stop`), not an enabled flag:
 * modelling it as "enabled" would promise a state the runtime cannot hold.
 */
const XRIFT_INTERACTION_PROPERTIES = [
    {
        target: "entity",
        name: "enabled",
        label: "表示",
        description: "Entityとその子の表示を切り替えます。物理コライダーは残ります。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "transform",
        name: "position",
        label: "位置",
        description: "親Entityを基準にしたXYZ座標を、メートルで設定します。動作確認を停止すると元の位置に戻ります。",
        kind: "vector3",
        defaultValue: [0, 0, 0],
    },
    {
        target: "transform",
        name: "rotation",
        label: "回転",
        description: "EntityのXYZ回転を度で設定します。動作確認を止めると元の回転に戻ります。",
        kind: "vector3",
        defaultValue: [0, 0, 0],
    },
    {
        target: "transform",
        name: "scale",
        label: "大きさ",
        description: "EntityのXYZ倍率を設定します。0にすると見えなくなります。動作確認を止めると元に戻ります。",
        kind: "vector3",
        defaultValue: [1, 1, 1],
    },
    {
        target: "animation",
        name: "playing",
        label: "再生中",
        description: "モデルのアニメーションを再生・停止します。操作時だけ再生する場合は、開始時に再生するノードを外してください。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "animation",
        name: "clip",
        label: "クリップ番号",
        description: "再生するクリップを番号で選びます。0が3Dモデルの最初のクリップです。範囲外の番号は最後のクリップになります。",
        kind: "float",
        defaultValue: 0,
        min: 0,
        max: 63,
        step: 1,
    },
    {
        target: "animation",
        name: "speed",
        label: "再生速度",
        description: "1で等速、0.5で半分の速さになります。",
        kind: "float",
        defaultValue: 1,
        min: 0.01,
        max: 10,
        step: 0.05,
    },
    {
        target: "animation",
        name: "time",
        label: "再生位置",
        description: "クリップの先頭からの秒数へ移動します。再生中なら、その位置から続けます。",
        kind: "float",
        defaultValue: 0,
        min: 0,
        max: 600,
        step: 0.1,
    },
    {
        target: "material",
        name: "baseColor",
        label: "Base Color",
        description: "このEntityで使うすべてのマテリアルの色を変えます。動作確認を停止すると元の色に戻ります。",
        kind: "color",
        defaultValue: [1, 1, 1],
    },
    {
        target: "material",
        name: "emissive",
        label: "Emissive",
        description: "自己発光の色を変えます。Bloomと合わせると光って見えます。値はリニア空間のRGBです。",
        kind: "color",
        defaultValue: [0, 0, 0],
    },
    {
        target: "material",
        name: "emissiveIntensity",
        label: "Emissive Strength",
        description: "Emissiveの強さを変えます。0で消灯します。",
        kind: "float",
        defaultValue: 1,
        min: 0,
        max: 10,
        step: 0.05,
    },
    {
        target: "material",
        name: "opacity",
        label: "Opacity",
        description: "1で不透明、0で透明になります。1未満で半透明に描きます。ガラスのTransmissionとは別です。",
        kind: "float",
        defaultValue: 1,
        min: 0,
        max: 1,
        step: 0.01,
    },
    {
        target: "particle",
        name: "emitting",
        label: "放出",
        description: "オンにすると粒を放出し、オフにすると停止して消します。操作したときだけ放出するには、初期状態をオフにしてください。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "particle",
        name: "restart",
        label: "出し直す",
        description: "この値を書き込むたびに、粒を最初から出し直します。一瞬だけ吹き出す表現に使います。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "particle",
        name: "emissionRate",
        label: "放出量",
        description: "1秒あたりに出る粒の数を上書きします。",
        kind: "float",
        defaultValue: 20,
        min: 0,
        max: 1000,
        step: 1,
    },
    {
        target: "particle",
        name: "sizeMultiplier",
        label: "粒の大きさ",
        description: "1で元の大きさ、2で倍になります。",
        kind: "float",
        defaultValue: 1,
        min: 0,
        max: 10,
        step: 0.05,
    },
    {
        target: "particle",
        name: "opacity",
        label: "粒の不透明度",
        description: "0で見えなくなり、1で元の濃さになります。",
        kind: "float",
        defaultValue: 1,
        min: 0,
        max: 1,
        step: 0.01,
    },
    {
        target: "particle",
        name: "color",
        label: "粒の色",
        description: "粒の色を変えます。値はリニア空間のRGBで保存されます。",
        kind: "color",
        defaultValue: [1, 1, 1],
    },
    {
        target: "scene",
        name: "exposure",
        label: "露出",
        description: "画面全体の明るさを設定します。1が既定です。動作確認を止めるとシーンの設定へ戻ります。",
        kind: "float",
        defaultValue: 1,
        min: 0,
        max: 8,
        step: 0.05,
    },
    {
        target: "scene",
        name: "fade",
        label: "画面のフェード",
        description: "0で世界が見え、1で画面全体を覆います。時間をかけて変えるとホワイトアウトや暗転になります。",
        kind: "float",
        defaultValue: 1,
        min: 0,
        max: 1,
        step: 0.01,
    },
    {
        target: "scene",
        name: "fadeColor",
        label: "フェードの色",
        description: "画面を覆う色です。値はリニア空間のRGBで保存されます。",
        kind: "color",
        defaultValue: [1, 1, 1],
    },
    {
        target: "scene",
        name: "postprocessing",
        label: "Post Processing",
        description: "画面全体の効果を切り替えます。操作した人の画面だけに反映され、各効果の設定は残ります。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "scene",
        name: "bloom",
        label: "Bloom",
        description: "明るい部分の光のにじみを切り替えます。Post Processingも有効にしてください。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "scene",
        name: "bloomStrength",
        label: "Bloom Strength",
        description: "光のにじみの強さです。0で効果なし、大きくすると強くなります。",
        kind: "float",
        defaultValue: 1,
        min: 0,
        max: 5,
        step: 0.05,
    },
    {
        target: "scene",
        name: "bloomRadius",
        label: "Bloom Radius",
        description: "光のにじみの広がりです。大きくすると、広く柔らかく見えます。",
        kind: "float",
        defaultValue: 0.4,
        min: 0,
        max: 1,
        step: 0.01,
    },
    {
        target: "scene",
        name: "bloomThreshold",
        label: "Bloom Threshold",
        description: "この明るさを超えた部分にBloomをかけます。下げると、より暗い部分も対象になります。",
        kind: "float",
        defaultValue: 0.8,
        min: 0,
        max: 1,
        step: 0.01,
    },
    {
        target: "scene",
        name: "ao",
        label: "SSAO",
        description: "接地部分や隙間の陰影を切り替えます。Post Processingも有効にしてください。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "scene",
        name: "grading",
        label: "Color Grading",
        description: "画面全体の明暗差や色味の調整を切り替えます。Post Processingも有効にしてください。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "scene",
        name: "fog",
        label: "Fog",
        description: "遠くを霧でかすませる効果を切り替えます。オフにしても遠景の描画は省略されません。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "scene",
        name: "fogColor",
        label: "Fog Color",
        description: "霧の色を変えます。RGBはLinearの値です。",
        kind: "color",
        defaultValue: [1, 1, 1],
    },
    {
        target: "scene",
        name: "fogNear",
        label: "Fog Near",
        description: "カメラから、この距離を超えると霧がかかり始めます。",
        kind: "float",
        defaultValue: 10,
        min: 0,
        max: 10000,
        step: 0.5,
    },
    {
        target: "scene",
        name: "fogFar",
        label: "Fog Far",
        description: "霧が最も濃くなる距離です。Fog Nearより手前にはできません。",
        kind: "float",
        defaultValue: 100,
        min: 0,
        max: 10000,
        step: 0.5,
    },
    {
        target: "scene",
        name: "ambient",
        label: "Ambient Light",
        description: "全体を均一に照らすライトを切り替えます。IBLや他のライトは変わりません。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "scene",
        name: "ambientColor",
        label: "Ambient Light Color",
        description: "全体を均一に照らすライトの色です。RGBはLinearの値です。",
        kind: "color",
        defaultValue: [1, 1, 1],
    },
    {
        target: "scene",
        name: "ambientIntensity",
        label: "Ambient Light Intensity",
        description: "全体を均一に照らすライトの強さです。0で効果なし、大きくすると明るくなります。",
        kind: "float",
        defaultValue: 1,
        min: 0,
        max: 10,
        step: 0.05,
    },
    {
        target: "scene",
        name: "skybox",
        label: "Skybox",
        description: "Skyboxの表示を切り替えます。オフにするとシーンの背景色に戻ります。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "scene",
        name: "skyboxIbl",
        label: "IBL",
        description: "Skybox Textureを照明と反射に使うか切り替えます。先にシーンへ画像を設定してください。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "scene",
        name: "skyboxExposure",
        label: "Skybox Intensity",
        description: "背景とIBLの明るさです。1が標準です。Skybox Shaderは対応するものに反映されます。",
        kind: "float",
        defaultValue: 1,
        min: 0,
        max: 8,
        step: 0.05,
    },
    {
        target: "scene",
        name: "skyboxRotation",
        label: "Skybox Rotation",
        description: "背景とIBLを水平に回転します。単位は度です。Skybox Shaderは対応するものに反映されます。",
        kind: "float",
        defaultValue: 0,
        min: -360,
        max: 360,
        step: 1,
    },
    {
        target: "scene",
        name: "skyboxImage",
        label: "Skybox Texture",
        description: "背景とIBLに使う全天球画像を差し替えます。未選択で元の画像へ戻ります。徐々に切り替えることはできません。",
        kind: "asset",
        defaultValue: "",
        assetKinds: ["skybox", "texture"],
    },
    {
        target: "scene",
        name: "cameraFov",
        label: "視野角",
        description: "カメラの視野角を度で設定します。狭めると望遠、広げると広角になります。",
        kind: "float",
        defaultValue: 60,
        min: 1,
        max: 179,
        step: 1,
    },
    {
        target: "audio-source",
        name: "playback",
        label: "再生",
        description: "音源の再生・一時停止・停止を切り替えます。操作時だけ鳴らす場合は、音源を有効にしたまま「自動で再生する」をオフにします。",
        kind: "enum",
        defaultValue: "play",
        options: [
            { value: "play", label: "再生" },
            { value: "pause", label: "一時停止" },
            { value: "stop", label: "停止" },
        ],
    },
    {
        target: "audio-source",
        name: "volume",
        label: "音量",
        description: "0で無音、1で元の音量になります。",
        kind: "float",
        defaultValue: 1,
        min: 0,
        max: 1,
        step: 0.01,
    },
    {
        target: "audio-source",
        name: "loop",
        label: "ループ",
        description: "再生し終わったあと繰り返すかどうかを変えます。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "light",
        name: "enabled",
        label: "点灯",
        description: "ライトの点灯と消灯を切り替えます。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "light",
        name: "intensity",
        label: "明るさ",
        description: "0で消灯し、値を大きくすると明るくなります。",
        kind: "float",
        defaultValue: 1,
        min: 0,
        max: 100,
        step: 0.1,
    },
    {
        target: "light",
        name: "color",
        label: "色",
        description: "ライトの色を変えます。値はリニア空間のRGBで保存されます。",
        kind: "color",
        defaultValue: [1, 1, 1],
    },
    {
        target: "text",
        name: "enabled",
        label: "表示",
        description: "このテキストだけを表示・非表示にします。Entityごと消すわけではありません。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "text",
        name: "text",
        label: "文字",
        description: "表示する文字を差し替えます。改行を含められます。時間をかけた変化はできません。",
        kind: "string",
        defaultValue: "",
    },
    {
        target: "text",
        name: "color",
        label: "文字の色",
        description: "文字の色を変えます。値はリニア空間のRGBで保存されます。",
        kind: "color",
        defaultValue: [1, 1, 1],
    },
    {
        target: "text",
        name: "fontSize",
        label: "文字の大きさ",
        description: "1文字の高さをメートルで指定します。",
        kind: "float",
        defaultValue: 0.2,
        min: 0.001,
        max: 20,
        step: 0.01,
    },
    {
        target: "text",
        name: "fontWeight",
        label: "太さ",
        description: "100から900までの字面の太さです。選んだフォントが持たない太さは、いちばん近いものになります。",
        kind: "float",
        defaultValue: 400,
        min: 100,
        max: 900,
        step: 100,
    },
    {
        target: "text",
        name: "fontId",
        label: "フォント",
        description: "カタログのフォントへ切り替えます。autoで自動選択に戻ります。プロジェクトへ取り込んだフォント素材を使っているテキストでは、切り替えたあいだその素材を使いません。",
        kind: "string",
        defaultValue: "auto",
    },
    {
        target: "text",
        name: "textAlign",
        label: "行揃え",
        description: "複数行の文字揃えを変えます。テキスト全体の位置は基準位置で決まります。",
        kind: "enum",
        defaultValue: "left",
        options: [
            { value: "left", label: "左" },
            { value: "center", label: "中央" },
            { value: "right", label: "右" },
            { value: "justify", label: "両端" },
        ],
    },
    {
        target: "text",
        name: "lineHeight",
        label: "行の高さ",
        description: "文字の大きさに対する行送りの倍率です。",
        kind: "float",
        defaultValue: 1.2,
        min: 0.1,
        max: 4,
        step: 0.05,
    },
    {
        target: "text",
        name: "letterSpacing",
        label: "字間",
        description: "文字の大きさに対する字間の増減です。",
        kind: "float",
        defaultValue: 0,
        min: -0.5,
        max: 1,
        step: 0.01,
    },
    {
        target: "text",
        name: "maxWidth",
        label: "折り返し幅",
        description: "この幅を超えると折り返します。0で折り返しません。",
        kind: "float",
        defaultValue: 0,
        min: 0,
        max: 100,
        step: 0.05,
    },
    {
        target: "text",
        name: "outlineWidth",
        label: "縁取りの太さ",
        description: "文字の大きさに対する縁取りの太さです。0で縁取りなしになります。",
        kind: "float",
        defaultValue: 0,
        min: 0,
        max: 1,
        step: 0.005,
    },
    {
        target: "text",
        name: "outlineColor",
        label: "縁取りの色",
        description: "縁取りの色です。値はリニア空間のRGBで保存されます。",
        kind: "color",
        defaultValue: [0, 0, 0],
    },
    {
        target: "image",
        name: "enabled",
        label: "表示",
        description: "この画像だけを表示・非表示にします。Entityごと消すわけではありません。",
        kind: "bool",
        defaultValue: true,
    },
    {
        target: "image",
        name: "color",
        label: "色味",
        description: "画像に掛ける色を変えます。白で元の画像のままです。値はリニア空間のRGBで保存されます。",
        kind: "color",
        defaultValue: [1, 1, 1],
    },
    {
        target: "image",
        name: "opacity",
        label: "不透明度",
        description: "0で見えなくなり、1で元の濃さになります。時間をかけるとフェードになります。",
        kind: "float",
        defaultValue: 1,
        min: 0,
        max: 1,
        step: 0.01,
    },
    {
        target: "player",
        name: "teleport",
        label: "テレポート",
        description: "操作した人を指定の座標へ移動させます。足が着く位置を指定してください。落下時に戻る場所は変わりません。",
        kind: "vector3",
        defaultValue: [0, 0, 0],
    },
];
function getXriftInteractionProperty(target, property) {
    return XRIFT_INTERACTION_PROPERTIES.find((descriptor) => descriptor.target === target && descriptor.name === property);
}
function getXriftInteractionProperties(target) {
    return XRIFT_INTERACTION_PROPERTIES.filter((descriptor) => descriptor.target === target);
}
function asRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value)
        ? value
        : undefined;
}
function configurationString(node, name) {
    const entry = asRecord(asRecord(node?.configuration)?.[name]);
    const values = entry?.value;
    const first = Array.isArray(values) ? values[0] : undefined;
    return typeof first === "string" ? first : null;
}
/** A socket fed by another node, which only the interpreter can evaluate. */
const LINKED_SOCKET = Symbol("linked-socket");
function inlineSocketValues(node, socket) {
    const entry = asRecord(asRecord(node?.values)?.[socket]);
    if (!entry)
        return null;
    // Reading the literal an author replaced with a wire would run the wrong
    // value, so it is reported as linked rather than read.
    if (entry.node !== undefined)
        return LINKED_SOCKET;
    return Array.isArray(entry.value) ? entry.value : [];
}
/**
 * Reads the value socket for one property.
 *
 * An empty inline value takes the descriptor's default, which is what the RC
 * specifies for a declared socket with no value written yet.
 */
function readActionValue(node, descriptor) {
    const values = inlineSocketValues(node, "value");
    if (values === null)
        return null;
    if (values === LINKED_SOCKET)
        return { kind: "linked" };
    const first = values[0];
    switch (descriptor.kind) {
        case "bool":
            if (first === undefined)
                return { kind: "bool", value: Boolean(descriptor.defaultValue) };
            return typeof first === "boolean" ? { kind: "bool", value: first } : null;
        case "float": {
            if (first === undefined) {
                return { kind: "float", value: Number(descriptor.defaultValue) };
            }
            if (typeof first !== "number" || !Number.isFinite(first))
                return null;
            return { kind: "float", value: clampFloat(first, descriptor) };
        }
        case "color": {
            if (first === undefined) {
                const fallback = descriptor.defaultValue;
                return { kind: "color", value: [fallback[0], fallback[1], fallback[2]] };
            }
            const channels = values.slice(0, 3);
            if (channels.length !== 3 ||
                channels.some((entry) => typeof entry !== "number" || !Number.isFinite(entry))) {
                return null;
            }
            const [red, green, blue] = channels;
            return { kind: "color", value: [red, green, blue] };
        }
        case "vector3": {
            if (first === undefined) {
                const fallback = descriptor.defaultValue;
                return { kind: "vector3", value: [fallback[0], fallback[1], fallback[2]] };
            }
            const components = values.slice(0, 3);
            if (components.length !== 3 ||
                components.some((entry) => typeof entry !== "number" || !Number.isFinite(entry))) {
                return null;
            }
            const [x, y, z] = components;
            return { kind: "vector3", value: [x, y, z] };
        }
        case "asset":
        case "string":
            // Handled before this function is reached; the socket carries nothing.
            return null;
        case "enum": {
            const options = descriptor.options ?? [];
            if (first === undefined) {
                return { kind: "enum", value: String(descriptor.defaultValue) };
            }
            // Stored as the option index because KHR_interactivity has no string type.
            if (typeof first !== "number" || !Number.isInteger(first))
                return null;
            const option = options[first];
            return option ? { kind: "enum", value: option.value } : null;
        }
    }
}
function clampFloat(value, descriptor) {
    const lower = descriptor.min ?? Number.NEGATIVE_INFINITY;
    const upper = descriptor.max ?? Number.POSITIVE_INFINITY;
    return Math.min(Math.max(value, lower), upper);
}
/** Index of an enum option, for writing a value socket from the Editor. */
function xriftInteractionEnumIndex(descriptor, value) {
    const index = (descriptor.options ?? []).findIndex((option) => option.value === value);
    return index < 0 ? 0 : index;
}
/**
 * Every graph in the Asset.
 *
 * The trigger runtime runs them all — an Asset holds several so they can
 * compose — so the compiler's dependency list and the Editor's diagnostics have
 * to look at all of them too. Reading only the default graph made an action in
 * the second one invisible to both.
 */
function parseAllGraphs(value) {
    const extension = asRecord(value);
    const graphs = Array.isArray(extension?.graphs) ? extension.graphs : [];
    return graphs.flatMap((_candidate, index) => {
        const parsed = parseGraphAt(value, index);
        return parsed ? [parsed] : [];
    });
}
function parseGraphAt(value, graphIndex) {
    const extension = asRecord(value);
    const graphs = Array.isArray(extension?.graphs) ? extension.graphs : [];
    const graph = asRecord(graphs[graphIndex]);
    if (!graph)
        return null;
    const declarations = Array.isArray(graph.declarations) ? graph.declarations : [];
    const nodes = Array.isArray(graph.nodes) ? graph.nodes : [];
    return {
        graphIndex,
        nodes,
        operationFor: (node) => {
            const declarationIndex = node?.declaration;
            if (typeof declarationIndex !== "number" ||
                !Number.isInteger(declarationIndex) ||
                declarationIndex < 0) {
                return undefined;
            }
            const op = asRecord(declarations[declarationIndex])?.op;
            return typeof op === "string" ? op : undefined;
        },
    };
}
function readAction(node, nodeIndex, op) {
    const entityId = configurationString(node, "entity");
    const componentId = configurationString(node, "component");
    const target = configurationString(node, "targetKind");
    const property = configurationString(node, "property");
    if (!entityId || !target || !property)
        return null;
    const descriptor = getXriftInteractionProperty(target, property);
    if (!descriptor)
        return null;
    if (!componentId &&
        !xriftInteractionAllowsUnnamedComponent(entityId, descriptor.target)) {
        return null;
    }
    const mode = op === XRIFT_INTERACTION_OPERATIONS.toggleProperty ? "toggle" : "set";
    // Authoring intent, so it lives beside the target rather than in a socket:
    // "everyone sees this" is not a quantity and nothing interpolates it.
    const shared = configurationString(node, "shared") === "true" &&
        getXriftInteractionScope(descriptor.target) === "world";
    if (mode === "toggle") {
        if (descriptor.kind !== "bool")
            return null;
        return {
            nodeIndex,
            mode,
            entityId,
            componentId: isXriftInteractionEntityScoped(descriptor.target)
                ? null
                : componentId,
            target: descriptor.target,
            property: descriptor.name,
            value: null,
            shared,
        };
    }
    // An Asset id and a sentence are configuration, not socket values: neither is
    // a quantity, so both are read from beside the target.
    const value = descriptor.kind === "asset"
        ? {
            kind: "asset",
            value: configurationString(node, "asset") || null,
        }
        : descriptor.kind === "string"
            ? {
                kind: "string",
                value: configurationString(node, "text") ?? "",
            }
            : readActionValue(node, descriptor);
    if (!value)
        return null;
    return {
        nodeIndex,
        mode,
        entityId,
        componentId: isXriftInteractionEntityScoped(descriptor.target)
            ? null
            : componentId,
        target: descriptor.target,
        property: descriptor.name,
        value,
        shared,
    };
}
/**
 * Walks every player-event entry point of every graph in the Asset.
 *
 * One program per entry node, labelled with the event that starts it, so a
 * caller asking「押したら何が起きるか」filters on `interact` and one asking
 *「掴んだら何が起きるか」filters on `grab`.
 *
 * The walk stops at any node it cannot run, exactly like the animation adapter:
 * continuing past an unimplemented operation would run the rest of the chain as
 * though the skipped node had succeeded.
 */
function collectXriftInteractionPrograms(value) {
    return parseAllGraphs(value).flatMap((parsed) => collectGraphPrograms(parsed));
}
function collectGraphPrograms(parsed) {
    const programs = [];
    const walk = (nodeIndex, actions, visited) => {
        if (visited.has(nodeIndex))
            return;
        const node = asRecord(parsed.nodes[nodeIndex]);
        if (!node)
            return;
        visited.add(nodeIndex);
        const op = parsed.operationFor(node);
        const follow = (socket) => {
            const flow = asRecord(asRecord(node.flows)?.[socket]);
            const target = flow?.node;
            if (typeof target === "number" && Number.isInteger(target) && target >= 0) {
                walk(target, actions, visited);
            }
        };
        switch (op) {
            case XRIFT_INTERACTION_OPERATIONS.onInteract:
            case XRIFT_INTERACTION_OPERATIONS.onGrab:
            case XRIFT_INTERACTION_OPERATIONS.onRelease:
            case XRIFT_INTERACTION_OPERATIONS.onUseStart:
            case XRIFT_INTERACTION_OPERATIONS.onUseEnd:
                follow("out");
                return;
            case XRIFT_INTERACTION_OPERATIONS.setProperty:
            case XRIFT_INTERACTION_OPERATIONS.toggleProperty: {
                const action = readAction(node, nodeIndex, op);
                if (!action)
                    return;
                actions.push(action);
                follow("out");
                // A timed write continues on `done` when it finishes, and the engine
                // runs that continuation. A walk that ignored it would report「押すと
                // 何が起きるか」as only the first half of every open-wait-close chain,
                // and would leave the Entities behind the wait out of the compiler's
                // list of what a press writes to.
                follow("done");
                return;
            }
            case "flow/setDelay":
                // The wait itself does nothing; both of its continuations run.
                follow("out");
                follow("done");
                return;
            default:
                // Unimplemented operation: no side effect and no flow output.
                return;
        }
    };
    parsed.nodes.forEach((candidate, nodeIndex) => {
        const node = asRecord(candidate);
        const event = getXriftInteractionEventKind(parsed.operationFor(node));
        if (!event)
            return;
        const actions = [];
        walk(nodeIndex, actions, new Set());
        programs.push({ event, nodeIndex, actions });
    });
    return programs;
}
/**
 * The player events an Asset listens for, in declaration order.
 *
 * This is what decides which official Component an Entity needs, so it reads
 * every graph in the Asset rather than only the default one, the same way the
 * runtime runs every graph.
 */
function collectXriftInteractionEventKinds(value) {
    const found = new Set();
    for (const parsed of parseAllGraphs(value)) {
        for (const candidate of parsed.nodes) {
            const event = getXriftInteractionEventKind(parsed.operationFor(asRecord(candidate)));
            if (event)
                found.add(event);
        }
    }
    return XRIFT_INTERACTION_EVENT_KINDS.filter((kind) => found.has(kind));
}
function getXriftGrabEventUsage(value) {
    const kinds = collectXriftInteractionEventKinds(value);
    return {
        hold: kinds.includes("grab") || kinds.includes("release"),
        use: kinds.includes("use-start") || kinds.includes("use-end"),
    };
}
/**
 * Pairs each trigger with the `Grabbable` that picks its Entity up.
 *
 * The `Grabbable` is the nearest one at or above the Entity, because that is
 * the object a player is actually holding: Studio's own item starts as a
 * `Grabbable` parent with the visible Entity underneath, and a graph on the
 * visible Entity is the one that can recolour it. Requiring the two on the same
 * Entity would make「掴んだら色を変える」impossible on the default item.
 *
 * Studio's Play, the generated code and `runtime.json` all call this, each with
 * its own Entity shape reduced to {@link XriftGrabSourceEntity}, so the three
 * cannot disagree about which object a graph is listening to.
 */
function resolveXriftGrabSources(entities) {
    const byId = new Map();
    for (const entity of entities)
        byId.set(entity.id, entity);
    const nearest = (start) => {
        const seen = new Set();
        let current = start;
        // The guard is for a malformed document: a parent cycle must not hang a
        // published world.
        while (current && !seen.has(current.id)) {
            if (current.grabbable)
                return current.id;
            seen.add(current.id);
            current = current.parentId ? byId.get(current.parentId) : undefined;
        }
        return null;
    };
    const sourceByEntity = new Map();
    const usageBySource = new Map();
    for (const entity of byId.values()) {
        const wanted = { hold: false, use: false };
        for (const graph of entity.graphs) {
            const next = getXriftGrabEventUsage(graph);
            wanted.hold = wanted.hold || next.hold;
            wanted.use = wanted.use || next.use;
        }
        // A graph that waits for nothing a `Grabbable` reports is not paired with
        // one. A button on a held object is pressed, not picked up, and pairing it
        // anyway would write a link nobody reads into its published trigger.
        if (!wanted.hold && !wanted.use)
            continue;
        const source = nearest(entity);
        if (!source)
            continue;
        sourceByEntity.set(entity.id, source);
        const usage = usageBySource.get(source) ?? { hold: false, use: false };
        usage.hold = usage.hold || wanted.hold;
        usage.use = usage.use || wanted.use;
        usageBySource.set(source, usage);
    }
    return { sourceByEntity, usageBySource };
}
/**
 * Every action node in the Asset, whether or not a flow reaches it.
 *
 * `collectXriftInteractionPrograms` walks forward from the player-event entry
 * points, which is the right question for「押したら何が起きるか」and the wrong one for
 * dependencies: a timeline that starts itself, or a chain behind
 * `event/receive`, writes to Entities and Assets the walk never visits. What
 * the world has to ship is decided by what the graph *can* write, so this
 * reads every node instead.
 */
function collectXriftInteractionActions(value) {
    return parseAllGraphs(value).flatMap((parsed) => parsed.nodes.flatMap((candidate, nodeIndex) => {
        const node = asRecord(candidate);
        const op = parsed.operationFor(node);
        if (!node ||
            (op !== XRIFT_INTERACTION_OPERATIONS.setProperty &&
                op !== XRIFT_INTERACTION_OPERATIONS.toggleProperty)) {
            return [];
        }
        const action = readAction(node, nodeIndex, op);
        return action ? [action] : [];
    }));
}
/** Asset ids the graph's actions can point a property at. */
function collectXriftInteractionAssetIds(value) {
    return [
        ...new Set(collectXriftInteractionActions(value).flatMap((action) => action.value?.kind === "asset" && action.value.value
            ? [action.value.value]
            : [])),
    ].sort();
}
/** True when the graph has at least one interact entry point. */
function hasXriftInteractionTrigger(value) {
    return collectXriftInteractionEventKinds(value).includes("interact");
}
/**
 * Entry points that run without a player doing anything to the Entity.
 *
 * A timeline graph starts itself. Judging every Asset by whether it has an
 * `xrift/onInteract` was right while the only thing a graph could express was
 * "when this is pressed"; now it would drop a whole opening sequence.
 */
const XRIFT_SELF_STARTING_OPERATIONS = new Set([
    "event/onStart",
    "event/onTick",
    "event/receive",
]);
function hasXriftSelfStartingEntry(value) {
    return parseAllGraphs(value).some((parsed) => parsed.nodes.some((candidate) => {
        const op = parsed.operationFor(asRecord(candidate));
        return op !== undefined && XRIFT_SELF_STARTING_OPERATIONS.has(op);
    }));
}
/**
 * True when the Asset has anything for the interpreter to run.
 *
 * This is what decides whether a published world carries the trigger runtime.
 * It has to match what Studio's Play mounts, or a graph that works while
 * authoring is missing from the world that ships.
 */
function hasXriftInteractionRuntimeWork(value) {
    return parseAllGraphs(value).some((parsed) => parsed.nodes.length > 0);
}
/**
 * Reports every trigger action node the runtime will not run.
 *
 * Unlike an unsupported operation, an incomplete action is something the author
 * can finish, so the Editor shows it next to the schema diagnostics instead of
 * silently dropping the node.
 */
function collectXriftInteractionIssues(value) {
    return parseAllGraphs(value).flatMap((parsed) => collectGraphIssues(parsed));
}
function collectGraphIssues(parsed) {
    const issues = [];
    parsed.nodes.forEach((candidate, nodeIndex) => {
        const node = asRecord(candidate);
        if (!node)
            return;
        const op = parsed.operationFor(node);
        if (op !== XRIFT_INTERACTION_OPERATIONS.setProperty &&
            op !== XRIFT_INTERACTION_OPERATIONS.toggleProperty) {
            return;
        }
        const entityId = configurationString(node, "entity");
        const target = configurationString(node, "targetKind");
        const property = configurationString(node, "property");
        const descriptor = target && property ? getXriftInteractionProperty(target, property) : undefined;
        if (!entityId || !target || !property) {
            issues.push({
                graphIndex: parsed.graphIndex,
                nodeIndex,
                op,
                reason: "incomplete-configuration",
            });
            return;
        }
        if (!descriptor) {
            issues.push({
                graphIndex: parsed.graphIndex,
                nodeIndex,
                op,
                reason: "unknown-property",
            });
            return;
        }
        if (!configurationString(node, "component") &&
            !xriftInteractionAllowsUnnamedComponent(entityId, descriptor.target)) {
            issues.push({
                graphIndex: parsed.graphIndex,
                nodeIndex,
                op,
                reason: "incomplete-configuration",
            });
            return;
        }
        if (op === XRIFT_INTERACTION_OPERATIONS.toggleProperty &&
            descriptor.kind !== "bool") {
            issues.push({
                graphIndex: parsed.graphIndex,
                nodeIndex,
                op,
                reason: "unsupported-toggle",
            });
            return;
        }
        if (readAction(node, nodeIndex, op) === null) {
            issues.push({
                graphIndex: parsed.graphIndex,
                nodeIndex,
                op,
                reason: "incomplete-configuration",
            });
        }
    });
    return issues;
}

const {useEffect,useMemo,useRef} = await importShared('react');

const {useFrame} = await importShared('@react-three/fiber');

const {Color,Fog,LinearSRGBColorSpace,MathUtils,SRGBColorSpace} = await importShared('three');
const interactionListeners = new Map();
/**
 * Listens for what a player does to an Entity.
 *
 * `placementId` is the placement the listener belongs to. Without one it hears
 * every report for the Entity, which is all there is in a world.
 */
function subscribeXriftInteraction(entityId, handler, placementId = null) {
    const listener = { handler, placementId };
    const existing = interactionListeners.get(entityId) ?? new Set();
    existing.add(listener);
    interactionListeners.set(entityId, existing);
    return () => {
        const current = interactionListeners.get(entityId);
        if (!current)
            return;
        current.delete(listener);
        if (current.size === 0)
            interactionListeners.delete(entityId);
    };
}
/**
 * Reports what a player did to an Entity.
 *
 * Called by the Entity's official `Interactable` when it is pressed, which is
 * what `kind` defaults to, and by its official `Grabbable` for everything else.
 *
 * A report made as a placement of an Item reaches the triggers of that
 * placement and no other. One made as nobody in particular reaches every
 * listener, as it always has.
 */
function emitXriftInteraction(entityId, kind = "interact") {
    const listeners = interactionListeners.get(entityId);
    if (!listeners)
        return;
    const reporting = xriftReportingPlacementId();
    for (const listener of [...listeners]) {
        if (reporting !== null &&
            listener.placementId !== null &&
            listener.placementId !== reporting) {
            continue;
        }
        listener.handler(kind);
    }
}
/**
 * Reports a pick-up or a put-down, for the person who did it.
 *
 * The official `Grabbable` calls `onGrab` and `onRelease` on every screen in
 * the room, so that a world can switch physics off for everyone watching. A
 * graph is a different thing: it runs for the person who acted, and reaches the
 * room only through an action marked「同じ部屋の全員に反映する」. Running it
 * on every screen would flip a toggle once per person and teleport players who
 * touched nothing, so only the holder's runtime passes the event on.
 *
 * This is the one place that rule lives. Studio's Play, the generated code and
 * `runtime.json` all hand the official event here unchanged.
 */
function emitXriftGrabHold(entityId, kind, event) {
    if (!event.isMine)
        return;
    emitXriftInteraction(entityId, kind);
}
function entityMarker(object) {
    const data = object.userData;
    // Studio Play, generated code and the Runtime JSON loader each mark Entities
    // with their own key, and a trigger has to resolve a target in all three.
    // Missing the loader's key left every write aimed at an Entity - its
    // Material, Transform, Audio Source - without a target in a world uploaded
    // from the browser, where the graph ran and nothing changed.
    const candidate = data.renderedEntityId ??
        data.xriftEntityId ??
        data.xriftStudioEntityId ??
        data.authoringEntityId;
    return typeof candidate === "string" ? candidate : undefined;
}
function findEntityObject(root, entityId) {
    let found = null;
    root.traverse((object) => {
        if (!found && entityMarker(object) === entityId)
            found = object;
    });
    return found;
}
/**
 * Visits runtime bridges belonging to one Entity.
 *
 * The traversal stops at a nested Entity so a trigger aimed at a parent never
 * silently writes to a child's Audio Source.
 */
function forEachOwnedBridge(root, entityId, userDataKey, isBridge, callback) {
    const seen = new Set();
    const visit = (object) => {
        if (object !== root) {
            const marker = entityMarker(object);
            if (marker && marker !== entityId)
                return;
        }
        const candidate = object.userData[userDataKey];
        if (isBridge(candidate) && !seen.has(candidate)) {
            seen.add(candidate);
            callback(candidate);
        }
        for (const child of object.children)
            visit(child);
    };
    visit(root);
}
/**
 * One action, as the Text bridge's override shape.
 *
 * Colours become CSS hex because that is what the panel config takes; the
 * action carries linear RGB, which is how every other colour in a graph is
 * stored, so the conversion belongs here rather than in the bridge.
 */
function textRuntimeOverrides(action) {
    const value = action.value;
    if (!value)
        return null;
    switch (action.property) {
        case "enabled":
            return value.kind === "bool" ? { enabled: value.value } : null;
        case "text":
            return value.kind === "string" ? { text: value.value } : null;
        case "fontId":
            return value.kind === "string" ? { fontId: value.value } : null;
        case "textAlign":
            return value.kind === "enum"
                ? { textAlign: value.value }
                : null;
        case "color":
            return value.kind === "color" ? { color: hexFromLinear(value.value) } : null;
        case "outlineColor":
            return value.kind === "color"
                ? { outlineColor: hexFromLinear(value.value) }
                : null;
        case "fontSize":
            return value.kind === "float" ? { fontSize: value.value } : null;
        case "fontWeight":
            return value.kind === "float" ? { fontWeight: value.value } : null;
        case "lineHeight":
            return value.kind === "float" ? { lineHeight: value.value } : null;
        case "letterSpacing":
            return value.kind === "float" ? { letterSpacing: value.value } : null;
        case "maxWidth":
            return value.kind === "float" ? { maxWidth: value.value } : null;
        case "outlineWidth":
            return value.kind === "float" ? { outlineWidth: value.value } : null;
        default:
            return null;
    }
}
/**
 * One action, as the Image bridge's override shape.
 *
 * The same colour conversion as Text: the action carries linear RGB, the quad
 * config takes CSS hex.
 */
function imageRuntimeOverrides(action) {
    const value = action.value;
    if (!value)
        return null;
    switch (action.property) {
        case "enabled":
            return value.kind === "bool" ? { enabled: value.value } : null;
        case "color":
            return value.kind === "color" ? { color: hexFromLinear(value.value) } : null;
        case "opacity":
            return value.kind === "float" ? { opacity: value.value } : null;
        default:
            return null;
    }
}
function hexFromLinear(value) {
    return `#${new Color()
        .setRGB(value[0], value[1], value[2], LinearSRGBColorSpace)
        .getHexString(SRGBColorSpace)}`;
}
function isAudioSourceBridge(value) {
    const candidate = value;
    return (typeof candidate === "object" &&
        candidate !== null &&
        typeof candidate.setOwner === "function" &&
        typeof candidate.command === "function" &&
        typeof candidate.read === "function");
}
function isParticleBridge(value) {
    const candidate = value;
    return (typeof candidate === "object" &&
        candidate !== null &&
        typeof candidate.setOwner === "function" &&
        typeof candidate.removeOwner === "function" &&
        typeof candidate.read === "function");
}
function isLightBridge(value) {
    const candidate = value;
    return (typeof candidate === "object" &&
        candidate !== null &&
        typeof candidate.setOwner === "function" &&
        typeof candidate.removeOwner === "function" &&
        typeof candidate.read === "function");
}
function linearColor(value) {
    return new Color().setRGB(value[0], value[1], value[2], LinearSRGBColorSpace);
}
/**
 * The write half of a trigger, without React.
 *
 * Kept separate from the component so the part that actually changes a world
 * can be exercised against a plain scene graph: an override that survives Stop,
 * or a toggle that reads the wrong current value, is not something a rendered
 * preview makes obvious.
 */
function createXriftInteractionApplier({ root, componentId, order, selfEntityId = null, }) {
    const owner = {};
    /**
     * What an Entity looked like before this trigger touched it.
     *
     * Visibility and Transform are written straight onto the object rather than
     * through a bridge, so nothing else would put them back. Capturing the first
     * value means Play Stop leaves the Scene exactly as it was authored, which is
     * the same promise the Light and Audio overrides already make.
     */
    const restorePoints = new Map();
    const ownEntityId = (id) => resolveXriftInteractionEntityId(id, selfEntityId);
    const remember = (object) => {
        if (restorePoints.has(object))
            return;
        restorePoints.set(object, {
            visible: object.visible,
            position: [object.position.x, object.position.y, object.position.z],
            rotation: [object.rotation.x, object.rotation.y, object.rotation.z],
            scale: [object.scale.x, object.scale.y, object.scale.z],
        });
    };
    const lightOverrides = new Map();
    const audioOverrides = new Map();
    let commandRevision = 0;
    const applyEntity = (target, action) => {
        remember(target);
        // Visibility only: physics bodies stay as authored, which is the same
        // meaning `enabled` has in the Editor viewport.
        target.visible =
            action.mode === "toggle"
                ? !target.visible
                : action.value?.kind === "bool"
                    ? action.value.value
                    : target.visible;
    };
    const applyTransform = (target, action) => {
        if (action.value?.kind !== "vector3")
            return;
        remember(target);
        const [x, y, z] = action.value.value;
        if (action.property === "position") {
            target.position.set(x, y, z);
            return;
        }
        if (action.property === "rotation") {
            // Authored in degrees, because a graph is edited by hand and radians are
            // not a number an author has an opinion about.
            target.rotation.set(MathUtils.degToRad(x), MathUtils.degToRad(y), MathUtils.degToRad(z));
            return;
        }
        if (action.property === "scale")
            target.scale.set(x, y, z);
    };
    const readTransform = (object, property) => {
        if (property === "position") {
            return {
                kind: "vector3",
                value: [object.position.x, object.position.y, object.position.z],
            };
        }
        if (property === "rotation") {
            return {
                kind: "vector3",
                value: [
                    MathUtils.radToDeg(object.rotation.x),
                    MathUtils.radToDeg(object.rotation.y),
                    MathUtils.radToDeg(object.rotation.z),
                ],
            };
        }
        if (property === "scale") {
            return {
                kind: "vector3",
                value: [object.scale.x, object.scale.y, object.scale.z],
            };
        }
        return null;
    };
    const animationOwners = new Set();
    const sceneOwners = new Set();
    const textOwners = new Set();
    const imageOwners = new Set();
    /**
     * Meshes whose Material this trigger replaced with its own clone.
     *
     * A Material Asset is shared, so writing to the instance a Mesh happens to
     * hold would recolour every other Entity using it. Owning a clone first is
     * what keeps the change to this Entity, and keeping the original is what puts
     * the Scene back on Stop.
     */
    const materialRestores = new Map();
    const isMesh = (object) => object.isMesh === true;
    /** Visits this Entity's own Meshes, stopping at a nested Entity. */
    const forEachOwnedMesh = (root, entityId, callback) => {
        const visit = (object) => {
            if (object !== root) {
                const marker = entityMarker(object);
                if (marker && marker !== entityId)
                    return;
            }
            if (isMesh(object))
                callback(object);
            for (const child of object.children)
                visit(child);
        };
        visit(root);
    };
    const ownMaterials = (mesh) => {
        if (!materialRestores.has(mesh)) {
            materialRestores.set(mesh, mesh.material);
            const cloneMaterial = (source) => {
                const clone = source.clone();
                // Three's clone omits callbacks, including authored opacity channels.
                clone.onBeforeCompile = source.onBeforeCompile;
                clone.onBeforeRender = source.onBeforeRender;
                clone.customProgramCacheKey = source.customProgramCacheKey;
                return clone;
            };
            mesh.material = Array.isArray(mesh.material)
                ? mesh.material.map(cloneMaterial)
                : cloneMaterial(mesh.material);
        }
        return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    };
    const applyMaterial = (target, action) => {
        forEachOwnedMesh(target, ownEntityId(action.entityId), (mesh) => {
            for (const material of ownMaterials(mesh)) {
                if (action.property === "baseColor" && action.value?.kind === "color") {
                    material.color?.setRGB(action.value.value[0], action.value.value[1], action.value.value[2], LinearSRGBColorSpace);
                }
                else if (action.property === "emissive" &&
                    action.value?.kind === "color") {
                    material.emissive?.setRGB(action.value.value[0], action.value.value[1], action.value.value[2], LinearSRGBColorSpace);
                }
                else if (action.property === "emissiveIntensity" &&
                    action.value?.kind === "float") {
                    if (material.emissiveIntensity !== undefined) {
                        material.emissiveIntensity = action.value.value;
                    }
                }
                else if (action.property === "opacity" &&
                    action.value?.kind === "float") {
                    material.opacity = action.value.value;
                    // Below 1 the Material has to be drawn in the transparent pass, or
                    // the change simply does not show.
                    material.transparent = material.transparent || action.value.value < 1;
                }
                else {
                    continue;
                }
                material.needsUpdate = true;
            }
        });
    };
    const readMaterial = (object, target) => {
        const found = { value: null };
        forEachOwnedMesh(object, ownEntityId(target.entityId), (mesh) => {
            if (found.value)
                return;
            const materials = Array.isArray(mesh.material)
                ? mesh.material
                : [mesh.material];
            const material = materials[0];
            if (!material)
                return;
            if (target.property === "baseColor" && material.color) {
                found.value = {
                    kind: "color",
                    value: [material.color.r, material.color.g, material.color.b],
                };
            }
            else if (target.property === "emissive" && material.emissive) {
                found.value = {
                    kind: "color",
                    value: [material.emissive.r, material.emissive.g, material.emissive.b],
                };
            }
            else if (target.property === "emissiveIntensity") {
                found.value = {
                    kind: "float",
                    value: material.emissiveIntensity ?? 1,
                };
            }
            else if (target.property === "opacity") {
                found.value = { kind: "float", value: material.opacity };
            }
        });
        return found.value;
    };
    const particleOverrides = new Map();
    let particleRestarts = 0;
    const ownSharedTokens = new Set();
    const sharedTokenPrefix = Math.random().toString(36).slice(2, 10);
    let sharedTokenSequence = 0;
    const applyParticle = (target, action) => {
        forEachOwnedBridge(target, ownEntityId(action.entityId), XRIFT_PARTICLE_RUNTIME_USER_DATA_KEY, isParticleBridge, (bridge) => {
            const state = bridge.read();
            if (action.componentId && state.componentId !== action.componentId)
                return;
            // The bridge replaces an owner's overrides wholesale, so the running
            // set is kept here: writing the rate after the switch must not undo it.
            const next = {
                ...(particleOverrides.get(bridge) ?? {}),
            };
            if (action.property === "emitting") {
                const emitting = action.mode === "toggle"
                    ? state.stopped === true || state.playing === false
                    : action.value?.kind === "bool"
                        ? action.value.value
                        : true;
                next.playing = emitting;
                next.stopped = !emitting;
            }
            else if (action.property === "restart" &&
                (action.mode === "toggle" || action.value?.kind === "bool")) {
                particleRestarts += 1;
                next.restartRevision = particleRestarts;
                next.playing = true;
                next.stopped = false;
            }
            else if (action.property === "emissionRate" &&
                action.value?.kind === "float") {
                next.emissionRate = action.value.value;
            }
            else if (action.property === "sizeMultiplier" &&
                action.value?.kind === "float") {
                next.sizeMultiplier = action.value.value;
            }
            else if (action.property === "opacity" &&
                action.value?.kind === "float") {
                next.opacity = action.value.value;
            }
            else if (action.property === "color" && action.value?.kind === "color") {
                next.color = linearColor(action.value.value).getHex(SRGBColorSpace);
            }
            else {
                return;
            }
            particleOverrides.set(bridge, next);
            bridge.setOwner(owner, order, componentId, next);
        });
    };
    const readParticle = (object, target) => {
        const found = { value: null };
        forEachOwnedBridge(object, ownEntityId(target.entityId), XRIFT_PARTICLE_RUNTIME_USER_DATA_KEY, isParticleBridge, (bridge) => {
            const state = bridge.read();
            if (found.value || (target.componentId && state.componentId !== target.componentId))
                return;
            if (target.property === "emitting") {
                found.value = {
                    kind: "bool",
                    value: state.stopped !== true && state.playing !== false,
                };
            }
            else if (target.property === "emissionRate") {
                found.value = { kind: "float", value: state.emissionRate ?? 0 };
            }
            else if (target.property === "sizeMultiplier") {
                found.value = { kind: "float", value: state.sizeMultiplier ?? 1 };
            }
            else if (target.property === "opacity") {
                found.value = { kind: "float", value: state.opacity ?? 1 };
            }
            else if (target.property === "color") {
                const color = new Color(state.color ?? 0xffffff);
                found.value = { kind: "color", value: [color.r, color.g, color.b] };
            }
        });
        return found.value;
    };
    /**
     * Scene properties whose runtime value is simply the property's own name.
     *
     * The bridge's override keys are the property names, so a table is enough:
     * one entry per Scene setting a graph can change, and the write itself is
     * the same three lines for all of them. Only the kind has to match, which is
     * what keeps a colour from being written where a float belongs.
     */
    const SCENE_BOOL_PROPERTIES = [
        "postprocessing",
        "bloom",
        "ao",
        "grading",
        "fog",
        "ambient",
        "skybox",
        "skyboxIbl",
    ];
    const SCENE_FLOAT_PROPERTIES = [
        "exposure",
        "fade",
        "bloomStrength",
        "bloomRadius",
        "bloomThreshold",
        "fogNear",
        "fogFar",
        "ambientIntensity",
        "skyboxExposure",
        "skyboxRotation",
        "cameraFov",
    ];
    const SCENE_COLOR_PROPERTIES = [
        "fadeColor",
        "fogColor",
        "ambientColor",
    ];
    /**
     * Image is written through its own bridge for the same reason Text is: the
     * quad is drawn from one config object, so fading a picture goes through the
     * thing that owns that object rather than poking at the mesh's material.
     */
    const applyImage = (target, action) => {
        forEachOwnedBridge(target, ownEntityId(action.entityId), XRIFT_IMAGE_RUNTIME_USER_DATA_KEY, isXriftImageRuntimeBridge, (bridge) => {
            if (action.componentId && bridge.read().componentId !== action.componentId) {
                return;
            }
            const overrides = imageRuntimeOverrides(action);
            if (!overrides)
                return;
            imageOwners.add(bridge);
            bridge.setOwner(owner, order, componentId, overrides);
        });
    };
    const readImage = (target, action) => {
        const found = { value: null };
        forEachOwnedBridge(target, ownEntityId(action.entityId), XRIFT_IMAGE_RUNTIME_USER_DATA_KEY, isXriftImageRuntimeBridge, (bridge) => {
            const state = bridge.read();
            if (found.value ||
                (action.componentId && state.componentId !== action.componentId)) {
                return;
            }
            if (action.property === "enabled") {
                found.value = { kind: "bool", value: state.enabled ?? true };
                return;
            }
            if (action.property === "opacity" && state.overrides.opacity !== undefined) {
                found.value = { kind: "float", value: state.overrides.opacity };
            }
        });
        return found.value;
    };
    /**
     * Text is written through its own bridge, like Light and Particle: the panel
     * is typeset from one config object, so re-lettering a sign has to go through
     * the thing that owns that object rather than poking at the mesh.
     */
    const applyText = (target, action) => {
        forEachOwnedBridge(target, ownEntityId(action.entityId), XRIFT_TEXT_RUNTIME_USER_DATA_KEY, isXriftTextRuntimeBridge, (bridge) => {
            // An empty component id means「このEntityのText」, which is what a graph
            // attached to the Entity itself writes.
            if (action.componentId && bridge.read().componentId !== action.componentId) {
                return;
            }
            const overrides = textRuntimeOverrides(action);
            if (!overrides)
                return;
            textOwners.add(bridge);
            bridge.setOwner(owner, order, componentId, overrides);
        });
    };
    const readText = (target, action) => {
        const found = { value: null };
        forEachOwnedBridge(target, ownEntityId(action.entityId), XRIFT_TEXT_RUNTIME_USER_DATA_KEY, isXriftTextRuntimeBridge, (bridge) => {
            const state = bridge.read();
            if (found.value ||
                (action.componentId && state.componentId !== action.componentId)) {
                return;
            }
            if (action.property === "enabled") {
                found.value = { kind: "bool", value: state.enabled ?? true };
                return;
            }
            const current = state.overrides[action.property];
            if (current === undefined)
                return;
            if (typeof current === "number") {
                found.value = { kind: "float", value: current };
            }
            else if (typeof current === "string") {
                found.value =
                    action.property === "color" || action.property === "outlineColor"
                        ? null
                        : { kind: "string", value: current };
            }
        });
        return found.value;
    };
    /**
     * Moves the person playing.
     *
     * Unlike every other action there is nothing to restore on Stop: a player
     * who walked somewhere is not an override on authored data, and putting them
     * back where the graph found them would be a second teleport nobody asked
     * for. Play discards the player with the rest of the run.
     */
    const applyPlayer = (action) => {
        if (action.property !== "teleport")
            return;
        const value = action.value;
        if (value?.kind !== "vector3")
            return;
        const bridge = findXriftPlayerRuntimeBridge(root);
        // No bridge means no player to move - an Item preview, or a Scene View
        // that is not running. Silently doing nothing is right; there is nobody
        // standing anywhere to move.
        if (!bridge)
            return;
        bridge.teleport({ position: [...value.value] });
    };
    const applyScene = (action) => {
        const bridge = findXriftSceneRuntimeBridge(root);
        if (!bridge)
            return;
        sceneOwners.add(bridge);
        const property = action.property;
        const value = action.value;
        if (value?.kind === "bool" &&
            SCENE_BOOL_PROPERTIES.includes(property)) {
            bridge.setOwner(owner, order, componentId, { [property]: value.value });
            return;
        }
        if (value?.kind === "float" &&
            SCENE_FLOAT_PROPERTIES.includes(property)) {
            bridge.setOwner(owner, order, componentId, { [property]: value.value });
            return;
        }
        if (value?.kind === "color" &&
            SCENE_COLOR_PROPERTIES.includes(property)) {
            bridge.setOwner(owner, order, componentId, { [property]: value.value });
            return;
        }
        if (value?.kind === "asset" && property === "skyboxImage") {
            bridge.setOwner(owner, order, componentId, { skyboxImage: value.value });
        }
    };
    /**
     * The Scene value a toggle flips away from, or a timed change starts at.
     *
     * The override is the answer whenever there is one. When there is not, the
     * authored value has to come from somewhere real: fog, ambient light, the sky
     * and the camera are read straight off the live scene, and the compositor
     * publishes its own settings because nothing in the scene graph carries them.
     * Guessing「たぶんON」instead would make the first press of a「画質を上げる」
     * button do nothing on exactly the worlds that need it.
     */
    const readScene = (property) => {
        const bridge = findXriftSceneRuntimeBridge(root);
        if (!bridge)
            return null;
        const state = bridge.read();
        const post = readXriftScenePostprocessingBaseline(root);
        const bool = (override, authored) => override === null && authored === undefined
            ? null
            : { kind: "bool", value: override ?? authored ?? false };
        const float = (override, authored) => override === null && authored === undefined
            ? null
            : { kind: "float", value: override ?? authored ?? 0 };
        const color = (value) => ({
            kind: "color",
            value: [value[0], value[1], value[2]],
        });
        const scene = root;
        let ambientVisible;
        let ambientIntensity;
        let ambientColor;
        let skyVisible;
        if (property.startsWith("ambient") || property === "skybox") {
            root.traverse((object) => {
                const light = object;
                if (light.isAmbientLight === true && ambientVisible === undefined) {
                    ambientVisible = light.visible;
                    ambientIntensity = light.intensity;
                    ambientColor = light.color;
                }
                if (object.userData[XRIFT_SCENE_SKYBOX_USER_DATA_KEY] === true &&
                    skyVisible === undefined) {
                    skyVisible = object.visible;
                }
            });
        }
        switch (property) {
            case "exposure":
                return { kind: "float", value: state.exposure ?? 1 };
            case "fade":
                return { kind: "float", value: state.fade };
            case "fadeColor":
                return color(state.fadeColor);
            case "postprocessing":
                return bool(state.postprocessing, post?.enabled);
            case "bloom":
                return bool(state.bloom, post?.bloom);
            case "bloomStrength":
                return float(state.bloomStrength, post?.bloomStrength);
            case "bloomRadius":
                return float(state.bloomRadius, post?.bloomRadius);
            case "bloomThreshold":
                return float(state.bloomThreshold, post?.bloomThreshold);
            case "ao":
                return bool(state.ao, post?.ao);
            case "grading":
                return bool(state.grading, post?.grading);
            case "fog":
                return bool(state.fog, scene.fog != null);
            case "fogColor":
                return state.fogColor
                    ? color(state.fogColor)
                    : scene.fog instanceof Fog
                        ? color([scene.fog.color.r, scene.fog.color.g, scene.fog.color.b])
                        : null;
            case "fogNear":
                return float(state.fogNear, scene.fog instanceof Fog ? scene.fog.near : undefined);
            case "fogFar":
                return float(state.fogFar, scene.fog instanceof Fog ? scene.fog.far : undefined);
            case "ambient":
                return bool(state.ambient, ambientVisible);
            case "ambientColor":
                return state.ambientColor
                    ? color(state.ambientColor)
                    : ambientColor
                        ? color([ambientColor.r, ambientColor.g, ambientColor.b])
                        : null;
            case "ambientIntensity":
                return float(state.ambientIntensity, ambientIntensity);
            case "skybox":
                return bool(state.skybox, skyVisible ?? (scene.background != null || undefined));
            case "skyboxIbl":
                return bool(state.skyboxIbl, scene.environment != null);
            case "skyboxExposure":
                return float(state.skyboxExposure, scene.environmentIntensity);
            case "skyboxRotation":
                // Only a Scene has this. Anything else has no authored rotation to
                // report, which is not a reason to stop the graph that asked.
                return float(state.skyboxRotation, scene.environmentRotation
                    ? (scene.environmentRotation.y * 180) / Math.PI
                    : undefined);
            default:
                return null;
        }
    };
    const applyAnimation = (target, action) => {
        forEachOwnedBridge(target, ownEntityId(action.entityId), XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY, isXriftAnimationRuntimeBridge, (bridge) => {
            const state = bridge.read();
            // Animation is addressed per Entity, not per Component: one Model has
            // one mixer, and the Component that used to own it is gone. A graph
            // written before that still names a component id, and matching on it
            // would silently make every one of those graphs do nothing.
            animationOwners.add(bridge);
            if (action.property === "playing") {
                const playing = action.mode === "toggle"
                    ? !state.playing
                    : action.value?.kind === "bool"
                        ? action.value.value
                        : state.playing;
                bridge.command(owner, order, componentId, playing ? { type: "play" } : { type: "pause" });
                return;
            }
            if (action.property === "clip" && action.value?.kind === "float") {
                bridge.command(owner, order, componentId, {
                    type: "select",
                    clipIndex: Math.round(action.value.value),
                });
                return;
            }
            if (action.property === "time" && action.value?.kind === "float") {
                bridge.command(owner, order, componentId, {
                    type: "seek",
                    time: action.value.value,
                });
                return;
            }
            if (action.property === "speed" && action.value?.kind === "float") {
                bridge.setOwner(owner, order, componentId, {
                    speed: action.value.value,
                });
            }
        });
    };
    const readAnimation = (object, target) => {
        const found = { value: null };
        forEachOwnedBridge(object, ownEntityId(target.entityId), XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY, isXriftAnimationRuntimeBridge, (bridge) => {
            const state = bridge.read();
            if (found.value || (target.componentId && state.componentId !== target.componentId))
                return;
            if (target.property === "playing") {
                found.value = { kind: "bool", value: state.playing };
            }
            else if (target.property === "clip") {
                found.value = { kind: "float", value: state.clipIndex };
            }
            else if (target.property === "speed") {
                found.value = { kind: "float", value: state.speed };
            }
            else if (target.property === "time") {
                found.value = { kind: "float", value: state.time };
            }
        });
        return found.value;
    };
    const applyLight = (target, action) => {
        forEachOwnedBridge(target, ownEntityId(action.entityId), XRIFT_LIGHT_RUNTIME_USER_DATA_KEY, isLightBridge, (bridge) => {
            const state = bridge.read();
            if (action.componentId && state.componentId !== action.componentId)
                return;
            const next = {
                ...(lightOverrides.get(bridge) ?? {}),
            };
            if (action.property === "enabled") {
                next.enabled =
                    action.mode === "toggle"
                        ? !state.enabled
                        : action.value?.kind === "bool"
                            ? action.value.value
                            : state.enabled;
            }
            else if (action.property === "intensity" &&
                action.value?.kind === "float") {
                next.intensity = action.value.value;
            }
            else if (action.property === "color" && action.value?.kind === "color") {
                next.color = linearColor(action.value.value);
            }
            else {
                return;
            }
            lightOverrides.set(bridge, next);
            bridge.setOwner(owner, order, componentId, next);
        });
    };
    const applyAudioSource = (target, action) => {
        forEachOwnedBridge(target, ownEntityId(action.entityId), XRIFT_AUDIO_SOURCE_RUNTIME_USER_DATA_KEY, isAudioSourceBridge, (bridge) => {
            const state = bridge.read();
            if (action.componentId && state.componentId !== action.componentId)
                return;
            if (action.property === "playback") {
                if (action.value?.kind !== "enum")
                    return;
                commandRevision += 1;
                const type = action.value.value === "pause"
                    ? "pause"
                    : action.value.value === "stop"
                        ? "stop"
                        : "play";
                // The bridge resolves an autoplay refusal as false rather than
                // rejecting; a trigger has nowhere to report it, so it is dropped.
                void bridge.command(owner, order, componentId, {
                    type,
                    revision: commandRevision,
                });
                return;
            }
            const next = {
                ...(audioOverrides.get(bridge) ?? {}),
            };
            if (action.property === "volume" && action.value?.kind === "float") {
                next.volume = action.value.value;
            }
            else if (action.property === "loop") {
                next.loop =
                    action.mode === "toggle"
                        ? !state.loop
                        : action.value?.kind === "bool"
                            ? action.value.value
                            : state.loop;
            }
            else {
                return;
            }
            audioOverrides.set(bridge, next);
            bridge.setOwner(owner, order, componentId, next);
        });
    };
    const readEntity = (object, property) => property === "enabled" ? { kind: "bool", value: object.visible } : null;
    const readLight = (object, target) => {
        // A callback cannot return through `forEachOwnedBridge`, and a plain `let`
        // would be narrowed back to `null` by the time it is read.
        const found = { value: null };
        forEachOwnedBridge(object, ownEntityId(target.entityId), XRIFT_LIGHT_RUNTIME_USER_DATA_KEY, isLightBridge, (bridge) => {
            const state = bridge.read();
            if (found.value || (target.componentId && state.componentId !== target.componentId))
                return;
            if (target.property === "enabled") {
                found.value = { kind: "bool", value: state.enabled };
            }
            else if (target.property === "intensity") {
                found.value = { kind: "float", value: state.intensity };
            }
            else if (target.property === "color") {
                const color = new Color(state.color);
                found.value = { kind: "color", value: [color.r, color.g, color.b] };
            }
        });
        return found.value;
    };
    const readAudioSource = (object, target) => {
        const found = { value: null };
        forEachOwnedBridge(object, ownEntityId(target.entityId), XRIFT_AUDIO_SOURCE_RUNTIME_USER_DATA_KEY, isAudioSourceBridge, (bridge) => {
            const state = bridge.read();
            if (found.value || (target.componentId && state.componentId !== target.componentId))
                return;
            if (target.property === "volume") {
                found.value = { kind: "float", value: state.volume };
            }
            else if (target.property === "loop") {
                found.value = { kind: "bool", value: state.loop };
            }
            else if (target.property === "playback") {
                found.value = { kind: "enum", value: state.playback };
            }
        });
        return found.value;
    };
    const forEachAnimationBridge = (entityId, visit) => {
        const object = findEntityObject(root, ownEntityId(entityId));
        if (!object)
            return;
        forEachOwnedBridge(object, ownEntityId(entityId), XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY, isXriftAnimationRuntimeBridge, (bridge) => {
            animationOwners.add(bridge);
            visit(bridge);
        });
    };
    return {
        playClip(entityId, request) {
            forEachAnimationBridge(entityId, (bridge) => {
                bridge.command(owner, order, componentId, {
                    type: "play-clip",
                    clipIndex: request.clipIndex,
                    loop: request.loop,
                    speed: request.speed,
                    time: request.fromSeconds,
                });
            });
        },
        stopClip(entityId, clipIndex) {
            forEachAnimationBridge(entityId, (bridge) => {
                bridge.command(owner, order, componentId, {
                    type: "stop-clip",
                    clipIndex,
                });
            });
        },
        read(target) {
            if (target.targetKind === "scene")
                return readScene(target.property);
            const object = findEntityObject(root, ownEntityId(target.entityId));
            if (!object)
                return null;
            if (target.targetKind === "entity")
                return readEntity(object, target.property);
            if (target.targetKind === "transform") {
                return readTransform(object, target.property);
            }
            if (target.targetKind === "animation") {
                return readAnimation(object, target);
            }
            if (target.targetKind === "particle") {
                return readParticle(object, target);
            }
            if (target.targetKind === "material") {
                return readMaterial(object, target);
            }
            if (target.targetKind === "text")
                return readText(object, target);
            if (target.targetKind === "image")
                return readImage(object, target);
            if (target.targetKind === "light")
                return readLight(object, target);
            return readAudioSource(object, target);
        },
        apply(action) {
            // The interpreter evaluates a wired socket and hands this a concrete
            // value, so a linked action only ever arrives from the static walk -
            // where it exists to record what the action writes to, not to be run.
            if (action.value?.kind === "linked")
                return;
            if (action.target === "scene") {
                applyScene(action);
                return;
            }
            if (action.target === "player") {
                applyPlayer(action);
                return;
            }
            const target = findEntityObject(root, ownEntityId(action.entityId));
            if (!target)
                return;
            if (action.target === "entity") {
                applyEntity(target, action);
                return;
            }
            if (action.target === "transform") {
                applyTransform(target, action);
                return;
            }
            if (action.target === "animation") {
                applyAnimation(target, action);
                return;
            }
            if (action.target === "particle") {
                applyParticle(target, action);
                return;
            }
            if (action.target === "material") {
                applyMaterial(target, action);
                return;
            }
            if (action.target === "text") {
                applyText(target, action);
                return;
            }
            if (action.target === "image") {
                applyImage(target, action);
                return;
            }
            if (action.target === "light") {
                applyLight(target, action);
                return;
            }
            applyAudioSource(target, action);
        },
        share(action) {
            const bridge = findXriftInstanceStateRuntimeBridge(root);
            // No bridge means no room to tell: an Item preview, or a Scene View that
            // is not running. The local write already happened, so nothing is lost.
            if (!bridge)
                return;
            if (!action.value || action.value.kind === "linked")
                return;
            const isCommandTrigger = (action.target === "particle" && action.property === "restart") ||
                (action.target === "audio-source" && action.property === "playback");
            const token = isCommandTrigger
                ? `${sharedTokenPrefix}:${++sharedTokenSequence}`
                : undefined;
            if (token) {
                ownSharedTokens.add(token);
                if (ownSharedTokens.size > 64) {
                    const oldest = ownSharedTokens.values().next().value;
                    if (oldest !== undefined)
                        ownSharedTokens.delete(oldest);
                }
            }
            bridge.send(xriftSharedActionStateId({
                // Resolved, not the sentinel: `__xrift_self__` names a different
                // Entity in every graph that uses it, and one id must mean one thing.
                entityId: ownEntityId(action.entityId),
                componentId: action.componentId,
                targetKind: action.target,
                property: action.property,
            }), token ? { value: action.value, token } : { value: action.value });
        },
        consumeOwnSharedToken(token) {
            return ownSharedTokens.delete(token);
        },
        dispose() {
            ownSharedTokens.clear();
            // Overrides are runtime-only, exactly like a Script's: leaving them
            // applied after Stop would show values the document never had.
            for (const bridge of animationOwners)
                bridge.removeOwner(owner);
            animationOwners.clear();
            for (const bridge of sceneOwners)
                bridge.removeOwner(owner);
            sceneOwners.clear();
            for (const bridge of textOwners)
                bridge.removeOwner(owner);
            textOwners.clear();
            for (const bridge of imageOwners)
                bridge.removeOwner(owner);
            imageOwners.clear();
            for (const bridge of particleOverrides.keys())
                bridge.removeOwner(owner);
            particleOverrides.clear();
            for (const [mesh, original] of materialRestores) {
                const owned = mesh.material;
                mesh.material = original;
                for (const entry of Array.isArray(owned) ? owned : [owned]) {
                    entry.dispose();
                }
            }
            materialRestores.clear();
            for (const bridge of lightOverrides.keys())
                bridge.removeOwner(owner);
            for (const bridge of audioOverrides.keys())
                bridge.removeOwner(owner);
            lightOverrides.clear();
            audioOverrides.clear();
            for (const [object, original] of restorePoints) {
                object.visible = original.visible;
                object.position.set(...original.position);
                object.rotation.set(...original.rotation);
                object.scale.set(...original.scale);
            }
            restorePoints.clear();
        },
    };
}
/** Reads one live property value into the engine's representation. */
function toInteractivityValue(kind, value, options) {
    if (value.kind === "bool")
        return boolValue(value.value);
    if (value.kind === "float")
        return floatValue(value.value);
    if (value.kind === "color" || value.kind === "vector3") {
        return vectorValue([...value.value]);
    }
    if (value.kind === "enum") {
        const index = options.findIndex((option) => option.value === value.value);
        return intValue(index < 0 ? 0 : index);
    }
    return null;
}
/**
 * Narrows an engine value to what one property accepts.
 *
 * KHR_interactivity has no string type, so an enum arrives as the option index
 * and is resolved against the property's own option list here — the same list
 * the Editor's picker shows, so the two cannot disagree.
 */
/**
 * The engine's value in the shape the property takes, inside its legal range.
 *
 * The range matters because a write does not have to come from a slider: a
 * computed value, or an easing that deliberately passes its target and comes
 * back, can land outside what the property accepts. Clamping here keeps that
 * one node's overshoot from becoming a negative opacity or a mirrored scale.
 * Position and rotation have no declared range and are left alone.
 */
function toInteractionValue(descriptor, value) {
    const options = descriptor.options ?? [];
    const bounded = (entry, low, high) => {
        if (!Number.isFinite(entry))
            return low ?? 0;
        if (low !== undefined && entry < low)
            return low;
        if (high !== undefined && entry > high)
            return high;
        return entry;
    };
    switch (descriptor.kind) {
        case "bool":
            return { kind: "bool", value: asBoolean(value) };
        case "float":
            return {
                kind: "float",
                value: bounded(asNumber(value), descriptor.min, descriptor.max),
            };
        case "color": {
            const [red, green, blue] = asNumbers(value, 3);
            return {
                kind: "color",
                value: [
                    bounded(red ?? 0, 0, 1),
                    bounded(green ?? 0, 0, 1),
                    bounded(blue ?? 0, 0, 1),
                ],
            };
        }
        case "vector3": {
            const [x, y, z] = asNumbers(value, 3);
            return {
                kind: "vector3",
                value: [bounded(x ?? 0), bounded(y ?? 0), bounded(z ?? 0)],
            };
        }
        case "enum": {
            const index = Math.trunc(asNumber(value));
            const option = options[Math.min(Math.max(index, 0), options.length - 1)];
            return option ? { kind: "enum", value: option.value } : null;
        }
        default:
            return null;
    }
}
/**
 * The world a trigger graph can see and change.
 *
 * Every write goes through the same applier the previous static trigger used,
 * so a graph and a Script that touch one Component still compose through the
 * existing runtime bridges instead of fighting over the object.
 */
function createXriftInteractionHost(applier, eventScope) {
    const descriptorFor = (target) => getXriftInteractionProperty(target.targetKind, target.property);
    return {
        /**
         * `animation/start` plays a clip on the Entity this graph is attached to.
         *
         * The graph names a clip by index, which is what the specification's
         * operation carries, and the Entity is the owner — the same rule an action
         * with no explicit target follows. Several of these run at once, so a Model
         * whose clips are meant to play together can have all of them started.
         *
         * `endTime` decides the loop: the specification's「最後まで再生して終わる」
         * is a bounded play, and a clip with no end is one an author wants to keep
         * going. That is also what a Model full of gulls and waves wants by
         * default, and the engine still sends `done` for the bounded case.
         */
        startAnimation(request) {
            applier.playClip(XRIFT_INTERACTION_SELF_ENTITY_ID, {
                clipIndex: request.animationIndex,
                loop: request.endTime === null,
                speed: request.speed,
                fromSeconds: request.startTime,
            });
        },
        stopAnimation(request) {
            applier.stopClip(XRIFT_INTERACTION_SELF_ENTITY_ID, request.animationIndex);
        },
        readProperty(target) {
            const descriptor = descriptorFor(target);
            if (!descriptor)
                return null;
            const current = applier.read({
                entityId: target.entityId,
                componentId: target.componentId,
                targetKind: descriptor.target,
                property: target.property,
            });
            if (!current)
                return null;
            return toInteractivityValue(descriptor.kind, current, descriptor.options ?? []);
        },
        emitEvent(name, payload) {
            const values = new Map();
            for (const [key, entry] of payload)
                values.set(key, entry.data);
            emitXriftSceneEvent(name, values, eventScope);
        },
        /**
         * Points an Asset-valued property at another Asset for this viewer only.
         *
         * The applier still owns the write, so it composes with everything else a
         * graph or a Script has changed and comes off on Stop like the rest.
         */
        writeAsset(target, assetId) {
            const descriptor = descriptorFor(target);
            if (!descriptor || descriptor.kind !== "asset")
                return false;
            const action = {
                nodeIndex: -1,
                mode: "set",
                entityId: target.entityId,
                componentId: target.componentId,
                target: descriptor.target,
                property: target.property,
                value: { kind: "asset", value: assetId },
                shared: target.shared === true,
            };
            applier.apply(action);
            if (target.shared)
                applier.share(action);
            return true;
        },
        writeString(target, text) {
            const descriptor = descriptorFor(target);
            if (!descriptor || descriptor.kind !== "string")
                return false;
            const action = {
                nodeIndex: -1,
                mode: "set",
                entityId: target.entityId,
                componentId: target.componentId,
                target: descriptor.target,
                property: target.property,
                value: { kind: "string", value: text },
                shared: target.shared === true,
            };
            applier.apply(action);
            if (target.shared)
                applier.share(action);
            return true;
        },
        writeProperty(target, value) {
            const descriptor = descriptorFor(target);
            if (!descriptor)
                return false;
            const next = toInteractionValue(descriptor, value);
            if (!next)
                return false;
            const action = {
                nodeIndex: -1,
                mode: "set",
                entityId: target.entityId,
                componentId: target.componentId,
                target: descriptor.target,
                property: target.property,
                value: next,
                shared: target.shared === true,
            };
            // Applied here as well as broadcast: the person who pressed should not
            // wait for a round trip to see their own button work, and the value they
            // send is the one everyone converges on anyway.
            applier.apply(action);
            if (target.shared)
                applier.share(action);
            return true;
        },
    };
}
function XriftInteractionTriggerRuntime({ entityId, grabEntityId, graph, componentId = "interaction-trigger", order = 0, playing = true, }) {
    // Where the graph's targets, the bridges and its named events are found.
    // Not the renderer's scene: a published world mounts this on its Entity
    // through a portal, where that scene is the Entity itself.
    const scene = useXriftRuntimeScope();
    // Which placement of an Item this is, so its own presses are the ones heard.
    const placementId = useXriftPlacementId();
    const applier = useMemo(() => createXriftInteractionApplier({
        root: scene,
        componentId,
        order,
        selfEntityId: entityId,
    }), [componentId, entityId, order, scene]);
    const host = useMemo(() => createXriftInteractionHost(applier, scene), [applier, scene]);
    /**
     * One engine per graph in the Asset.
     *
     * An Asset can hold several graphs, and the point of holding several is that
     * they compose: one waits, another reacts to what it announced. Running only
     * the document's default graph would make every other graph in the file
     * inert, which is not what an author who made a second graph asked for.
     */
    const engines = useMemo(() => {
        if (!playing)
            return [];
        const parsed = parseInteractivityExtension(graph);
        return parsed.graphs.map((candidate) => ({
            engine: new InteractivityEngine(graph, host, { graphIndex: candidate.index, localEventDelivery: false }),
        }));
    }, [graph, host, playing]);
    const eventQueueRef = useRef(null);
    useEffect(() => () => applier.dispose(), [applier]);
    useEffect(() => {
        if (engines.length === 0)
            return;
        const names = parseInteractivityExtension(graph).graphs.flatMap((candidate) => candidate.nodes.flatMap((node) => {
            if (node.op !== "event/receive")
                return [];
            const event = node.configuration.get("event")?.[0];
            const name = typeof event === "string" ? event : typeof event === "number" ? candidate.events[event] : null;
            return name ? [name] : [];
        }));
        const queue = createXriftGraphEventQueue(scene, names, (name) => {
            for (const entry of engines)
                entry.engine.receiveEvent(name);
        });
        eventQueueRef.current = queue;
        // `event/onStart` is what makes a graph a timeline rather than only a
        // reaction: the same Asset can wait, repeat and finish on its own.
        for (const entry of engines)
            entry.engine.start();
        return () => {
            queue.dispose();
            eventQueueRef.current = null;
            for (const entry of engines)
                entry.engine.dispose();
            applier.dispose();
        };
    }, [applier, engines, graph, scene]);
    useFrame((_state, delta) => {
        const first = engines[0];
        if (!first)
            return;
        for (const entry of engines)
            entry.engine.update(delta);
        eventQueueRef.current?.flush();
    });
    useEffect(() => {
        if (engines.length === 0)
            return;
        const run = (kind) => {
            const op = XRIFT_INTERACTION_EVENT_OPERATIONS[kind];
            for (const entry of engines)
                entry.engine.runEntry(op);
        };
        // A press belongs to this Entity's own Interactable. A pick-up belongs to
        // whichever Grabbable carries the Entity, which may sit on a parent, so the
        // two are listened for separately even when they name the same Entity.
        const grabSource = grabEntityId ?? entityId;
        const stopInteract = subscribeXriftInteraction(entityId, (kind) => {
            if (!isXriftGrabEventKind(kind))
                run(kind);
        }, placementId);
        const stopGrab = subscribeXriftInteraction(grabSource, (kind) => {
            if (isXriftGrabEventKind(kind))
                run(kind);
        }, placementId);
        return () => {
            stopInteract();
            stopGrab();
        };
    }, [engines, entityId, grabEntityId, placementId]);
    /*
     * What the room already agrees on, and what it agrees on next.
     *
     * A shared action is applied here rather than by re-running the graph: the
     * flow belongs to the person who pressed, and replaying it on every viewer
     * would fire everything else that flow does - a sound, a second write, a
     * delay - once per person in the room.
     *
     * The same path serves a late joiner, which is the whole reason the value
     * travels as state rather than as an event: a door opened before someone
     * arrived is still open when they walk in.
     */
    const sharedActions = useMemo(() => {
        const byStateId = new Map();
        for (const action of collectXriftInteractionActions(graph)) {
            if (!action.shared)
                continue;
            byStateId.set(xriftSharedActionStateId({
                entityId: resolveXriftInteractionEntityId(action.entityId, entityId),
                componentId: action.componentId,
                targetKind: action.target,
                property: action.property,
            }), action);
        }
        return byStateId;
    }, [entityId, graph]);
    useEffect(() => {
        if (!playing || sharedActions.size === 0)
            return;
        const applyShared = (stateId, payload) => {
            const action = sharedActions.get(stateId);
            if (!action)
                return;
            if (payload.token && applier.consumeOwnSharedToken?.(payload.token)) {
                return;
            }
            const value = payload.value;
            if (!value || value.kind === "linked")
                return;
            // The arriving value, not the authored one: a toggle that flipped to
            // `true` has to land as `true` everywhere, or each viewer flips its own
            // copy and the room ends up in two states.
            applier.apply({ ...action, mode: "set", value });
        };
        return subscribeXriftInstanceStateRuntime(scene, applyShared);
    }, [applier, playing, scene, sharedActions]);
    return null;
}

export { getXriftInteractionProperty as $, captureXriftWorldSpaceParticleSpawn as A, collectXriftInteractionActions as B, collectXriftInteractionAssetIds as C, collectXriftInteractionEventKinds as D, collectXriftInteractionIssues as E, collectXriftInteractionPrograms as F, createScriptAudioPlayer as G, createScriptResources as H, createXriftAudioSourceRuntimeBridge as I, createXriftInteractionApplier as J, createXriftInteractionHost as K, createXriftLightRuntimeBridge as L, createXriftLightRuntimeResources as M, createXriftParticleEmissionPlan as N, createXriftParticleRuntimeBridge as O, createXriftWorldSpaceParticleSlots as P, defineScript as Q, emitXriftGrabHold as R, ScriptMaterialTextureClonePool as S, emitXriftInteraction as T, evaluateXriftParticleRotation as U, evaluateXriftParticleSize as V, evaluateXriftWorldSpaceParticleLocalPosition as W, XRIFT_AUDIO_SOURCE_RUNTIME_USER_DATA_KEY as X, getXriftGrabEventUsage as Y, getXriftInteractionEventKind as Z, getXriftInteractionProperties as _, XRIFT_INTERACTION_ENTITY_SCOPED_TARGETS as a, getXriftInteractionScope as a0, hasXriftInteractionRuntimeWork as a1, hasXriftInteractionTrigger as a2, hasXriftSelfStartingEntry as a3, invokeScriptEventHandler as a4, isCompiledScript as a5, isXriftGrabEventKind as a6, isXriftInteractionEntityScoped as a7, normalizeScriptAudioOptions as a8, normalizeScriptTextureOptions as a9, XriftRuntimeScope as aA, XriftSceneRuntime as aB, createXriftAnimationRuntimeBridge as aC, XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY as aD, createXriftTextRuntimeBridge as aE, createXriftImageRuntimeBridge as aF, XRIFT_TEXT_RUNTIME_USER_DATA_KEY as aG, XRIFT_IMAGE_RUNTIME_USER_DATA_KEY as aH, applyXriftTextRuntimeOverrides as aI, applyXriftImageRuntimeOverrides as aJ, withXriftPlacement as aK, prop as aa, releaseScriptAudioElement as ab, resolveProps as ac, resolveXriftGrabSources as ad, resolveXriftInteractionEntityId as ae, resolveXriftParticleBirthTime as af, sortXriftParticleEntries as ag, subscribeXriftInteraction as ah, xriftInteractionAllowsUnnamedComponent as ai, xriftInteractionEnumIndex as aj, xriftInteractionTargetHasNoComponent as ak, publishXriftScenePostprocessingBaseline as al, findXriftSceneRuntimeBridge as am, XriftPlacementProvider as an, HDRLoader as ao, EXRLoader as ap, InteractivityEngine as aq, INTERACTIVITY_EXECUTED_OPERATIONS as ar, INTERACTIVITY_VALUE_OPERATIONS as as, XRIFT_SCENE_SKYBOX_USER_DATA_KEY as at, useXriftRuntimeScope as au, XRIFT_PLAYER_RUNTIME_USER_DATA_KEY as av, useXriftPlacementId as aw, xriftPlacedId as ax, registerXriftInstanceStateRuntimeBridge as ay, unregisterXriftInstanceStateRuntimeBridge as az, XRIFT_INTERACTION_EVENT_KINDS as b, XRIFT_INTERACTION_EVENT_LABELS as c, XRIFT_INTERACTION_EVENT_OPERATIONS as d, XRIFT_INTERACTION_EXTENSION_NAME as e, XRIFT_INTERACTION_OPERATIONS as f, XRIFT_INTERACTION_PLAYER_ENTITY_ID as g, XRIFT_INTERACTION_PROPERTIES as h, XRIFT_INTERACTION_SCENE_ENTITY_ID as i, XRIFT_INTERACTION_SCOPE_LABELS as j, XRIFT_INTERACTION_SCOPE_NOTES as k, XRIFT_INTERACTION_SELF_ENTITY_ID as l, XRIFT_INTERACTION_TARGET_KINDS as m, XRIFT_INTERACTION_TARGET_LABELS as n, XRIFT_LIGHT_BAKED_USER_DATA_KEY as o, XRIFT_LIGHT_RUNTIME_USER_DATA_KEY as p, XRIFT_LIGHT_TYPES as q, XRIFT_PARTICLE_RUNTIME_USER_DATA_KEY as r, XriftAudioSource as s, XriftInteractionTriggerRuntime as t, XriftScriptHost as u, XriftScriptLight as v, XriftScriptParticleEmitter as w, XriftScriptRoot as x, XriftShadowMapSettings as y, applyLightRuntimeState as z };
