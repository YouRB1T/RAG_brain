param(
  [string]$ApiBase = "http://localhost:4000",
  [string]$FrontendUrl = "http://localhost:3000",
  [int]$TimeoutSeconds = 60
)

$ErrorActionPreference = "Stop"

function Write-Step {
  param([string]$Message)
  Write-Host "[demo] $Message"
}

function Wait-ProjectReady {
  param([string]$ProjectId)

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  do {
    Start-Sleep -Seconds 1
    $status = Invoke-RestMethod -Uri "$ApiBase/api/projects/$ProjectId/status"
    if ($status.status -eq "ready") {
      return $status
    }
    if ($status.status -eq "failed" -or $status.status -eq "partial") {
      throw "Project ended with status '$($status.status)'"
    }
  } while ((Get-Date) -lt $deadline)

  throw "Timed out waiting for project '$ProjectId' to become ready"
}

function Wait-ReportCompleted {
  param([string]$ProjectId)

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  do {
    Start-Sleep -Seconds 1
    $report = Invoke-RestMethod -Uri "$ApiBase/api/projects/$ProjectId/report"
    if ($report.status -eq "completed") {
      return $report
    }
    if ($report.status -eq "failed") {
      throw "Report generation failed"
    }
  } while ((Get-Date) -lt $deadline)

  throw "Timed out waiting for report"
}

Write-Step "Checking API health at $ApiBase"
$apiStatus = Invoke-WebRequest -UseBasicParsing "$ApiBase/api/health" | Select-Object -ExpandProperty StatusCode
if ($apiStatus -ne 200) {
  throw "API health returned $apiStatus"
}

Write-Step "Checking frontend at $FrontendUrl"
$frontendStatus = Invoke-WebRequest -UseBasicParsing $FrontendUrl | Select-Object -ExpandProperty StatusCode
if ($frontendStatus -ne 200) {
  throw "Frontend returned $frontendStatus"
}

$tempRoot = [System.IO.Path]::GetTempPath()
$sourceRoot = Join-Path $tempRoot ("vibe-rag-demo-" + [guid]::NewGuid().ToString("N"))
$zipPath = "$sourceRoot.zip"

try {
  Write-Step "Creating demo zip project"
  New-Item -ItemType Directory -Path (Join-Path $sourceRoot "src") -Force | Out-Null
  Set-Content -LiteralPath (Join-Path $sourceRoot "README.md") -Value "# Demo Project`nThis project is used to demonstrate Vibe RAG indexing."
  Set-Content -LiteralPath (Join-Path $sourceRoot "package.json") -Value '{"scripts":{"start":"node src/index.js"}}'
  Set-Content -LiteralPath (Join-Path $sourceRoot "src/index.js") -Value 'function main() { console.log("hello from Vibe RAG demo"); } main();'
  Compress-Archive -Path (Join-Path $sourceRoot "*") -DestinationPath $zipPath -Force

  Write-Step "Uploading zip to import API"
  $importJson = & curl.exe -s -f -F "file=@$zipPath" "$ApiBase/api/projects/import/zip"
  if ($LASTEXITCODE -ne 0) {
    throw "curl upload failed with exit code $LASTEXITCODE"
  }
  $import = $importJson | ConvertFrom-Json
  $projectId = $import.projectId
  Write-Step "Project created: $projectId"

  $status = Wait-ProjectReady -ProjectId $projectId
  Write-Step "Project is ready"

  Write-Step "Running retrieval query"
  $query = Invoke-RestMethod `
    -Method Post `
    -Uri "$ApiBase/api/projects/$projectId/query" `
    -ContentType "application/json" `
    -Body '{"query":"console","limit":5}'
  if (-not $query.results -or $query.results.Count -lt 1) {
    throw "Query returned no evidence chunks"
  }

  Write-Step "Creating report"
  $createdReport = Invoke-RestMethod `
    -Method Post `
    -Uri "$ApiBase/api/projects/$projectId/report" `
    -ContentType "application/json" `
    -Body '{}'
  Write-Step "Report job created: $($createdReport.reportId)"

  $report = Wait-ReportCompleted -ProjectId $projectId
  Write-Step "Report completed"

  [pscustomobject]@{
    ok = $true
    projectId = $projectId
    projectStatus = $status.status
    queryMode = $query.mode
    firstEvidenceFile = $query.results[0].filePath
    reportStatus = $report.status
    reportArtifacts = ($report.artifacts.PSObject.Properties.Name -join ",")
    frontend = $FrontendUrl
    api = $ApiBase
  } | ConvertTo-Json -Depth 4
}
finally {
  if ($sourceRoot.StartsWith($tempRoot) -and (Test-Path -LiteralPath $sourceRoot)) {
    Remove-Item -LiteralPath $sourceRoot -Recurse -Force
  }
  if ($zipPath.StartsWith($tempRoot) -and (Test-Path -LiteralPath $zipPath)) {
    Remove-Item -LiteralPath $zipPath -Force
  }
}
