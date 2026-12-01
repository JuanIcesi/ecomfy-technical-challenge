import { IsNotEmpty, IsPhoneNumber, IsString, IsUUID } from 'class-validator';

export class IncomingCallDto {
  @IsUUID('4')
  externalEventId!: string;

  @IsUUID('4')
  externalCallId!: string;

  @IsPhoneNumber()
  originNumber!: string;

  @IsUUID('4')
  campaignId!: string;

  @IsUUID('4')
  productId!: string;
}
