import { Controller, Get, Param, ParseUUIDPipe, Res } from '@nestjs/common';
import { CallsService } from './calls.service';
import { CallOfferResponse, CallResponse } from './calls.types';

interface JsonResponse {
  json(body: CallResponse | null): unknown;
}

@Controller('agents')
export class AgentCallsController {
  constructor(private readonly callsService: CallsService) {}

  @Get(':id/offers')
  findOffers(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<CallOfferResponse[]> {
    return this.callsService.findPendingOffers(id);
  }

  @Get(':id/active-call')
  async findActiveCall(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Res() response: JsonResponse,
  ): Promise<unknown> {
    return response.json(await this.callsService.findActiveCall(id));
  }
}
