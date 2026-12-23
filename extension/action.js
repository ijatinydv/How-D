chrome.action.onClicked.addListener(tab=>{
  if(!tab.id) return;
  const source=new URL(tab.url || "about:blank");
  const id=source.searchParams.get("v");
  const supported=["www.youtube.com","youtube.com","m.youtube.com"].includes(source.hostname)
    && source.protocol==="https:" && source.pathname==="/watch" && /^[\w-]{11}$/.test(id || "");
  const query=supported ? "?tab="+tab.id+"&v="+id : "";
  chrome.windows.create({url:chrome.runtime.getURL("studio.html"+query),type:"popup",width:560,height:780});
});
