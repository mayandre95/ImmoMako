import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { assertJwtSecret } from './lib/jwt-secret';
import { createOpenApiDocument } from './lib/openapi';

async function bootstrap() {
  assertJwtSecret();
  const app = await NestFactory.create(AppModule);
  app.use(cookieParser());
  // The terms of use of DVF (French sales data) forbid indexing by search engines.
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    next();
  });
  app.enableCors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
    credentials: true,
  });

  SwaggerModule.setup('docs', app, createOpenApiDocument(app));

  await app.listen(process.env.PORT ?? 3001);
}
bootstrap();
