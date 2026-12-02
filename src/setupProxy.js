const { createProxyMiddleware } = require('http-proxy-middleware');

// "npm start" serves the pages; everything under /api goes to the server named in .env.
module.exports = function setupProxy(app) {
  const target = process.env.REACT_APP_API_URL || 'http://127.0.0.1:5000';
  app.use('/api', createProxyMiddleware({ target, changeOrigin: true, xfwd: true }));
};
