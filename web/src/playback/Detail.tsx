import type {Canvas,Media} from "../lesson/types";

// Keep enough of the surrounding poster to recognize the selected detail.
export function Detail({media,box}:{media:Media;box:Canvas}){
  const {width,height,poster}=media;
  const [x,y,w,h]=box;
  const size=Math.min(width/1.5,height,Math.max(w*width/1.5,h*height)*1.45);
  const left=Math.max(0,Math.min(width-size*1.5,(x+w/2)*width-size*.75));
  const top=Math.max(0,Math.min(height-size,(y+h/2)*height-size/2));
  return <svg aria-hidden="true" viewBox={[left,top,size*1.5,size].join(" ")}
    width="75" height="50" className="shrink-0 rounded-lg bg-paper">
    <image href={poster} width={width} height={height}/>
  </svg>;
}
