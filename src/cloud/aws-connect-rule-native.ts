import type {Blueprint} from '../kit/blueprint.ts';
import {error} from '../core/findings.ts';

/** Keep the full registry form; qualify resource packaging separately from activation. */
export function withConnectRuleSetup(source:Blueprint):Blueprint{
 return {...source,
  description:source.description+' Rule packages require an existing Connect instance and reviewed event-source/action dependencies. DRAFT is available for review; PUBLISHED can run actions on matching events. This form does not enable recording or analytics.',
  get inputs(){return source.inputs.map(input=>input.id==='Function'?{...input,control:'textarea' as const,hint:'Enter the complete Amazon Connect Rules Function language expression. Local checks do not prove event-source compatibility or runtime matching.'}:input.id==='PublishStatus'?{...input,hint:'DRAFT stages the rule; PUBLISHED can execute configured actions. Review dependencies and authorization before deploying.'}:input);},
  build(values,name){
   const result=source.build(values,name),findings=[...(result.findings??[])];
   const reject=(path:string,message:string)=>findings.push(error('aws.connect.rule.'+path,message,{path}));
   if(!/^[a-zA-Z0-9._-]{1,200}$/.test(String(values.Name??'')))reject('Name','Use 1–200 letters, digits, dots, underscores or hyphens.');
   if(!/^arn:aws[-a-z0-9]*:connect:[-a-z0-9]+:[0-9]{12}:instance\/[-a-zA-Z0-9]+$/.test(String(values.InstanceArn??'')))reject('InstanceArn','Supply the existing Connect instance ARN in the approved account and region.');
   try{const expression=JSON.parse(String(values.Function??''));if(!expression||Array.isArray(expression)||typeof expression!=='object'||typeof expression.Version!=='string'||!expression.RuleFunction||typeof expression.RuleFunction!=='object'||Array.isArray(expression.RuleFunction))reject('Function','Supply a JSON object with Version and RuleFunction; source/operator semantics require AWS review.');}catch{reject('Function','Enter valid Rules Function language JSON.');}
   try{const actions=JSON.parse(String(values.Actions));if(!actions||typeof actions!=='object'||Array.isArray(actions)||!Object.values(actions).some(value=>Array.isArray(value)&&value.length>0))reject('Actions','Configure at least one nonempty action list.');}catch{/* Registry parser reports malformed JSON. */}
   if(findings.some(f=>f.severity==='error'))return{files:{},findings};
   return{files:{...result.files,'CONNECT-RULE.md':RULE_GUIDE},findings};
  },
 };
}
const RULE_GUIDE=`# Connect Rule review and deployment

This package creates one retained AWS::Connect::Rule. It does not create an instance, enable Contact Lens, turn on recording, activate an evaluation form or configure dependent integrations. DRAFT does not qualify an operational analytics workflow. PUBLISHED may execute configured actions when matching events arrive.

1. Review template.json: exact instance ARN/account/region, unique name, event source, full Rules Function language, actions and publish status. Confirm the selected region supports the required feature. Local schema validation cannot prove expression semantics, source/action compatibility or resource existence.
2. Verify instance access and CloudFormation execution-role permissions. Confirm recording/analytics, language and flow configuration separately when the event source requires Contact Lens. Third-party sources require their existing integration association; task flows, recipients, Cases templates/fields, evaluation forms and SLA dependencies must already exist and be authorized as applicable.
3. Record owner approval, approved data boundary, classification, retention, encryption, access and charges. Keep customer recordings, transcripts and personal/classified data out of the package. Product selection alone grants no federal approval or ATO.
4. In the approved account/region, validate the template and create/review a CloudFormation change set before execution. Prefer DRAFT for initial review. Inspect replacement implications: InstanceArn and TriggerEventSource are replacement properties. No deployment is executed by this export.
5. After authorized deployment, inspect the stack and describe the rule; verify instance, expression, event source, actions and actual publish status. For activation, explicitly review PUBLISHED and perform an approved synthetic event test. Check expected action exactly once and absence of unintended task, notification, case or evaluation effects; monitor errors and charges. Export success is not runtime verification.
6. For rollback, return to the previously approved DRAFT/configuration through a reviewed change set and verify no further matching-event actions. Stack deletion retains this resource; inventory retained rules and explicitly retire them only with owner approval. Retention does not disable a published rule.

References:
- https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-connect-rule.html
- https://docs.aws.amazon.com/connect/latest/APIReference/API_CreateRule.html
`;
