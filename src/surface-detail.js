// Seamless linear data maps shared across all instanced boards and the field.
class ArenaSurfaces {
  constructor(theme) {
    const T=window.THREE;
    let seed=4079;
    const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const size=256;
    const layer=n=>{
      const values=Float32Array.from({length:n*n},random);
      const read=(x,y)=>values[(y%n)*n+x%n];
      return (x,y)=>{
        const u=x*n/size,v=y*n/size,i=Math.floor(u),j=Math.floor(v);
        let a=u-i,b=v-j;
        a*=a*(3-2*a); b*=b*(3-2*b);
        return (1-b)*((1-a)*read(i,j)+a*read(i+1,j))+b*((1-a)*read(i,j+1)+a*read(i+1,j+1));
      };
    };
    const broad=layer(5),fine=layer(23),grain=layer(77);
    const data=new Uint8Array(size*size*4),base=new Uint8Array(data.length);
    const [label,tint]={
      pro:['STRATUM',0x506445],neon:['NIGHT',0x273745],moss:['CANOPY',0x795836],
      favela:['CALDERA',0x503c34],ice:['GLACIER',0x92adbb],ocean:['PACIFIC',0x617758]
    }[theme];
    const color=new T.Color(tint);
    for(let y=0,i=0;y<size;y++) for(let x=0;x<size;x++,i+=4) {
      const a=broad(x,y),b=fine(x,y),c=grain(x,y),d=random();
      data[i]=255*(.65*a+.25*b+.10*c);
      data[i+1]=255*(.58*b+.42*d);
      data[i+2]=255*(.34*a+.36*b+.18*c+.12*d);
      data[i+3]=255*d;
      const light=255*(.41+.34*c+.56*d+.14*b);
      base[i]=light*color.r; base[i+1]=light*color.g; base[i+2]=light*color.b; base[i+3]=255;
    }
    function tile(bytes) {
      const tex=new T.DataTexture(bytes,size,size);
      tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.generateMipmaps=true;
      tex.minFilter=T.LinearMipmapLinearFilter;
      tex.magFilter=T.LinearFilter;
      tex.needsUpdate=true;
      return tex;
    }
    this.detail=tile(data);
    this.detail.repeat.set(5,9);
    this.substrate=tile(base);

    // Alpha stencil projected in board space. No coplanar geometry or extra draws.
    const canvas=document.createElement('canvas');
    canvas.width=1024;canvas.height=128;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#ffffff';ctx.textAlign='center';
    ctx.font='italic 900 96px Arial';
    ctx.fillText('EVO   /   '+label,512,99,692);
    for(const x of [30,80,130,852,902,952]) {
      ctx.beginPath();ctx.moveTo(x,100);ctx.lineTo(x+29,28);
      ctx.lineTo(x+59,28);ctx.lineTo(x+30,100);ctx.fill();
    }
    for(let n=0;n<1700;n++) ctx.clearRect(random()*1024,random()*128,2+random()*7,1+random()*3);
    this.mark=new T.CanvasTexture(canvas);
  }

  weatherBoards(material,w,l,wood) {
    const compile=material.onBeforeCompile;
    material.onBeforeCompile=shader=>{
      compile(shader);
      shader.uniforms.boardGrain={value:this.detail};
      shader.uniforms.boardMark={value:this.mark};
      shader.uniforms.boardBounds={value:new window.THREE.Vector2(w,l)};
      shader.fragmentShader='uniform sampler2D boardGrain,boardMark; uniform vec2 boardBounds;\n'+shader.fragmentShader
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          vec4 patina=texture2D(boardGrain,grind*.58);
          vec2 margin=boardBounds-abs(boardWorld.xz);
          float along=margin.x<margin.y ? sign(boardWorld.x)*boardWorld.z : -sign(boardWorld.z)*boardWorld.x;
          vec2 projection=vec2(fract(along/7.4+.5),clamp((grind.y-.31)/.48,0.,1.));
          float stencil=texture2D(boardMark,projection).a;
          float wear=patina.b+.19*exp(-grind.y*4.)+.10*seam+.055*patina.a;
          float chip=smoothstep(.762,.80,wear);
          float primer=smoothstep(.726,.77,wear)-chip;
          diffuseColor.rgb*=.79+.39*patina.r;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.69,.82),stencil*.80*(1.-seam));
          diffuseColor.rgb+=primer*vec3(.061,.057,.049);
          diffuseColor.rgb=mix(diffuseColor.rgb,${wood?'vec3(.17,.085,.034)':'vec3(.23,.26,.29)'}*(.48+.63*patina.g),chip);
          roughnessFactor=clamp(mix(roughnessFactor,${wood?'.94':'.43'},chip)+.24*(patina.g-.5),.32,1.);
        `).replace('#include <metalnessmap_fragment>',`
          #include <metalnessmap_fragment>
          metalnessFactor=${wood?'0.':'mix(metalnessFactor*(1.-stencil),.82,chip)'};
        `);
    };
  }

  dispose() {
    this.detail.dispose();
    this.substrate.dispose();
    this.mark.dispose();
  }
}
