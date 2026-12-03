import { createReadStream, fstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const localKartModels = {
  '/__local-kart.glb': 'go-kart-fitted.glb',
  '/__mixamo-kart-before-restoration.glb': 'mixamo-kart-before-restoration.glb',
  '/__mixamo-kart.glb': 'kart-local/race.glb',
  '/__garage-kart.glb': 'kart-local/garage.glb',
};
const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const loopbackAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function serveLocalKart(server) {
  server.middlewares.use((req, res, next) => {
    const endpoint = req.url?.split('?')[0];
    const local = localKartModels[endpoint];
    if (!local) return next();
    const host = req.headers.host?.replace(/:\d+$/, '');
    if (req.method !== 'GET' || !loopbackHosts.has(host) ||
        !loopbackAddresses.has(req.socket.remoteAddress)) {
      res.writeHead(404).end();
      return;
    }
    const model = fileURLToPath(new URL('./.local-assets/' + local, import.meta.url));
    res.setHeader('Cache-Control', 'no-store');
    const file = createReadStream(model);
    file.once('open', descriptor => {
      res.writeHead(200, {
        'Content-Type': 'model/gltf-binary',
        'Content-Length': fstatSync(descriptor).size,
      });
      file.pipe(res);
    });
    file.once('error', error => {
      if (res.headersSent) res.destroy(error);
      else res.writeHead(error.code === 'ENOENT' ? 204 : 500).end();
    });
    res.once('close', () => file.destroy());
  });
}

function servePreview(server) {
  serveLocalKart(server);
  server.middlewares.use((req, res, next) => {
    const isNavigation = req.method === 'GET' && req.headers.accept?.includes('text/html');
    if (!isNavigation) return next();
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    // Keep the preview on its single game route.
    if (url.pathname === '/' || url.pathname === '/index.html' ||
        /\.[^/]+$/.test(url.pathname.replace(/\/$/, ''))) return next();
    res.writeHead(302, {Location:'/' + url.search, 'Cache-Control':'no-store'}).end();
  });
}

export default defineConfig({
  appType: 'mpa',
  preview: { port:4194, strictPort:true },
  server: {
    fs: {
      deny: [
        '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml',
        '**/.git/**', '**/.local-assets/**',
      ],
    },
  },
  plugins: [{
    name: 'local-kart',
    configureServer: serveLocalKart,
    configurePreviewServer: servePreview,
  }],
});
