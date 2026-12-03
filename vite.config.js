import { defineConfig } from 'vite';

function servePreview(server) {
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
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            {name: 'three-core', test: /three[\\/]build[\\/]three\.core\.js$/},
            {name: 'three-webgpu', test: /three[\\/]build[\\/]three\.webgpu\.js$/},
            {name: 'three-tsl', test: /three[\\/]build[\\/]three\.tsl\.js$/},
          ],
        },
      },
    },
  },
  preview: { port:4194, strictPort:true },
  server: {
    fs: {
      deny: [
        '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml',
        '**/.git/**', '**/.local-assets/**',
      ],
    },
  },
  plugins: [{name:'single-game-route', configurePreviewServer: servePreview}],
});
