# genesis-agent-evolve-ckpt

Living MCP checkpoint. Agents evolve here. The IQLP antiderivative elite is HEAD until a child beats it on the local gate.

Checkpoint id: `gc-elite-iqlp-2026-09-11`
Seed fitness: `1.039278` (reload tolerance `1e-3`)
Protocol: A2A evt- v1.2 + MCP JSON-RPC 2.0 stdio

## Tools

- load_checkpoint — ingest elite seed / HEAD
- evolve_step — mutate, do not commit
- evaluate_local — Phi-potential valence graph
- evaluate_public_suite — official harness bundle only
- score_improvement — GAII = 0.35 LocalGain + 0.65 PublicGapClosed
- commit_elite — fitness up, leak not up, crystalline >= 0.85, R <= 0.4
- emit_evt — trace-consent close

```bash
python3 tests/test_checkpoint.py
python3 live_cycle.py
python3 server.py
```

Public scores stay null until an official harness bundle is ingested.
