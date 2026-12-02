// Loads the app's own client modules — `.tsx` components and the `.ts` they import — in Node, as the bundle would run
// them in a browser: the `@/` paths resolved, TypeScript and JSX turned into JavaScript, a CSS module a name per class.
// Every module of the app that runs is written down, so a test can say what a page's code loads and what it never does.
import { readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP_URL = pathToFileURL(`${APP}/`).href;
/** Every module of the app (not of `node_modules`) that ran, by its path from the app's root. */
export const loaded = [];

const isFile = (path) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};
const ownUrl = (url) => url?.startsWith(APP_URL) && !url.includes('/node_modules/');
const probe = (path) => ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((end) => path + end).find(isFile);

registerHooks({
  resolve(specifier, context, nextResolve) {
    const from = context.parentURL;
    let path = null;
    if (specifier.startsWith('@/')) path = probe(join(APP, specifier.slice(2)));
    else if ((specifier.startsWith('./') || specifier.startsWith('../')) && ownUrl(from)) path = probe(join(dirname(fileURLToPath(from)), specifier));
    if (path) return { url: pathToFileURL(path).href, shortCircuit: true, format: path.endsWith('.json') ? 'json' : 'module' };
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      /* A package without an `exports` map (`next/dynamic`): its file, as a bundler finds it. */
      if (error?.code === 'ERR_MODULE_NOT_FOUND' && !specifier.startsWith('.') && !specifier.endsWith('.js')) return nextResolve(`${specifier}.js`, context);
      throw error;
    }
  },
  load(url, context, nextLoad) {
    if (!ownUrl(url)) return nextLoad(url, context);
    const path = fileURLToPath(url);
    /* The same on every machine: forward slashes, as the tests name the modules (Windows writes \). */
    loaded.push(relative(APP, path).split(sep).join('/'));
    if (path.endsWith('.css')) return { format: 'module', shortCircuit: true, source: 'export default new Proxy({}, { get: (_, key) => (typeof key === "string" ? key : undefined) });' };
    if (path.endsWith('.json')) return { format: 'module', shortCircuit: true, source: `export default ${readFileSync(path, 'utf8')};` };
    if (!/\.(ts|tsx)$/.test(path)) return nextLoad(url, context);
    const out = ts.transpileModule(readFileSync(path, 'utf8'), {
      fileName: path,
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, allowImportingTsExtensions: true, rewriteRelativeImportExtensions: false, verbatimModuleSyntax: false, isolatedModules: true },
    });
    return { format: 'module', shortCircuit: true, source: out.outputText };
  },
});
