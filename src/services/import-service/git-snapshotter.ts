import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

export type CloneGitProjectInput = {
  projectId: string;
  url: string;
};

export type GitSnapshot = {
  snapshotPath: string;
};

export type CommandRunner = {
  run(command: string, args: string[]): Promise<void>;
};

export class SpawnCommandRunner implements CommandRunner {
  public async run(command: string, args: string[]): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(command, args, {
        stdio: 'ignore',
        windowsHide: true
      });

      child.on('error', reject);
      child.on('exit', (code) => {
        if (code === 0) {
          resolve();
          return;
        }

        reject(new Error(`${command} exited with code ${code}`));
      });
    });
  }
}

export class GitSnapshotter {
  public constructor(
    private readonly storageRoot: string,
    private readonly commandRunner: CommandRunner = new SpawnCommandRunner()
  ) {}

  public async cloneGitProject(input: CloneGitProjectInput): Promise<GitSnapshot> {
    const projectRoot = path.join(this.storageRoot, 'projects', input.projectId);
    const snapshotPath = path.join(projectRoot, 'source');

    await mkdir(projectRoot, { recursive: true });
    await this.commandRunner.run('git', [
      '-c',
      'core.hooksPath=/dev/null',
      'clone',
      '--depth',
      '1',
      '--no-tags',
      input.url,
      snapshotPath
    ]);

    return { snapshotPath };
  }
}
