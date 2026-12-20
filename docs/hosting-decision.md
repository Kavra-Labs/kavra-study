# Altyapı kararı: Cloudflare mı, Supabase mı?

Tarih: 10 Aralık 2026. Durum: **öneri, onay bekliyor.**

Bu belge barındırılan sunucunun nerede çalışacağını ve girişin nasıl kurulacağını karşılaştırır. Bütün bilgiler resmî belgelerden alındı, kaynaklar en altta. Resmî bir kaynakta bulunamayan bilgi "doğrulanmadı" diye işaretlendi. Hiçbir hesap açılmadı, proje oluşturulmadı, para harcanmadı.

## Kısa cevap

**Her şeyi Cloudflare'de çalıştıralım.** Tek bir Worker hem MCP sunucusu hem giriş katmanı olur. Giriş için Cloudflare'in `workers-oauth-provider` kütüphanesini kullanırız, öğrenciyi Google'a o yönlendirir. Öğrenci verisi D1 veritabanında, Avrupa'da durur.

Başlangıçta ücretsiz plan yeter. Günlük kullanıcı 100'ü geçtiğinde ayda 5 dolarlık Workers Paid planına geçmemiz gerekecek (aşağıda neden). Bu henüz onaylanmadı, o gün yeniden karar verilecek.

Supabase'i bu iş için önermiyoruz. Asıl nedenleri: ücretsiz projeler bir hafta hareketsiz kalınca duruyor, OAuth sunucusu hâlâ beta ve Claude'un tercih ettiği yeni kayıt yöntemini desteklediği belgelenmemiş.

## Önce: MCP'de giriş nasıl işliyor

Öğrenci sunucumuzun adresini Claude'a eklediğinde Claude bizim OAuth sunucumuza bağlanır, öğrenciyi giriş sayfamıza gönderir ve bir erişim anahtarı alır. Bunun için Claude'un önce bizim sunucumuza kendini tanıtması gerekir. İki yolu var:

- **Dinamik istemci kaydı (DCR):** Claude her yeni bağlantıda sunucumuza kendini kaydettirir.
- **İstemci kimlik belgesi (CIMD):** Claude kimliğini kendi sitesinde yayımlanan bir belgeyle gösterir, kayıt gerekmez.

MCP'nin güncel sürümü (2026-07-28) CIMD'yi öneriyor, DCR'ı ise eskimiş ama hâlâ desteklenen bir yol olarak tutuyor [S1]. Claude ve ChatGPT önce CIMD'yi deniyor, sunucu desteklemiyorsa DCR'a dönüyor [S2][S4]. Bu yüzden giriş katmanımızın ikisini de desteklemesi gerekiyor.

Google ikisini de desteklemiyor. Bu yüzden Claude doğrudan Google'a bağlanamaz. Arada bizim OAuth sunucumuz durur: Claude bize bağlanır, biz öğrenciyi "Sign in with Google" sayfasına göndeririz, Google öğrenciyi doğrular, biz de Claude'a kendi anahtarımızı veririz.

Claude ile ilgili bilmemiz gerekenler [S2][S3]:

- Claude'un dönüş adresi `https://claude.ai/api/mcp/auth_callback`.
- Claude giriş adımlarında en fazla 10 saniye, anahtar yenilemede 30 saniye bekliyor.
- Ücretsiz Claude kullanıcısı bir tane özel bağlayıcı ekleyebiliyor. Yani öğrencinin başka bir bağlayıcısı varsa bizi eklemek için onu çıkarması gerekebilir.

## Karşılaştırma

