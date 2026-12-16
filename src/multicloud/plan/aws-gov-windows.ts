/** Existing CA-managed WinRM path; this declaration is not cryptographic or agency approval. */
import type{Plan,Workload}from'./types.ts';
export const GOV_WINRM_CA_ENV='ATK_GOV_WINRM_CA_BUNDLE';
export interface GovWindowsTransport{readonly v:1;readonly mode:'EXISTING_WINRM_HTTPS_CA';readonly caBundleSha256:string;readonly caBundleReference:string;readonly targetCertificateReference:string;readonly authenticationReference:string;readonly authentication:'CERTIFICATE';readonly clientCertificateSha256:string;readonly clientCertificateReference:string;readonly certificateMappingReference:string;readonly prerequisitesReviewed:true;}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function parseGovWindowsTransport(value:unknown):GovWindowsTransport{
 const keys=['v','mode','caBundleSha256','caBundleReference','targetCertificateReference','authenticationReference','authentication','clientCertificateSha256','clientCertificateReference','certificateMappingReference','prerequisitesReviewed'];
 if(!object(value)||Object.keys(value).length!==keys.length||keys.some(k=>!Object.hasOwn(value,k))||value.v!==1||value.mode!=='EXISTING_WINRM_HTTPS_CA'||value.prerequisitesReviewed!==true||typeof value.caBundleSha256!=='string'||!(/^[a-f0-9]{64}$/).test(value.caBundleSha256))throw Error('Complete and review the existing CA-validated WinRM transport and exact CA bundle SHA-256.');
 if(value.authentication!=='CERTIFICATE'||typeof value.clientCertificateSha256!=='string'||!(/^[a-f0-9]{64}$/).test(value.clientCertificateSha256))throw Error('Use reviewed WinRM certificate authentication and the exact public client certificate SHA-256; NTLM fallback is not supported.');
 for(const key of['caBundleReference','targetCertificateReference','authenticationReference','clientCertificateReference','certificateMappingReference'])if(typeof value[key]!=='string'||!value[key]||value[key].length>512||value[key]!==value[key].trim()||/[\x00-\x1f\x7f]/.test(value[key]))throw Error('Record controller trust, target certificates, client certificate/local-account mapping and authentication review references.');
 return JSON.parse(JSON.stringify(value))as GovWindowsTransport;
}
export function govWindowsTransport(plan:Pick<Plan,'awsMigrationBoundary'>):GovWindowsTransport|undefined{
 const boundary=plan.awsMigrationBoundary;if(!boundary||!['us-gov-east-1','us-gov-west-1'].includes(boundary.region)||!boundary.windowsTransport)return;
 return parseGovWindowsTransport(boundary.windowsTransport);
}

/** Matches the static source inventory's first IPv4 choice; never guesses a different NIC. */
export function govWindowsSourceAddress(w:Workload):string|undefined{
 const ip=(w.facts?.ipAddresses??[]).map(s=>s.trim()).find(s=>{const a=s.split('.');return a.length===4&&a.every(x=>/^(0|[1-9][0-9]{0,2})$/.test(x)&&Number(x)<=255);});
 if(!ip||!w.facts?.ipAddresses?.includes(ip))return;
 const a=ip.split('.').map(Number);return a[0]===10||a[0]===172&&a[1]!>=16&&a[1]!<=31||a[0]===192&&a[1]===168?ip:undefined;
}
