# Circle FTP (BDIX) – Stremio Addon

Scraper (GitHub Actions / local) → `data/*.json` → Vercel e static data serve kore. Live scraping nai, tai fast.

## Setup
1. Notun GitHub repo banao, ei shob file upload koro (`.github` folder shoho).
2. Repo > Settings > Actions > General > Workflow permissions = **Read and write**.
3. Vercel e repo import koro (Framework: Other). Deploy hobe.
4. Data anar jonno scraper run koro (niche dekho).
5. Browser e `https://<tomar-app>.vercel.app/` khulo → **Install in Stremio**.

## Scraper run
Circle FTP BDIX hote pare, GitHub er server (USA) theke connect nao hote pare.

**Option A – Local (shobcheye easy):** PC te Node 18+ thakle
```
npm run scrape        # shudhu notun (recent)
npm run scrape:full   # shob
git add data && git commit -m "update" && git push
```
Push korle Vercel auto redeploy hobe.

**Option B – GitHub Actions:** Actions > "Scrape Circle FTP" > Run workflow.
GitHub runner theke connect na hole BD te thaka PC ke *self-hosted runner* baniye `runner` e `self-hosted` dao.

Env: `MODE=recent|full`, `PAGES=3`, `CONCURRENCY=6`, `REFRESH_SERIES=1`

## Note
- Stream link gula http + BDIX, tai playback e Stremio device BDIX network e thakte hobe.
- Stremio Web (https) e http stream block hote pare; Android/Windows/TV app use koro.