| | Cloudflare | Supabase |
| --- | --- | --- |
| Ücretsiz planda durma | Durmaz | 7 gün hareketsizlikte durur, elle açılması gerekir [S30] |
| Ücretsiz veritabanı | D1: 5 GB, günde 5 milyon satır okuma, 100 bin satır yazma [S6] | Postgres: 500 MB [S27] |
| Ücretsiz istek | Günde 100 bin istek, istek başına 10 ms işlemci [S5] | Ayda 500 bin fonksiyon çağrısı [S27] |
| OAuth sunucusu | `workers-oauth-provider`, sürüm 1.4.2, kararlı [S13][S21] | Supabase Auth OAuth 2.1 sunucusu, **beta** [S32] |
| CIMD desteği | Var [S13][S14] | Belgelenmemiş [S35] |
| DCR desteği | Var [S14] | Var [S32] |
| Google ile giriş | Kendi giriş sayfamızı yazarız, resmî örnek var [S16][S17] | Destekleniyor, onay sayfasını biz yazarız [S34] |
| Veri Avrupa'da | D1'de `jurisdiction: "eu"` ile, yedekler dahil [S11]. KV için belge yok. | Frankfurt, İrlanda, Paris, Stockholm bölgeleri [S39] |
| MCP sunucusu barındırma | Resmî rehber var [S25] | Edge Functions üzerinde resmî rehber var [S36] |

### Cloudflare'in ayrıntıları

**Ücretsiz kotanın asıl sınırı KV yazması.** `workers-oauth-provider` bütün giriş bilgilerini Cloudflare KV'de tutuyor [S13][S19]. KV'nin ücretsiz planında günde sadece 1.000 yazma hakkı var [S7]. Her giriş birkaç yazma yapıyor. Erişim anahtarı varsayılan olarak bir saat geçerli, her yenilemede kayıt yeniden yazılıyor [S14][S19].

Tahminimiz şu: günde 2–3 saat çalışan bir öğrenci 5–10 yazma harcar. Bu da ücretsiz kotanın günde yaklaşık 100–200 aktif kullanıcıda dolması demek. Kota dolunca o günün geri kalanında giriş ve yenileme çalışmaz. Bu tahmin bizim hesabımız, Cloudflare'in verdiği bir sayı değil.

Çözüm Workers Paid planı: ayda 5 dolar, ayda 1 milyon KV yazması ve 10 milyon istek veriyor [S10]. Kütüphanede anahtar süreleri ayarlanabiliyor [S20]. Süreyi uzatmak yazmayı azaltır, ama güvenlikten biraz ödün verir.

**Diğer noktalar:**

- **D1 Avrupa'da tutulabiliyor.** Veritabanı oluşturulurken `jurisdiction: "eu"` seçilirse veri ve kopyaları sadece AB'de saklanır ve işlenir. Bu seçim sonradan değiştirilemez [S11]. Ücretsiz planda da çalıştığı belgelerde açıkça yazmıyor (doğrulanmadı).
- **KV'nin Avrupa seçeneği belgelenmemiş.** Giriş bilgileri AB dışında durabilir. Bu yüzden KV'ye Google hesabının kimliğini değil, sadece bizim verdiğimiz anlamsız bir iç kimliği yazacağız. Gizlilik politikasında da bunu söyleyeceğiz.
- **İşlemci sınırı.** Ücretsiz planda istek başına 10 ms işlemci süresi var [S5]. Anahtar değişimi gibi şifreleme yapan adımların bu süreye sığıp sığmadığı belgelenmemiş (doğrulanmadı). Yayından önce ölçeceğiz.
- **Kütüphanenin durumu.** Sürüm 1.4.2, 9 Aralık 2026'da çıktı. Ekimden beri altı sürüm çıkmış, çoğu Claude, ChatGPT, Cursor ve VS Code ile yaşanan gerçek sorunların düzeltmesi [S15][S21]. Bilinen iki güvenlik açığı Mayıs 2025'te bulunmuş ve ilk sürümlerde kapatılmış [S23][S24]. 1.4.2'ye geçiş, yarım kalmış girişlerin yeniden başlamasını gerektiriyor [S15].
- **Google örneği bir demo.** Cloudflare'in resmî Google örneği [S17] kendi açıklamasında üretim için ek güvenlik çalışması gerektiğini söylüyor. Başlangıç noktası olarak kullanıp kütüphanenin onay yardımcılarıyla sağlamlaştıracağız [S16].
- **MCP sunucusu.** Cloudflare'in güncel rehberi oturum tutmayan `createMcpHandler` yöntemini kullanıyor, Durable Object gerektirmiyor [S25]. Bizim durumumuzda oturum bilgisini zaten D1'de tutuyoruz, bu yüzden bu yöntem uygun.

