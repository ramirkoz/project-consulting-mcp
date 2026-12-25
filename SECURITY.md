# Security policy / Політика безпеки

## English

### Scope

Report suspected vulnerabilities affecting the current public releases of Project Consulting MCP (Index) and Coster Local CLI/MCP, or their documented interfaces. Older versions may be affected; identify the exact version in a private report. This policy is not a security certification or a guarantee of support for every historical version.

### Reporting a vulnerability

1. For Project Consulting MCP, open [GitHub Security Advisories](https://github.com/ramirkoz/project-consulting-mcp/security/advisories). If **Report a vulnerability** is available, use that private form.
2. If the private form is unavailable, send a private message with the **Contact developer** button on the [official developer page](https://pc.zp.ua/developers/). A [GitHub issue](https://github.com/ramirkoz/project-consulting-mcp/issues/new) may only ask for a private security contact: do not include any vulnerability details or proof of concept in a public issue.
3. Once a private channel is established, share the affected package and version, environment, expected and observed behavior, impact and minimal reproducible steps using synthetic data. Do not send billing exports, ResearchBundles, credentials, tokens, customer identifiers or other sensitive information.

Please coordinate disclosure privately before publication. Do not test against other users, access their data, disrupt the production service or attempt to bypass authorization. We do not advertise a bug bounty or a guaranteed response time.

### Product boundaries

Index returns metadata and read-only guidance, not verified third-party runtime or security certification. Coster Local operates on explicitly selected startup files and provides a minimized audit summary to the configured MCP client; that client may forward the summary. Never assume a connected client is trusted. Neither package grants research consent or accepts payments.

## Українською

### Сфера дії

Повідомляйте про ймовірні вразливості актуальних публічних випусків Project Consulting MCP (Index), Coster Local CLI/MCP та їх задокументованих інтерфейсів. У приватному повідомленні зазначайте точну версію пакета. Ця політика не є сертифікацією безпеки або гарантією підтримки всіх попередніх версій.

### Як повідомити

1. Відкрийте [GitHub Security Advisories](https://github.com/ramirkoz/project-consulting-mcp/security/advisories). Якщо доступна кнопка **Report a vulnerability**, скористайтеся приватною формою.
2. Якщо форма недоступна, надішліть приватне повідомлення кнопкою **Написати розробнику** на [офіційній сторінці розробників](https://pc.zp.ua/developers/). У [GitHub issue](https://github.com/ramirkoz/project-consulting-mcp/issues/new) можна лише попросити приватний канал зв'язку: не публікуйте там подробиць вразливості або прикладів експлуатації.
3. Після встановлення приватного каналу надайте назву й версію пакета, середовище, очікувану та фактичну поведінку, можливий вплив і мінімальні кроки відтворення із синтетичними даними. Не надсилайте фінансові експорти, ResearchBundle, облікові дані, токени, ідентифікатори клієнтів чи іншу конфіденційну інформацію.

Просимо узгоджувати розкриття інформації приватно. Не перевіряйте вразливості на інших користувачах, не отримуйте доступу до їхніх даних, не порушуйте роботу production та не обходьте авторизацію. Програми винагород або гарантованого строку відповіді не заявлено.

### Межі продуктів

Index надає метадані та довідкову інформацію в режимі читання, а не підтвердження безпеки чи працездатності сторонніх сервісів. Coster Local працює з явно обраними під час запуску файлами та передає мінімізований результат аудиту налаштованому MCP-клієнту, який може переслати його далі. Клієнт має бути довіреним. Жоден пакет не надає згоди на дослідницький збір даних і не приймає платежі.

## Release verification / Перевірка випусків

[Published archive verification / Перевірка опублікованих архівів](docs/RELEASE-VERIFICATION.md).
