import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { CallsService } from './calls.service';

@Injectable()
export class CallsProcessor implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly logger = new Logger(CallsProcessor.name);

  constructor(private readonly callsService: CallsService) {}

  onModuleInit(): void {
    if (process.env.DISABLE_CALL_PROCESSOR === 'true') {
      return;
    }
    this.timer = setInterval(() => this.scheduleProcess(), 250);
    this.timer.unref();
    this.scheduleProcess();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  async process(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      await this.callsService.processExpiredCalls();
      await this.callsService.processPendingConnections();
    } finally {
      this.running = false;
    }
  }

  private scheduleProcess(): void {
    void this.process().catch(() => {
      this.logger.error('Call processor iteration failed');
    });
  }
}
