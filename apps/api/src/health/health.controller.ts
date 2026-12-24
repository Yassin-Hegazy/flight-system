import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { HealthResponseDto, LivenessResponseDto } from './health-response.dto';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  @ApiOperation({ summary: 'Check that the API is up and can reach its database' })
  @ApiOkResponse({
    type: HealthResponseDto,
    description: 'Always 200; database says whether it answered.',
  })
  async check(): Promise<HealthResponseDto> {
    const connected = await this.isDatabaseConnected();
    return { status: 'ok', database: connected ? 'connected' : 'disconnected' };
  }

  @Get('live')
  @SkipThrottle({ visitor: true, route: true })
  @ApiOperation({
    summary: 'Check that the API is up, without asking the database',
    description: 'For the host, which asks every few seconds and would keep the database awake.',
  })
  @ApiOkResponse({ type: LivenessResponseDto })
  live(): LivenessResponseDto {
    return { status: 'ok' };
  }

  private async isDatabaseConnected(): Promise<boolean> {
    if (!this.dataSource.isInitialized) {
      return false;
    }
    try {
      await this.dataSource.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }
}
