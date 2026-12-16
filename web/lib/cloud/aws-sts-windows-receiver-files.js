/** Standard-library Win32 receiver. No SDK import, shell, credentials or AWS operations. */
export const stsWindowsReceiverProgram=String.raw`import ctypes,ntpath,os,re,uuid
from ctypes import wintypes as W

if os.name!='nt':raise RuntimeError('Windows receiver requires Windows')
K=ctypes.WinDLL('kernel32',use_last_error=True);A=ctypes.WinDLL('advapi32',use_last_error=True)
SEP=chr(92)
P=ctypes.c_void_p;DWORD=W.DWORD;BOOL=W.BOOL;HANDLE=W.HANDLE
class SECURITY_ATTRIBUTES(ctypes.Structure):_fields_=[('nLength',DWORD),('lpSecurityDescriptor',P),('bInheritHandle',BOOL)]
class ACL_SIZE_INFORMATION(ctypes.Structure):_fields_=[('AceCount',DWORD),('AclBytesInUse',DWORD),('AclBytesFree',DWORD)]
class ACE_HEADER(ctypes.Structure):_fields_=[('AceType',W.BYTE),('AceFlags',W.BYTE),('AceSize',W.WORD)]
class FILETIME(ctypes.Structure):_fields_=[('low',DWORD),('high',DWORD)]
class FILE_INFO(ctypes.Structure):_fields_=[('attributes',DWORD),('creation',FILETIME),('access',FILETIME),('write',FILETIME),('volume',DWORD),('sizeHigh',DWORD),('sizeLow',DWORD),('links',DWORD),('indexHigh',DWORD),('indexLow',DWORD)]
def api(dll,name,args,result):
 f=getattr(dll,name);f.argtypes=args;f.restype=result;return f
api(K,'GetCurrentProcess',[],HANDLE);api(K,'CloseHandle',[HANDLE],BOOL);api(K,'LocalFree',[P],P)
api(K,'CreateFileW',[W.LPCWSTR,DWORD,DWORD,ctypes.POINTER(SECURITY_ATTRIBUTES),DWORD,DWORD,HANDLE],HANDLE)
api(K,'CreateDirectoryW',[W.LPCWSTR,ctypes.POINTER(SECURITY_ATTRIBUTES)],BOOL)
api(K,'GetFileAttributesW',[W.LPCWSTR],DWORD);api(K,'GetFileInformationByHandle',[HANDLE,ctypes.POINTER(FILE_INFO)],BOOL)
api(K,'GetDriveTypeW',[W.LPCWSTR],W.UINT)
api(K,'GetVolumeInformationW',[W.LPCWSTR,W.LPWSTR,DWORD,ctypes.POINTER(DWORD),ctypes.POINTER(DWORD),ctypes.POINTER(DWORD),W.LPWSTR,DWORD],BOOL)
api(K,'WriteFile',[HANDLE,P,DWORD,ctypes.POINTER(DWORD),P],BOOL);api(K,'FlushFileBuffers',[HANDLE],BOOL)
api(K,'MoveFileExW',[W.LPCWSTR,W.LPCWSTR,DWORD],BOOL);api(K,'DeleteFileW',[W.LPCWSTR],BOOL)
api(A,'OpenProcessToken',[HANDLE,DWORD,ctypes.POINTER(HANDLE)],BOOL)
api(A,'GetTokenInformation',[HANDLE,DWORD,P,DWORD,ctypes.POINTER(DWORD)],BOOL)
api(A,'ConvertSidToStringSidW',[P,ctypes.POINTER(W.LPWSTR)],BOOL)
api(A,'ConvertStringSecurityDescriptorToSecurityDescriptorW',[W.LPCWSTR,DWORD,ctypes.POINTER(P),ctypes.POINTER(DWORD)],BOOL)
api(A,'GetSecurityInfo',[HANDLE,DWORD,DWORD,ctypes.POINTER(P),ctypes.POINTER(P),ctypes.POINTER(P),ctypes.POINTER(P),ctypes.POINTER(P)],DWORD)
api(A,'GetSecurityDescriptorControl',[P,ctypes.POINTER(W.WORD),ctypes.POINTER(DWORD)],BOOL)
api(A,'GetAclInformation',[P,P,DWORD,DWORD],BOOL);api(A,'GetAce',[P,DWORD,ctypes.POINTER(P)],BOOL)
INVALID_HANDLE=P(-1).value;READ_CONTROL=0x20000;READ_ATTRIBUTES=0x80;DIRECTORY=0x10;REPARSE=0x400;ALL_ACCESS=0x1f01ff

def require(ok):
 if not ok:raise ValueError('Protected Windows receiver verification failed')
def check(ok):
 if not ok:raise OSError(ctypes.get_last_error(),'Protected Windows receiver operation failed')
def sid_text(sid):
 out=W.LPWSTR();check(A.ConvertSidToStringSidW(sid,ctypes.byref(out)))
 try:return out.value
 finally:K.LocalFree(ctypes.cast(out,P))
def current_sid():
 token=HANDLE();check(A.OpenProcessToken(K.GetCurrentProcess(),8,ctypes.byref(token)))
 try:
  size=DWORD();A.GetTokenInformation(token,1,None,0,ctypes.byref(size));require(size.value>0);buffer=ctypes.create_string_buffer(size.value);check(A.GetTokenInformation(token,1,buffer,size,ctypes.byref(size)))
  return sid_text(ctypes.cast(buffer,ctypes.POINTER(P))[0])
 finally:K.CloseHandle(token)
def canonical(path):
 require(type(path) is str and 3<len(path)<240 and not re.search(r'[\x00-\x1f]',path));path=path.replace('/',SEP);drive,tail=ntpath.splitdrive(path)
 require(re.fullmatch(r'[A-Za-z]:',drive) is not None and tail.startswith(SEP) and not tail.startswith(SEP*2))
 components=tail[1:].split(SEP);require(all(x and x not in ('.','..') and not x.endswith((' ','.')) and ':' not in x and not re.search(r'[<>"|?*]',x) and not re.fullmatch(r'(?i)(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?',x) for x in components))
 require(ntpath.normpath(path)==path);return path

def volume(path):
 root=ntpath.splitdrive(path)[0]+SEP;require(K.GetDriveTypeW(root)==3)
 fs=ctypes.create_unicode_buffer(256);check(K.GetVolumeInformationW(root,None,0,None,None,None,fs,256));require(fs.value.upper()=='NTFS')
def info(handle):
 data=FILE_INFO();check(K.GetFileInformationByHandle(handle,ctypes.byref(data)));return data

def open_handle(path,directory=True):
 # No FILE_SHARE_DELETE: keep every ancestor and receiving directory stable while the context is open.
 handle=K.CreateFileW(path,READ_CONTROL|READ_ATTRIBUTES|1,3,None,3,0x02000000|0x00200000,None)
 require(handle not in (None,INVALID_HANDLE))
 try:
  data=info(handle);require(not data.attributes&REPARSE and bool(data.attributes&DIRECTORY)==directory);return handle
 except Exception:K.CloseHandle(handle);raise

def private_security(handle):
 owner=P();dacl=P();sd=P();require(A.GetSecurityInfo(handle,1,1|4,ctypes.byref(owner),None,ctypes.byref(dacl),None,ctypes.byref(sd))==0)
 try:
  require(bool(owner.value) and bool(dacl.value));sid=sid_text(owner);require(sid==current_sid())
  control=W.WORD();revision=DWORD();check(A.GetSecurityDescriptorControl(sd,ctypes.byref(control),ctypes.byref(revision)));require(control.value&0x1000)
  size=ACL_SIZE_INFORMATION();check(A.GetAclInformation(dacl,ctypes.byref(size),ctypes.sizeof(size),2));require(size.AceCount==1)
  ace=P();check(A.GetAce(dacl,0,ctypes.byref(ace)));header=ctypes.cast(ace,ctypes.POINTER(ACE_HEADER)).contents
  require(header.AceType==0 and header.AceFlags==0 and header.AceSize>=16)
  mask=ctypes.cast(P(ace.value+4),ctypes.POINTER(DWORD)).contents.value;principal=sid_text(P(ace.value+8));require(mask==ALL_ACCESS and principal==sid)
  return {'owner':sid,'protectedDacl':True,'allowAceCount':1,'allowedPrincipal':principal,'accessMask':mask,'reparse':False}
 finally:
  if sd.value:K.LocalFree(sd)

class Descriptor:
 def __enter__(self):
  self.pointer=P();check(A.ConvertStringSecurityDescriptorToSecurityDescriptorW('O:'+current_sid()+'D:P(A;;FA;;;'+current_sid()+')',1,ctypes.byref(self.pointer),None));self.attributes=SECURITY_ATTRIBUTES(ctypes.sizeof(SECURITY_ATTRIBUTES),self.pointer,False);return ctypes.byref(self.attributes)
 def __exit__(self,*args):K.LocalFree(self.pointer)

class LockedDirectory:
 def __init__(self,path):self.path=canonical(path);self.handles=[]
 def __enter__(self):
  volume(self.path);drive,tail=ntpath.splitdrive(self.path);paths=[drive+SEP];acc=drive+SEP
  for component in tail[1:].split(SEP):acc=ntpath.join(acc,component);paths.append(acc)
  try:
   for path in paths:self.handles.append(open_handle(path))
   return self
  except Exception:self.close();raise
 def close(self):
  for handle in reversed(self.handles):K.CloseHandle(handle)
  self.handles=[]
 def __exit__(self,*args):self.close()

def absent(path):
 attributes=K.GetFileAttributesW(path)
 if attributes!=0xffffffff:return False
 require(ctypes.get_last_error() in (2,3));return True

def prepare_directory(path):
 path=canonical(path);parent=ntpath.dirname(path)
 with LockedDirectory(parent):
  require(absent(path))
  with Descriptor() as attributes:check(K.CreateDirectoryW(path,attributes))
  # The newly created directory is private from its first observable instant; never rewrite an existing ACL.
  with LockedDirectory(path) as locked:return private_security(locked.handles[-1])

class Target:
 def __init__(self,path):
  self.path=canonical(path);require(re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9._-]{0,127}',ntpath.basename(self.path)) is not None);self.directory=LockedDirectory(ntpath.dirname(self.path))
 def __enter__(self):
  self.directory.__enter__()
  try:self.security=private_security(self.directory.handles[-1]);require(absent(self.path));return self
  except Exception:self.directory.close();raise
 def __exit__(self,*args):self.directory.close()
 def publish(self,payload):
  require(type(payload) is bytes and 0<len(payload)<=65536);private_security(self.directory.handles[-1]);require(absent(self.path))
  temporary=ntpath.join(self.directory.path,'.sts-'+uuid.uuid4().hex+'.tmp');handle=None;published=False;created=False
  try:
   with Descriptor() as attributes:handle=K.CreateFileW(temporary,0x40000000|READ_CONTROL|READ_ATTRIBUTES,0,attributes,1,0x80|0x00200000,None)
   require(handle not in (None,INVALID_HANDLE));created=True;data=info(handle);require(not data.attributes&(REPARSE|DIRECTORY) and data.links==1);private_security(handle)
   buffer=ctypes.create_string_buffer(payload);written=DWORD();check(K.WriteFile(handle,buffer,len(payload),ctypes.byref(written),None));require(written.value==len(payload));check(K.FlushFileBuffers(handle));K.CloseHandle(handle);handle=None
   private_security(self.directory.handles[-1]);check(K.MoveFileExW(temporary,self.path,8));published=True
   final=open_handle(self.path,directory=False)
   try:private_security(final);require(info(final).links==1)
   finally:K.CloseHandle(final)
  finally:
   if handle not in (None,INVALID_HANDLE):K.CloseHandle(handle)
   if created and not published:
    if not K.DeleteFileW(temporary):require(ctypes.get_last_error() in (2,3))

def open_target(path):return Target(path)
def inspect_private_file(path):
 path=canonical(path)
 with LockedDirectory(ntpath.dirname(path)):
  handle=open_handle(path,directory=False)
  try:result=private_security(handle);result['links']=info(handle).links;return result
  finally:K.CloseHandle(handle)
`;
