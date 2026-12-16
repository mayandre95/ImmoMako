import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import YAML from 'yaml';
import { AppModule } from '../app.module';
import { createOpenApiDocument } from '../lib/openapi';

async function main() {
  // Create app without listening on a port (pure in-memory bootstrap).
  const app = await NestFactory.create(AppModule, { logger: false });

  const outYaml = join(process.cwd(), 'openapi.yaml');

  const yaml = YAML.stringify(createOpenApiDocument(app), { aliasDuplicateObjects: false });
  await writeFile(outYaml, yaml, 'utf-8');

  await app.close();
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exitCode = 1;
});

