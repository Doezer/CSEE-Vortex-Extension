# Déploie l'extension Vortex S.T.A.L.K.E.R Clear Sky Enhanced Edition
$source = "c:\Users\Vincent\Repos\Perso\csee_vortex_extension\stalker-clear-sky-ee"
$destination = "$env:APPDATA\Vortex\plugins\stalker-clear-sky-ee"

Write-Host "Source : $source"
Write-Host "Destination : $destination"

# Supprime l'ancienne version si elle existe
if (Test-Path $destination) {
    Write-Host "Suppression de l'ancienne version..."
    Remove-Item -Path $destination -Recurse -Force
    Write-Host "Ancienne version supprimée."
}

# Crée le dossier destination
Write-Host "Création du dossier de destination..."
New-Item -ItemType Directory -Path $destination | Out-Null
Write-Host "Dossier créé."

# Copie tous les fichiers et sous-dossiers
Write-Host "Copie des fichiers en cours..."
Copy-Item -Path "$source\*" -Destination $destination -Recurse -Force
Write-Host "Fichiers copiés."

# Vérifie la copie
if ((Test-Path "$destination\info.json") -and (Test-Path "$destination\index.js")) {
    Write-Host "Extension déployée avec succès dans $destination"
} else {
    Write-Host "Erreur lors du déploiement. Vérifiez les chemins et les permissions."
}
