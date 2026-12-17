import { config } from 'dotenv';
import { resolve } from 'path';

// Load .env from root directory
if (process.env.NODE_ENV !== 'test') config({ path: resolve(__dirname, '../../../.env') });

// Construct DATABASE_URL if not set (for local development)
if (!process.env.DATABASE_URL && process.env.POSTGRES_PASSWORD) {
  process.env.DATABASE_URL = `postgresql://postgres:${process.env.POSTGRES_PASSWORD}@localhost:5432/remote_jobs`;
}

import { AuthService } from './auth/auth.service';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.setGlobalPrefix('api');
  
  // CORS: Only allow requests from our frontend
  app.enableCors({
    origin: [
      'http://localhost:3000',
      'https://remotecn.com',
      'https://www.remotecn.com',
    ],
    methods: ['GET', 'POST'],
    credentials: true,
  });
  // Register before Nest's JSON parser so Better Auth can consume the body.
  const auth = app.get(AuthService);
  app.use('/api/auth', (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    auth.handler(req, res).catch(next);
  });
  const port = Number(process.env.PORT || 4000);
  await app.listen(port);
  console.log(`Backend API running on http://localhost:${port}`);
}
bootstrap();
