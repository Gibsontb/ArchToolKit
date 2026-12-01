import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_POLLY_SERVICE as b} from './aws-polly-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',approved:'true'};
test('Polly exports a voice-checked synchronous client, not fake infrastructure or inline payloads',()=>{
 assert.ok(addServicesFor('aws').find(s=>s.id==='amazon-polly')?.terraform.includes(b));
 for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const engine of ['standard','neural'])for(const voice of ['Joanna','Matthew'])for(const audio of ['mp3','ogg_vorbis','pcm'])for(const text_type of ['text','ssml']){
  const r=b.build({...values,aws_region,engine,voice,audio,text_type});assert.deepEqual(r.findings,[]);const c=JSON.parse(r.files['POLLY-CONFIG.json']!);assert.equal(c.sampleRate,audio==='pcm'?'16000':'24000');assert.equal(c.language,'en-US');assert.equal(c.textType,text_type);
  assert.doesNotMatch(r.files['main.tf']!,/resource\s+"|local-exec/);assert.doesNotMatch(r.files['SPEECH.py']!,/\.start_speech_synthesis_task\(|\.create_voice\(|\.put_lexicon\(/);
  assert.deepEqual(JSON.parse(r.files['EXISTING-ROLE-PERMISSIONS.json']!).Statement[0].Action,['polly:DescribeVoices','polly:SynthesizeSpeech']);
 }
 assert.ok(!b.inputs.some(i=>i.id==='text'),'No payload text captured in config/zip');
});
test('Polly rejects unsupported accounts, offerings, engines, voices and formats before export',()=>{
 for(const bad of [{account:'123'},{aws_region:'us-gov-west-1'},{approved:'false'},{engine:'generative'},{engine:'long-form'},{voice:'custom-voice'},{audio:'json'},{text_type:'html'}])assert.ok(b.build({...values,...bad}).findings.length,JSON.stringify(bad));
});
