# Change Contract: Local Monitoring and PDF Diagrams

Date: 2026-06-27
Status: Completed
Owner: Codex + user

## Goal

Add local Grafana-based monitoring for the Docker Compose runtime and fix generated PDF diagrams so they are visibly readable in report documents.

## Scope

- Docker Compose optional `monitoring` profile.
- Prometheus, Grafana, cAdvisor, node-exporter, and NVIDIA DCGM exporter configuration.
- Grafana datasource and a starter system overview dashboard.
- README/operator instructions for starting and opening monitoring.
- Report-service PDF diagram rendering and tests.
- Runtime verification for monitoring endpoints and generated PDFs.

## Non-Goals

- No production security hardening in this slice.
- No Alertmanager, notifications, or long-term metrics storage.
- No OpenTelemetry instrumentation or per-route latency metrics in Node services.
- No frontend redesign.
- No change to the seven-document report set.

## Expected Behavior

- `docker compose --profile monitoring up -d ...` starts Grafana and Prometheus alongside the app.
- Grafana is available on `http://localhost:3001`.
- Prometheus is available on `http://localhost:9090`.
- Dashboards show container CPU/RAM, host CPU/RAM, and GPU metrics when DCGM exporter can access NVIDIA GPU data.
- Monitoring remains optional and does not start during normal `docker compose up` without the profile.
- Report PDFs show visible diagrams, not only hidden/near-invisible SVG data or tiny labels.

## Verification Plan

- Reproduce the PDF diagram visibility issue by rendering an existing generated PDF page to an image.
- Add a failing PDF renderer test for visible/native diagram rendering.
- Add monitoring Compose/provisioning files.
- Run `docker compose --profile monitoring config --quiet`.
- Start monitoring services and check Grafana/Prometheus health endpoints.
- Check Prometheus targets.
- Generate or render a PDF with diagrams and verify visible diagram pixels.
- Run focused tests and `npm run build`.

## Risks

- DCGM exporter requires a working NVIDIA runtime in Docker Desktop; without it the GPU panel may show no data.
- cAdvisor and node-exporter may expose different host-level detail on Docker Desktop/WSL than on a Linux server.
- Grafana provisioning JSON can be verbose and should stay minimal in this slice.

## Approval

Approved by user: yes
Approved at: 2026-06-27, user selected "Вариант 1" and requested fixing invisible PDF diagrams.

## Actual Changes

- Added optional Docker Compose `monitoring` profile services:
  - `prometheus` on `http://localhost:9090`;
  - `grafana` on `http://localhost:3001`;
  - `cadvisor` for container CPU/RAM/network metrics;
  - `node-exporter` for system CPU/RAM metrics;
  - `dcgm-exporter` for NVIDIA GPU metrics.
- Added Prometheus scrape config under `monitoring/prometheus/prometheus.yml`.
- Added Grafana datasource/dashboard provisioning under `monitoring/grafana/provisioning`.
- Added provisioned dashboard `Vibe RAG System Overview`.
- Added README instructions for starting and opening the monitoring profile.
- Pinned DCGM exporter to `nvcr.io/nvidia/k8s/dcgm-exporter:4.5.3-4.8.2-distroless` because the old `latest` image pulled `2.3.4-2.6.4` and failed on Docker Desktop/WSL with a missing `/sys/bus/pci/.../local_cpulist`.
- Fixed PDF diagram rendering:
  - deterministic PlantUML fallback SVGs are rendered as native PDFKit boxes, labels, and connector arrows;
  - general SVG fallback rendering is clipped to the diagram frame and uses `preserveAspectRatio: xMidYMid meet`.
- Added a regression test that fails when oversized SVG coordinates leak into the PDF stream.

## Verification Results

- Reproduced the PDF bug with the old renderer: focused test failed because the PDF stream contained raw `900 0 l` SVG coordinates.
- `npm test -- src/services/report-service/report-pdf-renderer.test.ts` passed with 3 tests.
- `npm run build` passed.
- `node -e "JSON.parse(...dashboard...)"` passed for the Grafana dashboard JSON.
- `docker compose --profile monitoring config --quiet` passed.
- `docker compose --profile monitoring up -d prometheus grafana cadvisor node-exporter dcgm-exporter` started the monitoring profile.
- `GET http://localhost:9090/-/ready` returned `Prometheus Server is Ready.`
- `GET http://localhost:3001/api/health` returned Grafana `database: ok`.
- Prometheus targets were all `up`: `prometheus`, `cadvisor`, `node-exporter`, and `dcgm-exporter`.
- Dashboard Prometheus queries returned data series for:
  - target health;
  - container CPU;
  - container memory;
  - system CPU;
  - system memory;
  - GPU utilization;
  - GPU memory;
  - GPU temperature.
- Rebuilt Docker `report-service` with the PDF fix.
- Generated fresh runtime report `report_32900d1e-81f7-499f-9960-ed7a2e15d925` for `project_86ffc496-7ecb-4351-9d2d-d2c166bdcd29`.
- Downloaded fresh `architecture.pdf` through the browser-facing API and rendered page 1 to PNG. Visual inspection confirmed the diagram is fully visible and text starts below the diagram.

## Deviations

- DCGM exporter could not use the initial `latest` tag in this Docker Desktop/WSL GPU runtime; the scope stayed the same, but the image was pinned to a working modern tag.
- node-exporter could not use Linux `rslave` mount propagation on this Docker Desktop runtime; the volume mount was changed from `/:/host:ro,rslave` to `/:/host:ro`.
- The PDF fix renders the deterministic fallback diagram format natively. External complex PlantUML CLI SVGs still use the SVG-to-PDF fallback, now clipped and aspect-fitted.
