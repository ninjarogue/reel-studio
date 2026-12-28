import { bindings, defineConfig, defineWorker, exports } from 'cf/config';

export default defineConfig({
  worker: defineWorker({
    name: 'reel-studio',
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-12-27',
    compatibilityFlags: ['nodejs_compat'],
    workersDev: true,
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true, headSamplingRate: 0.05 },
    },
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/mcp', '/api/*'],
    },
    env: {
      ASSETS: bindings.assets(),
      COLLAB_ROOM: bindings.durableObject({
        worker: 'reel-studio',
        exportName: 'CollabRoom',
      }),
    },
    exports: {
      CollabRoom: exports.durableObject({ storage: 'sqlite' }),
    },
  }),
});
