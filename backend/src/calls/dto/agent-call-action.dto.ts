import { IsUUID } from 'class-validator';

export class AgentCallActionDto {
  @IsUUID('4')
  agentId!: string;
}
