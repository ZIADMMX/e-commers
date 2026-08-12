# Signal Gym SaaS - PostgreSQL Backup Script (Windows PowerShell)
param (
    [string]$ContainerName = "signal_postgres",
    [string]$DatabaseName = "signal_db",
    [string]$DbUser = "postgres",
    [string]$BackupDir = ".\backups"
)

$ErrorActionPreference = "Stop"
$Timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$Filename = "signal_backup_$Timestamp.sql"
$CompressedFile = "$Filename.gz"

if (!(Test-Path -Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir | Out-Null
}

$OutputPath = Join-Path -Path $BackupDir -ChildPath $Filename

Write-Host "📦 Starting PostgreSQL Backup for [$DatabaseName]..." -ForegroundColor Cyan

try {
    # Run pg_dump inside Docker container
    docker exec -t $ContainerName pg_dump -U $DbUser -d $DatabaseName > $OutputPath

    Write-Host "✅ Backup Dump Created: $OutputPath" -ForegroundColor Green
} catch {
    Write-Host "❌ Backup Failed: $_" -ForegroundColor Red
}
