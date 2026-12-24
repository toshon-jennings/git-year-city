// Bundles everything into one file that opens offline: "Year City.html"
import {buildSync} from 'esbuild'; import {readFileSync, writeFileSync} from 'node:fs';
const js = buildSync({entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2022'}).outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => readFileSync('src/style.css', 'utf8')).replace('/*JS*/', () => js);
writeFileSync('Year City.html', html); console.log((html.length / 1024).toFixed(0) + ' KB');
