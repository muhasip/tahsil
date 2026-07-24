import { readFile, writeFile } from 'node:fs/promises';
import YAML from 'yaml';
import { applyPlaygroundPolicy, countPlaygroundModes } from './lib/playground-policy.mjs';

const sourceFile = process.env.TAHSIL_OPENAPI_FILE;
const source = process.env.TAHSIL_OPENAPI_URL ?? 'https://api.tahsil.dev/openapi';
const target = new URL('../openapi/openapi.yaml', import.meta.url);
const docsConfig = JSON.parse(await readFile(new URL('../docs.json', import.meta.url), 'utf8'));
const navigationText = JSON.stringify(docsConfig.navigation ?? {});
if (/\/payments|rehberler\/odemeler|sanal-pos|ödeme orkestrasyonu/i.test(navigationText)) {
  throw new Error('Payment içeriği developer portal navigasyonuna sızdı');
}

let sourceText;
if (sourceFile) {
  sourceText = await readFile(sourceFile, 'utf8');
} else {
  const response = await fetch(source, {
    headers: { accept: 'application/yaml, text/yaml, application/json' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`OpenAPI indirilemedi: HTTP ${response.status}`);
  sourceText = await response.text();
}

const document = YAML.parse(sourceText);
if (document?.openapi !== '3.1.0' || !document?.paths) {
  throw new Error('Beklenen OpenAPI 3.1 kullanıcı sözleşmesi alınamadı');
}

const methods = new Set(['get', 'post', 'put', 'patch', 'delete']);
let operationCount = 0;
const operationTags = [];
for (const pathItem of Object.values(document.paths)) {
  for (const method of Object.keys(pathItem)) {
    if (methods.has(method)) {
      operationCount += 1;
      operationTags.push(...(pathItem[method]?.tags ?? []));
    }
  }
}
if (operationCount !== 54) {
  throw new Error(`Eksik kullanıcı sözleşmesi: yalnız ${operationCount} operasyon bulundu`);
}
if (document.paths?.['/core/companies'] || document.paths?.['/auth/bootstrap']) {
  throw new Error('Private platform operasyonları müşteri sözleşmesine sızdı');
}
if (document.components?.securitySchemes?.apiSecretAuth) {
  throw new Error('Özel entegrasyon credential şeması müşteri sözleşmesine sızdı');
}
const paymentPaths = Object.keys(document.paths).filter((path) => /^\/payments(?:\/|$)/i.test(path));
if (paymentPaths.length) {
  throw new Error(`Banka sözleşmesine payment path'i sızdı: ${paymentPaths.join(', ')}`);
}
const paymentTags = (document.tags ?? [])
  .map((tag) => tag?.name)
  .concat(operationTags)
  .filter((name) => typeof name === 'string' && /payment|ödeme|sanal pos/i.test(name));
if (paymentTags.length) {
  throw new Error(`Banka sözleşmesine payment etiketi sızdı: ${paymentTags.join(', ')}`);
}
if (
  document.paths?.['/banks/transactions']?.post ||
  document.paths?.['/banks/transactions']?.put ||
  document.paths?.['/banks/transactions']?.patch ||
  document.paths?.['/banks/transactions']?.delete ||
  document.paths?.['/banks/transactions/{id}']?.post ||
  document.paths?.['/banks/transactions/{id}']?.put ||
  document.paths?.['/banks/transactions/{id}']?.patch ||
  document.paths?.['/banks/transactions/{id}']?.delete
) {
  throw new Error('Provider kaynaklı banka hareketi mutasyonu müşteri sözleşmesine sızdı');
}
const forbiddenSchemas = Object.keys(document.components?.schemas ?? {}).filter(
  (name) =>
    ['TransactionCreate', 'TransactionUpdate'].includes(name) ||
    /^(Payment|VirtualPos|CardBrand)/i.test(name),
);
if (forbiddenSchemas.length) {
  throw new Error(
    `Kapalı ürün veya hareket mutasyon şeması müşteri sözleşmesine sızdı: ${forbiddenSchemas.join(', ')}`,
  );
}

applyPlaygroundPolicy(document);
const playgroundCounts = countPlaygroundModes(document);

const next = YAML.stringify(document, { lineWidth: 100 });
const current = await readFile(target, 'utf8').catch(() => '');
if (next === current) {
  console.log(
    `OpenAPI güncel (${operationCount} operasyon; ${playgroundCounts.interactive} canlı, ${playgroundCounts.simple} salt örnek; kaynak: ${sourceFile ?? source}).`,
  );
  process.exit(0);
}

await writeFile(target, next);
console.log(
  `OpenAPI güncellendi (${operationCount} operasyon; ${playgroundCounts.interactive} canlı, ${playgroundCounts.simple} salt örnek; kaynak: ${sourceFile ?? source}).`,
);
