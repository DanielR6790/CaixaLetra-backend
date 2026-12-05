import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { AppError } from './utils/AppError.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();
  if (env.NODE_ENV === 'production') app.set('trust proxy', 1);
  app.set('etag', false);
  app.disable('x-powered-by');
  app.use(helmet());
  const allowedOrigins = env.FRONTEND_URL.split(',').map((url) => url.trim()).filter(Boolean);
  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      callback(new AppError('Origem não permitida.', 403, 'CORS_FORBIDDEN'));
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    maxAge: 600,
  }));
  app.use(express.json({ limit: '1mb' }));
  app.get('/', (req, res) => res.json({
    name: 'API do CaixaLetra', status: 'online', health: '/api/health',
  }));
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', rateLimit({
    windowMs: 60 * 1000,
    limit: 600,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMIT', message: 'Muitas requisições. Aguarde um instante.' } },
  }));
  app.use('/api', routes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
