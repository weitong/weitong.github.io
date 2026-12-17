(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const $$ = selector => Array.from(document.querySelectorAll(selector));
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const paperList = $$('.paper[data-topics]');
  const filters = $$('[data-filter]');
  const english = document.title;
  const zh = () => root.lang === 'zh-CN';
  const tr = (en,cn) => zh() ? cn : en;
  let topic = filters.find(x=>x.dataset.filter===params.get('topic'))?.dataset.filter || 'all';

  function filterPapers() {
    if (!filters.length) return;
    let found=0;
    for (const row of paperList) {
      const match = topic==='all' || row.dataset.topics.split(' ').includes(topic);
      row.hidden = !match;
      if(match) found++;
    }
    filters.forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.filter===topic));
    $('#results').textContent=tr(found+(found===1?' paper':' papers'),found+' 篇');
  }

  function refreshLanguage() {
    const lang=tr('en','zh');
    $$('[data-language]').forEach(button=>button.setAttribute('aria-pressed',button.dataset.language===lang));
    document.title=tr(english,$('title').dataset.cn);
    const photo = $('#photo-dialog img');
    if (photo) photo.alt = tr('A person wearing a dog mask looking at a phone','一位戴小狗头套的人正在看手机');
    // Carry language through relative links even in a local file preview.
    $$('a[href*="index.html"]').forEach(a=>{
      const url=new URL(a.href);
      url.searchParams.set('lang',lang);
      a.href=url.href;
    });
    filterPapers();
  }
  $$('[data-language]').forEach(button=>button.addEventListener('click',()=>{
    const lang=button.dataset.language;
    root.lang=lang==='zh'?'zh-CN':'en';
    try {localStorage.setItem('wei-academic-lang',lang)} catch {}
    refreshLanguage();
    updateURL();
  }));

  function updateURL() {
    if (location.protocol==='file:') return;
    const u=new URL(location.href);
    u.searchParams.set('lang',tr('en','zh'));
    if (topic==='all') u.searchParams.delete('topic');
    else u.searchParams.set('topic',topic);
    // Drop obsolete search parameters from older archive bookmarks.
    u.searchParams.delete('q');
    u.searchParams.delete('year');
    history.replaceState(null,'',u);
  }
  filters.forEach(button=>button.addEventListener('click',()=>{
    topic=button.dataset.filter;
    filterPapers();
    updateURL();
  }));
  refreshLanguage();
  window.addEventListener('pageshow',e=>{if(e.persisted)refreshLanguage()});

  let resetCopy;
  $$('.address').forEach(div=>{
    const a=div.querySelector('a');
    const [account,...domain]=a.dataset.address.split('#');
    const mail=account+'@'+domain.join('.');
    a.href='mailto:'+mail;
    const button=div.querySelector('.copy');
    button.addEventListener('click',async()=>{
      clearTimeout(resetCopy);
      $$('.copy').forEach(b=>b.classList.remove('done'));
      const feedback=$('#feedback');
      try {
        await navigator.clipboard.writeText(mail);
        button.classList.add('done');
        feedback.textContent=tr('Email address copied.','邮箱地址已复制。');
      } catch {
        feedback.textContent=mail;
        const r=document.createRange(); r.selectNodeContents(feedback);
        const s=window.getSelection(); s.removeAllRanges(); s.addRange(r);
        return;
      }
      resetCopy=setTimeout(()=>{button.classList.remove('done');feedback.textContent=''},2300);
    });
  });

  const header=$('.mast'), menu=$('.menu'), nav=$('.dock');
  function openMenu(value) {
    header.classList.toggle('open',value);
    menu.setAttribute('aria-expanded',String(value));
  }
  menu.addEventListener('click',()=>{
    const opening = !header.classList.contains('open');
    openMenu(opening);
    if(opening) nav.querySelector('a').focus({preventScroll:true});
  });
  document.addEventListener('click',event=>{
    if(!menu.contains(event.target) && !event.target.closest('.language')) openMenu(false);
  });
  document.addEventListener('keydown',event=>{
    if (event.key==='Escape' && header.classList.contains('open')){
      openMenu(false);
      menu.focus();
    }
  });
  header.addEventListener('focusout',event=>{
    if(event.relatedTarget && !header.contains(event.relatedTarget))openMenu(false);
  });
  matchMedia('(max-width:700px)').addEventListener('change',()=>openMenu(false));
  // Draw from the small tone grid. Its fixed sampling surface avoids aliasing
  // when the display is narrower than two physical pixels per dot.
  const portrait = $('.open-portrait');
  if (portrait) {
    const dialog=$('#photo-dialog');
    const field=$('#field');
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const rows=JSON.parse(field.dataset.grid);
    const colors=field.dataset.colors.split(' ');
    const step=8, w=rows[0].length*step, h=rows.length*step;
    field.width=w;field.height=h;
    const ink=document.createElement('canvas');
    ink.width=w;ink.height=h;
    const layer=ink.getContext('2d');
    const ctx=field.getContext('2d');
    layer.fillStyle='#000';
    for (let i=0;i<rows.length;i++) {
      for (let j=0;j<rows[i].length;j++) {
        const tone=parseInt(rows[i][j],16)/15;
        if (!tone) continue;
        const size=step*1.13*Math.pow(tone,.61);
        const x=(j+.5)*step, y=(i+.5)*step;
        layer.beginPath();
        layer.arc(x,y,size/2,0,Math.PI*2);
        layer.fill();
      }
    }
    // Average actual dot coverage over each display pixel at the current DPR.
    // Browsers otherwise sample only the center of a dot on some narrow screens.
    const coverage = layer.getImageData(0,0,w,h).data;
    const raster=document.createElement('canvas');
    const paintLayer=raster.getContext('2d');
    function sizeField(){
      const width=Math.max(1,Math.round(field.getBoundingClientRect().width*window.devicePixelRatio));
      const height=Math.round(h*width/w);
      if (width===raster.width && height===raster.height) return;
      field.width=raster.width=width;
      field.height=raster.height=height;
      const image=paintLayer.createImageData(width,height);
      const dx=w/width, dy=h/height;
      for(let py=0;py<height;py++) {
        const y0=py*dy, y1=Math.min(h,y0+dy);
        for(let px=0;px<width;px++) {
          const x0=px*dx, x1=Math.min(w,x0+dx);
          let sum=0;
          for(let sy=Math.floor(y0);sy<y1;sy++){
            const wy=Math.min(sy+1,y1)-Math.max(sy,y0);
            for(let sx=Math.floor(x0);sx<x1;sx++){
              const wx=Math.min(sx+1,x1)-Math.max(sx,x0);
              sum+=coverage[(sy*w+sx)*4+3]*wx*wy;
            }
          }
          image.data[(py*width+px)*4+3]=sum/(dx*dy);
        }
      }
      paintLayer.putImageData(image,0,0);
      // Tint the cached dots once per resize, keeping the halftone coverage intact.
      const palette=paintLayer.createLinearGradient(.25*width,.20*height,.78*width,.72*height);
      colors.forEach((color,i)=>palette.addColorStop(i/(colors.length-1),color));
      paintLayer.globalCompositeOperation='source-in';
      paintLayer.fillStyle=palette;
      paintLayer.fillRect(0,0,width,height);
      paintLayer.globalCompositeOperation='source-over';
      repaint();
    }
    let x=w/2, y=h/2, hover=false, inView=true, timer=0;
    function paint() {
      timer=0;
      ctx.setTransform(1,0,0,1,0,0);
      ctx.clearRect(0,0,field.width,field.height);
      ctx.drawImage(raster,0,0);
      ctx.setTransform(field.width/w,0,0,field.height/h,0,0);
      if (reduce.matches || !inView || document.hidden || dialog.open) return;
      ctx.globalCompositeOperation='source-atop';
      const offset=((performance.now()/5800+.35)%1)*w*2.6-w*.6;
      const wave=ctx.createLinearGradient(offset-200,0,offset+195,155);
      wave.addColorStop(0,'#12bebc00');
      wave.addColorStop(.34,'#14c7df7a');
      wave.addColorStop(.6,'#9565f58a');
      wave.addColorStop(1,'#d45bb800');
      ctx.fillStyle=wave;
      ctx.fillRect(0,0,w,h);
      if(hover) {
        const glow=ctx.createRadialGradient(x,y,3,x,y,185);
        glow.addColorStop(0,'#f06391');
        glow.addColorStop(.56,'#c741b9bf');
        glow.addColorStop(1,'#8045e000');
        ctx.fillStyle=glow;
        ctx.fillRect(x-185,y-185,370,370);
      }
      ctx.globalCompositeOperation='source-over';
      timer=setTimeout(paint,hover ? 32 : 66);
    }
    function repaint() {clearTimeout(timer);paint()}
    portrait.addEventListener('click',event=>{
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || typeof dialog.showModal!=='function') return;
      event.preventDefault();
      dialog.showModal();
      repaint();
    });
    portrait.addEventListener('keydown',event=>{
      if (event.key===' ') {event.preventDefault();portrait.click()}
    });
    dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
    dialog.addEventListener('close',repaint);
    portrait.addEventListener('pointermove',event=>{
      if (reduce.matches || event.pointerType==='touch') return;
      const bounds=field.getBoundingClientRect();
      x=(event.clientX-bounds.left)*w/bounds.width;
      y=(event.clientY-bounds.top)*h/bounds.height;
      hover=true;
    },{passive:true});
    portrait.addEventListener('pointerleave',()=>{hover=false});
    reduce.addEventListener('change',repaint);
    document.addEventListener('visibilitychange',repaint);
    new IntersectionObserver(([entry])=>{
      inView=entry.isIntersecting;
      repaint();
    }).observe(field);
    sizeField();
    new ResizeObserver(sizeField).observe(field);
    window.addEventListener('resize',sizeField,{passive:true});
  }
  const links=$$('.dock a[href^="#"]');
  const sections=links.map(link=>[link,document.getElementById(link.hash.slice(1))]).filter(([,s])=>s);
  let current;
  function updatePosition(){
    const range=root.scrollHeight-innerHeight;
    const fraction=range>0?Math.max(0,Math.min(1,scrollY/range)):0;

    let active;
    for (const [link,section] of sections) {
      if (section.id==='top' || section.getBoundingClientRect().top<=Math.min(162, innerHeight*.3) || fraction>.994) active=link;
    }
    if(active!==current){
      current?.removeAttribute('aria-current');
      active?.setAttribute('aria-current','location');
      current=active;
    }
  }
  window.addEventListener('scroll',updatePosition,{passive:true});
  new ResizeObserver(updatePosition).observe(document.body);
  updatePosition();
  const previousAnchors={
    'h.p_HSf84DSjoTCv':'about','h.p_h1kIoK3KqsWz':'publications','h.p_Eoosd1D4yLzn':'service',
    'h.p_y_wqtunQyXKo':'pc','h.p_9sS3MO64GW7r':'reviewer','h.p_VVvv4GRfZzqa':'teaching',
    'h.ppgo2miifmeb':'students','h.8ohm6lmo62bi':'alumni'
  };
  function oldHash() {
    const id = previousAnchors[location.hash.slice(1)];
    if (id) document.getElementById(id)?.scrollIntoView({behavior:'instant'});
  }
  oldHash();
  window.addEventListener('hashchange',oldHash);
})();
