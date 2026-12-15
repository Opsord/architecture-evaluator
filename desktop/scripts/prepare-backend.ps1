param(
    [switch]$SkipMavenBuild
)

$ErrorActionPreference = "Stop"

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$BackendDir = Join-Path $RepoRoot "backend"
$ResourcesDir = Join-Path $RepoRoot "desktop\src-tauri\resources"
$BackendOutDir = Join-Path $ResourcesDir "backend"
$JreOutDir = Join-Path $ResourcesDir "jre"

if (-not $SkipMavenBuild) {
    Write-Host "[prepare-backend] Building Spring Boot Fat JAR..."
    Push-Location $BackendDir
    try {
        & .\mvnw.cmd clean package -DskipTests -B
        if ($LASTEXITCODE -ne 0) {
            throw "Maven build failed with exit code $LASTEXITCODE"
        }
    }
    finally {
        Pop-Location
    }
}

$TargetDir = Join-Path $BackendDir "target"
$Jars = @(Get-ChildItem -Path $TargetDir -Filter "architecture_evaluator_backend-*.jar" -File |
    Where-Object { $_.Name -notmatch '-(plain|sources|javadoc)\.jar$' })

if ($Jars.Count -ne 1) {
    $Found = ($Jars | ForEach-Object { $_.Name }) -join ", "
    throw "Expected exactly 1 runnable backend JAR in $TargetDir, found $($Jars.Count): [$Found]"
}

$SourceJar = $Jars[0].FullName
New-Item -ItemType Directory -Force -Path $BackendOutDir | Out-Null
Copy-Item -Path $SourceJar -Destination (Join-Path $BackendOutDir "app.jar") -Force
Write-Host "[prepare-backend] Copied $($Jars[0].Name) -> $BackendOutDir\app.jar"

if (Test-Path $JreOutDir) {
    Remove-Item -Path $JreOutDir -Recurse -Force
}

$JlinkModules = @(
    "java.base",
    "java.logging",
    "java.xml",
    "java.sql",
    "java.desktop",
    "java.management",
    "java.naming",
    "java.instrument",
    "java.security.jgss",
    "jdk.unsupported",
    "jdk.crypto.ec",
    "jdk.charsets"
) -join ","

Write-Host "[prepare-backend] Generating custom JRE 21 via jlink..."
& jlink `
    --add-modules $JlinkModules `
    --strip-debug `
    --no-man-pages `
    --no-header-files `
    --compress=zip-6 `
    --output $JreOutDir

if ($LASTEXITCODE -ne 0) {
    throw "jlink failed with exit code $LASTEXITCODE"
}

$JavaExe = Join-Path $JreOutDir "bin\java.exe"
if (-not (Test-Path $JavaExe)) {
    throw "Expected java.exe not found at $JavaExe"
}

$ExtractorDir = Join-Path $RepoRoot "analyzers\ts-extractor"
$AnalyzersOutDir = Join-Path $ResourcesDir "analyzers"
if (-not (Test-Path (Join-Path $ExtractorDir "package.json"))) {
    throw "Expected ts-extractor package.json not found at $ExtractorDir"
}

Write-Host "[prepare-backend] Building standalone Node SEA TypeScript extractor..."
Push-Location $ExtractorDir
try {
    & pnpm install
    if ($LASTEXITCODE -ne 0) {
        throw "ts-extractor pnpm install failed with exit code $LASTEXITCODE"
    }
    & pnpm run build:sea
    if ($LASTEXITCODE -ne 0) {
        throw "ts-extractor Node SEA build failed with exit code $LASTEXITCODE"
    }
}
finally {
    Pop-Location
}
$SeaExe = Join-Path $ExtractorDir "dist\ts-extractor.exe"
if (-not (Test-Path $SeaExe)) {
    throw "Expected standalone extractor not found at $SeaExe"
}
if (Test-Path $AnalyzersOutDir) {
    Remove-Item -Path $AnalyzersOutDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $AnalyzersOutDir | Out-Null
Copy-Item -Path $SeaExe -Destination (Join-Path $AnalyzersOutDir "ts-extractor.exe") -Force
Write-Host "[prepare-backend] Copied ts-extractor.exe -> $AnalyzersOutDir\ts-extractor.exe"

Write-Host "[prepare-backend] Done. Resources ready in $ResourcesDir"
