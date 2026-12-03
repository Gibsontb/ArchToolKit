import { bool } from '../kit/blueprint.ts';
import { error, type Finding } from '../core/findings.ts';
import { type Blueprint } from '../kit/blueprint.ts';
import { blk, dat, output, res, x } from '../terraform/blueprints/migration/common.ts';
import { quote } from '../terraform/hcl.ts';
import { awsServiceModule, awsServicePartition, awsServiceRegion } from './aws-service-module.ts';
import {fargateCapacityInputs,readFargateCapacity,fargateCapacityGuide,fargateCapacityPreflight} from './aws-fargate-capacity.ts';

const idSuffix = '(?:[0-9a-f]{8}|[0-9a-f]{17})';
const subnetId = new RegExp('^subnet-' + idSuffix + '$');
const groupId = new RegExp('^sg-' + idSuffix + '$');
const ecsName = /^[A-Za-z0-9_-]{1,255}$/;
const clusterArn = /^arn:([^:]+):ecs:([^:]+):(\d{12}):cluster\/([A-Za-z0-9_-]{1,255})$/;
const taskArn = /^arn:([^:]+):ecs:([^:]+):(\d{12}):task-definition\/([A-Za-z0-9_-]{1,255}):[1-9][0-9]*$/;

export const AWS_ECS_SERVICE = {
  id: 'aws_service_ecs',
  label: 'Deploy an ECS Fargate service',
  description: 'Run a pinned task definition revision as a replicated Fargate service in an existing ECS cluster and VPC.',
  emits: ['aws_ecs_service'],
  inputs: [
    awsServiceRegion,
    { id: 'name', label: 'ECS service name', control: 'text' },
    { id: 'cluster', label: 'Existing ECS cluster ARN', control: 'text' },
    { id: 'task', label: 'Existing Fargate task definition revision ARN', control: 'text', hint: 'Use an ACTIVE definition compatible with Fargate and awsvpc, including its revision suffix.' },
    { id: 'subnets', label: 'Existing subnet IDs', control: 'text', hint: 'Enter 1–16 comma-separated subnets in one VPC. Choose multiple Availability Zones for redundancy.' },
    { id: 'groups', label: 'Existing security group IDs', control: 'text', hint: 'Enter 1–5 comma-separated security groups in the same VPC as the subnets.' },
    { id: 'public_ip', label: 'Assign a public IP to each task', control: 'toggle', default: false, hint: 'For subnets with an internet gateway route. For private tasks, provide NAT or the necessary VPC endpoints.' },
    { id: 'replicas', label: 'Desired task count', control: 'number', default: 2, min: 0, hint:'0 keeps the service configured with no desired running tasks. Coordinate any separate autoscaling policy.' },
    {id:'count_owner',label:'Task count controlled by',control:'select',default:'terraform',options:[{value:'terraform',label:'Terraform — maintain the selected count'},{value:'autoscaling',label:'Application Auto Scaling — use selected count initially'}],hint:'Autoscaling requires a separately configured policy. Terraform then ignores later desired-count changes; it still manages the service configuration.'},
    ...fargateCapacityInputs,
    {id:'load_balancing',label:'Load balancing',control:'select',default:'none',options:[{value:'none',label:'No load balancer'},{value:'existing_tcp',label:'Existing ALB / NLB TCP target group'}]},
    {id:'target_group',label:'Existing target group ARN',control:'text',showWhen:{input:'load_balancing',equals:['existing_tcp']},hint:'Use an IP target group already associated with the approved load balancer, in this recipe’s task VPC.'},
    {id:'container',label:'Load-balanced container name',control:'text',showWhen:{input:'load_balancing',equals:['existing_tcp']}},
    {id:'container_port',label:'Container TCP port',control:'number',min:1,max:65535,showWhen:{input:'load_balancing',equals:['existing_tcp']}},
    {id:'health_grace',label:'Health-check grace period (seconds)',control:'number',default:60,min:0,max:3600,showWhen:{input:'load_balancing',equals:['existing_tcp']},hint:'This recipe accepts 0–3600 seconds. Match application startup and target health checks.'},
  ],
  build(values):ReturnType<typeof awsServiceModule> {
    const findings: Finding[] = [];
    const reject = (path: string, message: string) => findings.push(error('aws.ecs.' + path, message, { path }));
    for(const key of ['aws_region','name','cluster','task','subnets','groups'])if(values[key]!==undefined&&typeof values[key]!=='string')reject(key,'Use a text value, not an array, object, number or flag.');
    const capacity=readFargateCapacity(values,reject);
    const location = String(values.aws_region ?? '');
    const partition = awsServicePartition(location);
    const name = String(values.name ?? '').trim();
    const cluster = String(values.cluster ?? '').trim();
    const task = String(values.task ?? '').trim();
    const parsedCluster = clusterArn.exec(cluster);
    const parsedTask = taskArn.exec(task);
    const subnets = [...new Set(String(values.subnets ?? '').split(',').map(item => item.trim()).filter(Boolean))];
    const groups = [...new Set(String(values.groups ?? '').split(',').map(item => item.trim()).filter(Boolean))];
    const replicas = Number(values.replicas);
    const countOwner=values.count_owner??'terraform',autoscaled=countOwner==='autoscaling';
    if(!['terraform','autoscaling'].includes(countOwner as string))reject('count_owner','Choose Terraform or Application Auto Scaling as the task-count controller.');
    const loadMode=values.load_balancing??'none',balanced=loadMode==='existing_tcp';
    if(!['none','existing_tcp'].includes(loadMode as string))reject('load_balancing','Select no load balancer or an existing TCP target group.');
    const text=(key:string)=>typeof values[key]==='string'?String(values[key]).trim():'';
    const targetGroup=balanced?text('target_group'):'',container=balanced?text('container'):'';
    const integer=(key:string)=>typeof values[key]==='number'||typeof values[key]==='string'&&String(values[key]).trim()!==''?Number(values[key]):NaN;
    const containerPort=balanced?integer('container_port'):0,healthGrace=balanced?integer('health_grace'):0;
    if(balanced){
      const target=/^arn:([^:]+):elasticloadbalancing:([^:]+):(\d{12}):targetgroup\/[A-Za-z0-9-]{1,32}\/[a-f0-9]{16}$/.exec(targetGroup);
      if(!target||target[1]!==partition||target[2]!==location||target[3]!==parsedCluster?.[3])reject('target_group','Use a target group ARN in the cluster account, region and partition.');
      if(!ecsName.test(container))reject('container','Enter the exact container name from the pinned task definition.');
      if(!Number.isSafeInteger(containerPort)||containerPort<1||containerPort>65535)reject('container_port','Enter a whole TCP port from 1 through 65535.');
      if(!Number.isSafeInteger(healthGrace)||healthGrace<0||healthGrace>3600)reject('health_grace','Enter a whole grace period from 0 through 3600 seconds for this recipe.');
    }
    if(!awsServiceRegion.options!.some(option=>option.value===location))reject('aws_region','Select a supported region.');
    if(![true,false,'true','false','yes','no','1','0'].includes(values.public_ip as string|boolean))reject('public_ip','Select whether tasks receive a public IP.');

    if (!ecsName.test(name)) reject('name', 'Use 1–255 letters, numbers, underscores or hyphens.');
    if (parsedCluster?.[1] !== partition || parsedCluster?.[2] !== location) reject('cluster', 'Enter an ECS cluster ARN in the selected region and partition.');
    if (parsedTask?.[1] !== partition || parsedTask?.[2] !== location) reject('task', 'Enter a revision-qualified ECS task definition ARN in the selected region and partition.');
    if (parsedTask && parsedCluster && parsedTask[3] !== parsedCluster[3]) reject('task', 'The task definition and cluster must be in the same account.');
    if (subnets.length < 1 || subnets.length > 16 || subnets.some(id => !subnetId.test(id))) reject('subnets', 'Enter 1–16 valid subnet IDs.');
    if (groups.length < 1 || groups.length > 5 || groups.some(id => !groupId.test(id))) reject('groups', 'Enter 1–5 valid security group IDs.');
    if (typeof values.replicas!=='number'&&typeof values.replicas!=='string'||typeof values.replicas==='string'&&!values.replicas.trim()||!Number.isSafeInteger(replicas) || replicas < 0 || replicas > 2147483647) reject('replicas', 'Enter a whole task count from 0 through 2147483647.');
    if(findings.length)return{files:{},findings};

    const result=awsServiceModule(location, [
      dat('aws_caller_identity', 'current', {}),
      dat('aws_ecs_cluster','selected',{cluster_name:parsedCluster![4]}),
      dat('aws_ecs_task_definition','selected',{task_definition:task}),
      ...(balanced?[dat('aws_lb_target_group','selected',{arn:targetGroup})]:[]),
      dat('aws_subnet', 'selected', { for_each: x('toset(' + JSON.stringify(subnets) + ')'), id: x('each.value') }),
      dat('aws_security_group', 'selected', { for_each: x('toset(' + JSON.stringify(groups) + ')'), id: x('each.value') }),
      res('aws_ecs_service', 'configured', {
        name, cluster, task_definition: task, desired_count: replicas, ...(capacity.strategy.length?{platform_version:'1.4.0',force_new_deployment:true}:{launch_type:'FARGATE'}),
        deployment_minimum_healthy_percent: 100, deployment_maximum_percent: 200,
        wait_for_steady_state: true,
        ...(balanced?{health_check_grace_period_seconds:healthGrace}:{}),
      }, [
        ...capacity.strategy.map(strategy=>blk('capacity_provider_strategy',strategy)),
        ...(balanced?[blk('load_balancer',{target_group_arn:targetGroup,container_name:container,container_port:containerPort})]:[]),
        blk('network_configuration', { subnets, security_groups: groups, assign_public_ip: bool(values, 'public_ip') }),
        blk('deployment_circuit_breaker', { enable: true, rollback: true }),
        blk('lifecycle', autoscaled?{ignore_changes:x('[desired_count]')}:{}, [
          ...(capacity.strategy.length?[blk('precondition',{condition:x('coalesce(try(data.aws_ecs_task_definition.selected.runtime_platform[0].operating_system_family, null), "LINUX") == "LINUX"'),error_message:'Spot and mixed capacity require a Linux task definition in this recipe.'})]:[]),
          ...(balanced?[
            blk('precondition',{condition:x('data.aws_lb_target_group.selected.arn == '+quote(targetGroup)+' && data.aws_lb_target_group.selected.target_type == "ip" && contains(["HTTP", "HTTPS", "TCP", "TLS"], data.aws_lb_target_group.selected.protocol) && length(data.aws_lb_target_group.selected.load_balancer_arns) > 0 && alltrue([for subnet in data.aws_subnet.selected : subnet.vpc_id == data.aws_lb_target_group.selected.vpc_id])'),error_message:'Require an associated IP target group using HTTP/HTTPS/TCP/TLS in the selected task VPC for this recipe.'}),
            blk('precondition',{condition:x('try(anytrue([for container in jsondecode(data.aws_ecs_task_definition.selected.container_definitions) : container.name == '+quote(container)+' && anytrue([for mapping in try(container.portMappings, []) : mapping.containerPort == '+containerPort+' && try(mapping.protocol, "tcp") == "tcp"])]), false)'),error_message:'The pinned task definition must contain the selected container and TCP port mapping.'}),
          ]:[]),
          blk('precondition',{condition:x('data.aws_ecs_cluster.selected.arn == '+quote(cluster)+' && data.aws_ecs_cluster.selected.status == "ACTIVE" && data.aws_ecs_task_definition.selected.arn == '+quote(task)+' && data.aws_ecs_task_definition.selected.status == "ACTIVE" && data.aws_ecs_task_definition.selected.network_mode == "awsvpc" && contains(data.aws_ecs_task_definition.selected.requires_compatibilities, "FARGATE")'),error_message:'Require the exact ACTIVE cluster and pinned ACTIVE Fargate/awsvpc task definition.'}),
          blk('precondition', {
            condition: x('data.aws_caller_identity.current.account_id == ' + quote(parsedCluster?.[3] ?? '')),
            error_message: 'The deployment identity must be in the ECS cluster account.',
          }),
          blk('precondition', {
            condition: x('length(toset(concat([for subnet in data.aws_subnet.selected : subnet.vpc_id], [for group in data.aws_security_group.selected : group.vpc_id]))) == 1'),
            error_message: 'All selected subnets and security groups must belong to the same VPC.',
          }),
          blk('precondition',{condition:x('alltrue([for subnet in data.aws_subnet.selected : !subnet.ipv6_native && subnet.available_ip_address_count > 0])'),error_message:'This workflow requires IPv4-capable subnets with available task addresses.'}),
        ]),
      ]),
      output('ecs_service_arn', 'aws_ecs_service.configured.id'),
    ], `# ECS Fargate service

${fargateCapacityGuide(capacity,false)}

Confirm the cluster is ACTIVE and the exact task definition revision supports Fargate and uses awsvpc. Prepare the task execution role, application role, images, secrets and logging destinations referenced by that definition. Verify selected subnets have available IPs and routes to those dependencies, and that security groups and endpoints allow the required traffic. Configure application-level health checks in the task definition. ${balanced?'The service attaches the explicitly selected existing target group; it does not create a load balancer, listener, certificate or DNS record.':'This service runs the requested replicas without a load balancer.'}

${balanced?'Load balancing: this recipe requires one existing IP target group in the task VPC, associated with an ALB/NLB and using HTTP/HTTPS/TCP/TLS. Terraform verifies target metadata and the exact container/TCP port in the pinned task revision. Cross-VPC, UDP, Gateway Load Balancer, multiple target groups and blue/green controllers require separate designs. Verify the listener forwards to this target group, load-balancer AZ coverage, task and load-balancer security rules, TLS/certificate policy, health-check path/port, deregistration delay and the ECS service-linked role. Use a unique target group for this service. Changing load-balancer configuration starts a new deployment; review replacement capacity and test traffic/health before cutover. Grace period only delays ECS health-based replacement; it does not make the application ready.':''}

Terraform reads the exact cluster and task definition metadata before deployment and checks ACTIVE state, Fargate/awsvpc compatibility and matching ARN. Task definition metadata, including plaintext container environment values, can enter Terraform state. Protect state and plan files under the approved data boundary and use secret references for sensitive runtime values. These metadata checks do not prove image/platform compatibility, role permissions, secrets access, routes, health checks or application acceptance. Record applicable civilian/DoD/State classification, privacy, residency, records, destination/key/log/backup and authorization evidence; selecting a region does not grant approval.

Run terraform init, terraform validate, and terraform plan -out=service.tfplan. Check the account, cluster, task revision, VPC and expected desired count before applying the saved plan. Leave space and quota for replacement tasks during rolling deployments.

A desired task count of 0 keeps the service configuration while requesting no running tasks; it does not delete the cluster, images, target group or other billed dependencies. Coordinate separate autoscaling policies and their minimums because they can change a manually selected count. Zero desired tasks is not evidence that the application is healthy or serving traffic. Scale to the reviewed positive count and verify application health before cutover.

${autoscaled?'Task-count ownership: Application Auto Scaling was explicitly selected. The chosen count is used when creating the service; lifecycle ignore_changes for desired_count lets the separate scaling controller change it afterward. This form does not create a scaling policy. Configure and verify the separate ECS scaling workflow with reviewed bounds, permissions, metrics and activation. Later edits to the form count do not resize an existing service while this ownership option remains selected. To return control to Terraform, coordinate/suspend the separate policy, select Terraform ownership and review the resulting desired-count change before applying.':'Task-count ownership: Terraform maintains the selected desired count. Do not activate a separate scaling controller until ownership is deliberately handed off; otherwise a later Terraform apply can reset the controller’s count.'}

Confirm ECS reports the expected running count and a completed deployment. Inspect service events, stopped task reasons and application logs. Verify workload behavior from an authorized client. If the rollout fails, check image and secret access, subnet connectivity, execution-role permissions and health checks. ECS can roll back to a previously completed deployment. On initial deployment, correct the configuration and apply a reviewed plan. To roll back a later deployment, restore the last known-good revision ARN and review the resulting plan.

https://docs.aws.amazon.com/AmazonECS/latest/developerguide/ecs_services.html
https://docs.aws.amazon.com/AmazonECS/latest/developerguide/alb.html
`, findings, parsedCluster![3]);
    const files:Record<string,string>={...result.files};
    if(capacity.strategy.length)files['CAPACITY-CHECK.ps1']=fargateCapacityPreflight(location,parsedCluster![3]!,capacity,cluster);
    return {...result,files};
  },
} satisfies Blueprint;
