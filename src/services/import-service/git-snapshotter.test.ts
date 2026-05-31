import { describe, expect, it } from 'vitest';
import { GitSnapshotter, type CommandRunner } from './git-snapshotter.js';

class FakeCommandRunner implements CommandRunner {
  public readonly commands: Array<{ command: string; args: string[] }> = [];

  public async run(command: string, args: string[]): Promise<void> {
    this.commands.push({ command, args });
  }
}

describe('GitSnapshotter', () => {
  it('clones a Git URL into the project source snapshot path without hooks', async () => {
    const runner = new FakeCommandRunner();
    const snapshotter = new GitSnapshotter('C:/tmp/storage', runner);

    const snapshot = await snapshotter.cloneGitProject({
      projectId: 'project_123',
      url: 'https://github.com/example/project.git'
    });

    expect(snapshot.snapshotPath.replaceAll('\\', '/')).toBe('C:/tmp/storage/projects/project_123/source');
    expect(runner.commands).toEqual([
      {
        command: 'git',
        args: [
          '-c',
          'core.hooksPath=/dev/null',
          'clone',
          '--depth',
          '1',
          '--no-tags',
          'https://github.com/example/project.git',
          snapshot.snapshotPath
        ]
      }
    ]);
  });
});
