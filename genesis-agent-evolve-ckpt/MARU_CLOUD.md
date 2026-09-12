# maru-cloud-gate

Cloudflare Worker implementing the maru skill hook for the living checkpoint.

- URL: https://maru-cloud-gate.iholt.workers.dev
- Health: /health
- Score: POST /score {risk_R, leak_increased, harness_mismatch, aggregator_paste}
- Reframe: POST /reframe — if R>0.4 or no-win, emit #!nox evt-
- Checkpoint pin: https://genesis-agent-evolve-ckpt.iholt.workers.dev/head

Gcloud connector: auth unavailable this session (Transport Auth required).
Com: no generic HTTP toolkit connected; Vision list-projects is the wrong product and has no active connection.
