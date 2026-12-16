import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { AUTH_COOKIE_NAME } from './auth-token';

/** Shared by the live /docs page and the exported openapi.yaml, so both always match. */
export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('ImmoMako API')
    .setDescription('API on top of dbt marts from data_platform.')
    .setVersion('1.0.0')
    .addCookieAuth(AUTH_COOKIE_NAME)
    .addTag('stats', 'Prices, ranking and scores by commune')
    .addTag('locations', 'Regions, departments and communes')
    .addTag('transactions', 'Sales (DVF)')
    .addTag('equipment', 'Everyday services (BPE)')
    .addTag('map', 'Points shown on the map')
    .addTag('auth', 'Accounts, settings and search preferences')
    .addTag('health', 'Service status')
    .build();
  return SwaggerModule.createDocument(app, config);
}
