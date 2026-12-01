/** Real SDK shapes, streamed local audio/receipt checks; dummy credentials and Stubber, never Polly calls. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_POLLY_SERVICE as b} from '../src/cloud/aws-polly-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'polly-sdk-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const engine of ['standard','neural'])for(const voice of ['Joanna','Matthew'])for(const audio of ['mp3','ogg_vorbis','pcm'])for(const text_type of ['text','ssml']){
 const r=b.build({...defaultValues(b),aws_region,account:'123456789012',engine,voice,audio,text_type,approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'SPEECH.py'),r.files['SPEECH.py']);variants.push(JSON.parse(r.files['POLLY-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,hashlib,io,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.response import StreamingBody
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());m=runpy.run_path(str(root/'SPEECH.py'));count=0;outputs=0;regional={}
for region in ('us-east-1','us-east-2','us-west-1','us-west-2'):
    session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region);cfg=Config(region_name=region,use_fips_endpoint=False)
    regional[region]={'sts':session.client('sts',config=cfg),'read':session.client('polly',config=cfg),'synth':session.client('polly',config=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'}))}
    assert regional[region]['read'].meta.endpoint_url=='https://polly.'+region+'.amazonaws.com'
class Session:
    def client(self,name,config,**kwargs):
        assert config.region_name in regional and config.use_fips_endpoint is False
        assert kwargs=={'endpoint_url':'https://'+name+'.'+config.region_name+'.amazonaws.com'}
        key='sts' if name=='sts' else 'synth' if config.retries.get('total_max_attempts')==1 else 'read'
        if key=='synth':assert config.retries=={'total_max_attempts':1,'mode':'standard'}
        return regional[config.region_name][key]
def run(original,scenario,synthesis=False):
    global count,outputs
    c=copy.deepcopy(original);stubs={n:Stubber(client) for n,client in regional[c['region']].items()};text='<speak>Approved test text</speak>' if c['textType']=='ssml' else 'Approved test text';confirmation=c['account'];path=root/('audio-'+str(count));audio=b'FAKE_AUDIO_BYTES!!';stream=None
    early=scenario in ('bad-region','bad-account','bad-approval','bad-engine','bad-voice','bad-rate','bad-language','empty-text','long-text','nul-text','confirmation','existing-output')
    if scenario=='bad-region':c['region']='us-gov-west-1'
    if scenario=='bad-account':c['account']='123'
    if scenario=='bad-approval':c['approved']=False
    if scenario=='bad-engine':c['engine']='generative'
    if scenario=='bad-voice':c['voice']='custom'
    if scenario=='bad-rate':c['sampleRate']='8000'
    if scenario=='bad-language':c['language']='en-GB'
    if scenario=='empty-text':text='  '
    if scenario=='long-text':text='a'*3001
    if scenario=='nul-text':text='bad\x00text'
    if scenario=='confirmation':confirmation='000000000000'
    if scenario=='existing-output':path.mkdir();(path/'keep.txt').write_text('keep')
    if not early:
        stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else c['account'],'Arn':('arn:aws-cn:' if scenario=='partition' else 'arn:aws:')+'sts::'+c['account']+':assumed-role/Caller/test','UserId':'MODELTEST'},{})
        if scenario not in ('owner','partition'):
            query={'Engine':c['engine'],'LanguageCode':'en-US','IncludeAdditionalLanguageCodes':False};voice={'Id':c['voice'],'LanguageCode':'en-US','SupportedEngines':[c['engine']]}
            if scenario=='wrong-language':voice['LanguageCode']='en-GB'
            if scenario=='wrong-engine':voice['SupportedEngines']=['generative']
            if scenario=='denied-voices':stubs['read'].add_client_error('describe_voices',service_error_code='AccessDeniedException',expected_params=query)
            elif scenario in ('paged','repeat-token'):
                stubs['read'].add_response('describe_voices',{'Voices':[],'NextToken':'next'},query)
                stubs['read'].add_response('describe_voices',{'Voices':[],'NextToken':'next'} if scenario=='repeat-token' else {'Voices':[voice]},{**query,'NextToken':'next'})
            else:stubs['read'].add_response('describe_voices',{'Voices':[] if scenario=='missing-voice' else [voice,voice] if scenario=='duplicate-voice' else [voice]},query)
            valid_preflight=scenario not in ('wrong-language','wrong-engine','denied-voices','repeat-token','missing-voice','duplicate-voice')
            if synthesis and valid_preflight:
                args={'Engine':c['engine'],'LanguageCode':'en-US','VoiceId':c['voice'],'OutputFormat':c['format'],'SampleRate':c['sampleRate'],'TextType':c['textType'],'Text':text}
                if scenario=='denied-synth':stubs['synth'].add_client_error('synthesize_speech',service_error_code='AccessDeniedException',service_message='SENSITIVE_SERVICE_ECHO',expected_params=args)
                else:
                    if scenario=='empty-audio':audio=b''
                    if scenario=='odd-pcm':audio=b'odd'
                    stream=StreamingBody(io.BytesIO(audio),len(audio)+(1 if scenario=='truncated-audio' else 0))
                    response={'ContentType':'wrong/type' if scenario=='content-type' else {'mp3':'audio/mpeg','ogg_vorbis':'audio/ogg','pcm':'audio/pcm'}[c['format']],'RequestCharacters':0 if scenario=='bad-characters' else len(text),'AudioStream':stream}
                    stubs['synth'].add_response('synthesize_speech',response,args)
    for stub in stubs.values():stub.activate()
    successful=scenario in ('valid','paged')
    try:
        try:r=m['synthesize'](c,text,confirmation,path,Session()) if synthesis else m['preflight'](c,Session())
        except Exception as error:
            if successful:raise
            if scenario=='denied-synth':assert 'SENSITIVE_SERVICE_ECHO' not in str(error) and error.__suppress_context__
            assert not (path/'RECEIPT.json').exists(),scenario+' left a successful receipt'
            if early and scenario!='existing-output':assert not path.exists()
        else:
            assert successful,scenario+' should fail'
            if synthesis:
                assert r['synthesisPerformed'] and not r['speechCorrectnessOrPriceProven'];assert (path/r['audioFile']).read_bytes()==audio;assert r['sha256']==hashlib.sha256(audio).hexdigest();assert r['requestCharacters']==len(text)
                assert json.loads((path/'RECEIPT.json').read_text())==r;assert text not in (path/'RECEIPT.json').read_text();outputs+=1
            else:assert r['voiceCompatible'] and not r['synthesisPerformed'] and not path.exists()
        if scenario=='existing-output':assert (path/'keep.txt').read_text()=='keep'
        if stream:assert stream._raw_stream.closed
        for stub in stubs.values():stub.assert_no_pending_responses()
    finally:
        for stub in stubs.values():stub.deactivate()
    count+=1
for c in variants:
    run(c,'valid');run(c,'valid',True)
for scenario in ('bad-region','bad-account','bad-approval','bad-engine','bad-voice','bad-rate','bad-language','owner','partition','wrong-language','wrong-engine','denied-voices','paged','repeat-token','missing-voice','duplicate-voice'):run(variants[0],scenario)
for scenario in ('empty-text','long-text','nul-text','confirmation','existing-output','owner','partition','missing-voice','denied-synth','empty-audio','truncated-audio','content-type','bad-characters','paged'):run(variants[0],scenario,True)
run(next(c for c in variants if c['format']=='pcm' and c['textType']=='text'),'odd-pcm',True)
ssml=next(c for c in variants if c['textType']=='ssml')
for valid in ('<speak><p><s>A &amp; B.</s><break time="250ms"/><sub alias="World Wide Web">WWW</sub><mark name="end"/></p></speak>','<speak>Hello<break time="10s" strength="strong"/>world</speak>'):
    m['validate_payload'](ssml,valid);count+=1
for invalid in ('<speak>bad','<root>hello</root>','<!DOCTYPE speak [<!ENTITY x "secret">]><speak>&x;</speak>','<speak xmlns="http://www.w3.org/2001/10/synthesis">Hello</speak>','<speak><emphasis>Hi</emphasis></speak>','<speak><p rate="slow">Hi</p></speak>','<speak><s><p>Hi</p></s></speak>','<speak>Hi<break time="11s"/></speak>','<speak>Hi<break time="10001ms"/></speak>','<speak>Hi<break strength="other"/></speak>','<speak><sub>Hi</sub></speak>','<speak>Hi<mark name="bad name"/></speak>','<speak><speak>Hi</speak></speak>','<speak><break>Hi</break></speak>','<speak><mark name="end"/></speak>','<speak>'+('x'*3001)+'</speak>'):
    path=root/('invalid-ssml-'+str(count))
    try:m['synthesize'](ssml,invalid,ssml['account'],path,Session())
    except (ValueError,m['ET'].ParseError):pass
    else:raise AssertionError('Invalid SSML accepted')
    assert not path.exists();count+=1
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'generatedConfigurations':len(variants),'audioReceiptSets':outputs,'work':str(root)}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
