import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mgnBindingFixture} from '../../../testing/mgn-binding-fixture.ts';
import {wizardHandoffPolicyFindings,WIZARD_UNASSIGNED_SOURCES_KEY} from './wizard-handoff-policy.ts';

test('only retained wizard sources require explicit regrouping/review; standalone unassigned VM planning is unchanged',async()=>{
 const f=await mgnBindingFixture(),base={...f.context.plan,workloads:f.context.plan.workloads.map(w=>({...w,app:''}))};
 const blocked=(p:typeof base)=>wizardHandoffPolicyFindings(p,f.context.design).filter(x=>x.code==='wizard.handoff.unassigned-sources');
 assert.deepEqual(blocked(base),[]);
 const rows=base.workloads.map(w=>({workload:w.id,sourceUid:w.sourceUid}));
 const marked={...base,designOverrides:{...base.designOverrides,[WIZARD_UNASSIGNED_SOURCES_KEY]:JSON.stringify({v:1,rows})}};
 assert.equal(blocked(marked).length,1);
 assert.equal(marked.workloads.length,base.workloads.length);
 assert.equal(blocked({...marked,workloads:marked.workloads.map(w=>({...w,app:'Assigned but not yet reviewed'}))}).length,1);
 assert.deepEqual(blocked({...marked,workloads:[]}),[]);
 for(const value of ['{}','[]',JSON.stringify({v:1,rows:[rows[0],rows[0]]})])assert.equal(blocked({...marked,designOverrides:{...marked.designOverrides,[WIZARD_UNASSIGNED_SOURCES_KEY]:value}}).length,1);
});
