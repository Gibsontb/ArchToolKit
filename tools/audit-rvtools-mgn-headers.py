"""Read only vInfo's header row and required shared-string prefix; never VM rows."""
import json,posixpath,sys,zipfile,xml.etree.ElementTree as ET
from pathlib import Path

NS={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
REL='{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
class Bounded:
    def __init__(self,stream,limit):self.stream,self.limit,self.read_bytes=stream,limit,0
    def read(self,n=-1):
        value=self.stream.read(min(n if n>=0 else self.limit+1,self.limit-self.read_bytes+1));self.read_bytes+=len(value)
        if self.read_bytes>self.limit:raise ValueError('Header-only prefix budget exceeded; no full worksheet/sharedStrings scan performed')
        return value

source=Path(sys.argv[1]);output=Path(sys.argv[2])
with zipfile.ZipFile(source) as archive:
    workbook=ET.fromstring(archive.read('xl/workbook.xml'))
    sheet=next(s for s in workbook.findall('s:sheets/s:sheet',NS) if s.attrib['name'].lower()=='vinfo')
    relationships=ET.fromstring(archive.read('xl/_rels/workbook.xml.rels'))
    relation=next(r for r in relationships if r.attrib['Id']==sheet.attrib[REL])
    if relation.attrib.get('TargetMode')=='External':raise ValueError('External worksheet rejected')
    target=relation.attrib['Target'];target=target.lstrip('/') if target.startswith('/') else posixpath.normpath(posixpath.join('xl',target))
    cells=[]
    with archive.open(target) as stream:
        reader=Bounded(stream,1048576)
        for event,row in ET.iterparse(reader,events=('end',)):
            if row.tag.endswith('}row'):
                if row.attrib.get('r')!='1':raise ValueError('Expected header row1')
                for c in row.findall('s:c',NS):
                    value=c.findtext('s:v',default='',namespaces=NS)
                    if c.attrib.get('t')=='inlineStr':value=''.join(c.itertext())
                    cells.append((c.attrib.get('r'),c.attrib.get('t'),value))
                break
        header_bytes=reader.read_bytes
    required={int(v) for _,t,v in cells if t=='s'};strings={};shared_bytes=0
    if required:
        with archive.open('xl/sharedStrings.xml') as stream:
            reader=Bounded(stream,2097152);index=0
            for event,item in ET.iterparse(reader,events=('end',)):
                if item.tag.endswith('}si'):
                    if index in required:strings[index]=''.join(item.itertext())
                    index+=1;item.clear()
                    if len(strings)==len(required):break
            shared_bytes=reader.read_bytes
        if len(strings)!=len(required):raise ValueError('Header string indices unresolved')
    headers={str(cell):strings[int(v)] if t=='s' else v for cell,t,v in cells}
    identity={cell:name for cell,name in headers.items() if any(word in name.lower() for word in ('uuid','vm id','sdk server'))}
report={'sourceBytes':source.stat().st_size,'sourceHashRecomputed':False,'sheet':'vInfo','headerRowOnly':True,'vmRowsRead':0,'uuidValuesRead':0,'worksheetPrefixBytes':header_bytes,'sharedStringPrefixBytes':shared_bytes,'identityHeaders':identity,'hasExplicitSmbiosHeader':any(name.strip().lower()=='smbios uuid' for name in headers.values()),'hasSeparateVmUuidHeader':any(name.strip().lower()=='vm uuid' for name in headers.values()),'sourceModified':False,'network':False}
output.write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8');print(json.dumps(report))
