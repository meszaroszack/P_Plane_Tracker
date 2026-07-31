import { Router } from 'express';
import { getLastSuccess } from './flights';
import { config } from '../utils/config';

const router = Router();

router.get('/', (_req, res) => {
  const last = getLastSuccess();
  res.json({
    status: 'ok',
    provider: config.provider,
    home: config.home,
    lastSuccessAt: last ? new Date(last.at).toISOString() : null,
    lastSuccessProvider: last?.provider ?? null,
    now: new Date().toISOString(),
  });
});

export default router;
