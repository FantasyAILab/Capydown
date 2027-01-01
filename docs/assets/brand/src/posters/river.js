// A deterministic ink landscape. Only the river is drawn. The window above it
// comes directly from the Electron screenshot, including all article text.
function drawRiver(canvas) {
  const w = canvas.width = innerWidth
  const h = canvas.height = innerHeight
  const portrait = h > w
  const c = canvas.getContext('2d')
  let seed = 4319
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const horizon = portrait ? 636 : 414
  const sky = c.createLinearGradient(0, 0, 0, h)
  for (const [y, color] of [[0,'#f5f4ef'],[.30,'#fdfdfb'],[horizon/h,'#f7f6f2'],[1,'#dfded8']])
    sky.addColorStop(y, color)
  c.fillStyle = sky
  c.fillRect(0, 0, w, h)
  function line(x, y, dx, dy, stroke, thickness) {
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(x+dx,y+dy)
    c.strokeStyle = stroke
    c.lineWidth = thickness
    c.stroke()
  }
  // Range heights fall towards the middle, keeping clear space for the type.
  for (let j = 0; j < 5; j++) {
    const ridge = []
    let drift = 0
    for (let x=0; x<=w; x++) {
      const edge = Math.abs(x * 2 / w - 1)
      drift = drift * .978 + (random() - .5) * 3.4
      const peak = (274 - j * 54) * (.18 + .82 * edge ** 1.8)
      const noise = Math.sin(x/79 + j*4)*25 + Math.cos(x/34 - j)*7 + Math.sin(x/19)*3 + drift
      ridge.push(horizon - 5 - peak + noise * (1 - j*.12))
    }
    const ink = c.createLinearGradient(0,horizon - 280 + j*52,0,horizon+12)
    ink.addColorStop(0,['#dcdcd6','#c7c9c5','#adb0ad','#848983','#555952'][j])
    ink.addColorStop(1,'#ecece7')
    c.beginPath()
    c.moveTo(0,horizon)
    ridge.forEach((y,x)=>c.lineTo(x,Math.min(horizon,y)))
    c.lineTo(w,horizon)
    c.fillStyle = ink
    c.fill()
    if (j < 3) continue
    for(let x=0;x<w;x+=1+random()*5) {
      const y = ridge[Math.floor(x)]
      if (y > horizon-10) continue
      const height = (5 + random()**3 * 24) * (j-2)
      const alpha = .1 + .24*random()
      line(x,y,0,-height,'rgba(67,72,65,'+alpha+')',.85)
      for (let k=0;k<height;k++) {
        const t = random()
        line(x,y-height+t*height,(random()-.5)*height*.48*t,1+random()*4,'rgba(55,62,54,'+alpha+')',1.4)
      }
    }
  }
  for (let i=0; i<2900; i++) {
    const y=random()**1.7
    const x=random() * w
    const color=random()<.5?'255,255,255':'93,97,94'
    line(x,horizon+y*(h-horizon),3+random()*(80*y+30),random()-.5,'rgba('+color+','+(.03+random()*.14)+')',.4+random()*1.3)
  }
  // Two small groups of birds on opposite banks.
  for (const [x,y,r] of [[.128,121,14],[.153,106,9],[.167,125,8],[.833,177,10],[.859,146,14]]) {
    c.save()
    c.translate(w*x,y+(portrait?152:0))
    c.rotate((random()-.5)*.7)
    c.beginPath()
    c.moveTo(-r,-r*.38)
    c.quadraticCurveTo(-r*.41,-r*.43,0,0)
    c.quadraticCurveTo(r*.37,-r*.56,r,-r*.5)
    c.quadraticCurveTo(r*.44,-r*.41,0,r*.18)
    c.quadraticCurveTo(-r*.43,-r*.26,-r,-r*.38)
    c.fillStyle='#494b46'
    c.fill()
    c.restore()
  }
  // Reeds close to the water's edge.
  for (const side of [0,1]) {
    c.save()
    if(side) { c.translate(w,h); c.scale(-1,1) } else c.translate(0,h)
    for(let i=0;i<78;i++) {
      const start=random()*160
      const height=(1-start/212)*(110+random()*306)*(side?.8:1)
      const bend=(random()-.42)*139
      c.fillStyle='rgba(50,54,48,'+(.15+random()*.65)+')'
      c.beginPath()
      c.moveTo(start,5)
      c.quadraticCurveTo(start+1,-height*.7,start+bend,-height)
      c.quadraticCurveTo(start+8,-height*.74,start+5,5)
      c.fill()
      if (random()<.2) {
        c.beginPath()
        c.ellipse(start+bend,-height,3,21,Math.atan2(bend,height*.3),0,Math.PI*2)
        c.fill()
      }
    }
    c.restore()
  }
  const pixels = c.getImageData(0,0,w,h)
  for (let i=0; i<pixels.data.length; i+=4) {
    const n=(random()-.5)*10
    for (let j=0;j<3;j++) pixels.data[i+j]+=n
  }
  c.putImageData(pixels,0,0)
}