### Supabase'in ayrıntıları

- **Durma sorunu.** Ücretsiz projeler 7 gün az kullanılınca duruyor. Yaklaşık bir hafta önce uyarı e-postası geliyor. Yeniden açmak panelden elle yapılıyor [S30]. Durmuş bir projeye gelen isteklere ne döndüğü belgelenmemiş (doğrulanmadı). Pratikte bu, biri paneli açana kadar ürünün çalışmaması demek. Günlük kullanıcı varken olmaz, ama yayından önceki sessiz haftalarda ve tatillerde olabilir.
- **OAuth sunucusu beta.** Supabase Auth artık OAuth 2.1 sunucusu olarak çalışabiliyor ve bütün planlarda açık, ama hâlâ beta [S32][S33]. MCP için ayrı bir rehberi var [S34]. DCR destekleniyor, CIMD desteği belgelenmemiş [S35]. Yani Claude her bağlantıda yeni kayıt açar.
- **Ek ayar gerekiyor.** MCP yardımcısı varsayılan imza yöntemini (HS256) kabul etmiyor, asimetrik imza anahtarlarına geçmek gerekiyor [S34].
- **Edge Functions.** MCP sunucusu Edge Functions'ta çalışabiliyor [S36]. Sınırlar: 150 saniye süre, 2 saniye işlemci, 256 MB bellek [S28]. Fonksiyonlar kullanıcıya en yakın bölgede çalışıyor. Belli bir bölgeye sabitlemek için istekte özel bir başlık gerekiyor, MCP istemcileri bunu göndermez [S38]. Veritabanı Avrupa'da olsa bile işlem Avrupa dışında yapılabilir.
- **Ücretsiz kota.** 500 MB veritabanı, 5 GB veri çıkışı, 50 bin aylık aktif kullanıcı, iki aktif proje [S27]. Bizim veri hacmimiz için yeter.

## İkisini birlikte kullanmak

**Cloudflare'de sunucu, Supabase'de veritabanı.** Çalışır: Cloudflare'in Supabase'e bağlanma rehberi var [S40]. Ama durma sorunu geri gelir, araya bir ağ adımı daha girer ve kazancı yok. Kullanıcı başına günde birkaç KB veri için D1 yeterli.

**Supabase'de giriş, Cloudflare'de sunucu.** Mümkün, ama giriş tarafının beta olması ve CIMD'nin belgelenmemiş olması aynı kalır. Ayrıca Claude, sunucunun bildirdiği giriş sunucularından sadece ilkini okuyor [S2]. İki ayrı sağlayıcıyı birbirine bağlamak hata ihtimalini artırır.

İleride Postgres'in özelliklerine ya da hazır bir yönetim paneline ihtiyaç duyarsak Supabase'i sadece veritabanı olarak ekleyebiliriz. O zaman ya ücretli plan ya da sürekli trafik gerekir, durmasın diye.

## Google ile giriş

- Sadece temel bilgileri (`openid email profile`) istediğimiz için Google'ın uygulama doğrulamasından geçmemiz gerekmiyor [S41].
- Uygulama herkese açık yayınlanıp giriş ekranında adımızı ve logomuzu gösterecekse daha hafif bir **marka doğrulaması** gerekiyor. Otomatik kontrol birkaç dakika, elle inceleme 2–3 iş günü sürüyor [S42].
- Marka doğrulaması için gerekenler: kendi alan adımızda bir ana sayfa, aynı alan adında gizlilik politikası, alan adının Search Console'da doğrulanması ve iletişim bilgisi [S42][S43].
- Ücret belgelerde geçmiyor ama ücretsiz olduğu da açıkça yazmıyor (doğrulanmadı).
- "Testing" modunda en fazla 100 test kullanıcısı olabiliyor [S44]. Prototip için yeter, yayından önce uygulamayı yayına almamız gerekiyor.

## Öneri

