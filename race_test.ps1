# race_test.ps1 - Скрипт для проверки защиты от гонок (Race Condition) для Windows PowerShell

Write-Host "═══════════════════════════════════════════════════════════"
Write-Host "  Тест защиты от гонок (Race Condition Test)"
Write-Host "═══════════════════════════════════════════════════════════"
Write-Host ""

# Проверка, запущен ли сервер
try {
    $null = Invoke-RestMethod -Uri "http://localhost:3000" -TimeoutSec 2 -ErrorAction Stop
    Write-Host "✅ Сервер доступен" -ForegroundColor Green
} catch {
    Write-Host "❌ Сервер не запущен на http://localhost:3000" -ForegroundColor Red
    Write-Host "   Запустите: npm start" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "📝 Вход как диспетчер..." -ForegroundColor Cyan

# Логин диспетчера
$loginBody = @{
    username = "dispatcher"
    password = "dispatcher123"
} | ConvertTo-Json

try {
    $loginResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/auth/login" `
        -Method POST `
        -ContentType "application/json" `
        -Body $loginBody
    
    $sessionId = $loginResponse.sessionId
    Write-Host "✅ Session ID получен: $sessionId" -ForegroundColor Green
} catch {
    Write-Host "❌ Не удалось войти: $_" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "📋 Создаём тестовую заявку..." -ForegroundColor Cyan

# Создаём заявку
$requestBody = @{
    clientName = "Race Test Client"
    phone = "+7 (999) 000-00-00"
    address = "Race Test Street, 1"
    problemText = "Testing race condition"
} | ConvertTo-Json

try {
    $createResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/requests" `
        -Method POST `
        -ContentType "application/json" `
        -Body $requestBody `
        -Headers @{ "X-Session-Id" = $sessionId }
    
    $requestId = $createResponse.request.id
    Write-Host "✅ Заявка создана: ID=$requestId" -ForegroundColor Green
} catch {
    Write-Host "❌ Не удалось создать заявку: $_" -ForegroundColor Red
    exit 1
}

# Логин мастера
Write-Host ""
Write-Host "📝 Вход как master1..." -ForegroundColor Cyan

$masterLoginBody = @{
    username = "master1"
    password = "master123"
} | ConvertTo-Json

try {
    $masterLoginResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/auth/login" `
        -Method POST `
        -ContentType "application/json" `
        -Body $masterLoginBody
    
    $masterSession = $masterLoginResponse.sessionId
    Write-Host "✅ Master session получен" -ForegroundColor Green
} catch {
    Write-Host "❌ Не удалось войти как мастер: $_" -ForegroundColor Red
    exit 1
}

# Назначаем заявку на мастера
Write-Host ""
Write-Host "📋 Назначаем заявку на master1..." -ForegroundColor Cyan

$assignBody = @{
    masterId = 2
} | ConvertTo-Json

try {
    $null = Invoke-RestMethod -Uri "http://localhost:3000/api/requests/$requestId/assign" `
        -Method PUT `
        -ContentType "application/json" `
        -Body $assignBody `
        -Headers @{ "X-Session-Id" = $sessionId }
    
    Write-Host "✅ Заявка назначена" -ForegroundColor Green
} catch {
    Write-Host "❌ Не удалось назначить: $_" -ForegroundColor Red
}

Write-Host ""
Write-Host "🏁 Запуск параллельных запросов 'Взять в работу'..." -ForegroundColor Cyan
Write-Host ""

# Функция для выполнения запроса
function Invoke-TakeRequest {
    param($requestId, $session)
    
    try {
        $response = Invoke-RestMethod -Uri "http://localhost:3000/api/requests/$requestId/take" `
            -Method PUT `
            -ContentType "application/json" `
            -Headers @{ "X-Session-Id" = $session } `
            -ErrorAction Stop
        
        return @{ Success = $true; Response = $response; StatusCode = 200 }
    } catch {
        if ($_.Exception.Response.StatusCode -eq 409) {
            $errorBody = $_.ErrorDetails.Message | ConvertFrom-Json
            return @{ Success = $false; Response = $errorBody; StatusCode = 409; Conflict = $true }
        }
        return @{ Success = $false; Error = $_.Exception.Message; StatusCode = $_.Exception.Response.StatusCode }
    }
}

# Запускаем два запроса параллельно
$job1 = Start-Job -ScriptBlock {
    param($requestId, $session)
    
    try {
        $response = Invoke-RestMethod -Uri "http://localhost:3000/api/requests/$requestId/take" `
            -Method PUT `
            -ContentType "application/json" `
            -Headers @{ "X-Session-Id" = $session }
        
        return @{ Success = $true; Response = $response; StatusCode = 200 }
    } catch {
        if ($_.Exception.Response.StatusCode -eq 409) {
            return @{ Success = $false; StatusCode = 409; Conflict = $true }
        }
        return @{ Success = $false; StatusCode = $_.Exception.Response.StatusCode }
    }
} -ArgumentList $requestId, $masterSession

$job2 = Start-Job -ScriptBlock {
    param($requestId, $session)
    
    try {
        $response = Invoke-RestMethod -Uri "http://localhost:3000/api/requests/$requestId/take" `
            -Method PUT `
            -ContentType "application/json" `
            -Headers @{ "X-Session-Id" = $session }
        
        return @{ Success = $true; Response = $response; StatusCode = 200 }
    } catch {
        if ($_.Exception.Response.StatusCode -eq 409) {
            return @{ Success = $false; StatusCode = 409; Conflict = $true }
        }
        return @{ Success = $false; StatusCode = $_.Exception.Response.StatusCode }
    }
} -ArgumentList $requestId, $masterSession

# Ждём завершения
$job1, $job2 | Wait-Job | Receive-Job

$result1 = $job1 | Receive-Job
$result2 = $job2 | Receive-Job

# Удаляем джобы
$job1, $job2 | Remove-Job

Write-Host "📊 Результаты:" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Запрос 1: HTTP $($result1.StatusCode)"
if ($result1.Success) {
    Write-Host "  Успех!" -ForegroundColor Green
} elseif ($result1.Conflict) {
    Write-Host "  Конфликт (409)" -ForegroundColor Yellow
} else {
    Write-Host "  Ошибка: $($result1.Error)" -ForegroundColor Red
}

Write-Host ""
Write-Host "  Запрос 2: HTTP $($result2.StatusCode)"
if ($result2.Success) {
    Write-Host "  Успех!" -ForegroundColor Green
} elseif ($result2.Conflict) {
    Write-Host "  Конфликт (409)" -ForegroundColor Yellow
} else {
    Write-Host "  Ошибка: $($result2.Error)" -ForegroundColor Red
}

Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════"

$successCount = ($result1.Success, $result2.Success | Where-Object { $_ }).Count
$conflictCount = ($result1.Conflict, $result2.Conflict | Where-Object { $_ }).Count

Write-Host "  Итоги:"
Write-Host "    Успешных запросов: $successCount"
Write-Host "    Конфликтов (409):  $conflictCount"
Write-Host ""

if ($successCount -eq 1 -and $conflictCount -eq 1) {
    Write-Host "  ✅ Тест ПРОЙДЕН! Защита от гонок работает корректно." -ForegroundColor Green
    exit 0
} else {
    Write-Host "  ❌ Тест НЕ ПРОЙДЕН! Ожидалось: 1 успех, 1 конфликт." -ForegroundColor Red
    exit 1
}
