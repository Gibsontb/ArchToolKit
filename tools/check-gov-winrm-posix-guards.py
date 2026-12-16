"""Generated POSIX permission decisions with synthetic stat records only."""
import argparse,hashlib,json,runpy,stat
from pathlib import Path
from types import SimpleNamespace

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--helper',required=True);parser.add_argument('--out',required=True);args=parser.parse_args()
    helper=Path(args.helper);h=runpy.run_path(str(helper),run_name='posix_guard_unit_only');guard=h['controller_permissions'];globals_=guard.__globals__;original_os=globals_['os'];results=[]
    class FakePath:
        def __init__(self,mode,uid=1000):
            self.info=SimpleNamespace(st_mode=mode,st_uid=uid,st_ino=1,st_size=4,st_mtime_ns=1);self.symbolic=False;self.data=b'test';self.parents=[];self.parent=None
        def absolute(self):return self
        def stat(self):return self.info
        def is_symlink(self):return self.symbolic
        def read_bytes(self):return self.data
    def fixture():
        root=FakePath(stat.S_IFDIR|0o755,0);directory=FakePath(stat.S_IFDIR|0o700)
        cert=FakePath(stat.S_IFREG|0o644);key=FakePath(stat.S_IFREG|0o600)
        for value in[cert,key]:value.parent=directory;value.parents=[directory,root]
        paths=[(value,SimpleNamespace(**vars(value.info)),value.data)for value in[cert,key]]
        return paths,cert,key,directory,root
    def check(label,mutate=lambda *args:None,accepted=False):
        paths,*parts=fixture();mutate(paths,*parts)
        try:guard(paths)
        except h['GuardError']as exc:
            assert not accepted and exc.stage=='client-permissions',(label,exc.stage);results.append({'case':label,'passed':True,'rejectedAt':exc.stage});return
        assert accepted,(label,'unexpectedly accepted');results.append({'case':label,'passed':True,'accepted':True})
    try:
        globals_['os']=SimpleNamespace(name='posix',geteuid=lambda:1000)
        check('current-owner-private-directory-and-key',accepted=True)
        check('group-readable-private-key',lambda paths,cert,key,directory,root:setattr(key.info,'st_mode',stat.S_IFREG|0o640))
        check('wrong-file-owner',lambda paths,cert,key,directory,root:setattr(key.info,'st_uid',1001))
        check('group-writable-parent',lambda paths,cert,key,directory,root:setattr(directory.info,'st_mode',stat.S_IFDIR|0o770))
        check('symlink-parent',lambda paths,cert,key,directory,root:setattr(directory,'symbolic',True))
        check('untrusted-world-writable-ancestor',lambda paths,cert,key,directory,root:setattr(root.info,'st_mode',stat.S_IFDIR|0o777))
        check('trusted-root-sticky-ancestor',lambda paths,cert,key,directory,root:setattr(root.info,'st_mode',stat.S_IFDIR|stat.S_ISVTX|0o777),accepted=True)
        check('changed-key-bytes',lambda paths,cert,key,directory,root:setattr(key,'data',b'evil'))
        check('symlink-private-key',lambda paths,cert,key,directory,root:setattr(key,'symbolic',True))
        check('replaced-key-inode',lambda paths,cert,key,directory,root:setattr(key.info,'st_ino',2))
        check('parent-is-not-directory',lambda paths,cert,key,directory,root:setattr(directory.info,'st_mode',stat.S_IFREG|0o700))
        check('private-directory-wrong-owner',lambda paths,cert,key,directory,root:setattr(directory.info,'st_uid',1001))
    finally:globals_['os']=original_os
    out=Path(args.out);out.mkdir(parents=True,exist_ok=True);(out/'report.json').write_text(json.dumps({'status':'PASS','scope':'MOCKED_POSIX_STAT_DECISIONS_ONLY','cases':results,'helperSha256':hashlib.sha256(helper.read_bytes()).hexdigest(),'realPosixFilesystem':False,'awsCalls':0,'ansibleExecuted':False},indent=2));print(out/'report.json')
if __name__=='__main__':main()
