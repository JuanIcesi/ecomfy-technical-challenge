import type { OverviewMetrics } from '../types/calls';
import { apiRequest } from './api';

export function getOverviewMetrics(signal?: AbortSignal): Promise<OverviewMetrics> {
  return apiRequest<OverviewMetrics>('/metrics/overview', { signal });
}
