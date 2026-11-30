import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateAgentDto } from './create-agent.dto';

describe('CreateAgentDto', () => {
  it('rejects an invalid email', async () => {
    const dto = plainToInstance(CreateAgentDto, {
      name: 'James Wilson',
      email: 'invalid-email',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'email')).toBe(true);
  });

  it('rejects an invalid status', async () => {
    const dto = plainToInstance(CreateAgentDto, {
      name: 'James Wilson',
      email: 'james.wilson@example.com',
      status: 'ON_BREAK',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'status')).toBe(true);
  });
});
