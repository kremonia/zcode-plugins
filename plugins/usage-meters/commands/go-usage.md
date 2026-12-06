---
description: Показать остаток лимитов OpenCode Go (5 часов / неделя / месяц)
---

Вызови MCP-инструмент `go_usage` (сервер `opencode_go_usage`) и выведи результат компактным блоком в стиле панели ZCode «Usage remaining»:

```
Usage remaining (OpenCode Go)
  5 hours  <остаток>% · сброс <ЧЧ:ММ>
  Weekly   <остаток>% · сброс <ДД.ММ>
  Monthly  <остаток>% · сброс <ДД.ММ.ГГГГ>
```

Помни: в API `percent` — использованное, остаток = 100 − percent. При `status != ok` добавь ⚠ и предупреждение. Если инструмент недоступен — сообщи ошибку MCP-сервера `opencode_go_usage` и предложи проверить Settings → MCP.
