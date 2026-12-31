$ErrorActionPreference = 'Stop'
# Resets the local Docker dev stack and recreates the clean Inventory manual-test baseline.
# Run from anywhere: powershell -ExecutionPolicy Bypass -File .\Testing_doc_manual\reset-baseline.ps1
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location (Join-Path $repo 'deploy\local')
try {
  docker compose --env-file .env -f docker-compose.dev.yml down -v --remove-orphans | Out-Null
  docker compose --env-file .env -f docker-compose.dev.yml up -d | Out-Null
  $healthy = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 2
    $status = docker inspect --format '{{.State.Health.Status}}' anita-dev-backend-1 2>$null
    $dash = docker inspect --format '{{.State.Health.Status}}' anita-dev-dashboard-1 2>$null
    if ($status -eq 'healthy' -and $dash -eq 'healthy') { $healthy = $true; break }
  }
  if (-not $healthy) { throw 'Containers did not become healthy in time.' }

  $users = @(
    @('+919876543210','Field Visitor Dev','field_visitor','FieldDevPassw0rd!'),
    @('+919700000001','Reporting Manager Dev','reporting_manager','ManagerDevPassw0rd!'),
    @('+447700900003','Master Data Admin Dev','master_data_admin','MasterDataDevPassw0rd!'),
    @('+447700900004','Inventory User Dev','inventory_user','InventoryDevPassw0rd!'),
    @('+447700900005','Website Admin Dev','website_admin','WebsiteDevPassw0rd!'),
    @('+447700900006','Accounts User Dev','accounts','AccountsDevPassw0rd!')
  )
  foreach ($u in $users) {
    docker exec anita-dev-backend-1 python -m app.cli create-user --phone $u[0] --name $u[1] --role $u[2] --password $u[3] | Out-Null
  }

  $base = 'http://127.0.0.1:18010'
  $login = Invoke-RestMethod -Uri "$base/v1/auth/login" -Method Post -ContentType 'application/json' -Body (@{ phone = '+919812345678'; password = 'LocalDevPassw0rd!' } | ConvertTo-Json -Compress)
  $token = $login.access_token
  function Post-Json($path, $body, $key) {
    $h = @{ Authorization = "Bearer $token"; 'X-Actor-Phone' = '+919812345678'; 'Idempotency-Key' = $key }
    return Invoke-RestMethod -Uri "$base$path" -Method Post -ContentType 'application/json' -Headers $h -Body ($body | ConvertTo-Json -Compress -Depth 8)
  }
  $central = Post-Json '/v1/stock-locations' @{ code='CENTRAL-STORE'; name='Central store'; kind='stores'; active=$true } 'manual-loc-central'
  $van = Post-Json '/v1/stock-locations' @{ code='VAN-01'; name='Field Service Van 1'; kind='van'; active=$true; warehouse_location_id=$central.id } 'manual-loc-van'
  $m1 = Post-Json '/v1/materials' @{ code='INV-001'; name='X-Ray Tube Fuse 5A'; description='Baseline test material for opening stock, adjustments and transfers.'; unit='pcs'; default_location_id=$central.id; category='Spare Parts'; chargeable=$false; unit_price_minor=0; cost_price_minor=10000; hsn_sac='8504'; gst_rate_bp=1800; part_number='PN-INV-001'; barcode='INV-BAR-001'; minimum_level=5; serialised=$false } 'manual-mat-inv001'
  $m2 = Post-Json '/v1/materials' @{ code='INV-002'; name='Ultrasound Probe Gel'; description='Baseline consumable for supplier receipt and hold tests.'; unit='bottle'; default_location_id=$central.id; category='Consumables'; chargeable=$false; unit_price_minor=0; cost_price_minor=20000; hsn_sac='3006'; gst_rate_bp=1200; part_number='PN-INV-002'; barcode='INV-BAR-002'; minimum_level=3; serialised=$false } 'manual-mat-inv002'
  $m3 = Post-Json '/v1/materials' @{ code='INV-SER-001'; name='Digital Detector Panel'; description='Serialised baseline material for serial receipt and transfer tests.'; unit='pcs'; default_location_id=$central.id; category='Equipment Parts'; chargeable=$false; unit_price_minor=0; cost_price_minor=200000; hsn_sac='9022'; gst_rate_bp=1800; part_number='PN-INV-SER-001'; barcode='INV-BAR-SER-001'; minimum_level=1; serialised=$true } 'manual-mat-invser001'
  [pscustomobject]@{ CentralId=$central.id; VanId=$van.id; Inv001=$m1.id; Inv002=$m2.id; InvSer001=$m3.id } | ConvertTo-Json -Compress
  docker exec anita-dev-postgres-1 psql -U anita -d anita -c "SELECT (SELECT count(*) FROM inventory_transactions) txns, (SELECT count(*) FROM users) users, (SELECT count(*) FROM materials) materials, (SELECT count(*) FROM stock_locations) locations;"
} finally {
  Pop-Location
}
