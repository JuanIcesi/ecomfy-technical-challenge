import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import { AgentCallActionDto } from './dto/agent-call-action.dto';
import { IncomingCallDto } from './dto/incoming-call.dto';
import { CallsService } from './calls.service';
import { CallEventResponse, CallResponse } from './calls.types';

interface StatusResponse {
  status(statusCode: number): unknown;
}

@Controller('calls')
export class CallsController {
  constructor(private readonly callsService: CallsService) {}

  @Post('incoming')
  async incoming(
    @Body() dto: IncomingCallDto,
    @Res({ passthrough: true }) response: StatusResponse,
  ): Promise<{ duplicate: boolean; call: CallResponse }> {
    const result = await this.callsService.incoming(dto);
    response.status(
      result.duplicate ? HttpStatus.OK : HttpStatus.CREATED,
    );
    return { duplicate: result.duplicate, call: result.call };
  }

  @Get()
  findAll(): Promise<CallResponse[]> {
    return this.callsService.findAll();
  }

  @Get(':id/events')
  findEvents(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<CallEventResponse[]> {
    return this.callsService.findEvents(id);
  }

  @Get(':id')
  findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<CallResponse> {
    return this.callsService.findOne(id);
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  accept(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: AgentCallActionDto,
  ): Promise<CallResponse> {
    return this.callsService.accept(id, dto.agentId);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  reject(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: AgentCallActionDto,
  ): Promise<CallResponse> {
    return this.callsService.reject(id, dto.agentId);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<CallResponse> {
    return this.callsService.cancel(id);
  }

  @Post(':id/end')
  @HttpCode(HttpStatus.OK)
  end(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: AgentCallActionDto,
  ): Promise<CallResponse> {
    return this.callsService.end(id, dto.agentId);
  }
}
