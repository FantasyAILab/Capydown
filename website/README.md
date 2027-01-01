# Capydown website

Static site: HTML + CSS + a little vanilla JS. No build step, no CDN, no web fonts. All asset paths are relative.

```
website/
├── index.html        English (default homepage)
├── zh/index.html     简体中文
├── en/index.html     Redirects to ../ so old /en/ links keep working
├── style.css         Shared by both languages
├── main.js           Nav hairline on scroll
└── assets/           Screenshots, Tangerine Onsen capybara icon, favicons
```

## Local preview

```bash
cd website
python3 -m http.server 8080
# open http://localhost:8080/
```

## Deploy

GitHub Pages publishes the `website/` directory via `.github/workflows/pages.yml` on pushes to `main`.

The site lives at <https://fantasyailab.github.io/Capydown/> (Chinese: <https://fantasyailab.github.io/Capydown/zh/>). Canonical, `og:url`, `og:image` and `hreflang` use these absolute URLs.
