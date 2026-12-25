export function replayStart(track,chapter){
  return track.parts.find(part=>part.chapter===chapter && part.pass===1)?.offset ?? 0;
}

export function holdAfter(part,track){
  if(!part?.pauseAfter) return null;
  const continueAt=part.offset+(part.end-part.start);
  return {chapter:part.chapter,replayAt:replayStart(track,part.chapter),continueAt,final:false};
}
