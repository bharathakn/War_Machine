export function Mark(){
 return <svg viewBox="0 0 52 42" className="mark" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
  <path d="M13 39C13 33 3 29 2 12C1 -5 12 6 18 16Q23 26 22 35 M39 39C39 33 49 29 50 12C51 -5 40 6 34 16Q29 26 30 35"/>
 </svg>;
}
export function Brand(){return <a className="brand" href="/"><Mark/>War Machine</a>}
export function PaperLines(){return <svg className="engraving" aria-hidden="true" viewBox="0 0 500 400" preserveAspectRatio="xMidYMid slice">{Array.from({length:48},(_,i)=><path key={i} d={`M${90+i*4} -30 C ${-140+i*5} ${160+i*.7}, ${470-i*.5} ${80+i*2}, ${242+i*3} 440`} fill="none" stroke="currentColor" strokeWidth=".8"/>)}</svg>}
