# Project Document PDF Package Design

Date: 2026-06-27
Status: Approved for planning

## Goal

Generate a package of seven project documentation PDFs for each indexed project and show them on the web UI as links that open in separate browser tabs.

The documents are written primarily for a customer, with enough technical detail for a developer to understand architecture, data, APIs, deployment, and risks.

## Document Set

The platform generates exactly these seven PDF documents:

1. `overview.pdf` - general project description.
2. `functional-flow.pdf` - functional scenarios and business workflows.
3. `architecture.pdf` - system architecture with rendered PlantUML diagrams.
4. `data-models.pdf` - data entities, schemas, DTOs, types, structs, and relationships.
5. `api-integrations.pdf` - APIs, queues, external services, request/response contracts, and integration points.
6. `deployment-operations.pdf` - launch, Docker, environment variables, ports, health checks, and operational notes.
7. `risks-unknowns.pdf` - risks, weak evidence, unclear areas, and manual-check recommendations.

There is no separate "code map" document. Code snippets appear only as evidence inside the relevant document.

## Evidence Rules

Generated documents must not paste whole classes or whole files. Evidence should be compact:

- file path;
- line range;
- language when known;
- short code/text excerpt from the retrieved chunk;
- short explanation of why the excerpt matters.

The report generator should cap each evidence excerpt to a small, readable size so PDFs stay customer-friendly.

## Language Neutrality

The documentation must work for projects in different languages. It should rely on generic repository signals first:

- README and documentation files;
- package/build/config files;
- entrypoints such as `main`, `index`, `app`, `server`;
- route, handler, page, controller, command, or endpoint files;
- model, entity, schema, DTO, interface, type, struct, dataclass, ORM, or migration files;
- service, use-case, domain, worker, queue, and integration files;
- tests and examples;
- Docker, deployment, CI, and environment files.

Language-specific keywords are allowed only as retrieval hints, not as a Java-only assumption.

## PlantUML Diagrams

Architecture and functional-flow documents should embed rendered PlantUML diagrams as images, not PlantUML source text.

Minimum diagram targets:

- component or container architecture;
- import/indexing/report sequence;
- deployment/runtime topology.

If the generator cannot render a diagram, the PDF should still be produced and should include a clear "diagram unavailable" note rather than failing the whole report.

## Storage And URLs

Generated PDF files are stored under the configured local storage root:

`<STORAGE_ROOT>/reports/<projectId>/<reportId>/<document-key>.pdf`

The public API exposes browser-openable links, for example:

`/api/projects/:projectId/reports/:reportId/documents/architecture.pdf`

The frontend renders a "Project documents" section with seven document cards. Each card links to its PDF with `target="_blank"`.

## Data Flow

1. The user clicks "Generate documents".
2. API Gateway creates a report job through report-service.
3. Report-service retrieves evidence through retrieval-service/RAG.
4. Report-service builds markdown-like source content for each document.
5. Report-service renders PlantUML diagrams to images where needed.
6. Report-service renders each document to PDF and saves files under `STORAGE_ROOT`.
7. Report-service stores document metadata and evidence in Postgres.
8. API Gateway returns document links to the frontend.
9. The frontend opens PDF documents in separate tabs through the API Gateway file endpoint.

## Error Handling

- If one document fails, the report should expose the failed document status while keeping successful PDFs available.
- If PlantUML rendering fails, the document should contain a fallback note.
- If no evidence is available for a document, the PDF should still be generated with an explicit "not enough indexed evidence" section.
- If a requested PDF does not exist, the API returns `404`.

## Non-Goals

- No separate code-map PDF.
- No full source-code dump.
- No Java-only report logic.
- No browser-side PDF generation.
- No hosted object storage implementation in this slice; local storage links are enough.
