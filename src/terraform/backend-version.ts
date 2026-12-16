/** Native S3 lock files were introduced in Terraform 1.10. Preserve owner constraints. */
export function backendVersionConstraint(requested:string,backend:string|undefined):string{
 if(backend!=='s3')return requested;
 return requested.split(',').some(part=>/^>=\s*1\.10\.0$/.test(part.trim()))?requested:requested+', >= 1.10.0';
}
