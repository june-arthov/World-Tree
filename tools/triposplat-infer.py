#!/usr/bin/env python3
"""triposplat-infer.py — reference self-host inference for the forge B/C backends.

One-shot image -> gaussian splat, speaking the SAME contract the forge POSTs to
(server/services/triposplat.js -> custom-gpu / mjolnir-worker). The worker
(tools/triposplat-worker.js) shells out to this script.

Setup (once, on a CUDA box):
    git clone https://huggingface.co/spaces/VAST-AI/TripoSplat
    pip install -r requirements.txt
    # weights auto-download to ckpts/ on first run (snapshot_download), or pre-fetch:
    #   huggingface-cli download VAST-AI/TripoSplat --local-dir ckpts

Then point the forge at the worker:  TRIPOSPLAT_CUSTOM_URL=http://<box>:8787/generate

This mirrors the upstream app.py `_run_pipeline` (verified against source) minus
gradio: same 5 checkpoint paths, same `run()` signature + defaults.
"""
import argparse
import json
from pathlib import Path


def main():
    ap = argparse.ArgumentParser(description="image -> gaussian splat (TripoSplat self-host)")
    ap.add_argument("--image", required=True)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--steps", type=int, default=20)
    ap.add_argument("--guidance-scale", type=float, default=3.0)
    ap.add_argument("--shift", type=float, default=3.0)
    ap.add_argument("--num-gaussians", type=int, default=262144)
    ap.add_argument("--erode-radius", type=int, default=1)
    ap.add_argument("--output-format", default="ply", choices=["ply", "splat"])
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--ckpt-dir", default="ckpts")
    ap.add_argument("--device", default="cuda")
    a = ap.parse_args()

    # heavy imports deferred so `--help` and arg errors stay instant
    from triposplat import TripoSplatPipeline

    ck = Path(a.ckpt_dir)
    pipe = TripoSplatPipeline(
        ckpt_path=str(ck / "diffusion_models" / "triposplat_fp16.safetensors"),
        decoder_path=str(ck / "vae" / "triposplat_vae_decoder_fp16.safetensors"),
        dinov3_path=str(ck / "clip_vision" / "dino_v3_vit_h.safetensors"),
        flux2_vae_encoder_path=str(ck / "vae" / "flux2-vae.safetensors"),
        rmbg_path=str(ck / "background_removal" / "birefnet.safetensors"),
        device=a.device,
    )

    gaussian, _prepared = pipe.run(
        a.image,
        seed=a.seed,
        steps=a.steps,
        guidance_scale=a.guidance_scale,
        shift=a.shift,
        num_gaussians=a.num_gaussians,
        erode_radius=a.erode_radius,
    )

    out = Path(a.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    gaussian.save_ply(str(out / "out.ply"))
    if a.output_format == "splat":
        gaussian.save_splat(str(out / "out.splat"))

    count = int(gaussian.get_xyz.shape[0])
    # single JSON line on stdout = the worker reads count/format from it
    print(json.dumps({"ok": True, "count": count, "format": a.output_format}))


if __name__ == "__main__":
    main()
