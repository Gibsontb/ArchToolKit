import{test}from'node:test';import assert from'node:assert/strict';
import{resourceBlueprint}from'./schema-blueprints.ts';import{defaultValues}from'../kit/blueprint.ts';
import{applyChoices}from'../kit/choices.ts';
const choices=(type:string,id:string)=>resourceBlueprint(type,'res').inputs.find(i=>i.id===id)?.options?.map(v=>v.value);
test('primary contact postal region stays text after actual generic choice enrichment',()=>{const b=resourceBlueprint('aws_account_primary_contact','res'),input=b.inputs.find(i=>i.id==='r.state_or_region')!,rendered=applyChoices(input,'aws','terraform');assert.equal(rendered.control,'text');assert.equal(rendered.options,undefined);assert.equal(applyChoices({id:'aws_region',label:'AWS Region',control:'text'},'aws','terraform').control,'select');const out=b.build({...defaultValues(b),'r.state_or_region':'DC'},'this');assert.match(out.files['main.tf']!,/state_or_region\s*= "DC"/);});
test('Scheduler strategy choices are field-bound and preserve constraint types',()=>{
 assert.deepEqual(choices('aws_scheduler_schedule','r.target.ecs_parameters.placement_strategy.type'),['random','spread','binpack']);
 assert.deepEqual(choices('aws_scheduler_schedule','r.target.ecs_parameters.placement_constraints.type'),['distinctInstance','memberOf']);
 const b=resourceBlueprint('aws_scheduler_schedule','res'),out=b.build({...defaultValues(b),'r.name':'reviewed','r.state':'DISABLED','r.schedule_expression':'rate(5 minutes)','r.flexible_time_window.mode':'OFF','r.target.arn':'arn:aws:ecs:us-east-1:123456789012:cluster/reviewed','r.target.role_arn':'arn:aws:iam::123456789012:role/reviewed','b.target.ecs_parameters':true,'b.target.ecs_parameters.placement_strategy':true,'r.target.ecs_parameters.task_definition_arn':'arn:aws:ecs:us-east-1:123456789012:task-definition/reviewed:1','r.target.ecs_parameters.placement_strategy.type':'spread','r.target.ecs_parameters.placement_strategy.field':'attribute:ecs.availability-zone'},'reviewed');assert.deepEqual(out.findings,[]);assert.match(out.files['main.tf']!,/type\s*= "spread"/);
});
test('NetworkMonitor destination is a literal address control rather than address-family enum',()=>{
 const b=resourceBlueprint('aws_networkmonitor_probe','res'),i=b.inputs.find(i=>i.id==='r.destination')!;assert.equal(i.control,'text');assert.equal(i.options,undefined);
 const out=b.build({...defaultValues(b),expert_effects_reviewed:'true','r.monitor_name':'reviewed','r.source_arn':'arn:aws:ec2:us-east-1:123456789012:subnet/subnet-12345678','r.destination':'10.20.30.40','r.protocol':'ICMP','r.packet_size':'56'},'reviewed');assert.deepEqual(out.findings,[]);assert.match(out.files['main.tf']!,/destination\s*= "10.20.30.40"/);
});
test('Pipes Kinesis timestamp option does not leak to other starting-position fields',()=>{
 assert.deepEqual(choices('aws_pipes_pipe','r.source_parameters.kinesis_stream_parameters.starting_position'),['TRIM_HORIZON','LATEST','AT_TIMESTAMP']);
 for(const kind of ['dynamodb_stream','managed_streaming_kafka','self_managed_kafka'])assert.deepEqual(choices('aws_pipes_pipe',`r.source_parameters.${kind}_parameters.starting_position`),['TRIM_HORIZON','LATEST']);
 const b=resourceBlueprint('aws_pipes_pipe','res'),out=b.build({...defaultValues(b),'r.name':'reviewed','r.role_arn':'arn:aws:iam::123456789012:role/reviewed','r.source':'arn:aws:kinesis:us-east-1:123456789012:stream/reviewed','r.target':'arn:aws:lambda:us-east-1:123456789012:function:reviewed:1','r.desired_state':'STOPPED','b.source_parameters':true,'b.source_parameters.kinesis_stream_parameters':true,'r.source_parameters.kinesis_stream_parameters.starting_position':'AT_TIMESTAMP','r.source_parameters.kinesis_stream_parameters.starting_position_timestamp':'2026-12-01T00:00:00Z'},'reviewed');assert.deepEqual(out.findings,[]);assert.match(out.files['main.tf']!,/starting_position\s*= "AT_TIMESTAMP"/);assert.match(out.files['main.tf']!,/starting_position_timestamp\s*= "2026-12-01T00:00:00Z"/);
});



