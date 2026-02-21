#!/bin/bash
# race_test.sh - Скрипт для проверки защиты от гонок (race condition)
# Запускает два параллельных запроса на взятие заявки в работу

echo "═══════════════════════════════════════════════════════════"
echo "  Тест защиты от гонок (Race Condition Test)"
echo "═══════════════════════════════════════════════════════════"
echo ""

# Проверка, запущен ли сервер
if ! curl -s http://localhost:3000 > /dev/null; then
    echo "❌ Сервер не запущен на http://localhost:3000"
    echo "   Запустите: npm start"
    exit 1
fi

echo "✅ Сервер доступен"
echo ""

# Логин диспетчера для получения сессии
echo "📝 Вход как диспетчер..."
LOGIN_RESPONSE=$(curl -s -X POST http://localhost:3000/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"username":"dispatcher","password":"dispatcher123"}')

SESSION_ID=$(echo $LOGIN_RESPONSE | grep -o '"sessionId":"[^"]*"' | cut -d'"' -f4)

if [ -z "$SESSION_ID" ]; then
    echo "❌ Не удалось получить sessionId"
    echo "   Ответ сервера: $LOGIN_RESPONSE"
    exit 1
fi

echo "✅ Session ID получен: $SESSION_ID"
echo ""

# Назначаем заявку на мастера (для теста)
echo "📋 Создаём тестовую заявку и назначаем на master1..."

# Создаём заявку
CREATE_RESPONSE=$(curl -s -X POST http://localhost:3000/api/requests \
    -H "Content-Type: application/json" \
    -H "X-Session-Id: $SESSION_ID" \
    -d '{
        "clientName": "Race Test Client",
        "phone": "+7 (999) 000-00-00",
        "address": "Race Test Street, 1",
        "problemText": "Testing race condition"
    }')

REQUEST_ID=$(echo $CREATE_RESPONSE | grep -o '"id":[0-9]*' | head -1 | cut -d':' -f2)

if [ -z "$REQUEST_ID" ]; then
    echo "❌ Не удалось создать заявку"
    echo "   Ответ сервера: $CREATE_RESPONSE"
    exit 1
fi

echo "✅ Заявка создана: ID=$REQUEST_ID"

# Назначаем на master1
echo "📋 Назначаем заявку на master1..."

# Сначала логинимся как master1
MASTER_LOGIN=$(curl -s -X POST http://localhost:3000/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"username":"master1","password":"master123"}')

MASTER_SESSION=$(echo $MASTER_LOGIN | grep -o '"sessionId":"[^"]*"' | cut -d'"' -f4)

ASSIGN_RESPONSE=$(curl -s -X PUT "http://localhost:3000/api/requests/$REQUEST_ID/assign" \
    -H "Content-Type: application/json" \
    -H "X-Session-Id: $SESSION_ID" \
    -d "{\"masterId\":2}")

echo "✅ Заявка назначена"
echo ""

# Теперь запускаем два параллельных запроса на взятие в работу
echo "🏁 Запуск параллельных запросов 'Взять в работу'..."
echo ""

# Файлы для результатов
RESULT1="/tmp/race_result1_$$.txt"
RESULT2="/tmp/race_result2_$$.txt"

# Запускаем два запроса одновременно
curl -s -w "\n%{http_code}" -X PUT "http://localhost:3000/api/requests/$REQUEST_ID/take" \
    -H "Content-Type: application/json" \
    -H "X-Session-Id: $MASTER_SESSION" \
    -o "$RESULT1" &
PID1=$!

curl -s -w "\n%{http_code}" -X PUT "http://localhost:3000/api/requests/$REQUEST_ID/take" \
    -H "Content-Type: application/json" \
    -H "X-Session-Id: $MASTER_SESSION" \
    -o "$RESULT2" &
PID2=$!

# Ждём завершения обоих запросов
wait $PID1
wait $PID2

# Читаем результаты
BODY1=$(head -n -1 "$RESULT1")
HTTP1=$(tail -n 1 "$RESULT1")
BODY2=$(head -n -1 "$RESULT2")
HTTP2=$(tail -n 1 "$RESULT2")

# Очищаем временные файлы
rm -f "$RESULT1" "$RESULT2"

echo "📊 Результаты:"
echo ""
echo "  Запрос 1: HTTP $HTTP1"
echo "  $BODY1" | head -c 200
echo ""
echo ""
echo "  Запрос 2: HTTP $HTTP2"
echo "  $BODY2" | head -c 200
echo ""

# Анализируем результаты
SUCCESS_COUNT=0
CONFLICT_COUNT=0

if [ "$HTTP1" = "200" ]; then
    SUCCESS_COUNT=$((SUCCESS_COUNT + 1))
elif [ "$HTTP1" = "409" ]; then
    CONFLICT_COUNT=$((CONFLICT_COUNT + 1))
fi

if [ "$HTTP2" = "200" ]; then
    SUCCESS_COUNT=$((SUCCESS_COUNT + 1))
elif [ "$HTTP2" = "409" ]; then
    CONFLICT_COUNT=$((CONFLICT_COUNT + 1))
fi

echo "═══════════════════════════════════════════════════════════"
echo "  Итоги:"
echo "    Успешных запросов: $SUCCESS_COUNT"
echo "    Конфликтов (409):  $CONFLICT_COUNT"
echo ""

if [ "$SUCCESS_COUNT" -eq 1 ] && [ "$CONFLICT_COUNT" -eq 1 ]; then
    echo "  ✅ Тест ПРОЙДЕН! Защита от гонок работает корректно."
    exit 0
else
    echo "  ❌ Тест НЕ ПРОЙДЕН! Ожидалось: 1 успех, 1 конфликт."
    exit 1
fi
