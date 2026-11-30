type Listener = (...arguments_: never[]) => void;

export class FakeSocket {
  private listeners = new Map<string, Set<Listener>>();
  joinAcknowledgement: { ok: boolean; message?: string } = { ok: true };
  joinCount = 0;
  disconnectCount = 0;

  on(event: string, listener: Listener): this {
    const listeners = this.listeners.get(event) ?? new Set<Listener>();
    listeners.add(listener);
    this.listeners.set(event, listeners);
    return this;
  }

  emit(
    event: string,
    _payload: unknown,
    acknowledgement?: (response: { ok: boolean; message?: string }) => void,
  ): this {
    if (event === 'agent:join') {
      this.joinCount += 1;
      acknowledgement?.(this.joinAcknowledgement);
    }
    return this;
  }

  connect(): this {
    queueMicrotask(() => this.trigger('connect'));
    return this;
  }

  disconnect(): this {
    this.disconnectCount += 1;
    return this;
  }

  removeAllListeners(): this {
    this.listeners.clear();
    return this;
  }

  trigger(event: string, payload?: unknown): void {
    this.listeners.get(event)?.forEach((listener) => listener(payload as never));
  }

  listenerCount(event: string): number {
    return this.listeners.get(event)?.size ?? 0;
  }
}
