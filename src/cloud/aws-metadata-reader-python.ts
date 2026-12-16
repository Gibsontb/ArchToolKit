/** Exact Python fragments shared by bounded account metadata readers. No API dispatcher. */
export const metadataJsonPython=String.raw`def encoded(value):
    def date(v):
        if isinstance(v,datetime.datetime):return v.isoformat()
        raise TypeError('Unsupported metadata value')
    return json.dumps(value,ensure_ascii=False,allow_nan=False,sort_keys=True,default=date,separators=(',',':')).encode('utf-8')
def unique(pairs):
    out={}
    for k,v in pairs:
        if k in out:raise ValueError('Duplicate configuration key')
        out[k]=v
    return out
`;
export const metadataIdentityPython=String.raw`def identity(sts,account):
    response=sts.get_caller_identity()
    if response.get('Account')!=account or not isinstance(response.get('Arn'),str) or re.fullmatch(r'arn:aws:(?:iam|sts)::'+account+r':[^\s]+',response['Arn']) is None:raise ValueError('Unexpected caller account or partition')
`;
export const metadataWriteReportPython=String.raw`def write_report(destination,result):
    files=output_files(result);destination=Path(destination);destination.mkdir(mode=0o700);created=[]
    try:
        for name,data in files.items():
            fd=os.open(destination/name,os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,'O_NOFOLLOW',0),0o600);created.append(destination/name)
            with os.fdopen(fd,'wb') as stream:stream.write(data)
    except Exception:
        for file in created:
            try:file.unlink()
            except OSError:pass
        try:destination.rmdir()
        except OSError:pass
        raise
`;
