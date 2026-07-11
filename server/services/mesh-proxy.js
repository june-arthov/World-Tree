// Mesh Dashboard Proxy — forwards /mesh/* to hello-mesh on :3099
const http = require('http');

module.exports = function(app) {
  app.use('/mesh', (req, res) => {
    const targetPath = req.originalUrl.replace(/^\/mesh/, '') || '/';
    
    // Only forward safe headers
    const safeHeaders = {};
    const allowed = ['accept', 'accept-encoding', 'accept-language', 'user-agent', 'x-forwarded-for'];
    for (const h of allowed) {
      if (req.headers[h]) safeHeaders[h] = req.headers[h];
    }
    safeHeaders['host'] = '127.0.0.1:3099';
    
    const options = {
      hostname: '127.0.0.1',
      port: 3099,
      path: targetPath,
      method: req.method,
      headers: safeHeaders
    };
    
    const proxy = http.request(options, (pres) => {
      // Copy CORS headers if present
      const responseHeaders = { ...pres.headers };
      if (responseHeaders['access-control-allow-origin']) {
        res.setHeader('Access-Control-Allow-Origin', responseHeaders['access-control-allow-origin']);
        delete responseHeaders['access-control-allow-origin'];
      }
      delete responseHeaders['transfer-encoding']; // Express adds its own
      res.writeHead(pres.statusCode, responseHeaders);
      pres.pipe(res);
    });
    
    proxy.on('error', (err) => {
      console.error('[mesh-proxy] Error:', err.message);
      if (!res.headersSent) {
        res.status(502).json({ error: 'mesh dashboard unavailable' });
      }
    });
    
    // Only pipe body for POST/PUT
    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
      req.pipe(proxy);
    } else {
      proxy.end();
    }
  });
  console.log('[Mesh] Proxy registered — /mesh/* → hello-mesh:3099');
};
