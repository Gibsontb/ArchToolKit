import{test}from'node:test';import assert from'node:assert/strict';import{resourceBlueprint,isExpression}from'./schema-blueprints.ts';import{defaultValues}from'../kit/blueprint.ts';
const build=(type:string,schedule:string)=>{const b=resourceBlueprint(type,'res');return b.build({...defaultValues(b),'r.schedule_expression':schedule},'reviewed').files['main.tf']!;};
test('exact AWS schedule fields quote their supported API literals',()=>{
 for(const value of ['cron(0 3 * * ? *)','rate(1 day)','at(2030-01-01T03:00:00)'])assert.ok(build('aws_scheduler_schedule',value).includes('schedule_expression = '+JSON.stringify(value)));
 for(const value of ['cron(0 3 * * ? *)','rate(5 minutes)'])assert.match(build('aws_cloudwatch_event_rule',value),new RegExp('schedule_expression\\s*=\\s*'+JSON.stringify(value).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
});
test('Terraform references and real format expressions retain expression semantics',()=>{
 for(const type of ['aws_scheduler_schedule','aws_cloudwatch_event_rule'])for(const value of ['var.reviewed_schedule','local.reviewed_schedule','format("cron(%s)", var.reviewed_fields)']){
  const output=build(type,value);assert.match(output,/schedule_expression\s*=/);assert.ok(output.includes('= '+value));assert.ok(!output.includes('= '+JSON.stringify(value)));
 }
 assert.equal(isExpression('cron(0 3 * * ? *)'),true,'Global/nonAWS function recognition is unchanged');
 const b=resourceBlueprint('aws_cloudwatch_event_rule','res'),rule=b.build({...defaultValues(b),'r.description':'at(2030-01-01T03:00:00)'},'reviewed').files['main.tf']!;assert.match(rule,/description\s*=\s*at\(/,'Only the exact schedule field is changed');
});
