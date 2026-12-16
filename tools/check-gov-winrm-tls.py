"""Independent generated-helper checks with real local TLS certificates.
No AWS, WinRM authentication, Ansible or remote migration is performed.
"""
import argparse,copy,hashlib,json,os,socket,ssl,subprocess,sys,threading
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent/'fixtures'))
from importlib.machinery import SourceFileLoader
fixtures=SourceFileLoader('tls_certificates',str(Path(__file__).parent/'fixtures'/'gov-winrm-tls-certificates.py')).load_module().fixtures

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--helper',required=True);parser.add_argument('--out',required=True);args=parser.parse_args()
    out=Path(args.out).resolve();out.mkdir(parents=True,exist_ok=True);certs=fixtures(out/'certificates')
    ca=Path(certs['ca']);digest=hashlib.sha256(ca.read_bytes()).hexdigest();plan='synthetic-gov-windows-tls-test';instance='i-0123456789abcdef0'
    transport={'v':1,'mode':'EXISTING_WINRM_HTTPS_CA','caBundleSha256':digest,'caBundleReference':'LOCAL TEST ONLY CA reference','targetCertificateReference':'LOCAL TEST ONLY exact IP certificate','authenticationReference':'LOCAL TEST ONLY NTLM review','prerequisitesReviewed':True}
    config={'kind':'archtoolkit.gov-winrm','v':1,'planId':plan,'account':'123456789012','region':'us-gov-west-1','reviewSnapshot':'sha256:'+'a'*64,'transport':transport,'items':[{'id':'w:win','sourceUid':'vc|uuid:win'}]}
    manifest={'kind':'archtoolkit.migration-manifest','v':1,'planId':plan,'awsMigrationBoundary':{'partition':'aws-us-gov','classification':'CUI','account':config['account'],'region':config['region'],'review':{'snapshot':config['reviewSnapshot']},'windowsTransport':transport},'items':[{'id':'w:win','os':'win-2022','source':{'sourceUid':'vc|uuid:win'},'target':{'platform':'aws','region':config['region']}}]}
    inventory={'_meta':{'hostvars':{instance:{'instance_id':instance,'ansible_host':'127.0.0.1','private_ip_address':'127.0.0.1','ec2_tags':{'atk_plan':plan,'atk_item':'w:win','atk_phase':'test','atk_source':'false'}}}}}
    report=[]
    def run(label,expected,cfg=None,inv=None,man=None,ca_path=ca,check=False,stage=None):
        root=out/label;root.mkdir(exist_ok=True)
        for name,value in [('config.json',cfg or config),('manifest.json',man or manifest),('inventory.json',inv or inventory)]: (root/name).write_text(json.dumps(value),encoding='utf-8')
        env=dict(os.environ);env['ATK_GOV_WINRM_CA_BUNDLE']=str(ca_path)
        command=[sys.executable,str(Path(args.helper).resolve()),'--config',str(root/'config.json'),'--manifest',str(root/'manifest.json')]
        command+=['--check-config'] if check else ['--inventory',str(root/'inventory.json'),'--hosts',instance,'--phase','test']
        result=subprocess.run(command,env=env,capture_output=True,text=True,timeout=15)
        (root/'stdout.txt').write_text(result.stdout);(root/'stderr.txt').write_text(result.stderr)
        assert (result.returncode==0)==expected,(label,result.returncode,result.stdout,result.stderr)
        if stage:assert json.loads(result.stderr)['stage']==stage,(label,result.stderr)
        report.append({'case':label,'passed':True,'expectedAccepted':expected,'exitCode':result.returncode})
    run('config-valid',True,check=True)
    bad=copy.deepcopy(config);bad['transport']['caBundleSha256']='0'*64;bad_manifest=copy.deepcopy(manifest);bad_manifest['awsMigrationBoundary']['windowsTransport']=bad['transport'];run('ca-digest-mismatch',False,cfg=bad,man=bad_manifest,check=True,stage='ca-digest')
    bad=copy.deepcopy(manifest);bad['awsMigrationBoundary']['review']['snapshot']='sha256:'+'b'*64;run('stale-review',False,man=bad,check=True,stage='binding')
    bad=copy.deepcopy(inventory);bad['_meta']['hostvars'][instance]['ec2_tags']['atk_item']='w:other';run('wrong-target-item',False,inv=bad,stage='inventory')
    bad=copy.deepcopy(config);bad['ignoreCertificateErrors']=True;run('unknown-bypass-option',False,cfg=bad,check=True,stage='config')
    run('missing-ca-file',False,ca_path=out/'not-present.pem',check=True,stage='ca-file')
    bad=copy.deepcopy(inventory);bad['_meta']['hostvars'][instance]['ansible_host']='127.0.0.2';run('address-not-discovered-ip',False,inv=bad,stage='endpoint')
    bad=copy.deepcopy(manifest);bad['items'][0]['os']='win-2019';run('unqualified-windows-os',False,man=bad,check=True,stage='binding')
    bad=copy.deepcopy(manifest);bad['items'].append(copy.deepcopy(bad['items'][0]));run('duplicate-manifest-identity',False,man=bad,check=True,stage='binding')
    secret_bundle=out/'invalid-private-key-bundle.pem';secret_bundle.write_bytes(ca.read_bytes()+Path(certs['certificates']['valid']['key']).read_bytes())
    bad=copy.deepcopy(config);bad['transport']['caBundleSha256']=hashlib.sha256(secret_bundle.read_bytes()).hexdigest();bad_manifest=copy.deepcopy(manifest);bad_manifest['awsMigrationBoundary']['windowsTransport']=bad['transport'];run('ca-bundle-with-private-key',False,cfg=bad,man=bad_manifest,ca_path=secret_bundle,check=True,stage='ca-file')
    def listen(label,expected=None,cfg=None,man=None,ca_path=ca,case_name=None):
        ready=threading.Event();errors=[]
        def server():
            try:
                context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);context.minimum_version=ssl.TLSVersion.TLSv1_2
                pair=certs['certificates'][label];context.load_cert_chain(pair['cert'],pair['key'])
                with socket.socket()as listener:
                    listener.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1);listener.bind(('127.0.0.1',5986));listener.listen(1);listener.settimeout(10);ready.set()
                    raw,_=listener.accept()
                    try:
                        with context.wrap_socket(raw,server_side=True):pass
                    except (ssl.SSLError,ConnectionError):pass
            except Exception as exc:errors.append(type(exc).__name__);ready.set()
        thread=threading.Thread(target=server,daemon=True);thread.start();assert ready.wait(5);assert not errors,errors
        accepted=label=='valid' if expected is None else expected
        run(case_name or 'tls-'+label,accepted,cfg=cfg,man=man,ca_path=ca_path,stage=None if accepted else 'tls');thread.join(12);assert not thread.is_alive();assert not errors,errors
    for label in ['valid','wrong-san','expired','future']:listen(label)
    unrelated=fixtures(out/'unrelated-certificates');unrelated_ca=Path(unrelated['ca']);bad=copy.deepcopy(config);bad['transport']['caBundleSha256']=hashlib.sha256(unrelated_ca.read_bytes()).hexdigest();bad_manifest=copy.deepcopy(manifest);bad_manifest['awsMigrationBoundary']['windowsTransport']=bad['transport']
    listen('valid',expected=False,cfg=bad,man=bad_manifest,ca_path=unrelated_ca,case_name='tls-untrusted-issuer')
    result={'status':'PASS','cases':report,'actualLocalTlsHandshakes':5,'helperSha256':hashlib.sha256(Path(args.helper).read_bytes()).hexdigest(),'liveAwsCalls':0,'winrmAuthenticationExecuted':False,'ansibleExecuted':False,'cmvpOrAuthorizationProven':False}
    (out/'report.json').write_text(json.dumps(result,indent=2));print(out/'report.json')
if __name__=='__main__':main()
