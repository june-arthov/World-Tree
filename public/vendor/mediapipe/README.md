# vendored MediaPipe — why these 26 MB are in the repo

Hand tracking for `public/barehands/`. Upstream loads these from `cdn.jsdelivr.net` and
`storage.googleapis.com` on every cold start; they are vendored here instead.

| file | source |
|---|---|
| `vision_bundle.mjs` | `@mediapipe/tasks-vision@0.10.14` |
| `wasm/vision_wasm_internal.*` | same package, `/wasm` |
| `wasm/vision_wasm_nosimd_internal.*` | same — **the fallback for devices without WASM SIMD** |
| `models/hand_landmarker.task` | `mediapipe-models/hand_landmarker/float16/1` |

**Why vendored:** 7.46 MB of the original load was a **Google-hosted** model fetched every
cold start. The North Star of this project is digital sovereignty; a hand that only works
while two CDNs are reachable is not sovereign. Apache-2.0 upstream (Google/MediaPipe).

**Why both wasm variants**, at 9 MB each: MediaPipe picks SIMD or no-SIMD by capability.
Shipping only the SIMD build would silently break older devices — the failure would look
like "hand tracking just doesn't work on my phone" with nothing in the console to explain
it. Absent-stays-absent applies to hardware too.

**Compression matters here and nearly bit us.** nginx's `gzip_types` did NOT include
`application/wasm`, so serving this locally would have shipped **9.0 MB uncompressed where
the CDN sent 2.7 MB** — vendoring would have been a 3.3x regression while looking like a
win. `application/wasm` was added to `/etc/nginx/nginx.conf` (backed up first); verified
`content-encoding: gzip` on the live response.

`.task` is served uncompressed (7.5 MB → 5.6 MB gzipped, and Google served it uncompressed
too) so this is at parity rather than a regression.
