const endpoint="http://127.0.0.1:4175/v1/index/";

export function validateRemote(data){
  const validTime=Number.isSafeInteger;
  if(!data || !validTime(data.durationMs) || data.durationMs<=0 || data.durationMs>1800000 ||
      JSON.stringify(data.canvas)!=="[0,0,1,1]" || !Array.isArray(data.events) ||
      data.events.length>9000) throw Error("Invalid full index");
  let total=0,last=0;
  for(const row of data.events){
    if(!Array.isArray(row) || row.length!==3) throw Error("Invalid event");
    const [start,end,cells]=row;
    if(!validTime(start) || !validTime(end) || start<last || end<=start || end>data.durationMs ||
      !Array.isArray(cells) || !cells.length || cells.length>3600 || (total+=cells.length)>600000 ||
      cells.some(c=>!Number.isInteger(c) || c<0 || c>=3600)) throw Error("Invalid region");
    last=start;
  }
  return data;
}

export async function lookup(id,signal,progress){
  if(!/^[\w-]{11}$/.test(id)) throw Error("Invalid video");
  for(let attempt=0;attempt<40;attempt++){
    const response=await fetch(endpoint+id,{signal:AbortSignal.any([signal,AbortSignal.timeout(10000)]),
      credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer"});
    if(response.status===404) return null;
    if(response.status===200){
      const size=Number(response.headers.get("Content-Length"));
      if(!size || size>4194304) throw Error("Unexpected response size");
      return validateRemote(await response.json());
    }
    if(response.status===422) throw Error("Analysis failed. Check the registered source.");
    if(response.status!==202 && response.status!==503) throw Error("Index unavailable");
    progress(response.status===202 ? "Analyzing the full recording…" : "Service busy. Retrying…");
    await new Promise(resolve=>setTimeout(resolve,Math.min(5000,500+attempt*500)));
    signal.throwIfAborted();
  }
  throw Error("Still processing");
}
