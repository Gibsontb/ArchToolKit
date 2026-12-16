/** Actual local NTFS receiver proof; synthetic bytes only, no SDK credential acquisition or AWS. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{AWS_STS_ASSUME_ROLE_SERVICE as blueprint}from'../src/cloud/aws-sts-assume-role-service.ts';
const dir=mkdtempSync(join(WORK_TMP,'sts-windows-receiver-')),values={aws_region:'us-east-1',sourcePrincipal:'arn:aws:sts::123456789012:assumed-role/SourceRole/ReviewedSource',targetRole:'arn:aws:iam::210987654321:role/reviewed/TargetRole',sessionName:'ReviewedTarget',duration:'900',mfaSerial:'',externalIdRequired:'false',dataClassification:'UNCLASSIFIED',receivingBoundary:'TEST local NTFS boundary',retentionReference:'TEST retention',reviewRole:'TEST role owner',reviewDate:'2026-12-15',decisionReference:'TEST_ONLY authorization declaration',reviewed:'true'};
const built=blueprint.build(values);if(built.findings.length)throw Error('Invalid source fixture');for(const[n,s]of Object.entries(built.files))writeFileSync(join(dir,n),s);
writeFileSync(join(dir,'check.py'),String.raw`import contextlib,ctypes,io,json,os,runpy,socket,struct,sys
from pathlib import Path
sys.path.insert(0,sys.argv[1])
def deny(*a,**kw):raise AssertionError('Network or credential acquisition forbidden')
socket.create_connection=deny;socket.getaddrinfo=deny;socket.socket.connect=deny;socket.socket.connect_ex=deny
root=Path(__file__).parent;w=runpy.run_path(str(root/'WINDOWS-RECEIVER.py'));m=runpy.run_path(str(root/'ACQUIRE-ROLE.py'));K=w['K'];A=w['A'];P=w['P'];W=w['W'];checks=[];private=root/'private';payload=b'{"synthetic":"TEST_ONLY_NO_REAL_CREDENTIAL"}\n'
# Preparation is a real generated-controller action and cannot reach SDK credentials.
g=m['main'].__globals__;original_factory=g['boto3'].Session;g['boto3'].Session=deny
oldargv=sys.argv;sys.argv=['ACQUIRE-ROLE.py','--prepare-output-directory',str(private)]
with contextlib.redirect_stdout(io.StringIO()) as capture:assert m['main']()==0
sys.argv=oldargv;assert 'no credentials or AWS operations' in capture.getvalue();checks.append('real-prepare-action-before-credentials')
with w['LockedDirectory'](str(private)) as d:
 proof=w['private_security'](d.handles[-1]);assert proof['owner']==w['current_sid']() and proof['allowedPrincipal']==proof['owner'] and proof['allowAceCount']==1 and proof['protectedDacl'] and proof['accessMask']==0x1f01ff
checks.append('real-NTFS-current-owner-protected-owner-only-DACL')
# The exact generated run chooses its real native receiver; only AWS acquisition is replaced by synthetic data.
acquired=[]
def synthetic(c,session_factory=None):acquired.append(True);return {'Version':1,'AccessKeyId':'TEST_ONLY','SecretAccessKey':'SYNTHETIC_NOT_REAL','SessionToken':'SYNTHETIC_NOT_REAL','Expiration':'2026-12-15T00:00:00Z'}
g['acquire_config']=synthetic
m['run'](root/'ASSUME-ROLE-CONFIG.json',str(private/'controller-synthetic.json'));assert len(acquired)==1
proof=w['inspect_private_file'](str(private/'controller-synthetic.json'));assert proof['owner']==proof['allowedPrincipal']==w['current_sid']() and proof['links']==1 and proof['protectedDacl'];checks.append('real-controller-native-receiver-synthetic-payload')
# A credential file is private at creation, before its first data write (actual GetSecurityInfo on handle).
original_write=K.WriteFile;write_checks=[]
def guarded_write(handle,*args):
 security=w['private_security'](handle);assert security['owner']==w['current_sid']() and security['allowAceCount']==1;write_checks.append(True);return original_write(handle,*args)
K.WriteFile=guarded_write
try:
 with w['open_target'](str(private/'success.json')) as target:target.publish(payload)
finally:K.WriteFile=original_write
assert write_checks and (private/'success.json').read_bytes()==payload;checks.append('real-file-private-before-first-write-and-publication')
proof=w['inspect_private_file'](str(private/'success.json'));assert proof['protectedDacl'] and proof['allowAceCount']==1 and proof['links']==1;checks.append('real-published-file-owner-DACL-no-hardlinks')
# Existing paths are never overwritten, fixed up or deleted.
before=(private/'success.json').read_bytes();count=len(acquired)
try:m['run'](root/'ASSUME-ROLE-CONFIG.json',str(private/'success.json'));raise AssertionError('Existing output accepted')
except ValueError:pass
assert len(acquired)==count and (private/'success.json').read_bytes()==before;checks.append('real-existing-file-before-credentials-no-overwrite')
try:w['prepare_directory'](str(private));raise AssertionError('Existing directory accepted')
except ValueError:pass
checks.append('prepare-never-rewrites-existing-directory')
# A valid inherited directory is intentionally not a qualified receiving boundary.
unsafe=root/'inherited';unsafe.mkdir();count=len(acquired)
try:m['run'](root/'ASSUME-ROLE-CONFIG.json',str(unsafe/'never.json'));raise AssertionError('Inherited DACL accepted')
except ValueError:pass
assert len(acquired)==count and not(unsafe/'never.json').exists();checks.append('real-inherited-DACL-fails-before-credentials')
# Explicit protected but publicly readable DACL also fails, without changing it.
public=root/'public-test';sd=P();sa=w['SECURITY_ATTRIBUTES'];assert A.ConvertStringSecurityDescriptorToSecurityDescriptorW('O:'+w['current_sid']()+'D:P(A;;FA;;;'+w['current_sid']()+')(A;;FR;;;WD)',1,ctypes.byref(sd),None)
try:attributes=sa(ctypes.sizeof(sa),sd,False);assert K.CreateDirectoryW(str(public),ctypes.byref(attributes))
finally:K.LocalFree(sd)
try:m['run'](root/'ASSUME-ROLE-CONFIG.json',str(public/'never.json'));raise AssertionError('Public DACL accepted')
except ValueError:pass
assert len(acquired)==count and not(public/'never.json').exists();checks.append('real-public-read-ACE-fails-before-credentials')
# Existing ancestors and receiving directory cannot be renamed while credentials could be acquired.
with w['open_target'](str(private/'locked.json')):
 assert not K.MoveFileExW(str(private),str(root/'unexpected-renamed'),8)
 assert private.exists() and not(root/'unexpected-renamed').exists()
checks.append('real-directory-delete-sharing-lock')
# Competing destination creation at the final native rename cannot be overwritten; temp cleanup is real.
original_move=K.MoveFileExW;race=private/'race.json'
def racing_move(source,destination,flags):Path(destination).write_bytes(b'TEST_ONLY_RACE');return original_move(source,destination,flags)
K.MoveFileExW=racing_move
try:
 try:
  with w['open_target'](str(race)) as target:target.publish(payload)
  raise AssertionError('Race overwrote existing destination')
 except OSError:pass
finally:K.MoveFileExW=original_move
assert race.read_bytes()==b'TEST_ONLY_RACE' and not list(private.glob('.sts-*.tmp'));checks.append('real-native-no-replace-race-and-temp-cleanup')
# CREATE_NEW collision must preserve the pre-existing file, never treating it as our cleanup target.
from types import SimpleNamespace
receiver_globals=w['Target'].publish.__globals__;original_uuid=receiver_globals['uuid'].uuid4;collision=private/'.sts-collision.tmp';collision.write_bytes(b'TEST_ONLY_EXISTING_TEMP')
receiver_globals['uuid'].uuid4=lambda:SimpleNamespace(hex='collision')
try:
 try:
  with w['open_target'](str(private/'collision-output.json')) as target:target.publish(payload)
  raise AssertionError('Temporary collision accepted')
 except ValueError:pass
finally:receiver_globals['uuid'].uuid4=original_uuid
assert collision.read_bytes()==b'TEST_ONLY_EXISTING_TEMP' and not(private/'collision-output.json').exists();collision.unlink();checks.append('real-CREATE_NEW-collision-never-deletes-existing-file')
# Simulated I/O failure uses real created/written private NTFS file and real cleanup, not filesystem mocks.
original_flush=K.FlushFileBuffers;K.FlushFileBuffers=lambda handle:False
try:
 try:
  with w['open_target'](str(private/'failed.json')) as target:target.publish(payload)
  raise AssertionError('Flush failure accepted')
 except OSError:pass
finally:K.FlushFileBuffers=original_flush
assert not(private/'failed.json').exists() and not list(private.glob('.sts-*.tmp'));checks.append('injected-flush-failure-real-NTFS-cleanup')
# Build a synthetic local junction via Win32, avoiding shell/PowerShell and administrator-dependent symlink mode.
junction=root/'junction-test';junction.mkdir();destination=str(private);substitute=chr(92)+'??'+chr(92)+destination;names=(substitute+chr(0)+destination+chr(0)).encode('utf-16le');data=struct.pack('<LHHHHHH',0xa0000003,8+len(names),0,0,len(substitute.encode('utf-16le')),len(substitute.encode('utf-16le'))+2,len(destination.encode('utf-16le')))+names
w['api'](K,'DeviceIoControl',[W.HANDLE,W.DWORD,P,W.DWORD,P,W.DWORD,ctypes.POINTER(W.DWORD),P],W.BOOL)
h=K.CreateFileW(str(junction),0x40000000,0,None,3,0x02000000|0x00200000,None);assert h not in(None,w['INVALID_HANDLE'])
try:buffer=ctypes.create_string_buffer(data);returned=W.DWORD();assert K.DeviceIoControl(h,0x900a4,buffer,len(data),None,0,ctypes.byref(returned),None),ctypes.get_last_error()
finally:K.CloseHandle(h)
assert K.GetFileAttributesW(str(junction))&0x400
try:m['run'](root/'ASSUME-ROLE-CONFIG.json',str(junction/'never.json'));raise AssertionError('Reparse point accepted')
except ValueError:pass
assert len(acquired)==count and not(private/'never.json').exists();checks.append('real-junction-component-fails-before-credentials')
for value in [chr(92)*2+'server'+chr(92)+'share'+chr(92)+'file.json',str(private/'bad.json')+':alternate',str(private)+chr(92)+'..'+chr(92)+'escape.json']:
 try:w['open_target'](value);raise AssertionError('Unsafe path accepted')
 except ValueError:pass
checks.append('UNC-ADS-traversal-paths-rejected')
g['boto3'].Session=original_factory
report={'status':'PASS','checks':checks,'nativeWindowsExecution':True,'filesystem':'local fixed NTFS','securityInspection':'Actual TokenUser/GetSecurityInfo/ACE owner and protected DACL comparison; no raw user SID in receipt','privateBeforeFirstWrite':True,'receiverCheckedBeforeAcquisition':True,'sensitiveMaterial':'synthetic only; no real credentials','realAwsCalls':0,'socketsBlocked':True,'powershellUsed':False,'qualificationLimits':'Current Windows user and NTFS host only. No protection against same-user/admin/SYSTEM/backup privileges or a compromised controller. No live role/session/application authorization proof.'};(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({'status':'PASS','nativeChecks':len(checks),'realAwsCalls':0}))
`);
const child=spawnSync(process.env.ATK_TEST_PYTHON??'python',[join(dir,'check.py'),process.env.ATK_TEST_SDK??resolve('.work/tmp/aws-sdk-endpoint-check')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true'},timeout:30000,windowsHide:true});process.stdout.write(child.stdout??'');if(child.status!==0){process.stderr.write(child.stderr??'');process.exitCode=1;}console.log(join(dir,'report.json'));
