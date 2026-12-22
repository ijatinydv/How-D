import {readFileSync} from "node:fs";
import {buildIndex} from "../web/src/search/query.ts";
import {withContext} from "../web/src/search/context.ts";

const {lesson, targets} = JSON.parse(readFileSync(0,"utf8"));
const find = buildIndex(lesson);
const ranges = events => events.map(e => [e.startMs,e.endMs]);
console.log(JSON.stringify(targets.map(({box}) => {
  const hits = find(box);
  const detail = hits.filter(e => !e.broad);
  const selected = detail.length ? detail : hits;
  const context = withContext(lesson,selected).filter(e => !selected.includes(e));
  return {all:ranges(hits), direct:ranges(selected), context:ranges(context)};
})));
