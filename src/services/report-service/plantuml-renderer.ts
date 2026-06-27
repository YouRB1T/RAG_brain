import { spawn } from 'node:child_process';

export type PlantUmlRenderInput = {
  title: string;
  source: string;
};

export type PlantUmlRenderResult =
  | { ok: true; svg: string }
  | { ok: false; error: string };

export interface PlantUmlRenderer {
  render(input: PlantUmlRenderInput): Promise<PlantUmlRenderResult>;
}

export class DeterministicPlantUmlRenderer implements PlantUmlRenderer {
  public async render(input: PlantUmlRenderInput): Promise<PlantUmlRenderResult> {
    const validation = validatePlantUml(input.source);
    if (validation) {
      return { ok: false, error: validation };
    }

    return {
      ok: true,
      svg: renderSimpleSvg(input.title, input.source)
    };
  }
}

export class CliPlantUmlRenderer implements PlantUmlRenderer {
  public constructor(
    private readonly command: string,
    private readonly fallback: PlantUmlRenderer = new DeterministicPlantUmlRenderer()
  ) {}

  public async render(input: PlantUmlRenderInput): Promise<PlantUmlRenderResult> {
    const validation = validatePlantUml(input.source);
    if (validation) {
      return { ok: false, error: validation };
    }

    try {
      return await renderWithCli(this.command, input.source);
    } catch {
      return this.fallback.render(input);
    }
  }
}

function validatePlantUml(source: string): string | null {
  if (!source.includes('@startuml') || !source.includes('@enduml')) {
    return 'diagram is not complete PlantUML source';
  }

  return null;
}

function renderWithCli(command: string, source: string): Promise<PlantUmlRenderResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, ['-tsvg', '-pipe'], { stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks: Buffer[] = [];
    const errors: Buffer[] = [];

    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => errors.push(chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve({ ok: true, svg: Buffer.concat(chunks).toString('utf8') });
        return;
      }

      reject(new Error(Buffer.concat(errors).toString('utf8') || `plantuml exited with ${code}`));
    });

    child.stdin.end(source);
  });
}

function renderSimpleSvg(title: string, source: string): string {
  const labels = extractLabels(source).slice(0, 8);
  const width = 900;
  const height = 240 + labels.length * 58;
  const boxes = labels
    .map((label, index) => {
      const y = 120 + index * 58;
      return `<rect x="80" y="${y}" width="740" height="40" rx="8" fill="#eef6ff" stroke="#4f6f93"/><text x="450" y="${y + 25}" text-anchor="middle" font-family="Arial" font-size="16">${escapeXml(label)}</text>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#ffffff"/><text x="450" y="52" text-anchor="middle" font-family="Arial" font-size="24" font-weight="700">${escapeXml(title)}</text>${boxes}</svg>`;
}

function extractLabels(source: string): string[] {
  const matches = Array.from(source.matchAll(/(?:actor|component|database|queue|rectangle|participant)\s+"?([^"\n]+)"?/g));
  return matches.map((match) => match[1]?.trim()).filter((value): value is string => Boolean(value));
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}
