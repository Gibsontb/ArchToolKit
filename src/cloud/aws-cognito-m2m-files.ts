/** Explicit, one-shot client-credentials probe. Generation makes no requests. */
export function cognitoMachineProbe(expected: {region:string;partition:string;endpoint:string;name:string;scopes:string[]}) {
return 'EXPECTED = ' + JSON.stringify(expected) + '\n' + String.raw`import argparse,base64,json,math,re,subprocess,sys,urllib.error,urllib.parse,urllib.request

def read_json(raw):
    if isinstance(raw,str): raw=raw.encode('utf-8')
    if not isinstance(raw,bytes) or len(raw)>65536: raise ValueError('Invalid JSON size')
    def unique(pairs):
        result={}
        for key,value in pairs:
            if key in result: raise ValueError('Duplicate JSON key')
            result[key]=value
        return result
    def invalid(value): raise ValueError('Nonfinite JSON')
    def finite(value):
        number=float(value)
        if not math.isfinite(number): raise ValueError('Nonfinite JSON number')
        return number
    return json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=invalid,parse_float=finite)

def validate(config):
    if not isinstance(config,dict) or set(config)!={'account','region','client_id','secret_arn','token_endpoint','issuer','scopes'}: raise ValueError('Unexpected configuration fields')
    if not all(isinstance(config[key],str) for key in ('account','region','client_id','secret_arn','token_endpoint','issuer')): raise ValueError('Invalid configuration types')
    if not re.fullmatch(r'[0-9]{12}',config['account']) or not re.fullmatch(r'[A-Za-z0-9_+]{1,128}',config['client_id']): raise ValueError('Invalid identity')
    if config['region']!=EXPECTED['region'] or config['token_endpoint']!=EXPECTED['endpoint']: raise ValueError('Unexpected regional endpoint')
    secret='arn:'+EXPECTED['partition']+':secretsmanager:'+EXPECTED['region']+':'+config['account']+':secret:'+EXPECTED['name']+'/oauth/client-'
    if not re.fullmatch(re.escape(secret)+r'[A-Za-z0-9]{6}',config['secret_arn']): raise ValueError('Unexpected secret identity')
    suffix='amazonaws.com.cn' if EXPECTED['partition']=='aws-cn' else 'amazonaws.com'
    issuer='https://cognito-idp.'+EXPECTED['region']+'.'+suffix+'/'+EXPECTED['region']+'_'
    if not re.fullmatch(re.escape(issuer)+r'[A-Za-z0-9]+',config['issuer']): raise ValueError('Unexpected issuer')
    scopes=config['scopes']
    if not isinstance(scopes,list) or not all(isinstance(scope,str) for scope in scopes) or len(scopes)!=len(set(scopes)) or set(scopes)!=set(EXPECTED['scopes']): raise ValueError('Unexpected scopes')
    return config

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl): raise RuntimeError('Refusing authenticated redirect')

def main():
    parser=argparse.ArgumentParser(description='Preview exact nonsensitive scope or explicitly request one M2M token without printing it')
    parser.add_argument('--request-token',action='store_true')
    args=parser.parse_args()
    config=validate(read_json(subprocess.check_output(['terraform','output','-json','machine_configuration'],text=True,timeout=30,stderr=subprocess.DEVNULL)))
    if not args.request_token:
        print(json.dumps(config,indent=2))
        return
    import boto3
    from botocore.config import Config
    session=boto3.Session(region_name=EXPECTED['region'])
    sdk=Config(region_name=EXPECTED['region'],signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'total_max_attempts':3,'mode':'standard'})
    identity=session.client('sts',region_name=EXPECTED['region'],config=sdk).get_caller_identity()
    if identity.get('Account')!=config['account'] or not re.fullmatch('arn:'+EXPECTED['partition']+r':(?:iam|sts)::'+config['account']+r':[^\s]+',identity.get('Arn','')): raise RuntimeError('Unexpected secret-reader identity')
    secret=read_json(session.client('secretsmanager',region_name=EXPECTED['region'],config=sdk).get_secret_value(SecretId=config['secret_arn'])['SecretString'])
    if not isinstance(secret,dict) or set(secret)!={'client_id','client_secret'} or secret['client_id']!=config['client_id'] or not isinstance(secret['client_secret'],str) or not secret['client_secret'] or len(secret['client_secret'])>4096: raise RuntimeError('Secret does not match this machine client')
    authorization=base64.b64encode((secret['client_id']+':'+secret['client_secret']).encode('utf-8')).decode('ascii')
    body=urllib.parse.urlencode({'grant_type':'client_credentials','scope':' '.join(config['scopes'])}).encode('ascii')
    request=urllib.request.Request(config['token_endpoint'],data=body,headers={'Authorization':'Basic '+authorization,'Content-Type':'application/x-www-form-urlencoded'},method='POST')
    try:
        with urllib.request.build_opener(NoRedirect()).open(request,timeout=30) as response: token=read_json(response.read(65537))
    except urllib.error.HTTPError as error: raise RuntimeError('Token request rejected with HTTP status '+str(error.code)) from None
    if not isinstance(token,dict) or not isinstance(token.get('access_token'),str) or not token['access_token'] or not isinstance(token.get('token_type'),str) or token['token_type'].lower()!='bearer' or type(token.get('expires_in')) is not int or token['expires_in']<=0 or 'id_token' in token or 'refresh_token' in token: raise RuntimeError('Incomplete or unexpected token response')
    if 'scope' in token and (not isinstance(token['scope'],str) or set(token['scope'].split())!=set(config['scopes'])): raise RuntimeError('Unexpected granted scopes')
    print(json.dumps({'request':'accepted','token_type':token['token_type'],'expires_in':token['expires_in'],'token_printed':False}))

if __name__=='__main__':
    try: main()
    except Exception:
        print('Cognito probe failed; review approved configuration, identity and protected operator diagnostics.',file=sys.stderr)
        raise SystemExit(1)
`;
}
