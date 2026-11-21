import type { Logger } from 'pino';
import { logEvent } from '../core/logger';

type CleanupTask = {
  name: string;
  run: () => void | Promise<void>;
};

export class CleanupRegistry {
  private readonly tasks: CleanupTask[] = [];

  constructor(private readonly logger?: Logger) {}

  register(name: string, run: () => void | Promise<void>): void {
    this.tasks.push({ name, run });
  }

  async run(): Promise<string[]> {
    const executed: string[] = [];
    while (this.tasks.length > 0) {
      const task = this.tasks.pop() as CleanupTask;
      try {
        await task.run();
        executed.push(task.name);
        if (this.logger) {
          logEvent(this.logger, 'cleanup', {
            task: task.name,
            outcome: 'passed',
          });
        }
      } catch (error) {
        if (this.logger) {
          logEvent(this.logger, 'cleanup', {
            task: task.name,
            outcome: 'failed',
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }
    return executed;
  }
}
