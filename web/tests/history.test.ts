import { expect, test } from "vitest";
import { moments } from "../src/playback/History";

test("history begins before edits, orders hits and collapses equal ends", () => {
  expect(moments([{startMs:900,endMs:1100},{startMs:100,endMs:400},{startMs:200,endMs:400}],1000))
    .toEqual([0,400,999]);
});
