import { expect, it, vi } from "vitest";
import { createController } from "../src/playback/controller";

const clips = [
  {startMs:2400, endMs:3600, eventIds:["left"]},
  {startMs:13400, endMs:14600, eventIds:["right"]},
];

function setup() {
  const media = Object.assign(new EventTarget(), {
    currentTime: 0, readyState: 4, seeking: false,
    pause: vi.fn(), play: vi.fn().mockResolvedValue(undefined),
  });
  const update = vi.fn();
  const controller = createController(media as unknown as HTMLVideoElement, update);
  return {media, controller, update, fire:(name:string)=>media.dispatchEvent(new Event(name))};
}

it("waits for the seek and advances through exactly the chosen clips", () => {
  const {controller, media, update, fire} = setup();
  controller.start(clips);
  expect(media.currentTime).toBe(2.4);
  expect(media.play).not.toHaveBeenCalled();
  fire("seeked");
  expect(media.play).toHaveBeenCalledTimes(1);
  media.currentTime = 3.61;
  fire("timeupdate");
  expect(media.currentTime).toBe(13.4);
  fire("seeked");
  media.currentTime = 14.6;
  fire("timeupdate");
  expect(update).toHaveBeenLastCalledWith("finished",1);
});

it("cancels stale seeks, frame callbacks and rejected playback", async () => {
  const {controller, media, update, fire} = setup();
  let reject!: (error:Error) => void;
  media.play.mockImplementationOnce(()=>new Promise((_,fail)=>{reject=fail}));
  controller.start(clips);
  fire("seeked");
  controller.start(clips,1);
  reject(new Error("stale"));
  await Promise.resolve();
  expect(update).toHaveBeenLastCalledWith("seeking",1);
  controller.stop();
  fire("seeked");
  fire("timeupdate");
  expect(media.play).toHaveBeenCalledTimes(1);
});

it("allows retry from a user gesture after a blocked play", async () => {
  const {controller, media, update, fire} = setup();
  media.play.mockRejectedValueOnce(new Error("blocked"));
  controller.start(clips);
  fire("seeked");
  await Promise.resolve();
  expect(update).toHaveBeenLastCalledWith("blocked",0);
  controller.resume();
  expect(media.play).toHaveBeenCalledTimes(2);
});

it("waits for metadata and ignores cancelled loads", () => {
  const {controller, media, fire} = setup();
  media.readyState = 0;
  controller.start(clips);
  expect(media.currentTime).toBe(0);
  controller.stop();
  fire("loadedmetadata");
  expect(media.currentTime).toBe(0);
});

it("ignores queued frames after switching and supports pause/resume", () => {
  const {controller, media, fire, update} = setup();
  const callbacks: Array<() => void> = [];
  Object.assign(media, {
    requestVideoFrameCallback: (fn: () => void) => callbacks.push(fn),
    cancelVideoFrameCallback: vi.fn()
  });
  controller.start(clips);
  fire("seeked");
  controller.start(clips,1);
  callbacks[0]();
  expect(update).toHaveBeenLastCalledWith("seeking",1);
  fire("seeked");
  media.currentTime = 13.9;
  controller.pause();
  expect(update).toHaveBeenLastCalledWith("paused",1);
  controller.resume();
  expect(media.currentTime).toBe(13.9);
  fire("ended");
  expect(update).toHaveBeenLastCalledWith("finished",1);
});