1. Tek bir Cloudflare Worker: `workers-oauth-provider` (CIMD ve DCR açık, Google ile giriş) ve `createMcpHandler` ile MCP sunucusu.
2. Map, Log, Profile, oturumlar ve olay kaydı D1'de, veritabanı `jurisdiction: "eu"` ile oluşturulur.
3. Giriş bilgileri KV'de, sadece iç kullanıcı kimliğiyle.
4. Sayfalar (MCP Apps desteklemeyen istemciler için) ve hesap sayfası (silme, dışa aktarma) aynı Worker'dan sunulur.
5. Prototip ücretsiz planda. Günlük kullanıcı 100'e yaklaşınca Workers Paid'e (ayda 5 dolar) geçiş için yeniden onay alınır.

**Neden:**

- Burada incelenenler arasında CIMD'yi de DCR'ı da destekleyen tek seçenek bu. Claude ve ChatGPT ile en az sorun bu yolda çıkar.
- Hiç durmaz. Öğrencinin bağlantısı bir sabah çalışmaz hale gelmez.
- Öğrenci verisi Avrupa'da kalır.
- Tek sağlayıcı, tek yayın, tek hesap. İşi yapacak kişi için en az parça.

**Yayından önce yapılacak kontroller:**

- Ücretsiz planda D1'in AB seçeneğinin açıldığını görmek.
- İstek başına işlemci süresini ölçmek.
- Google örneğindeki eksikleri kapatmak.
- KV yazma sayısını prototipte ölçüp 100 kullanıcı tahminini düzeltmek.

## Alınan kararlar (10 Aralık 2026)

- Ayda 5 dolarlık plan şimdiden onaylanmadı. Günlük kullanıcı 100'e yaklaştığında yeniden konuşulacak, o güne kadar ücretsiz planda kalınacak.
- Kavra Labs'in mevcut Cloudflare hesabı kullanılacak, yeni hesap açılmayacak.
- Google Cloud projesi Kavra Labs adına açılacak. Ücretli plan seçilmeyecek, ödeme bilgisi girilmeyecek.
- Alan adı `kavralabs.app`.

## Alan adı ve adresler

`kavralabs.app` Kavra Labs'in Cloudflare hesabında duruyor. Tanıtım sayfası bu adreste yayında.

Önerilen adresler:

| Adres | Ne var |
| --- | --- |
| `kavralabs.app` | Kısa tanıtım sayfası, gizlilik politikası ve kullanım koşulları |
| `mcp.kavralabs.app` | Tek Worker: MCP sunucusu, giriş katmanı, hesap sayfası (silme, dışa aktarma) ve sayfalar |

Öğrencinin yapay zekâsına ekleyeceği adres `https://mcp.kavralabs.app/mcp` olur. Google'a bildirilecek dönüş adresi de aynı alt adreste olur (örneğin `https://mcp.kavralabs.app/callback`).

**Neden sunucu tek alt adreste:** MCP sunucusu ile giriş katmanı aynı adreste olunca istemcinin okuduğu giriş bilgileri basitleşir ve bir Worker yeter. Tanıtım sayfasını ayrı tutmak da onu sunucuyu etkilemeden istediğimiz gibi değiştirmemizi sağlar.

**Neden ürün adı yerine `mcp`:** Ürünün adı henüz belli değil. Öğrencinin eklediği adres sonradan değişirse herkesin bağlantısı kopar ve yeniden eklemesi gerekir. `mcp.kavralabs.app` ürün adı ne olursa olsun kalabilir. Ürüne sonra kendi alan adı alınırsa tanıtım sayfası oraya taşınır, sunucunun adresi aynı kalır.

**Notlar:**

- `.app` adresleri sadece HTTPS ile açılır. Cloudflare bunu kendisi sağlar, ek iş yok.
- Google marka doğrulaması için ana sayfa ve gizlilik politikası `kavralabs.app` üzerinde olacak. Alan adının Google Search Console'da doğrulanması için DNS'e bir kayıt eklemek gerekecek.

**Ayrı onay isteyenler:** DNS'te kayıt eklemek ya da değiştirmek, Worker'ı alan adına bağlamak, Cloudflare hesabında herhangi bir ayarı değiştirmek. Bunların her biri için ayrı ayrı onay alınır.

## Kaynaklar

