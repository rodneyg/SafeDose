module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  // Presence only: this does not validate credentials or call the scan provider.
  const scanProviderConfigured = Boolean(process.env.OPENAI_API_KEY);

  return res.status(200).json({
    ok: true,
    scanProviderConfigured,
    // Provider-agnostic scan backend status for uptime checks.
    scanBackend: { status: scanProviderConfigured ? 'configured' : 'unconfigured' },
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
  });
};
