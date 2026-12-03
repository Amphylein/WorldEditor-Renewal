# Amphy World Editor — agent entry point

Work on main, the consolidated WorldEditor development branch, per the owner's
2026-12-03 integration request. Original WorldEditor Renewal baseline
558266a662228a32ec325b72fd57db23c21b050d. Keep upstream and accepted baseline refs unchanged.
Read docs/MAIN_INTEGRATION.md first. Fetch current main before every change;
coordinate shared files and integrate small reviewable commits without force-push.
Do not restage or replace the user's private local source checkout.

Read README_AMPHY.md, docs/ROADMAP.md, docs/MAP_AND_PHYSICS.md,
docs/QUEST_AREAS_AND_MCP.md docs/W4_PROGRESS.md and docs/W5_W7_PROGRESS.md before editing. Inspect the actual source and
current HEAD; documentation is not evidence that a proposed feature exists.

## Boundaries
- Public fork: preserve GPLv3 license file and original attribution. Verify
  provenance and distribution rights separately for the underlying game code,
  bundled DLLs and private client libraries. Do not copy private game source,
  SDK binaries, assets, credentials, private logs or local absolute paths here.
  Local development and distribution are distinct. A process boundary is an
  architectural choice, not an automatic legal determination.
- Do not modify the active private game repo/branch. Use an isolated local
  client checkout and authorized local dependencies. No deployment.
- Keep existing legacy map workflows until tested. No silent fallbacks on 3D maps.
- Retain the shared AMPHYCOL codec and Jolt controller; do not implement
  competing physics in the editor. Use explicit map-local centimetres/Z-up
  and a single transform for render and collision.
- GUI, CLI and eventual MCP tools must route through the same validated,
  undoable commands. Never allow arbitrary file writes or code execution
  through map/effect commands. No live server access.
- Do not run loaded quest scripts in the editor. Show diffs, compile/test in
  an isolated environment, require explicit approval for external changes.
- Record exact commands, tests, OS/toolchain, commit and remaining blockers.
  Distinguish source checks, synthetic tests, native build, GUI and real
  server acceptance. No claim of production readiness from a preflight.

Proceed W1 onward in dependency order. Native build failures are a gate,
not permission to rewrite the whole editor. Commit small reviewable changes.
