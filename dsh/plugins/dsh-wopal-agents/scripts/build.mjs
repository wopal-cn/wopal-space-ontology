import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build as esbuild } from 'esbuild'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')
const libDir = join(root, 'lib')

rmSync(libDir, { recursive: true, force: true })
mkdirSync(join(libDir, 'client'), { recursive: true })

// 1. Compile host + shared TypeScript to lib/{host,shared} with declarations.
const tscBin = join(root, 'node_modules', '.bin', 'tsc')
execFileSync(tscBin, ['-p', 'tsconfig.host.json'], {
  cwd: root,
  stdio: 'inherit',
})

// 2. Bundle client half into DSH Web's window.__ModuleLoader__.load format.
//    PLATFORM_MODULES are supplied by the DSH host shell and must stay external.
const external = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  'zod',
  '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-slots/client',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-primitives/client',
  '@deepseek-ai/dsh-client-ui-dockkit',
  '@deepseek-ai/dsh-client-ui-dockkit/client',
]

await esbuild({
  entryPoints: [join(root, 'src/client/index.tsx')],
  outfile: join(libDir, 'client/index.js'),
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: ['es2022'],
  jsx: 'automatic',
  external,
  sourcemap: false,
  minify: false,
  banner: {
    js: 'window.__ModuleLoader__.load({ id: "@wopal/dsh-wopal-agents", factory: (require) => { var module = { exports: {} }; var exports = module.exports;',
  },
  footer: {
    js: 'return module.exports; } });',
  },
})

console.log('[dsh-wopal-agents] build complete -> lib/{host,shared,client}')
