(()=>{
  const bar=document.body.appendChild(document.createElement('div'));
  bar.style.cssText='position:fixed;left:0;top:0;height:3px;width:100%;background:#81ffbf;transform-origin:left;transform:scaleX(0);z-index:2147483000;pointer-events:none';
  let pending=false,range=0;
  function paint(){
    pending=false;
    bar.style.transform='scaleX('+Math.min(1,Math.max(0,scrollY/range))+')';
  }
  function schedule(){if(!pending){pending=true;requestAnimationFrame(paint)}}
  function measure(){range=Math.max(1,document.documentElement.scrollHeight-innerHeight);schedule()}
  new ResizeObserver(measure).observe(document.body);
  addEventListener('resize',measure);
  addEventListener('scroll',schedule,{passive:true});measure();

  const strips=new IntersectionObserver(entries=>{
    for(const e of entries)e.target.classList.toggle('resting-strip',!e.isIntersecting);
  },{rootMargin:'180px 0px'});
  document.querySelectorAll('.ext-marquee,.seq-filmstrip-cta').forEach(el=>strips.observe(el));

  // Coalesce events from high-polling-rate mice into one transform per frame.
  if(matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches){
    let active=null,hoverFrame=0;
    function reset(){
      if(active){active.style.rotate=active.style.translate=active.style.transition='';active=null}
    }
    addEventListener('pointermove',e=>{
      if(e.pointerType==='touch')return;
      const c=e.target.closest?.('.project-card,.review-card,.tool-tile');
      if(!active&&!c&&!hoverFrame)return;
      cancelAnimationFrame(hoverFrame);
      hoverFrame=requestAnimationFrame(()=>{
        hoverFrame=0;
        if(active!==c)reset();
        if(!c)return;
        const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
        active=c;c.style.transition='rotate .15s,translate .25s';c.style.translate='0 -6px';
        c.style.rotate=(-y)+' '+x+' 0 '+(Math.hypot(x,y)*9)+'deg';
      });
    },{passive:true});
    document.addEventListener('pointerleave',reset);
  }
  function load(name){
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='images/pet/'+name+'.js';script.fetchPriority='low';
      script.onload=resolve;script.onerror=reject;document.body.append(script);
    });
  }
  // Let Chrome paint the slate and title before starting model work.
  const idle=fn=>window.requestIdleCallback?requestIdleCallback(fn,{timeout:550}):setTimeout(fn,40);
  setTimeout(()=>idle(async()=>{
    try{
      await Promise.all([load('three.min'),load('model')]);
      idle(()=>load('pet').catch(console.warn));
    }catch(err){console.warn('Companion assets unavailable',err)}
  }),850);
})();
