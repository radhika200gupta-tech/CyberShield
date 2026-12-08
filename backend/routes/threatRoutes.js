import { Router } from 'express';
import { lookupThreat } from '../services/threatService.js';

const router = Router();
router.get('/health', (_req, res) => res.json({ ok: true, apiConfigured: Boolean(process.env.VT_API_KEY), provider: 'VirusTotal API v3', timestamp: new Date().toISOString() }));
router.post('/threat-lookup', async (req, res) => {
  try { res.json(await lookupThreat(req.body?.target)); }
  catch (err) { res.status(err.status || 500).json({ error: err.message || 'Threat lookup failed.' }); }
});
export default router;
