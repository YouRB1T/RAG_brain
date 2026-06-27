import { describe, expect, it } from 'vitest';
import { DeterministicPlantUmlRenderer } from './plantuml-renderer.js';

describe('DeterministicPlantUmlRenderer', () => {
  it('returns SVG for valid PlantUML source', async () => {
    const renderer = new DeterministicPlantUmlRenderer();
    const result = await renderer.render({
      title: 'Architecture',
      source: '@startuml\nactor User\ncomponent API\nUser --> API\n@enduml'
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.svg).toContain('<svg');
      expect(result.svg).toContain('Architecture');
    }
  });

  it('returns a failure note for invalid PlantUML source', async () => {
    const renderer = new DeterministicPlantUmlRenderer();
    const result = await renderer.render({
      title: 'Broken',
      source: 'actor User'
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('complete PlantUML');
    }
  });
});
