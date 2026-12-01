/** UTC daily/weekly RDS preferred windows, including midnight and week wrap. */
export function rdsWindowErrors(backup:string,maintenance:string):{input:'backup_window'|'maintenance_window';message:string}[]{
 const errors:{input:'backup_window'|'maintenance_window';message:string}[]=[],clock='([01]\\d|2[0-3]):([0-5]\\d)',days=['mon','tue','wed','thu','fri','sat','sun'];
 const b=backup?new RegExp('^'+clock+'-'+clock+'$').exec(backup):null,m=maintenance?new RegExp('^(mon|tue|wed|thu|fri|sat|sun):'+clock+'-(mon|tue|wed|thu|fri|sat|sun):'+clock+'$').exec(maintenance):null;
 if(backup&&!b)errors.push({input:'backup_window',message:'Use a UTC HH:MM-HH:MM backup window.'});
 if(maintenance&&!m)errors.push({input:'maintenance_window',message:'Use a UTC ddd:HH:MM-ddd:HH:MM maintenance window.'});
 const bStart=b?Number(b[1])*60+Number(b[2]):0,bDuration=b?(Number(b[3])*60+Number(b[4])-bStart+1440)%1440:0;
 const mStart=m?days.indexOf(m[1]!)*1440+Number(m[2])*60+Number(m[3]):0,mDuration=m?(days.indexOf(m[4]!)*1440+Number(m[5])*60+Number(m[6])-mStart+10080)%10080:0;
 if(b&&bDuration<30)errors.push({input:'backup_window',message:'The daily backup window must last at least30 minutes.'});
 if(m&&mDuration<30)errors.push({input:'maintenance_window',message:'The weekly maintenance window must last at least30 minutes.'});
 if(b&&m&&bDuration>=30&&mDuration>=30){for(let day=-1;day<=14;day++){const start=day*1440+bStart;if(start<mStart+mDuration&&start+bDuration>mStart){errors.push({input:'maintenance_window',message:'The weekly maintenance window must not overlap any daily backup window.'});break;}}}
 return errors;
}
