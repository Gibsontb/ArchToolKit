"""Developer-only independent read-only RVTools check. Requires openpyxl; never writes the source workbook."""
import sys, json, hashlib
from decimal import Decimal
import openpyxl

source, target = sys.argv[1:3]
with open(source, 'rb') as source_bytes:
    digest = hashlib.file_digest(source_bytes, 'sha256').hexdigest()
book = openpyxl.load_workbook(source, read_only=True, data_only=True)
def rows(sheet):
    data = iter(book[sheet].values)
    headers = next(data)
    for values in data:
        yield dict(zip(headers, values))
def yes(value): return str(value).strip().lower() in ('true', '1', 'yes')
def num(value): return Decimal(str(value or 0))
def key(row): return (str(row.get('VI SDK Server') or '').lower(), str(row.get('VM ID') or ''))
vms = {}
source_rows = 0
duplicates = 0
for row in rows('vInfo'):
    source_rows += 1
    identity = key(row)
    if identity in vms: duplicates += 1
    vms[identity] = row
workloads = {k:v for k,v in vms.items() if not yes(v.get('Template')) and not yes(v.get('SRM Placeholder'))}
running = {k:v for k,v in workloads.items() if str(v.get('Powerstate')).lower() == 'poweredon'}
disks = {}; luns = {}; unkeyed_raw = Decimal(0); disk_rows = 0; duplicate_devices = 0
for row in rows('vDisk'):
    disk_rows += 1
    vm = key(row)
    if vm not in workloads: continue
    capacity = num(row.get('Capacity MiB')) / 1024
    raw = yes(row.get('Raw'))
    device = str(row.get('Disk Key') or row.get('Disk Path') or row.get('Path') or disk_rows)
    devices = disks.setdefault(vm, {})
    if device in devices: duplicate_devices += 1
    devices[device] = Decimal(0) if raw else capacity
    if raw:
        lun = row.get('Raw LUN ID')
        if lun: luns[(vm[0], str(lun))] = capacity
        else: unkeyed_raw += capacity
configured = sum((sum(d.values()) for d in disks.values()), Decimal(0))
missing = {k:v for k,v in workloads.items() if k not in disks}
fallback = sum((num(v.get('Provisioned MiB'))/1024 for v in missing.values()), Decimal(0))
shared = sum(luns.values(), unkeyed_raw)
def resources(group):
    return {'count':len(group), 'vcpu':int(sum(num(v.get('CPUs')) for v in group.values())), 'ramGiB':float(sum(num(v.get('Memory'))/1024 for v in group.values()))}
hosts = list(rows('vHost'))
result = {
    'sha256':digest,
    'reader':'openpyxl '+openpyxl.__version__+' read-only; independent of toolkit XML parser and inventory code',
    'vInfoRows':source_rows,'duplicateScopedVmIds':duplicates,'templates':sum(yes(v.get('Template')) for v in vms.values()),
    'all':resources(workloads),'running':resources(running),
    'hosts':len(hosts),'physicalCores':int(sum(num(v.get('# Cores')) for v in hosts)),
    'vDiskRows':disk_rows,'duplicateScopedDeviceKeys':duplicate_devices,
    'configuredVirtualGiB':float(configured),'withoutDiskRows':len(missing),'fallbackFootprintGiB':float(fallback),
    'uniqueScopedRdmLuns':len(luns),'uniqueRdmGiB':float(shared),'destinationGiB':float(configured+fallback+shared),
}
if len(sys.argv) > 3:
    with open(sys.argv[3]) as audit_file: imported = json.load(audit_file)
    checks = {
        'same_source_sha256': (result['sha256'], imported['sha256']),
        'hosts': (result['hosts'], imported['totals']['hostCount']),
        'physical_cores': (result['physicalCores'], imported['totals']['physicalCores']),
        'templates': (result['templates'], imported['totals']['templateCount']),
        'unique_rdm_capacity': (result['uniqueRdmGiB'], imported['allWorkloads']['shared']),
        'destination_storage': (result['destinationGiB'], imported['allWorkloads']['disk']),
    }
    for label, production_label in [('all', 'allWorkloads'), ('running', 'runningWorkloads')]:
        for source_key, imported_key in [('count','count'),('vcpu','vcpu'),('ramGiB','ram')]:
            checks[label+'_'+source_key] = (result[label][source_key], imported[production_label][imported_key])
    for label, (expected, actual) in checks.items():
        if expected != actual: raise RuntimeError('Independent comparison failed: '+label)
    result['productionComparison'] = {'passed': True, 'checks': list(checks)}
with open(target,'w') as out: json.dump(result,out,indent=2)
print(json.dumps(result,indent=2))
book.close()
