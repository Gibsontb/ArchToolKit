import{test}from'node:test';import assert from'node:assert/strict';import{defaultValues}from'../kit/blueprint.ts';import{AWS_CHIME_MEETINGS_SERVICE as b}from'./aws-chime-meetings-service.ts';import{addServicesFor}from'./add-service-catalog.ts';
const uuid='12345678-abcd-abcd-abcd-123456789abc',account='123456789012';
const values={...defaultValues(b),aws_region:'us-east-1',account,meeting:'arn:aws:chime:us-east-1:'+account+':meeting/'+uuid,media_region:'us-west-2',approved:'true'};
test('dedicated Meetings inspection checks control/media separately and stays outside retired Chime application',()=>{
 const rows=addServicesFor('aws');for(const id of ['amazon-chime-sdk-meetings','amazon-chime-sdk'])assert.ok(rows.find(row=>row.id===id)!.terraform.includes(b));assert.ok(!rows.find(row=>row.id==='amazon-chime')!.terraform.includes(b));
 for(const region of ['us-east-1','us-west-2'])for(const media of ['us-east-1','us-east-2','us-west-1','us-west-2']){
  const result=b.build({...values,aws_region:region,media_region:media,meeting:'arn:aws:chime:'+region+':'+account+':meeting/'+uuid});assert.deepEqual(result.findings,[]);
  assert.deepEqual(JSON.parse(result.files['MEETING-CONFIG.json']!),{region,account,meetingArn:'arn:aws:chime:'+region+':'+account+':meeting/'+uuid,mediaRegion:media,approved:true});assert.doesNotMatch(result.files['main.tf']!,/resource\s+"|local-exec/);assert.match(result.files['INSPECT.py']!,/\.get_meeting\(MeetingId=meeting_id\)/);assert.doesNotMatch(result.files['INSPECT.py']!,/\.create_|\.delete_|\.get_attendee|\.list_attendees|\.list_meetings|\.start_/);assert.match(result.files['SERVICE-SETUP.md']!,/no ListMeetings operation/);
 }
});
test('Meetings inspection requires exact owner/regional ARN, independent media region and explicit approval',()=>{
 for(const bad of [{aws_region:'us-east-2'},{aws_region:'us-gov-west-1'},{account:'999999999999'},{meeting:'arn:aws:chime::'+account+':meeting:'+uuid},{meeting:values.meeting+'/extra'},{meeting:values.meeting.replace('us-east-1','us-west-2')},{media_region:''},{media_region:'us-gov-east-1'},{approved:'false'}]){const result=b.build({...values,...bad});assert.ok(result.findings.length,JSON.stringify(bad));assert.deepEqual(result.files,{});}
});
