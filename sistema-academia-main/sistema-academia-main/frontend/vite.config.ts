import fs from 'fs';
import path from 'path';
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Middleware exclusivo de desenvolvimento (`vite dev`).
 * Serve `.dev-data.json` (gitignorado) em `/__dev/data.json` para preview local
 * sem incluir dados de alunos no bundle de produção (`dist/`).
 */
function devPreviewDataPlugin(): Plugin {
  return {
    name: 'acqua-dev-preview-data',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/data.json', (_req, res) => {
        const filePath = path.resolve(__dirname, '.dev-data.json');
        if (!fs.existsSync(filePath)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              error:
                'Arquivo .dev-data.json não encontrado. Execute: py -3 supabase/scripts/generate_dev_data.py',
            })
          );
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        fs.createReadStream(filePath).pipe(res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), devPreviewDataPlugin()],
  server: {
    port: 5173,
    host: true,
  },
});
