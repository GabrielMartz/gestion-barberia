# ============================================================
#   Prepara la base de datos en cualquier PC con PostgreSQL.
#   Uso:  npm run db:setup
#   Pedirá la contraseña del usuario postgres.
# ============================================================
param(
    [string]$PostgresPassword
)

$ErrorActionPreference = 'Stop'

function Find-Psql {
    $enPath = Get-Command psql.exe -ErrorAction SilentlyContinue
    if ($enPath) { return $enPath.Source }

    $raices = @(
        'C:\Program Files\PostgreSQL',
        'C:\Program Files (x86)\PostgreSQL'
    )
    $encontrados = foreach ($raiz in $raices) {
        if (Test-Path $raiz) {
            Get-ChildItem -Path $raiz -Recurse -Filter psql.exe -ErrorAction SilentlyContinue |
                Select-Object -ExpandProperty FullName
        }
    }
    if ($encontrados) {
        $binarios = $encontrados | Where-Object { $_ -match '\\bin\\psql\.exe$' }
        if ($binarios) { $encontrados = $binarios }
        return ($encontrados | Sort-Object -Descending | Select-Object -First 1)
    }

    $manual = Read-Host 'No encontré psql.exe. Pegá la ruta completa (ENTER para salir)'
    if (-not $manual) { exit 1 }
    return $manual.Trim('"')
}

$psql = Find-Psql
Write-Host ""
Write-Host "PostgreSQL encontrado en: $psql"

if ($PostgresPassword) {
    $clave = $PostgresPassword
} else {
    $segura = Read-Host 'Contraseña del usuario postgres' -AsSecureString
    $clave = [System.Net.NetworkCredential]::new('', $segura).Password
}
$env:PGPASSWORD = $clave

# Crear el rol y la base solo si no existen (repetible).
$rol = & $psql -U postgres -h 127.0.0.1 -tAc "SELECT 1 FROM pg_roles WHERE rolname='barberia_user'"
if (-not $rol) {
    & $psql -U postgres -h 127.0.0.1 -c "CREATE USER barberia_user WITH PASSWORD 'barberia123';"
    Write-Host 'Usuario barberia_user creado.'
}

$base = & $psql -U postgres -h 127.0.0.1 -tAc "SELECT 1 FROM pg_database WHERE datname='gestion_barberia'"
if (-not $base) {
    & $psql -U postgres -h 127.0.0.1 -c "CREATE DATABASE gestion_barberia OWNER barberia_user;"
    Write-Host 'Base gestion_barberia creada.'
}

# El schema se ejecuta con el usuario de la aplicacion.
$env:PGPASSWORD = 'barberia123'
$schema = Join-Path $PSScriptRoot 'schema.sql'
& $psql -U barberia_user -h 127.0.0.1 -d gestion_barberia -f $schema

Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
Write-Host ""
Write-Host 'Listo. Ahora ejecuta: npm run dev'
Write-Host 'Luego abre http://localhost:3000'
