import { Injectable } from '@nestjs/common';
import { TelephonyProvider } from './telephony-provider.interface';

@Injectable()
export class MockTelephonyProvider implements TelephonyProvider {
  async connect(_callId: string, _agentId: string): Promise<void> {}

  async cancel(_callId: string): Promise<void> {}

  async end(_callId: string): Promise<void> {}
}
