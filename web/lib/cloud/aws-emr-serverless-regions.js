/** Published endpoints/AZ IDs/minimum releases, reviewed December2,2026.
 * https://docs.aws.amazon.com/emr/latest/EMR-Serverless-UserGuide/endpoints-quotas.html
 * AZ IDs are stable across accounts; display names are not.
 */
const zones=(prefix       ,ids                  =[1,2,3])=>ids.map(id=>prefix+'-az'+id);
export const emrServerlessZones                                      ={
 'us-east-2':zones('use2'),'us-east-1':zones('use1',[1,2,4,5,6]),'us-west-1':zones('usw1',[1,3]),'us-west-2':zones('usw2',[1,2,3,4]),
 'af-south-1':zones('afs1'),'ap-east-1':zones('ape1'),'ap-east-2':zones('ape2'),
 'ap-southeast-1':zones('apse1'),'ap-southeast-2':zones('apse2'),'ap-southeast-3':zones('apse3'),'ap-southeast-4':zones('apse4'),'ap-southeast-5':zones('apse5'),'ap-southeast-6':zones('apse6'),'ap-southeast-7':zones('apse7'),
 'ap-south-1':zones('aps1'),'ap-south-2':zones('aps2'),'ap-northeast-1':zones('apne1',[1,2,4]),'ap-northeast-2':zones('apne2',[1,2,3,4]),'ap-northeast-3':zones('apne3'),
 'ca-central-1':zones('cac1',[1,2,4]),'ca-west-1':zones('caw1'),
 'eu-central-1':zones('euc1'),'eu-central-2':zones('euc2'),'eu-west-1':zones('euw1'),'eu-west-2':zones('euw2'),'eu-west-3':zones('euw3'),'eu-south-1':zones('eus1'),'eu-south-2':zones('eus2'),'eu-north-1':zones('eun1'),
 'il-central-1':zones('ilc1'),'me-south-1':null,'me-central-1':zones('mec1'),'mx-central-1':zones('mxc1'),'sa-east-1':zones('sae1'),
 'cn-north-1':zones('cnn1',[1,2]),'us-gov-east-1':zones('usge1'),'us-gov-west-1':zones('usgw1'),
};
export const emrServerlessMinimums                                       ={
 'ap-east-2':[7,10],'ap-southeast-5':[7,10],'ap-southeast-6':[7,10],'ap-southeast-7':[7,10],'mx-central-1':[7,10],'ca-west-1':[6,9],
};
export function emrReleaseMeetsRegion(region       ,release       ){
 const match=/^emr-(?:spark-)?([678])\.([0-9]+)\./.exec(release),minimum=emrServerlessMinimums[region]??[6,6];
 return Boolean(match&&(Number(match[1])>minimum[0]||Number(match[1])===minimum[0]&&Number(match[2])>=minimum[1]));
}
