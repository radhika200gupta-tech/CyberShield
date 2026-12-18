
export default async function handler(req, res) {
    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    return res.status(200).json({
        ok: true,
        apiConfigured: Boolean(process.env.VT_API_KEY),
        provider: 'VirusTotal API v3',
        timestamp: new Date().toISOString(),
    });
}
