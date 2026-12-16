/** Private managed EKS profile only. Plain containers/resources retain their existing output. */
                                                                                                    import{res,x,lzRef}from'../migration/common.js';import{appOf,tagsExpr,subnetsOf}from'./common.js';import{managedEnvironmentOf}from'./managed-environment-context.js';
export function eksPrivateBootstrap(values                )                                                       {if(!managedEnvironmentOf(values))return{blocks:[],nodeDependencies:[]};const lz=lzRef(values),network=String(values.network),tags=x(tagsExpr(appOf(values),'aws'));return{
 blocks:[
  res('aws_security_group','eks_private_services',{name_prefix:'eks-private-services-',description:'Private EKS service endpoints reached by the actual managed-node cluster security group',vpc_id:x(lz+'.network_ids['+JSON.stringify(network)+']'),tags}),
  res('aws_vpc_security_group_ingress_rule','eks_private_services_https',{security_group_id:x('aws_security_group.eks_private_services.id'),referenced_security_group_id:x('aws_eks_cluster.app.vpc_config[0].cluster_security_group_id'),ip_protocol:'tcp',from_port:443,to_port:443,description:'HTTPS from the EKS auto-created cluster security group used by managed nodes'}),
  res('aws_vpc_endpoint','eks_private_services',{for_each:x('toset(["ecr.api", "ecr.dkr", "ec2", "eks-auth"])'),vpc_id:x(lz+'.network_ids['+JSON.stringify(network)+']'),service_name:x('format("com.amazonaws.%s.%s", '+lz+'.region, each.key)'),vpc_endpoint_type:'Interface',private_dns_enabled:true,subnet_ids:x(subnetsOf(lz,network,'app')),security_group_ids:x('[aws_security_group.eks_private_services.id]'),tags,depends_on:x('[aws_vpc_security_group_ingress_rule.eks_private_services_https]')}),
 ],
 nodeDependencies:['aws_vpc_endpoint.eks_private_services','aws_iam_role_policy_attachment.eks_nodes_ec2containerregistryreadonly','aws_iam_role_policy_attachment.eks_nodes_ssmmanagedinstancecore'],
 };}
