import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('meta')
@Controller()
export class AppController {
  @Get()
  @ApiOperation({ summary: 'Name and status of the API' })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        status: { type: 'string' },
      },
      required: ['name', 'status'],
    },
  })
  getRoot(): { name: string; status: string } {
    return { name: 'immomako-backend', status: 'ok' };
  }
}
