
import { lookupThreat } from '../backend/services/threatService.js';

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const result = await lookupThreat(req.body?.target);
        return res.status(200).json(result);
    } catch (error) {
        console.error('Threat lookup failed:', error.message);

        return res.status(error.status || 500).json({
            error: error.message || 'Threat lookup failed',
        });
    }
}
