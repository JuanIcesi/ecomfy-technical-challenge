export type AgentStatus = 'AVAILABLE' | 'BUSY' | 'OFFLINE';

export interface HealthResponse {
  status: 'ok' | 'error';
  database: 'connected' | 'disconnected';
}

export type SystemStatus =
  | 'checking'
  | 'operational'
  | 'database-unavailable'
  | 'backend-unavailable';
