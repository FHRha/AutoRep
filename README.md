# AutoRep — Автоматические росписи в Steam и ВКонтакте из DonateX

Браузерное расширение стандарта **Manifest V3** для автоматической отправки комментариев (росписей) в профилях Steam и на стенах/постах ВКонтакте на основе входящих донатов с платформы **DonateX (`donatex.gg`)**.

## Архитектура

* **Service Worker** (`src/background/background.ts`) — управление очередями, `chrome.alarms`, жизненный цикл `offscreen`, перехват веб-токена ВК.
* **Offscreen Document** (`src/offscreen/offscreen.ts`) — постоянное SignalR-соединение с DonateX с автоматическим реконнектом (exponential backoff).
* **Реестр платформ** (`src/core/registry.ts`, `src/services/platforms/`) — модульные адаптеры `TargetPlatformAdapter` (Steam, ВК), позволяющие легко добавлять новые платформы.
* **Конфигурация эндпоинтов** (`src/config/endpoints.ts`) — единый файл со всеми URL, SignalR-хабами, заголовками и кодами ошибок.

## Сборка

```bash
npm install
npm run build
```

После сборки готовое расширение находится в папке `dist/`.

## Загрузка в Chrome / Chromium

1. Откройте `chrome://extensions/`.
2. Включите **Режим разработчика** (Developer mode).
3. Нажмите **Загрузить распакованное расширение** (Load unpacked) и выберите папку `dist/`.

## Настройка DonateX

1. **Виджет OBS (SignalR):** скопируйте ссылку на виджет оповещений из личного кабинета DonateX (`https://donatex.gg/widgets/...`) и вставьте её во вкладке **DonateX** в настройках расширения.
2. **REST API (Polling):** создайте External Token в настройках DonateX (`Настройки → API и доступ`) и вставьте его в поле API-токена.
3. **Гибридный режим:** объединяет оба источника с автоматической дедупликацией по ID транзакции и по совпадению `(username + amount + message)` в окне 60 секунд.

## Авторизация в Steam и ВК

* **Steam:** просто войдите в свой аккаунт на `steamcommunity.com` в этом же браузере — расширение автоматически использует cookies `sessionid` и `steamLoginSecure`.
* **ВКонтакте:** откройте или обновите любую страницу `vk.com` — расширение автоматически перехватит активный `access_token` веб-сессии.
