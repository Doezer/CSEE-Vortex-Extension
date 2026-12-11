# Déploie l'extension Vortex S.T.A.L.K.E.R Clear Sky Enhanced Edition
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'stalker-clear-sky-ee'
$destination = Join-Path $env:APPDATA 'Vortex\plugins\stalker-clear-sky-ee'

# Ne rien supprimer si la source est incomplète
foreach ($file in 'info.json', 'index.js') {
    if (-not (Test-Path (Join-Path $source $file))) { throw "Fichier manquant : $source\$file" }
}

if (Test-Path $destination) { Remove-Item -Path $destination -Recurse -Force }
Copy-Item -Path $source -Destination $destination -Recurse

Write-Host "Extension déployée dans $destination. Redémarrez Vortex."
