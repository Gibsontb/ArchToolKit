"""Read-only aggregate RDM identifier scope audit. No identifiers/names leave this process."""
import hashlib,io,json,re,socket,sys
from collections import Counter
from decimal import Decimal
from pathlib import Path
def no_network(*args,**kwargs):raise RuntimeError("Network disabled during inventory scope audit")
socket.create_connection=no_network;socket.getaddrinfo=no_network;socket.socket.connect=no_network
import openpyxl
source,target=sys.argv[1:3]
raw=Path(source).read_bytes();digest=hashlib.sha256(raw).hexdigest()
book=openpyxl.load_workbook(io.BytesIO(raw),read_only=True,data_only=True,keep_links=False)
def rows(sheet):
    data=iter(book[sheet].values);headers=next(data)
    for values in data:yield dict(zip(headers,values))
def yes(value):return str(value).strip().lower() in ("true","1","yes")
def vmkey(row):return (str(row.get("VI SDK Server") or "").lower(),str(row.get("VM ID") or ""))
workloads={vmkey(row) for row in rows("vInfo") if not yes(row.get("Template")) and not yes(row.get("SRM Placeholder"))}
groups={};scoped={};formats=Counter();raw_rows=0;unkeyed=0
for row in rows("vDisk"):
    vm=vmkey(row)
    if vm not in workloads or not yes(row.get("Raw")):continue
    raw_rows+=1;identifier=str(row.get("Raw LUN ID") or "").strip()
    if not identifier:unkeyed+=1;continue
    capacity=Decimal(str(row.get("Capacity MiB") or 0))/1024
    item=groups.setdefault(identifier,{"centers":set(),"sizes":set(),"rows":0})
    item["centers"].add(vm[0]);item["sizes"].add(capacity);item["rows"]+=1
    scoped.setdefault((vm[0],identifier),set()).add(capacity)
    kind="naa" if identifier.lower().startswith("naa.") else "eui" if identifier.lower().startswith("eui.") else "hex" if re.fullmatch(r"[0-9a-fA-F-]+",identifier) and len(identifier)>=16 else "ordinal" if identifier.isdigit() and len(identifier)<8 else "other"
    formats[kind]+=1
book.close()
cross=[item for item in groups.values() if len(item["centers"])>1]
result={"sourceSha256":digest,"reader":"openpyxl "+openpyxl.__version__+" read-only stable byte buffer","networkDisabled":True,"includedRawMappingRows":raw_rows,"unkeyedRawRows":unkeyed,"distinctScopedIdentifiers":len(scoped),"distinctUnscopedIdentifiers":len(groups),"identifiersAcrossVcenters":len(cross),"crossVcenterIdentifierSizeConflicts":sum(len(item["sizes"])>1 for item in cross),"scopedIdentifierSizeConflicts":sum(len(sizes)>1 for sizes in scoped.values()),"identifierFormatsByMappingRow":dict(formats),"scopedCapacityGiB":float(sum((max(sizes) for sizes in scoped.values()),Decimal(0))),"unscopedCapacityGiBIfIdentifiersWereGlobal":float(sum((max(item["sizes"]) for item in groups.values()),Decimal(0))),"ruleChanged":False,"interpretation":"Counts compare identifier scoping only. Equal strings across vCenters are not assumed to prove one physical LUN; identifier semantics and ownership must be established before changing a counting rule."}
Path(target).write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8");print(json.dumps(result))
