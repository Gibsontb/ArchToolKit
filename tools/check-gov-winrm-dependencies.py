"""Run actual generated prerequisite functions with explicitly modeled installed versions."""
import hashlib, importlib.util, json, pathlib, sys
source=pathlib.Path(sys.argv[1]);spec=importlib.util.spec_from_file_location('generated',source);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
base={'urllib3':'2.0.7','pywinrm':'0.4.0','cryptography':'42.0.0'}
cases=[]
for name,changes,accepted in [
 ('minimum-supported',{},True),('newer-supported',{'urllib3':'2.5.0','pywinrm':'0.5.0','cryptography':'51.0.0'},True),
 ('urllib3-one-below',{'urllib3':'2.0.6'},False),('urllib3-legacy',{'urllib3':'1.26.20'},False),('urllib3-prerelease',{'urllib3':'2.0.7rc1'},False),
 ('pywinrm-old',{'pywinrm':'0.3.0'},False),('cryptography-old',{'cryptography':'41.0.7'},False),('missing-package',{'urllib3':None},False),
 ('malformed-version',{'urllib3':'not-a-version'},False)]:
 values={**base,**changes}
 def version(package):
  value=values[package]
  if value is None: raise m.PackageNotFoundError(package)
  return value
 m.version=version
 try:
  result=m.main();ok=True
 except ValueError as cause:
  result={'error':str(cause)};ok=False
 assert ok==accepted,(name,result)
 cases.append({'case':name,'accepted':ok,'result':result})
report={'status':'PASS','sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':cases,'method':'Actual generated main/version_allowed functions; installed package metadata explicitly modeled. Native Python process, no installation/network/Ansible/AWS.'}
pathlib.Path(sys.argv[2]).write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({'status':'PASS','cases':len(cases)}))
