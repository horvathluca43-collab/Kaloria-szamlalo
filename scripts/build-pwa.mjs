import { readdir, readFile, writeFile } from 'node:fs/promises';

const indexPath = new URL('../dist/index.html', import.meta.url);
let html = await readFile(indexPath, 'utf8');

html = html.replace(
  '<meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />',
  '<meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />',
);

html = html.replace(
  '<title>Kalóriaszámláló</title>',
  '<meta name="theme-color" content="#6255D9" /><meta name="apple-mobile-web-app-capable" content="yes" /><meta name="apple-mobile-web-app-status-bar-style" content="default" /><meta name="apple-mobile-web-app-title" content="Kalóriák" /><link rel="manifest" href="./manifest.json" /><link rel="apple-touch-icon" href="./apple-touch-icon.png" /><title>Kalóriaszámláló</title>',
);

html = html.replace('<html lang="en">', '<html lang="hu">');
html = html.replaceAll('="/_expo/', '="./_expo/');
html = html.replace('href="/favicon.ico"', 'href="./favicon.ico"');

await writeFile(indexPath, html);

const jsPath = new URL('../dist/_expo/static/js/web/', import.meta.url);
for (const filename of await readdir(jsPath)) {
  if (!filename.endsWith('.js')) continue;
  const file = new URL(filename, jsPath);
  const bundle = await readFile(file, 'utf8');
  await writeFile(file, bundle.replaceAll('/_expo/', './_expo/'));
}
