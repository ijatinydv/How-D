import hashlib
from threading import Event, Thread
import time

import pytest

from howd.service import CHUNK, Store, Server
from howd.register import request, register

TOKEN = "a"*32
ID = "ExampleId01"
PATH = "/v1/index/"+ID
INDEX = {"canvas":[0,0,1,1],"durationMs":6000,"events":[[100,300,[20]]]}


@pytest.fixture
def api(tmp_path):
    store = Store(tmp_path/"private")
    with Server(store,TOKEN) as server:
        thread = Thread(target=server.serve_forever,args=(.05,))
        thread.start()
        try:
            yield store, server.server_port
        finally:
            server.shutdown()
            thread.join()


def test_private_write_resumable_transfer_and_replacement(api,tmp_path):
    store,port = api
    body = b"a"*(CHUNK+17)
    file = tmp_path/"movie.mp4"
    file.write_bytes(body)
    digest = hashlib.sha256(body).hexdigest()
    route = f"/v1/upload/{ID}/screen/{digest}"
    headers = {"Upload-Length":str(len(body))}
    assert request(port,"wrong","PUT",route,b"a",headers)[0] == 401
    assert request(port,TOKEN,"GET",PATH)[0] == 404
    store.publish(ID,INDEX)
    assert request(port,TOKEN,"PUT",route,body[:CHUNK],headers)[0] == 202
    assert request(port,TOKEN,"PUT",route,b"a",headers)[0] == 409
    assert request(port,"","GET",PATH) == (200,INDEX)
    assert register(port,TOKEN,ID,file,"screen") == 17
    assert register(port,TOKEN,ID,file,"screen") == 0
    assert (store.root/(digest+".video")).read_bytes() == body
    assert request(port,TOKEN,"DELETE",PATH)[0] == 200
    assert request(port,"","GET",PATH)[0] == 404


def test_digest_and_invalid_metadata_do_not_publish(api):
    store,port = api
    route = f"/v1/upload/{ID}/screen/"+("0"*64)
    assert request(port,TOKEN,"PUT",route,b"x",{"Upload-Length":"1"})[0] == 400
    assert request(port,TOKEN,"PUT",PATH,b'{"src":"movie"}')[0] == 400
    assert not list(store.root.iterdir())


def test_shared_job_survives_mapping_change(api):
    store,port = api
    gate = Event()
    calls = []
    def analyze(file, profile):
        calls.append(profile)
        gate.wait(3)
        return INDEX
    store.analyze = analyze
    digest = hashlib.sha256(b"x").hexdigest()
    assert store.upload(ID,"screen",digest,0,1,b"x")[0] == 200
    assert store.upload("ExampleId02","screen",digest,1,1,b"")[0] == 200
    other = "/v1/index/ExampleId02"
    for path in (PATH,other,PATH):
        assert request(port,"","GET",path)[0] == 202, (path, list(store.root.iterdir()))
    replacement = {**INDEX,"durationMs":5000}
    store.publish(ID,replacement)
    gate.set()
    for _ in range(100):
        status, data = request(port,"","GET",other)
        if status == 200:
            break
        time.sleep(.02)
    assert (status,data)==(200,INDEX)
    assert request(port,"","GET",PATH)==(200,replacement)
    assert calls==["screen"]


def test_index_only_path_sends_no_video(api,tmp_path):
    from test_ingest import make_video
    store,port = api
    source = tmp_path/"movie.mp4"
    make_video(source)
    assert register(port,TOKEN,ID,source,"screen",True)>0
    assert not list(store.root.glob("*.video"))
    assert request(port,"","GET",PATH)[1]["durationMs"]==2000


def test_queue_limit_and_failure_do_not_replace_ready_data(api):
    store, port = api
    gate = Event()

    def fail(*args):
        gate.wait(3)
        raise ValueError("bad source")

    store.analyze = fail
    for i in range(5):
        body = bytes([i])
        video = f"FixtureId0{i}"
        store.upload(video,"screen",hashlib.sha256(body).hexdigest(),0,1,body)
        assert store.lookup(video)[0] == (202 if i < 4 else 503)
    assert request(port,"","GET","/v1/index/FixtureId00",headers={"Origin":"https://example.org"})[0] == 403
    gate.set()
    store.worker.shutdown()
    assert store.lookup("FixtureId00")[0] == 422
    assert not list(store.root.glob("*.json"))
