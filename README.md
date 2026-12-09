# Kairos 3.2 project page

A static site with no build step. To preview it, open `index.html` directly, or run:

    python3 -m http.server 8765    # then http://127.0.0.1:8765

## Page structure
- **Hero**
  - Title, tagline and SOTA line.
  - Right panel: an illustrative planner ⇄ executor loop (paper Fig. 1b), not a log.
  - Wall of 28 different real-robot tasks, plus the key numbers.
- **tl;dr**
- **01 steerability**: the problem, why steerability must be scaled in, the two challenges (understanding & execution), instruction trees (01.1, interactive demo), dual action supervision & OmniUAS matrix (01.2), and the animated 200K-h data-engine diagram (01.3, replaces paper Fig. 5).
- **02 latent2real**: nested MoT-in-MoT Dual-FFN architecture and animated inference diagram (`static/arch.js`), playing one control cycle in 4 phases: encode → foresee (one Video DiT pass, K/V cached) → act (K = 5 joint co-denoising steps) → execute (real actions only).
- **03 scaling**: open-loop multi-granularity MAE summary, closed-loop G1 scaling charts, OOD (Table 2), zero-shot (Table 3), and ICL with human demonstrations (Table 4).
- **04 demos**: gallery with autoplaying 480×270 previews right after the G1 scaling results; the full clip opens in a dialog.
- **05 agent**: sparse-intervention JiL synergy, the steak→faucet instruction switch (paper Fig. 22), and manipulation benchmarks (Table 6 excerpt + labeled bars).
- **06 world model**: animated self-evolution loop, WorldFailBench (Table 7), RoboTwin 2.0 self-evolution (Table 8), PAI-Bench-G embodied video generation (Table 5), and 3 side-by-side Kairos 3.2 (4B) vs. PF-Cosmos (16B) video comparisons (`static/gen/`).
- **07 ablations** (Tables 9–11, grouped into understanding & execution), then BibTeX.

## Media
| Folder | Contents | How it was generated |
|---|---|---|
| `static/videos/`, `static/posters/` | Original real-robot clips and posters | From the demo gallery |
| `static/previews/` | Real-time, full-length 480×270 previews for the gallery cards | `/tmp/kw/make_tiles6.py previews` |
| `static/tiles/` | Hero wall: 28 tasks, workspace-cropped 512×288, real-time and full-length, listed in `tiles.js` (ordered contiguously: seen → zero-shot → icl) | `/tmp/kw/make_tiles6.py tiles` |
| `static/sim/` | RoboCasa instruction-switch rollout, 2048×1024 original plus a 1280 web version | — |
| `static/figures/` | Figures cropped from the paper | — |

## Before publishing
- Code, HF and ModelScope links follow the paper's front page. The code links point to `github.com/kairos-agi/kairos32`; the ModelScope collection is unverified.
- The "ACE Robotics" credit appears only in the paper's logo; confirm it.
