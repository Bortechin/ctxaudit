# ctxaudit

[English](README.md) · **Türkçe**

[![CI](https://github.com/Bortechin/ctxaudit/actions/workflows/ci.yml/badge.svg)](https://github.com/Bortechin/ctxaudit/actions/workflows/ci.yml)

`CLAUDE.md`, `AGENTS.md` ve Cursor kuralların sana haber vermeden eskir. ctxaudit artık olmayan dosyaları, çalışmayan komutları ve birbiriyle çelişen kuralları bulur.

<p align="center">
  <img src="docs/report.svg" width="860" alt="Örnek bir projenin ctxaudit raporu: olmayan bir dosya, olmayan bir komut, bozuk bir ayar ve paket yöneticisi konusunda çelişen iki dosya.">
</p>

## Dene

[Node.js](https://nodejs.org) 20 ya da üstü ve Git gerekiyor. Projenin klasöründe terminal aç:

```bash
npx -y github:Bortechin/ctxaudit
```

Yalnız dosyaları okur. Hiçbir şeyi değiştirmez, bilgisayarından dışarı bir şey göndermez.

> npm 12, doğrudan GitHub'dan gelen paketleri engelliyor. `EALLOWGIT` hatası görürsen şöyle yaz: `npx -y --allow-git=all github:Bortechin/ctxaudit`

## Nelere bakar?

| Kontrol | Örnek |
| :--- | :--- |
| Olmayan dosyalar | `src/auth/legacy.ts` yazıyor ama silinmiş |
| Olmayan komutlar | `pnpm lint` yazıyor ama `package.json` içinde `lint` yok |
| Çelişkiler | Bir dosya pnpm diyor, öbürü npm. Biri tab diyor, öbürü boşluk |
| Tekrarlar | Aynı paragraf iki dosyadan birden yükleniyor |
| Bozuk kural başlıkları | Hiç devreye girmeyecek bir Cursor ya da Copilot kuralı |
| Boyut | Bu dosyaların her oturumda yaklaşık kaç token harcadığı |

Tanıdığı dosyalar: `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursorrules`, `.cursor/rules`, `.github/copilot-instructions.md`, `.github/instructions`, `.windsurfrules`, `.clinerules`. Alt klasörlere de bakar.

## Seçenekler

| Seçenek | Ne yapar? |
| :--- | :--- |
| `ctxaudit <klasör>` | Başka bir klasöre bakar |
| `--max-tokens 6000` | Dosyaların toplamı bunu geçerse hata verir |
| `--max-file-tokens 3000` | Tek bir dosya bunu geçerse hata verir |
| `--strict` | Uyarılarda da hata verir |
| `--markdown`, `--json` | Pull request ya da başka bir araç için rapor verir |

Çıkış kodları: `0` sorun yok, `1` sorun bulundu, `2` seçenek ya da klasör yanlış. Token sayıları tahminidir, her model biraz farklı sayar.

## GitHub Actions

```yaml
name: ctxaudit

on: [pull_request]

jobs:
  ctxaudit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: npx -y github:Bortechin/ctxaudit --max-tokens 6000
```

[Sorun bildir](https://github.com/Bortechin/ctxaudit/issues) · [MIT lisansı](LICENSE)
