import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {pollyGuide,pollyProgram} from './aws-polly-files.ts';
export const AWS_POLLY_SERVICE={
 id:'aws_service_polly_speech',label:'Configure and export a synchronous text-to-speech client (SDK)',
 description:'Standard/neural US English built-in voices; plain text or a bounded SSML subset; MP3, Ogg Vorbis or PCM output. Voice compatibility preflight, explicit billable command and audio/hash receipt. No payload is collected here or sent by Terraform. No custom voice, lexicon, streaming or S3 task setup.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Expected execution account ID',control:'text'},
  {id:'engine',label:'Speech engine',control:'select',default:'standard',options:[{value:'standard',label:'Standard'},{value:'neural',label:'Neural'}]},
  {id:'voice',label:'US English built-in voice',control:'select',default:'Joanna',options:[{value:'Joanna',label:'Joanna'},{value:'Matthew',label:'Matthew'}]},
  {id:'audio',label:'Audio format and sample rate',control:'select',default:'mp3',options:[{value:'mp3',label:'MP3 · 24 kHz'},{value:'ogg_vorbis',label:'Ogg Vorbis · 24 kHz'},{value:'pcm',label:'PCM signed 16-bit mono · 16 kHz'}]},
  {id:'text_type',label:'Input file format',control:'select',default:'text',options:[{value:'text',label:'Plain UTF-8 text'},{value:'ssml',label:'SSML · speak, p, s, break, sub and mark'}]},
  {id:'approved',label:'Owner approved text/audio handling, API access and billable execution procedure',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved client configuration and procedure'}]},
 ],
 build(values):ReturnType<typeof awsServiceModule>{
  const text=(key:string)=>String(values[key]??'').trim(),findings:Finding[]=[],reject=(key:string,message:string)=>findings.push(error('aws.polly.'+key,message,{path:key}));
  const region=text('aws_region'),account=text('account'),engine=text('engine'),voice=text('voice'),audio=text('audio');
  if(!['us-east-1','us-east-2','us-west-1','us-west-2'].includes(region))reject('aws_region','Choose a qualified US commercial standard HTTPS region. No FIPS/GovCloud path is qualified here.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact execution account ID.');
  if(!['standard','neural'].includes(engine))reject('engine','Choose the qualified standard or neural synchronous engine.');
  if(!['Joanna','Matthew'].includes(voice))reject('voice','Choose a qualified built-in en-US voice. The script verifies actual region/engine availability.');
  if(!['mp3','ogg_vorbis','pcm'].includes(audio))reject('audio','Choose a supported audio format/rate pair.');
  if(!['text','ssml'].includes(text('text_type')))reject('text_type','Choose plain text or the qualified SSML subset.');
  if(text('approved')!=='true')reject('approved','Record owner approval for payload/audio handling, access and billable execution.');
  const result=awsServiceModule(region,[blk('provider',{alias:'polly',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.polly')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong Polly execution account.'})],['verified_polly_account'])],pollyGuide,findings);
  result.files['POLLY-CONFIG.json']=JSON.stringify({region,account,engine,voice,format:audio,sampleRate:audio==='pcm'?'16000':'24000',language:'en-US',textType:text('text_type'),approved:text('approved')==='true'},null,2)+'\n';result.files['SPEECH.py']=pollyProgram;
  result.files['EXISTING-ROLE-PERMISSIONS.json']=JSON.stringify({Version:'2012-10-17',Statement:[{Effect:'Allow',Action:['polly:DescribeVoices','polly:SynthesizeSpeech'],Resource:'*'}]},null,2)+'\n';return result;
 },
}as const satisfies Blueprint;
