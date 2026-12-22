# Реєстр невідповідностей

Веб-додаток для перегляду, створення та експорту записів реєстру невідповідностей.
Статичний сайт (GitHub Pages) + ArcGIS Enterprise Feature Service, вхід через ArcGIS Portal (OAuth 2.0 PKCE).

## Локальний запуск

    npm install
    npm run dev

Адреса: http://localhost:5173/NonconformitiesRegister/
Перегляд інтерфейсу з вигаданими даними без входу: додайте `?demo` (лише в режимі розробки).

## Налаштування Portal

У зареєстрованому застосунку (Client ID у `src/config.ts`) додайте Redirect URLs:

- `https://haloukrainegis.github.io/NonconformitiesRegister/`
- `http://localhost:5173/NonconformitiesRegister/`

Користувачам потрібен доступ до feature service (читання, додавання та редагування) і до файлу
`ukr_staff_list.csv` на порталі (список працівників завантажується при кожному запуску).

## Публікація

У налаштуваннях репозиторію: Settings → Pages → Source: **GitHub Actions**. Кожен push у `main` публікує сайт.
