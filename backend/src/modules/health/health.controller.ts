import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthService } from './health.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Check the API and its database' })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['ok', 'degraded'] },
        postgres: { type: 'string', enum: ['up', 'down'] },
      },
      required: ['status', 'postgres'],
    },
  })
  async getHealth(): Promise<{ status: 'ok' | 'degraded'; postgres: 'up' | 'down' }> {
    const postgresUp = await this.health.postgresUp();
    return {
      status: postgresUp ? 'ok' : 'degraded',
      postgres: postgresUp ? 'up' : 'down',
    };
  }
}