- [S1] MCP yetkilendirme belirtimi (güncel sürüm 2026-07-28): https://modelcontextprotocol.io/specification/latest/basic/authorization
- [S2] Claude, bağlayıcılarda kimlik doğrulama: https://claude.com/docs/connectors/building/authentication
- [S3] Claude, dizinde olmayan bağlayıcı ekleme: https://claude.com/docs/connectors/custom/add-unlisted
- [S4] OpenAI Apps SDK, kimlik doğrulama: https://developers.openai.com/apps-sdk/build/auth
- [S5] Cloudflare Workers sınırları: https://developers.cloudflare.com/workers/platform/limits/
- [S6] Cloudflare D1 fiyat ve sınırlar: https://developers.cloudflare.com/d1/platform/pricing/
- [S7] Cloudflare Workers KV fiyatları: https://developers.cloudflare.com/kv/platform/pricing/
- [S10] Cloudflare Workers fiyatları: https://developers.cloudflare.com/workers/platform/pricing/
- [S11] Cloudflare D1 veri konumu: https://developers.cloudflare.com/d1/configuration/data-location/
- [S13] workers-oauth-provider: https://github.com/cloudflare/workers-oauth-provider
- [S14] workers-oauth-provider, yetkilendirme sunucusu: https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/authorization-server.md
- [S15] workers-oauth-provider, değişiklik geçmişi: https://github.com/cloudflare/workers-oauth-provider/blob/main/CHANGELOG.md
- [S16] workers-oauth-provider, başka sağlayıcıyla giriş: https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/upstream-sign-in.md
- [S17] Cloudflare Google örneği: https://github.com/cloudflare/ai/tree/main/demos/remote-mcp-google-oauth
- [S19] workers-oauth-provider, depolama şeması: https://github.com/cloudflare/workers-oauth-provider/blob/main/storage-schema.md
- [S20] workers-oauth-provider, gelişmiş ayarlar: https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/advanced-configuration.md
- [S21] npm, @cloudflare/workers-oauth-provider sürümleri: https://registry.npmjs.org/@cloudflare/workers-oauth-provider
- [S23] workers-oauth-provider güvenlik bildirimleri: https://github.com/cloudflare/workers-oauth-provider/security/advisories
- [S24] CVE-2025-4144: https://osv.dev/vulnerability/CVE-2025-4144
- [S25] Cloudflare, uzak MCP sunucusu kurma: https://developers.cloudflare.com/agents/guides/remote-mcp-server/
- [S27] Supabase fiyatları: https://supabase.com/pricing
- [S28] Supabase Edge Functions sınırları: https://supabase.com/docs/guides/functions/limits
- [S30] Supabase, ücretsiz projelerin durması: https://supabase.com/docs/guides/platform/free-project-pausing
- [S32] Supabase, OAuth 2.1 sunucusuna başlangıç: https://supabase.com/docs/guides/auth/oauth-server/getting-started
- [S33] Supabase, OAuth 2.1 sunucusu duyurusu: https://supabase.com/changelog/38022-oauth-2-1-server-capabilities-for-supabase-auth
- [S34] Supabase, MCP kimlik doğrulaması: https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication
- [S35] CIMD desteği sorusu (resmî cevap yok): https://www.answeroverflow.com/m/1457226093818806343
- [S36] Supabase, Edge Functions'ta MCP sunucusu: https://supabase.com/docs/guides/getting-started/byo-mcp
- [S38] Supabase, Edge Functions bölge seçimi: https://supabase.com/docs/guides/functions/regional-invocation
- [S39] Supabase bölgeleri: https://supabase.com/docs/guides/platform/regions
- [S40] Cloudflare Hyperdrive, Supabase'e bağlanma: https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-database-providers/supabase/
- [S41] Google, OAuth uygulama doğrulaması: https://support.google.com/cloud/answer/13463073
- [S42] Google, marka doğrulaması: https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification
- [S43] Google, doğrulama gereksinimleri: https://support.google.com/cloud/answer/13464321
- [S44] Google, uygulama kitlesi (test ve yayın): https://support.google.com/cloud/answer/15549945

Ayrıntılı araştırma notları (İngilizce, 44 kaynakla): [research/hosting-research-2026-12.md](research/hosting-research-2026-12.md).
