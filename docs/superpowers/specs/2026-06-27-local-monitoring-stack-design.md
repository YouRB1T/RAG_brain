# Local Monitoring Stack Design

Date: 2026-06-27
Status: Approved by user selecting option 1

## Goal

Add an optional local monitoring stack for the Docker Compose runtime and fix PDF diagram visibility so generated project documents show readable diagrams.

## Monitoring Scope

The first iteration is a local development profile, not a production-secured monitoring deployment.

Included:

- Grafana web UI for dashboards.
- Prometheus time-series storage and scraping.
- cAdvisor for per-container CPU, memory, network, and filesystem metrics.
- node-exporter for host-level CPU, memory, disk, and network metrics visible from the Linux container runtime.
- NVIDIA DCGM exporter for GPU utilization, memory, temperature, and power metrics when Docker Desktop exposes the NVIDIA runtime.
- A small system overview dashboard provisioned automatically in Grafana.

Excluded:

- Alertmanager, paging, long-term storage, TLS, auth hardening, and public production exposure.
- Code-level OpenTelemetry instrumentation in the Node services.
- Per-request latency dashboards unless service metrics endpoints are added later.

## Compose Design

Add a `monitoring` profile to the existing `docker-compose.yml`.

Services:

- `prometheus`: reads `monitoring/prometheus/prometheus.yml`, exposes `9090`, stores data in `vibe_prometheus`.
- `grafana`: reads provisioning files from `monitoring/grafana/provisioning`, exposes `3001`, stores data in `vibe_grafana`.
- `cadvisor`: scrapes Docker/container runtime data and exposes `8080` only inside the Compose network.
- `node-exporter`: exposes `9100` only inside the Compose network.
- `dcgm-exporter`: exposes `9400` only inside the Compose network and uses `gpus: all`.

Grafana datasource:

- `Prometheus` at `http://prometheus:9090`.

Dashboard:

- "Vibe RAG System Overview".
- Panels for container CPU, container memory, host CPU, host memory, GPU utilization, GPU memory, and basic monitoring target health.

## PDF Diagram Fix Design

Root cause must be verified before fixing. The expected robust fix is to avoid relying on complex SVG-to-PDF conversion for PlantUML-like diagrams and render a simple native PDF diagram from semantic nodes/edges when possible.

The PDF renderer should still accept SVG strings, but generated report diagrams should become visible using deterministic diagram metadata:

- Diagram title.
- Nodes.
- Edges.
- Native PDF boxes, labels, and connector lines.

This keeps diagrams readable even when SVG text or path conversion is unreliable.

## Verification

- `docker compose --profile monitoring config --quiet`.
- `docker compose --profile monitoring up -d prometheus grafana cadvisor node-exporter dcgm-exporter`.
- `GET http://localhost:9090/-/ready`.
- `GET http://localhost:3001/api/health`.
- Prometheus target API shows expected monitoring targets.
- Focused report PDF renderer tests include a visual-structure regression for native diagram rendering.
- Runtime report PDF is rendered to an image and inspected for non-white diagram pixels.
