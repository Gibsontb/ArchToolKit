/** Upgrade existing semantic fixtures to actual botocore request/response models. */
import{readFileSync,writeFileSync}from'node:fs';
export function enableMgnSdkModelHarness(path){
 let source=readFileSync(path,'utf8');
 const anchor='class Config:';if(!source.includes(anchor)||!source.includes('return self'))throw Error('Expected semantic MGN harness');
 const setup=String.raw`import os,socket
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
def no_network(*args,**kwargs):raise RuntimeError('Network disabled in MGN SDK model checks')
socket.create_connection=no_network;socket.getaddrinfo=no_network;socket.socket.connect=no_network
os.environ.pop('AWS_PROFILE',None);os.environ.pop('AWS_DEFAULT_PROFILE',None)
os.environ['AWS_CONFIG_FILE']=str(root/'NO_CONFIG');os.environ['AWS_SHARED_CREDENTIALS_FILE']=str(root/'NO_CREDENTIALS');os.environ['AWS_EC2_METADATA_DISABLED']='true'
os.environ['AWS_ENDPOINT_URL']='https://override.invalid';os.environ['AWS_ENDPOINT_URL_EC2']='https://ec2-override.invalid'
import boto3 as model_boto3,botocore as model_botocore
from botocore.config import Config as ModelConfig
from botocore.stub import Stubber as ModelStubber
model_options=ModelConfig(region_name=config['region'],signature_version='v4',use_fips_endpoint=config['fips'],use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'total_max_attempts':1,'mode':'standard'})
assert model_options.ignore_configured_endpoint_urls is True and model_options.use_dualstack_endpoint is False
model_session=model_boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=config['region'])
model_clients={name:model_session.client(name,config=model_options) for name in ('sts','mgn','ec2','kms')}
for name,client in model_clients.items():
    assert 'override.invalid' not in client.meta.endpoint_url and client.meta.config.region_name==config['region']
    assert bool(client.meta.config.use_fips_endpoint)==config['fips']
    # GovCloud STS/EC2 resolve FIPS mode to their documented regular regional hostname.
    explicit_fips=config['fips'] and not (config['region'].startswith('us-gov-') and name in ('sts','ec2'))
    assert client.meta.endpoint_url=='https://'+name+('-fips' if explicit_fips else '')+'.'+config['region']+'.amazonaws.com'
model_calls=0
class ModelShapeFailure(BaseException):pass
class ModelProxy:
    def __init__(self,name,owner,options):
        self.name=name;self.owner=owner
        assert options.region_name==config['region'] and options.signature_version=='v4' and options.use_fips_endpoint==config['fips'] and options.use_dualstack_endpoint is False and options.ignore_configured_endpoint_urls is True and options.retries=={'total_max_attempts':1,'mode':'standard'}
    def __getattr__(self,method):
        def call(**kwargs):
            global model_calls
            response=getattr(self.owner,method)(**kwargs)
            try:
                with ModelStubber(model_clients[self.name]) as stub:
                    stub.add_response(method,response,kwargs);actual=getattr(model_clients[self.name],method)(**kwargs);stub.assert_no_pending_responses()
            except Exception as error:raise ModelShapeFailure(str(scenario)+' '+self.name+'.'+method+': '+str(error)) from None
            model_calls+=1;return actual
        return call
`;
 source=source.replace(anchor,setup+'\n'+anchor).replace('return self','return ModelProxy(name,self,config)');
 const fakePackage="botocore=types.ModuleType('botocore'); botocore.__path__=[]; sys.modules['botocore']=botocore\nmodule=types.ModuleType('botocore.config'); module.Config=Config; sys.modules['botocore.config']=module";
 if(!source.includes(fakePackage))throw Error('Expected replaceable fake botocore package');
 source=source.replace(fakePackage,'Config=ModelConfig');
 source+="\nprint(json.dumps({'sdk':model_botocore.__version__,'modelValidatedCalls':model_calls,'networkDisabled':True,'awsCalls':False,'endpoints':{name:client.meta.endpoint_url for name,client in model_clients.items()}}))\n";
 writeFileSync(path,source);
}
