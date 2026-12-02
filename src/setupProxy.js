const { createProxyMiddleware } = require('http-proxy-middleware');

// "npm start" serves the pages; everything under /api goes to the server on port 5000.
module.exports = function setupProxy(app) {
  app.use('/api', createProxyMiddleware({ target: 'http://127.0.0.1:5000', changeOrigin: false, xfwd: true }));
};
