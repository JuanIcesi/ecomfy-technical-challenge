export interface TelephonyProvider {
  connect(callId: string, agentId: string): Promise<void>;
  cancel(callId: string): Promise<void>;
  end(callId: string): Promise<void>;
}

export const TELEPHONY_PROVIDER = Symbol('TELEPHONY_PROVIDER');
