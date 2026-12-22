import {expect,it} from "vitest";
import {resolveYoutube} from "../src/lesson/youtube";

const id = "A_1234-5678";
const entry = {id:"one",title:"One",manifest:"one.json",youtubeId:id};
it("matches indexed HTTPS links without sending tracking or time parameters",()=>{
  for(const url of ["https://youtu.be/"+id+"?si=xx", "https://www.youtube.com/watch?t=1&v="+id+"#time",
    "https://youtube.com/watch?v="+id]) expect(resolveYoutube(url,[entry])).toBe(entry);
});
it("rejects ambiguous, unsupported and unknown links",()=>{
  for(const url of ["http://youtu.be/"+id,"https://youtu.be/"+id+"?v="+id,"https://youtu.be/"+id+"/foo",
    "https://youtube.com/watch?v="+id+"&v="+id,"https://youtu.be.fake.org/"+id,
    "https://evil@youtu.be/"+id,"https://youtu.be/abcdefghijk","bad"]) expect(resolveYoutube(url,[entry])).toBeUndefined();
});
