export function Mark(){return <span className="mark" aria-hidden="true"/>}
export function Brand(){return <a className="brand" href="/"><Mark/>War Machine</a>}
export function PaperLines(){return <svg className="engraving" aria-hidden="true" viewBox="0 0 500 400" preserveAspectRatio="xMidYMid slice">{Array.from({length:48},(_,i)=><path key={i} d={`M${90+i*4} -30 C ${-140+i*5} ${160+i*.7}, ${470-i*.5} ${80+i*2}, ${242+i*3} 440`} fill="none" stroke="currentColor" strokeWidth=".8"/>)}</svg>}
