import { Router, Request, Response } from 'express';
import { lookupPhoto } from '../utils/photoLookup';

const router = Router();

/**
 * GET /api/photo?reg=N912DN&hex=A0B1C2
 *   -> { photoUrl, thumbnailUrl, linkUrl, photographer, source }
 *   or { photoUrl: null } when nothing is found (frontend falls back to
 *   a generic model silhouette).
 *
 * At least one of `reg` or `hex` is required.
 */
router.get('/', async (req: Request, res: Response) => {
  const reg =
    typeof req.query.reg === 'string' ? req.query.reg.trim() : '';
  const hex =
    typeof req.query.hex === 'string' ? req.query.hex.trim() : '';
  if (!reg && !hex) {
    res.status(400).json({ error: 'reg or hex is required' });
    return;
  }
  try {
    const record = await lookupPhoto(reg || null, hex || null);
    // Aggressive client-side caching too: photos rarely change.
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (!record) {
      res.json({ photoUrl: null });
      return;
    }
    res.json(record);
  } catch (err) {
    res.status(200).json({ photoUrl: null });
  }
});

export default router;
