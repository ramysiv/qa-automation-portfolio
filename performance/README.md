# Performance tests (k6)

`load-test.js` exercises the public JSONPlaceholder API with three load profiles
(`smoke`, `load`, `stress`) and enforces SLO-style **thresholds**:

| Metric                            | Threshold                   |
| --------------------------------- | --------------------------- |
| `http_req_failed`                 | rate < 1%                   |
| `checks`                          | rate > 99%                  |
| `http_req_duration`               | p95 < 800 ms, p99 < 1500 ms |
| `http_req_duration{endpoint:...}` | per-endpoint p95            |

If any threshold is breached, k6 exits with a non-zero code → the CI job fails.

```bash
# install: https://grafana.com/docs/k6/latest/set-up/install-k6/
k6 run performance/load-test.js                                # smoke (15s, 1 VU)
k6 run -e PROFILE=load performance/load-test.js                # 10 VUs, ~70s
k6 run -e PROFILE=stress performance/load-test.js              # up to 25 VUs
k6 run -e BASE_URL=https://staging.example.com performance/load-test.js

# Docker (no local install)
docker run --rm -i -v "$PWD:/work" -w /work grafana/k6 run performance/load-test.js
```

> Be a good citizen: this targets a free public demo API. Use `load`/`stress` against
> your own environment when possible.
