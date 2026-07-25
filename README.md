# Tahsil Dokümantasyon

Tahsil web uygulamasının kullanım rehberi ile banka bağlantısı ve banka
hareketi API'lerinin public Mintlify dokümantasyon reposu.

- Kanonik yayın: https://tahsil.dev
- Mintlify yayın adresi: https://tahsil.mintlify.site
- Uygulama: https://app.tahsil.pro
- API: https://api.tahsil.dev
- Sözleşme: `openapi/openapi.yaml` (48 banka odaklı müşteri operasyonu)

Bu repo yayınlanan müşteri sözleşmesini, geliştirici entegrasyon rehberlerini ve
Tahsil arayüzünün müşteri kullanım rehberini içerir. Platform yönetimi, private
endpoint sözleşmeleri, banka credential değerleri, provider servis ayrıntıları
ve server kaynak kodu bu repoya dahil edilmez.

Portal üç ana bölüme ayrılır:

- **Kullanıcı Rehberi:** Tahsil web uygulamasındaki görevleri açıklar.
- **Geliştiriciler:** Tahsil'i, temel yetenekleri ve müşteri API entegrasyonunu
  açıklar.
- **API Referansı:** İncelenmiş public OpenAPI sözleşmesini yayınlar.

Salt okunur müşteri operasyonları ile veri değiştirmeyen
`POST /banks/dashboard/query`, Mintlify playground'da doğrudan production
API'ye gönderilebilir. API anahtarı ve secret aynı istekte kullanılmalıdır.
Veri değiştiren çağrılar yalnız kopyalanabilir örnek olarak kalır; Mintlify
proxy'si kullanılmaz.

## Yerel çalışma

```bash
npm ci
npm run dev
```

## Doğrulama

```bash
npm run ci
```

## OpenAPI senkronizasyonu

```bash
npm run sync:openapi
npm run ci
```

Senkronizasyon kaynağı production `/openapi` müşteri sözleşmesidir. Değişiklikler otomatik olarak ayrı bir pull request ile önerilir.

Server ile aynı çalışma alanında, production deploy'unu beklemeden kanonik müşteri sözleşmesini almak için:

```bash
npm run sync:openapi:local
npm run ci
```

Her sözleşme değişikliği aynı pull request veya yayın grubunda
`degisiklikler.mdx` müşteri changelog'una da yazılır. `check:content`, public
sözleşme sınırını, banka hareketi mutasyonlarının bulunmadığını ve MDX içindeki
bütün `json` örneklerinin parse edildiğini doğrular.
