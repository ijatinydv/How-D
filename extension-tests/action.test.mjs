import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

test("toolbar accepts the supplied watch link and limits the session to its ID",()=>{
  let open,window;
  const chrome={
    action:{onClicked:{addListener:fn=>{open=fn;}}},
    runtime:{getURL:path=>"chrome-extension://test/"+path},
    windows:{create:options=>{window=options;}}
  };
  runInNewContext(readFileSync(new URL("../extension/action.js",import.meta.url),"utf8"),{chrome,URL});
  open({id:17,url:"https://www.youtube.com/watch?v=nOJwZflOkEI&t=32s"});
  assert.equal(window.url,"chrome-extension://test/studio.html?tab=17&v=nOJwZflOkEI");
  for(const url of ["https://www.youtube.com.invalid/watch?v=nOJwZflOkEI","https://www.youtube.com/watch","https://www.youtube.com/feed"]){
    open({id:17,url});
    assert.equal(window.url,"chrome-extension://test/studio.html");
  }
});
