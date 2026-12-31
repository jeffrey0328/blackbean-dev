# Builds the public site and publishes it to the server. Usage: powershell -File .stride/134/build/deploy.ps1
# The server and key are read at run time from the machine-local file; nothing here is a secret.
$ErrorActionPreference = 'Stop'
$local = Join-Path $env:USERPROFILE '.blackbean\skills\jeffrey-product-ops-skill\local.md'
$config = Get-Content -LiteralPath $local
function Read-Local([string]$name) {
  $line = $config | Select-String -Pattern ("^" + $name + "=") | Select-Object -First 1
  if (-not $line) { throw "$name is missing from local.md" }
  return $line.Line.Split('=', 2)[1].Trim()
}
$server = Read-Local 'SERVER_PRIMARY'
$key = Read-Local 'SSH_KEY'
$bun = 'D:\BleackBean-Env\bun\node_modules\bun\bin\bun.exe'
$site = 'D:\BleackBean-Env\tmp\task134\site'
$remote = '/var/www/blackbean'
$ssh = @('-i', $key, '-o', 'StrictHostKeyChecking=accept-new', '-o', 'BatchMode=yes')

& $bun (Join-Path $PSScriptRoot 'build.ts') --site $site
if ($LASTEXITCODE -ne 0) { throw 'build failed' }

scp @ssh -r "$site\media" "$site\download" "${server}:${remote}/"
if ($LASTEXITCODE -ne 0) { throw 'upload of media and download failed' }
scp @ssh "$site\index.html" "${server}:${remote}/index.html.new"
if ($LASTEXITCODE -ne 0) { throw 'upload of index.html failed' }
ssh @ssh $server "mv ${remote}/index.html.new ${remote}/index.html"
if ($LASTEXITCODE -ne 0) { throw 'moving index.html into place failed' }
ssh @ssh $server "chmod -R u=rwX,go=rX ${remote}"
if ($LASTEXITCODE -ne 0) { throw 'setting permissions on the site folder failed' }
Write-Output "published $site to ${server}:${remote}"
