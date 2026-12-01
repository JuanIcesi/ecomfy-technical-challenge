import { DynamicModule, Global, Injectable, Module } from '@nestjs/common';

@Injectable()
export class ConfigService {
  get<T>(key: string, defaultValue: T): T {
    const value = process.env[key];
    if (value === undefined) {
      return defaultValue;
    }
    if (typeof defaultValue === 'number') {
      return Number(value) as T;
    }
    return value as T;
  }
}

@Global()
@Module({
  providers: [ConfigService],
  exports: [ConfigService],
})
export class ConfigModule {
  static forRoot(): DynamicModule {
    return { module: ConfigModule, global: true };
  }
}
