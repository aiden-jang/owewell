import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { screens } from './fixtures.mjs';
import { proposal } from './proposal.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const output = path.join(root, 'test-results/modernization');
const web = path.join(root, 'packages/web');
const require = createRequire(path.join(web, 'package.json'));
const viteRequire = createRequire(require.resolve('vite/package.json'));
const { build } = viteRequire('esbuild');

await fs.mkdir(output, { recursive: true });
const bundle = await build({
  entryPoints: [path.join(here, 'current.jsx')],
  bundle: true,
  write: false,
  format: 'iife',
  jsx: 'automatic',
  nodePaths: [path.join(web, 'node_modules')],
  minify: true,
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env': JSON.stringify({ DEV: true, PROD: false }),
  },
  plugins: [
    {
      name: 'review-network-isolation',
      setup(builder) {
        builder.onLoad({ filter: /useGroupRealtime\.ts$/ }, () => ({
          contents: 'export function useGroupRealtime() {}',
        }));
        builder.onLoad({ filter: /usePageAnalytics\.ts$/ }, () => ({
          contents: 'export function usePageAnalytics() {}',
        }));
      },
    },
  ],
});
let currentScript = bundle.outputFiles[0].text;
const assets = path.join(output, 'build/assets');
const currentCssFile = (await fs.readdir(assets)).find((name) => name.endsWith('.css'));
if (!currentCssFile)
  throw new Error('Build the unchanged web app into test-results/modernization/build first.');
let currentCss = await fs.readFile(path.join(assets, currentCssFile), 'utf8');
let proposedCss = await fs.readFile(path.join(here, 'proposal.css'), 'utf8');
async function inlineAsset(file, type) {
  const bytes = await fs.readFile(path.join(web, 'public', file));
  return `data:${type};base64,${bytes.toString('base64')}`;
}
const paper = 'textures/paper-grain.png';
currentCss = currentCss.replaceAll('/' + paper, await inlineAsset(paper, 'image/png'));
for (const file of ['art/group-dinner.svg', 'art/group-home.svg', 'art/group-trip.svg']) {
  currentScript = currentScript.replaceAll('/' + file, await inlineAsset(file, 'image/svg+xml'));
}
for (const name of await fs.readdir(path.join(web, 'public/fonts'))) {
  if (!name.endsWith('.woff2')) continue;
  const data = `data:font/woff2;base64,${(await fs.readFile(path.join(web, 'public/fonts', name))).toString('base64')}`;
  currentCss = currentCss.replaceAll(`/fonts/${name}`, data);
  proposedCss = proposedCss.replaceAll(`../../../packages/web/public/fonts/${name}`, data);
}
const payload = JSON.stringify({
  screens,
  currentScript,
  currentCss,
  proposedCss,
  proposals: Object.fromEntries(screens.map((screen) => [screen.id, proposal(screen.id)])),
}).replaceAll('<', '\\u003c');
for (const [source, target] of [
  ['review.html', 'owewell-review.html'],
  ['review-qa.html', 'owewell-qa.html'],
]) {
  const template = await fs.readFile(path.join(here, source), 'utf8');
  // Preserve dollar signs in the bundled JavaScript, including React's $$typeof.
  const html = template.replace('/* REVIEW_PAYLOAD */', () => `const reviewData = ${payload};`);
  if (!html.includes(payload)) throw new Error(`Missing or altered payload in ${source}`);
  await fs.writeFile(path.join(output, target), html);
}
console.log(path.join(output, 'owewell-review.html'));
