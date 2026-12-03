import {isVisible,type Blueprint,type BlueprintGroup,type BlueprintInput} from '../kit/blueprint.ts';
import { error } from '../core/findings.ts';
import { AWS_BLUEPRINT_VARIANT_AVAILABILITY,awsAvailabilityForResource,type ServiceAvailability } from './aws-service-availability.ts';
import {withAwsRegionAvailability} from './aws-region-availability.ts';
/** Keep lazy schemas live and enforce catalog lifecycle on every engine's build path. */
export function withAwsServiceEligibility(blueprint: Blueprint, availability?: ServiceAvailability): Blueprint {
  blueprint=withAwsRegionAvailability(blueprint);
  const feature=blueprint.emits.map(type=>awsAvailabilityForResource(type)).find(Boolean);
  const variant=!feature&&!availability?AWS_BLUEPRINT_VARIANT_AVAILABILITY[blueprint.id]:undefined;
  availability=feature??availability??variant?.availability;
  if (!availability) return blueprint;
  if (!variant&&(availability.status==='retired'||availability.newDeploymentsBlocked)) {
    const retired=availability,{load,...unsupported}=blueprint;void load;
    return {...unsupported,description:retired.message+' '+retired.reference,inputs:[],build(){return {files:{},findings:[error(retired.status==='retired'?'aws.service.retired':'aws.service.new-resources-unavailable',retired.message)]};}};
  }
  if (availability.status!=='retired'&&!availability.newDeploymentsBlocked && (blueprint.id === 'aws_service_apprunner' || blueprint.inputs.some(input => input.id === 'service_existing_customer'))) return blueprint;
  const selection:BlueprintInput['showWhen']=variant?{input:variant.input,...(variant.values?{equals:variant.values}:{}),...(variant.notValues?{notEquals:variant.notValues}:{}),...(variant.jsonProperty?{jsonProperty:variant.jsonProperty}:{})}:undefined;
  return {
    ...blueprint,
    ...(variant&&availability.status==='retired'?{description:blueprint.description+' '+availability.message+' '+availability.reference}:{}),
    get inputs() {
      // The generator uses an empty form as its lazy-loading signal.
      if (blueprint.load && blueprint.inputs.length === 0) return blueprint.inputs;
      return availability.status === 'existing-customers-only' && !availability.newDeploymentsBlocked ? [
        { id: 'service_existing_customer', label: 'This account already has access to this service', control: 'toggle' as const, default: false, hint: availability.message + ' This selection records eligibility; it does not enable AWS service access. '+availability.reference,...(selection?{showWhen:selection}:{}) },
        ...blueprint.inputs,
      ] : blueprint.inputs;
    },
    ...(blueprint.load ? { load: () => blueprint.load!() } : {}),
    build(values, name) {
      if (selection && !isVisible({id:'variant',label:'Variant',control:'text',showWhen:selection},values)) return blueprint.build(values,name);
      if (availability.status==='retired') return {files:{},findings:[error('aws.service.retired',availability.message)]};
      if (availability.newDeploymentsBlocked) return { files: {}, findings: [error('aws.service.new-resources-unavailable', availability.message)] };
      if (values.service_existing_customer !== true && values.service_existing_customer !== 'true') return { files: {}, findings: [error('aws.service.eligibility', 'Verify that this AWS account already has access to the selected service.', { path: 'service_existing_customer' })] };
      return blueprint.build(values, name);
    },
  };
}

/** Apply the same lifecycle checks to raw generator and stack routes without changing other platforms. */
export function withAwsGroupEligibility(groups:readonly BlueprintGroup[]):readonly BlueprintGroup[]{
  return groups.map(group=>group.target==='aws'?{...group,blueprints:group.blueprints.map(blueprint=>withAwsServiceEligibility(blueprint))}:group);
}
