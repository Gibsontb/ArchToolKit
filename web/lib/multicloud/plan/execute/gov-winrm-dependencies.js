/** Version prerequisites for the certificate path; no installation or network access. */
export function govWinrmDependencies()       {return String.raw`#!/usr/bin/env python3
import json, re, sys
from importlib.metadata import PackageNotFoundError, version

REQUIRED = {'urllib3':(2,0,7),'pywinrm':(0,4,0),'cryptography':(42,0,0)}

def version_allowed(value, minimum):
    if not isinstance(value,str) or len(value)>128:
        return False
    match = re.fullmatch(r'([0-9]+)(?:\.([0-9]+))?(?:\.([0-9]+))?(?:\.post[0-9]+)?',value)
    return bool(match) and tuple(int(n or 0) for n in match.groups()) >= minimum

def main():
    if sys.version_info < (3,10):
        raise ValueError('Gov Windows certificate transport requires Python 3.10 or newer')
    found = {}
    for package, minimum in REQUIRED.items():
        try:
            current = version(package)
        except PackageNotFoundError:
            raise ValueError('Missing required controller dependency: '+package)
        if not version_allowed(current,minimum):
            raise ValueError('Unsupported controller dependency: '+package+'; review the documented minimum version')
        found[package] = current
    return {'ok':True,'stage':'dependencies','versions':found,'liveAcceptanceVerified':False}

if __name__ == '__main__':
    try:
        print(json.dumps(main(),sort_keys=True))
    except Exception as cause:
        print(json.dumps({'ok':False,'stage':'dependencies','error':str(cause) if isinstance(cause,ValueError) else 'Controller dependencies could not be verified'}),file=sys.stderr)
        sys.exit(3)
`;
}
