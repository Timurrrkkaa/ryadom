# Push-сервер для «Рядом» (Cloudflare Workers, бесплатно)

Присылает партнёру уведомление, даже когда приложение закрыто.

## Развернуть (через сайт Cloudflare, без терминала)

1. Зарегистрируйся на https://dash.cloudflare.com (бесплатный тариф).
2. **Workers & Pages → Create → Create Worker**, имя `ryadom-push`, нажми **Deploy**.
3. Нажми **Edit code**, удали весь пример, вставь содержимое файла `worker.js` из этой папки
   (на GitHub: файл → кнопка «Copy raw file») и нажми **Deploy**.
4. **Settings → Variables and Secrets → Add** (тип *Secret* для приватного ключа):
   - `VAPID_PUBLIC_KEY` — публичный ключ (тот же, что в `.env.production`)
   - `VAPID_PRIVATE_KEY` — приватный ключ (секрет, нигде не публиковать)
   - `VAPID_SUBJECT` — `mailto:твоя-почта@example.com`
   
   Нажми **Deploy**.
5. Скопируй адрес Worker (`https://ryadom-push.<имя>.workers.dev`) и впиши его в `VITE_PUSH_URL`
   в `.env.production` (или передай разработчику), затем запушь — сайт пересоберётся.

Необязательные переменные: `ALLOWED_ORIGINS` (по умолчанию `https://timurrrkkaa.github.io` и localhost),
`FIREBASE_PROJECT_ID` (по умолчанию `paire-pour-paire`).

## Разработка

```
npm install
npm run build   # собирает worker.js
npm test        # локальная проверка: шифрование, подпись VAPID, отказы
```
