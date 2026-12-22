import {afterEach, expect, it, vi} from "vitest";
import {sequence} from "../src/playback/youtube";

afterEach(()=>vi.useRealTimers());

function setup(){
  vi.useFakeTimers();
  const api = {getDuration:vi.fn(()=>30),getCurrentTime:vi.fn(()=>0),
    loadVideoById:vi.fn(),cueVideoById:vi.fn(),pauseVideo:vi.fn(),playVideo:vi.fn()};
  const update = vi.fn();
  const session = sequence(api,"A_1234-5678",30000,[
    {startMs:1500,endMs:2400,eventIds:[]},{startMs:8500,endMs:9200,eventIds:[]}
  ],update);
  session.ready();
  return {api,session,update};
}

it("cues without autoplay, steps through fractional seconds and stops",()=>{
  const {api,session,update} = setup();
  expect(api.cueVideoById).toHaveBeenCalledWith({videoId:"A_1234-5678",startSeconds:1.5,endSeconds:2.4});
  expect(api.playVideo).not.toHaveBeenCalled();
  session.play();
  api.getCurrentTime.mockReturnValue(2.41);
  session.state(1);
  vi.advanceTimersByTime(200);
  expect(api.loadVideoById).toHaveBeenCalledExactlyOnceWith({videoId:"A_1234-5678",startSeconds:8.5,endSeconds:9.2});
  session.state(0); // stale end while loading
  session.state(1);
  session.state(0);
  expect(update).toHaveBeenLastCalledWith("finished");
  expect(vi.getTimerCount()).toBe(0);
});

it("allows a manual retry and ignores callbacks after disposal",()=>{
  const {api,session,update} = setup();
  session.blocked();
  expect(update).toHaveBeenLastCalledWith("blocked");
  session.play();
  expect(api.playVideo).toHaveBeenCalledOnce();
  session.state(1);
  session.dispose();
  update.mockClear();
  session.state(0);
  session.error();
  vi.advanceTimersByTime(20000);
  expect(update).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});

it("fails closed on duration mismatch or an unresponsive player",()=>{
  const {api,session,update} = setup();
  api.getDuration.mockReturnValue(44);
  session.state(1);
  expect(api.pauseVideo).toHaveBeenCalled();
  expect(update).toHaveBeenLastCalledWith("error");
  const other = setup();
  other.session.play();
  vi.advanceTimersByTime(20000);
  expect(other.update).toHaveBeenLastCalledWith("error");
});

it("allows a transient clock lag but stops sustained early playback",()=>{
  const {api,session,update} = setup();
  session.state(1);
  vi.advanceTimersByTime(150);
  api.getCurrentTime.mockReturnValue(1.55);
  vi.advanceTimersByTime(500);
  expect(update).toHaveBeenLastCalledWith("playing");
  api.getCurrentTime.mockReturnValue(0);
  vi.advanceTimersByTime(500);
  expect(update).toHaveBeenLastCalledWith("error");
});
