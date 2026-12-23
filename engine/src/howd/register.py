"""Operator client. Requires a verified match to an authorized creator original."""
import argparse
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import time

from .full_index import analyze, MAX_BYTES, PROFILES
from .service import CHUNK, VIDEO, encode


def request(port, token, method, path, data=None, headers=None):
    conn = http.client.HTTPConnection("127.0.0.1",port,timeout=60)
    try:
        conn.request(method,path,data,{"Authorization":"Bearer "+token, **(headers or {})})
        response = conn.getresponse()
        return response.status, json.loads(response.read())
    finally:
        conn.close()


def register(port, token, video, file, profile, local=False):
    size = file.stat().st_size
    if not 0 < size <= MAX_BYTES:
        raise ValueError("Expected a file up to 1 GiB")
    if local:
        body = encode(analyze(file,profile))
        status, data = request(port,token,"PUT","/v1/index/"+video,body)
        if status != 200:
            raise ValueError(data)
        return len(body)
    with file.open("rb") as stream:
        digest = hashlib.file_digest(stream,"sha256").hexdigest()
        path = f"/v1/upload/{video}/{profile}/{digest}"
        headers = {"Upload-Length":str(size)}
        sent = retries = 0
        while True:
            try:
                status, data = request(port,token,"GET",path,headers=headers)
                if status != 200:
                    raise ValueError(data)
                offset = data["offset"]
                stream.seek(offset)
                while True:
                    body = stream.read(CHUNK)
                    if not body and offset != size:
                        raise ValueError("Source changed during transfer")
                    headers["Upload-Offset"] = str(offset)
                    status, data = request(port,token,"PUT",path,body,headers)
                    sent += len(body)
                    if status == 200:
                        return sent
                    if status == 409:
                        break
                    if status != 202 or data["offset"] != offset+len(body):
                        raise ValueError(data)
                    offset = data["offset"]
                    retries = 0
            except (OSError,http.client.HTTPException):
                if retries >= 3:
                    raise
            retries += 1
            if retries > 3:
                raise ValueError("Concurrent transfer. Retry registration")
            time.sleep(.25*retries)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video_id")
    parser.add_argument("file",type=Path,nargs="?")
    parser.add_argument("--port",type=int,default=4175)
    parser.add_argument("--profile",choices=PROFILES,default="screen")
    parser.add_argument("--local",action="store_true",help="Send only the locally computed index")
    parser.add_argument("--withdraw",action="store_true")
    parser.add_argument("--confirmed",action="store_true",help="Confirm permission and matching timeline")
    args = parser.parse_args()
    token = os.environ.get("HOWD_OPERATOR_TOKEN","")
    if not re.fullmatch(VIDEO,args.video_id) or len(token)<24:
        parser.error("Set HOWD_OPERATOR_TOKEN and use an 11-character video ID")
    if args.withdraw:
        status, result = request(args.port,token,"DELETE","/v1/index/"+args.video_id)
        if status != 200:
            parser.error(str(result))
        print("Mapping withdrawn")
    else:
        if not args.confirmed or not args.file:
            parser.error("Provide an authorized source and --confirmed after checking the cut")
        sent = register(args.port,token,args.video_id,args.file,args.profile,args.local)
        print(f"Registered {args.video_id}. Sent {sent:,} body bytes.")


if __name__ == "__main__":
    main()
