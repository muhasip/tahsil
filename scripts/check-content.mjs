import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import YAML from 'yaml';
import { countPlaygroundModes, isInteractiveOperation } from './lib/playground-policy.mjs';

const forbidden = [
  /prov\.tahsil\.dev/i,
  /\/payments(?:\/|:|["'`\s]|$)/i,
  /openapi-partner/i,
  /openapi-backoffice/i,
  /Tahsil Partner API/i,
  /authorization\s*:\s*bearer/i,
  /authorization["'`\s]*:\s*[`"']?bearer/i,
  /\/auth(?:\/|:|["'`\s]|$)/i,
  /\/app(?:\/|:|["'`\s]|$)/i,
  // Error codes such as API_KEY_REQUIRED are public contract names, not
  // credential material. Require a digit in key-like examples so the guard
  // still catches realistic leaked key identifiers without blocking them.
  /\bkey_(?=[a-z0-9]*\d)[a-z0-9]{8,}\b/i,
  /secret_[a-z0-9]{8,}/i,
];

// Mintlify accepts unknown icon names during validation, but the published
// icon asset then renders empty. Keep this offline allowlist aligned with the
// Font Awesome regular icons used by the portal.
const supportedFontAwesomeIcons = new Set([
  'arrows-rotate',
  'book-open',
  'brackets-curly',
  'building',
  'building-columns',
  'building-lock',
  'building-shield',
  'chart-column',
  'chart-line',
  'chart-pie',
  'clock',
  'clock-rotate-left',
  'code',
  'code-branch',
  'compass',
  'database',
  'diagram-project',
  'file-csv',
  'file-shield',
  'gauge',
  'heart',
  'key',
  'link',
  'list-check',
  'magnifying-glass-chart',
  'money-bill-transfer',
  'plug',
  'rocket',
  'scroll',
  'shield-check',
  'sliders',
  'star',
  'table-list',
  'triangle-exclamation',
  'user-shield',
  'wand-magic-sparkles',
]);

async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await filesIn(path)));
    else files.push(path);
  }
  return files;
}

const contentRoots = [
  new URL('../index.mdx', import.meta.url),
  new URL('../baslangic/', import.meta.url),
  new URL('../rehberler/', import.meta.url),
  new URL('../referans/', import.meta.url),
  new URL('../kullanici-rehberi/', import.meta.url),
  new URL('../gelistiriciler/', import.meta.url),
  new URL('../degisiklikler.mdx', import.meta.url),
  new URL('../openapi/', import.meta.url),
  new URL('../docs.json', import.meta.url),
  new URL('../README.md', import.meta.url),
];
const files = [];
const usedIcons = new Set();
for (const contentRoot of contentRoots) {
  if (contentRoot.pathname.endsWith('/')) files.push(...(await filesIn(contentRoot.pathname)));
  else files.push(contentRoot.pathname);
}

for (const file of files) {
  const content = await readFile(file, 'utf8').catch(() => '');
  for (const pattern of forbidden) {
    if (pattern.test(content)) {
      throw new Error(`Yayınlanmaması gereken içerik bulundu: ${file} (${pattern})`);
    }
  }

  if (/\.mdx?$/.test(file)) {
    const jsonBlocks = content.matchAll(/```json\s*\r?\n([\s\S]*?)```/g);
    let blockIndex = 0;
    for (const block of jsonBlocks) {
      blockIndex += 1;
      try {
        JSON.parse(block[1]);
      } catch (error) {
        throw new Error(`Geçersiz JSON örneği: ${file} (blok ${blockIndex}: ${error.message})`);
      }
    }
  }

  if (/\.(?:mdx|json)$/.test(file)) {
    const iconMatches = content.matchAll(/\bicon"?\s*[:=]\s*"([a-z0-9-]+)"/g);
    for (const match of iconMatches) {
      const icon = match[1];
      usedIcons.add(icon);
      if (!supportedFontAwesomeIcons.has(icon)) {
        throw new Error(`Desteklenmeyen veya doğrulanmamış ikon: ${file} (${icon})`);
      }
    }
  }
}

const openapiPath = new URL('../openapi/openapi.yaml', import.meta.url);
const document = YAML.parse(await readFile(openapiPath, 'utf8'));
const docsConfig = JSON.parse(await readFile(new URL('../docs.json', import.meta.url), 'utf8'));
const navigationText = JSON.stringify(docsConfig.navigation ?? {});
if (/\/payments|rehberler\/odemeler|sanal-pos|ödeme orkestrasyonu/i.test(navigationText)) {
  throw new Error('Payment içeriği developer portal navigasyonuna sızdı');
}

let operationCount = 0;
const operationTags = [];
for (const [path, pathItem] of Object.entries(document.paths ?? {})) {
  for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
    const operation = pathItem?.[method];
    if (!operation) continue;
    operationCount += 1;
    operationTags.push(...(operation.tags ?? []));

    const expected = isInteractiveOperation(method, path) ? 'interactive' : 'simple';
    const actual = operation['x-mint']?.metadata?.playground;
    if (actual !== expected) {
      throw new Error(`Playground politikası hatalı: ${method.toUpperCase()} ${path} (${actual ?? 'yok'})`);
    }
  }
}

if (operationCount !== 48) {
  throw new Error(`Müşteri API operasyon sayısı 48 olmalı, bulunan: ${operationCount}`);
}
if (document.servers?.[0]?.url !== 'https://api.tahsil.dev') {
  throw new Error('OpenAPI production server adresi hatalı');
}

const authPaths = Object.keys(document.paths ?? {}).filter((path) => /^\/auth(?:\/|$)/i.test(path));
if (authPaths.length) {
  throw new Error(`Kullanıcı oturumu müşteri sözleşmesine sızdı: ${authPaths.join(', ')}`);
}
if (document.paths?.['/core/companies']) {
  throw new Error('Private platform operasyonları müşteri sözleşmesine sızdı');
}
const securitySchemes = document.components?.securitySchemes ?? {};
if (!securitySchemes.apiKeyAuth || !securitySchemes.apiSecretAuth) {
  throw new Error('API key ve API secret güvenlik şemaları birlikte bulunmalıdır');
}
if (
  securitySchemes.apiKeyAuth.type !== 'apiKey' ||
  securitySchemes.apiKeyAuth.in !== 'header' ||
  String(securitySchemes.apiKeyAuth.name).toLowerCase() !== 'x-api-key' ||
  securitySchemes.apiSecretAuth.type !== 'apiKey' ||
  securitySchemes.apiSecretAuth.in !== 'header' ||
  String(securitySchemes.apiSecretAuth.name).toLowerCase() !== 'x-api-secret'
) {
  throw new Error('API credential güvenlik şemalarının header sözleşmesi hatalı');
}
const bearerSchemes = Object.entries(securitySchemes)
  .filter(
    ([, scheme]) =>
      scheme?.type === 'http' && String(scheme?.scheme ?? '').toLowerCase() === 'bearer',
  )
  .map(([name]) => name);
if (bearerSchemes.length) {
  throw new Error('Bearer güvenlik şeması müşteri sözleşmesine sızdı');
}
for (const [path, pathItem] of Object.entries(document.paths ?? {})) {
  for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
    const operation = pathItem?.[method];
    if (!operation || ['/health', '/ready'].includes(path)) continue;
    const security = operation.security ?? document.security ?? [];
    const credentialRequirement = security[0];
    const credentialNames = Object.keys(credentialRequirement ?? {}).sort();
    const hasOnlyCredentialPair =
      security.length === 1 &&
      credentialNames.length === 2 &&
      credentialNames[0] === 'apiKeyAuth' &&
      credentialNames[1] === 'apiSecretAuth';
    if (!hasOnlyCredentialPair) {
      throw new Error(`API credential çifti eksik: ${method.toUpperCase()} ${path}`);
    }
  }
}
const paymentPaths = Object.keys(document.paths ?? {}).filter((path) => /^\/payments(?:\/|$)/i.test(path));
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

const playgroundCounts = countPlaygroundModes(document);
console.log(
  `İçerik, ikonlar ve müşteri API sınırı doğrulandı (${operationCount} operasyon; ${playgroundCounts.interactive} canlı, ${playgroundCounts.simple} salt örnek; ${usedIcons.size} ikon).`,
);
