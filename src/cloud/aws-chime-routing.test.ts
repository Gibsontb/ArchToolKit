import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addServicesFor} from './add-service-catalog.ts';
import {awsAvailabilityForResource} from './aws-service-availability.ts';
test('retired Chime application does not own active SDK resource setup',()=>{
 const rows=addServicesFor('aws'),get=(id:string)=>rows.find(row=>row.id===id)!;
 const app=get('amazon-chime');assert.equal(app.availability?.status,'retired');assert.equal(app.terraform.length,0);assert.equal(app.native.length,0);
 const mapping:Record<string,string[]>={identity:['AppInstance','AppInstanceBot','AppInstanceUser'],messaging:['Channel','ChannelFlow'],'media-pipelines':['MediaInsightsPipelineConfiguration','MediaPipelineKinesisVideoStreamPool'],voice:['SipMediaApplication','VoiceConnector']};
 for(const [capability,names] of Object.entries(mapping)){
  const row=get('amazon-chime-sdk-'+capability);assert.equal(row.availability,undefined);assert.deepEqual(row.native,names.map(name=>'AWS::Chime::'+name));assert.match(row.description,/separate/);
 }
 const voice=get('amazon-chime-sdk-voice');assert.ok(voice.terraform.some(form=>form.emits.includes('aws_chime_voice_connector')));
 const sdk=get('amazon-chime-sdk');assert.equal(sdk.availability,undefined);assert.equal(sdk.native.length,9);assert.ok(sdk.terraform.length>=voice.terraform.length);
 assert.equal(get('amazon-chime-sdk-meetings').availability,undefined);
 assert.equal(awsAvailabilityForResource('AWS::Chime::SipMediaApplication')?.status,'existing-customers-only');
 assert.equal(awsAvailabilityForResource('AWS::Chime::VoiceConnector'),undefined);
 assert.equal(awsAvailabilityForResource('AWS::Chime::AppInstance'),undefined);
});
