import { simpleGit, SimpleGit } from 'simple-git';
import { NcryptConfig } from '../config.js';

export class GitManager {
  private git: SimpleGit;
  private config: NcryptConfig;

  constructor(cwd: string, config: NcryptConfig) {
    this.git = simpleGit(cwd);
    this.config = config;
  }

  /** Stage, commit, and optionally push changes to .ncrypt/ */
  async commitAndPush(message: string, paths: string[]): Promise<void> {
    if (!this.config.auto_commit) return;

    await this.git.add(paths);
    await this.git.commit(message);

    if (this.config.auto_push) {
      try {
        await this.git.push();
      } catch (err) {
        console.error('Warning: git push failed:', (err as Error).message);
        console.error('Changes are committed locally. Push manually when ready.');
      }
    }
  }

  /** Check if we're in a git repository */
  async isRepo(): Promise<boolean> {
    try {
      await this.git.status();
      return true;
    } catch {
      return false;
    }
  }
}
