// Generates a client from each spec, imports it and tries some values.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const spec = `openapi: 3.0.3
info: { title: Links, version: 1.0.0 }
paths:
  /links:
    post:
      operationId: createLink
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [url]
              properties:
                url: { type: string, pattern: 'PATTERN' }
      responses: { '204': { description: Created } }
`;
const tries = [['^https:\\/\\/', 'https://a.b', 'http://a.b'], ['^/', '/x', 'x'], ['^https?://', 'https://a.b', 'https:/x'], ['/v1', '/v1', 'v1'], ['/^[a-z]+$/', 'abc', 'a1']];
fs.mkdirSync('lab-specs', { recursive: true });
const adcp = await fetch('https://raw.githubusercontent.com/adcontextprotocol/adcp-client-python/main/schemas/registry-openapi.yaml');
fs.writeFileSync('lab-specs/adcp.yaml', await adcp.text());
for (const client of ['zod', 'effect']) {
  const run = async (name) => {
    const out = path.resolve(`packages/${client}/lab-out/${name}.ts`);
    execFileSync(process.execPath, ['packages/orval/dist/bin/orval.mjs', '--input', `lab-specs/${name}.yaml`, '--output', out, '--client', client], { stdio: 'pipe' });
    try { return await import(pathToFileURL(out)); } catch (error) { return `${error.name}: ${error.message}`; }
  };
  for (const [i, [pattern, valid, invalid]] of tries.entries()) {
    fs.writeFileSync(`lab-specs/t${i}.yaml`, spec.replace('PATTERN', () => pattern));
    const m = await run(`t${i}`);
    if (typeof m === 'string') { console.log('REPRO', client, pattern, m); continue; }
    const regexp = Object.values(m).find((value) => value instanceof RegExp);
    console.log('REPRO', client, pattern, '=>', regexp.source, `accepts ${valid}: ${regexp.test(valid)}, accepts ${invalid}: ${regexp.test(invalid)}`);
  }
  const m = await run('adcp');
  console.log('REPRO', client, 'AdCP', typeof m === 'string' ? m : 'imports');
}
