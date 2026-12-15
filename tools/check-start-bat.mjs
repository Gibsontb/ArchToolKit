/** Actual batch in isolated child environments. Never calls an installer, downloader or real Node server. */
import {spawnSync} from 'node:child_process';import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,copyFileSync,existsSync} from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
import {ROOT,WORK_TMP} from './work.mjs';
assert.equal(process.platform,'win32','Windows batch qualification requires Windows');
const actualWindows=process.env.SystemRoot,actualSystem32=path.join(actualWindows,'System32'),cmd=path.join(actualSystem32,'cmd.exe');
// CreateProcess can search actual Windows/application directories independently of PATH.
// Refuse the fixture on hosts with an unexpected executable there rather than risk invoking it.
for(const directory of [actualWindows,actualSystem32])for(const executable of ['node.exe','winget.exe'])assert.equal(existsSync(path.join(directory,executable)),false,'Unsafe host fallback executable exists: '+path.join(directory,executable));
const root=mkdtempSync(path.join(WORK_TMP,'start-bat-isolated-')),source=path.join(root,'LauncherStub.cs'),stub=path.join(root,'LauncherStub.exe');
writeFileSync(source,String.raw`using System;using System.IO;
class LauncherStub {
 static int Main(string[] args) {
  string name=Path.GetFileName(System.Reflection.Assembly.GetExecutingAssembly().Location).ToLowerInvariant();
  string log=Environment.GetEnvironmentVariable("LAUNCHER_TEST_LOG");
  if(String.IsNullOrEmpty(log))return 99;
  File.AppendAllText(log,name+"\t"+String.Join("\t",args)+Environment.NewLine);
  if(name=="winget.exe") {
   if(Environment.GetEnvironmentVariable("LAUNCHER_TEST_INSTALL")=="success") {
    string dir=Path.GetFullPath(Path.Combine(Environment.GetEnvironmentVariable("ProgramW6432"),"nodejs"));
    string allowed=Path.GetFullPath(Environment.GetEnvironmentVariable("LAUNCHER_TEST_ROOT"))+Path.DirectorySeparatorChar;
    string self=System.Reflection.Assembly.GetExecutingAssembly().Location;
    if(!dir.StartsWith(allowed,StringComparison.OrdinalIgnoreCase)||!self.StartsWith(allowed,StringComparison.OrdinalIgnoreCase))return 97;
    Directory.CreateDirectory(dir);File.Copy(self,Path.Combine(dir,"node.exe"),true);return 0;
   }
   return 5;
  }
  if(name=="node.exe") {
   File.AppendAllText(log,"node-path\t"+Environment.GetEnvironmentVariable("PATH")+Environment.NewLine);
   if(args.Length>0&&args[0]=="-e") {
    string self=System.Reflection.Assembly.GetExecutingAssembly().Location;
    bool installed=String.Equals(Path.GetFileName(Path.GetDirectoryName(self)),"nodejs",StringComparison.OrdinalIgnoreCase);
    if(Environment.GetEnvironmentVariable("LAUNCHER_TEST_BROKEN_INSTALL")=="1"||(Environment.GetEnvironmentVariable("LAUNCHER_TEST_OLD_NODE")=="1"&&!installed))return 1;
   }
   if(args.Length>0&&args[0]=="-p")Console.WriteLine("22.6.0");return 0;
  }
  if(name=="powershell.exe"||name=="netstat.exe")return 0;
  return 98;
 }
}`);
const compiler=path.join(actualWindows,'Microsoft.NET','Framework64','v4.0.30319','csc.exe');
assert.ok(existsSync(compiler),'Local .NET compiler is required; no download is attempted');
const compilation=spawnSync(compiler,['/nologo','/target:exe','/out:'+stub,source],{encoding:'utf8',timeout:30000});
assert.equal(compilation.status,0,compilation.stdout+'\n'+compilation.stderr);
const batch=readFileSync(path.join(ROOT,'start.bat')),cases=[];
for(const name of ['install-success','install-failure-ps','no-winget-ps','existing-node','unsupported-upgrade-success','unsupported-upgrade-failure','unsupported-upgrade-incapable']){
 const dir=path.join(root,name),windows=path.join(dir,'windows'),system32=path.join(windows,'System32'),local=path.join(dir,'local'),apps=path.join(local,'Microsoft','WindowsApps'),programs=path.join(dir,'programs'),log=path.join(dir,'calls.tsv');
 for(const d of [dir,system32,apps,programs,path.join(dir,'tools')])mkdirSync(d,{recursive:true});
 writeFileSync(path.join(dir,'start.bat'),batch);
 for(const util of ['where.exe','findstr.exe'])copyFileSync(path.join(actualSystem32,util),path.join(system32,util));
 copyFileSync(stub,path.join(system32,'netstat.exe'));
 if(name!=='no-winget-ps'&&name!=='existing-node')copyFileSync(stub,path.join(apps,'winget.exe'));
 if(name==='existing-node'||name.startsWith('unsupported-'))copyFileSync(stub,path.join(system32,'node.exe'));
 const ps=path.join(system32,'WindowsPowerShell','v1.0','powershell.exe');mkdirSync(path.dirname(ps),{recursive:true});copyFileSync(stub,ps);
 const env={...process.env,PATH:system32,SystemRoot:windows,WINDIR:windows,LOCALAPPDATA:local,ProgramW6432:programs,ProgramFiles:programs,'ProgramFiles(x86)':path.join(dir,'programs-x86'),PATHEXT:'.EXE;.BAT;.CMD',LAUNCHER_TEST_ROOT:dir,LAUNCHER_TEST_LOG:log,LAUNCHER_TEST_INSTALL:['install-success','unsupported-upgrade-success','unsupported-upgrade-incapable'].includes(name)?'success':'failure',LAUNCHER_TEST_OLD_NODE:name.startsWith('unsupported-')?'1':'0',LAUNCHER_TEST_BROKEN_INSTALL:name==='unsupported-upgrade-incapable'?'1':'0'};
 // Resolve only the isolated search path before running. No installed host executables may leak into PATH.
 for(const command of ['node.exe','winget.exe','powershell.exe']){
  const where=spawnSync(path.join(system32,'where.exe'),[command],{cwd:dir,env,encoding:'utf8',timeout:10000});
  if(where.status===0)for(const found of where.stdout.trim().split(/\r?\n/))assert.ok(path.resolve(found).startsWith(dir+path.sep),'Host executable leaked: '+found);
  if(command==='powershell.exe')assert.notEqual(where.status,0,'PowerShell must not be available on PATH');
 }
 const result=spawnSync(cmd,['/d','/c','start.bat --no-open --port 9137'],{cwd:dir,env,encoding:'utf8',timeout:20000,input:'\r\n'});
 writeFileSync(path.join(dir,'stdout.txt'),result.stdout||'');writeFileSync(path.join(dir,'stderr.txt'),result.stderr||'');
 assert.equal(result.status,0,result.stdout+'\n'+result.stderr);
 const calls=readFileSync(log,'utf8').trim().split(/\r?\n/).map(s=>s.split('\t'));
 const installs=calls.filter(c=>c[0]==='winget.exe'),nodes=calls.filter(c=>c[0]==='node.exe'),powershell=calls.filter(c=>c[0]==='powershell.exe');
 assert.equal(installs.length,name.startsWith('install-')||name.startsWith('unsupported-')?1:0);
 if(installs.length)assert.deepEqual(installs[0].slice(1),['install','--id','OpenJS.NodeJS.LTS','--exact','--source','winget','--silent','--accept-package-agreements','--accept-source-agreements','--disable-interactivity']);
 if(['install-success','existing-node','unsupported-upgrade-success'].includes(name)){
  assert.equal(powershell.length,0);assert.equal(nodes.length,name==='existing-node'?3:name==='install-success'?4:5);assert.equal(nodes[0][1],'-e');assert.deepEqual(nodes.at(-2).slice(1),['tools\\build.mjs']);assert.deepEqual(nodes.at(-1).slice(1),['tools\\serve.mjs','--port','9137','--tries','0']);
  if(name!=='existing-node')assert.ok(calls.filter(c=>c[0]==='node-path').slice(-2).every(c=>c[1].startsWith(path.join(programs,'nodejs')+';')),'Capable installed Node must precede stale PATH Node for build/serve');
 }else{
  assert.equal(nodes.filter(c=>c[1]!=='-e').length,0);assert.equal(powershell.length,1);
  assert.deepEqual(powershell[0].slice(1),['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(dir,'tools','serve.ps1'),'-Port','9137','-NoOpen']);
  assert.ok(result.stdout.includes('Serving the prebuilt pages with PowerShell instead'));
 }
 writeFileSync(path.join(dir,'stdout.txt'),result.stdout);writeFileSync(path.join(dir,'stderr.txt'),result.stderr);
 cases.push({name,exitCode:result.status,installAttempts:installs.length,nodeCalls:nodes.length,absolutePowerShellCalls:powershell.length,portForwarded:9137,noOpen:true,isolatedExecutableSearch:true});
}
writeFileSync(path.join(root,'report.json'),JSON.stringify({cases,actualBatchCopied:true,realInstallersCalled:0,realNodeServersStarted:0,realPowerShellServersStarted:0,systemPathOrRegistryMutated:false,networkOperations:0,sourceChanged:true,capability:'Node>=22.13 and actual module.stripTypeScriptTypes probe',installAttemptsBounded:1,unsupportedOldPathCannotShadowCapableInstall:true},null,2)+'\n');
console.log('PASS isolated start.bat bootstrap/fallback '+root);
