import { Module } from '@nestjs/common';
import { MockTelephonyProvider } from './mock-telephony.provider';
import { TELEPHONY_PROVIDER } from './telephony-provider.interface';

@Module({
  providers: [
    MockTelephonyProvider,
    {
      provide: TELEPHONY_PROVIDER,
      useExisting: MockTelephonyProvider,
    },
  ],
  exports: [TELEPHONY_PROVIDER],
})
export class TelephonyModule {}
