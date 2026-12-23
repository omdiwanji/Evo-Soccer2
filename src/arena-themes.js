const ARENA_STYLE = {
  neon:{name:'Neon', arena:'Neon Night', sky:0x070d26, horizon:0x172e58, fog:0x0a1935, fogNear:35, fogFar:91,
    turf:0x22323e,turf2:0x1e2d38,turfRoughness:.92,rim:0x5778ff, glow:0x00aaff,wall:0x0e2042,stone:0x1a2849,
    fill:[0x9bb7ee,0x263a58,.83], key:[0xd5e9ff,1.40,-16,24,11], exposure:.99, emissive:1.65, line:0x67ccff, ball:0x48caff, crate:[0x101d37,0x00a8ff,0x829cff], motif:'grid'},
  ocean:{name:'Ocean', arena:'Ocean Arena', sky:0x4f9fdb,horizon:0xa6c8e3,fog:0x9abbcf,fogNear:107,fogFar:221,
    turf:0x306447,turf2:0x295a3f,turfRoughness:.95,rim:0x74b7ed,glow:0x3aafff,wall:0x182840,stone:0x788ea6,
    fill:[0xd3e9fa,0x658487,1.04], key:[0xffe6bd,1.37,-24,19,17], exposure:.97,emissive:.80,line:0xeaffff,ball:0xe1fbff,crate:[0x0d3853,0x63eeee,0x2cb8ff],motif:'wave'},
  pro:{name:'Pro Stadium',arena:'Pro Stadium',sky:0x172239,horizon:0x3a4864,fog:0x28354b,fogNear:52,fogFar:105,
    turf:0x397849,turf2:0x2e6943,turfRoughness:.96,rim:0xe0ebff,glow:0xaed5ff,wall:0x253855,stone:0x778ca4,
    fill:[0xc9e3ff,0x4e6571,1.12],key:[0xfffbf3,1.48,-8,29,10],exposure:1.00,emissive:.96,line:0xf3f8ff,ball:0xf2f8ff,crate:[0x162445,0xe0edff,0x91b7fb],motif:'steel'},
  favela:{name:'Inferno Caldera',arena:'Inferno Caldera',sky:0xf47644,horizon:0x923d31,fog:0x813529,fogNear:27,fogFar:85,
    turf:0x3b3835,turf2:0x333232,turfRoughness:.94,rim:0xffb074,glow:0xff813d,wall:0x392d33,stone:0xa96857,
    fill:[0xe5d8ee,0x58323a,.99],key:[0xffe1bc,1.45,-22,19,9],exposure:1.00,emissive:1.2,line:0xfff5e6,ball:0xffead3,crate:[0x332340,0xffa468,0xffdba6],motif:'sun'},
  ice:{name:'Glacier',arena:'Glacier Dome',sky:0x214a78,horizon:0xa1cbe7,fog:0x6b9bbd,fogNear:42,fogFar:104,
    turf:0x437a58,turf2:0x315750,turfRoughness:.96,rim:0xbfc8ff,glow:0xa1f4ff,wall:0x365f89,stone:0x667eaa,
    fill:[0xc7edff,0x567298,1.17],key:[0xd6ecff,1.42,-13,30,16],exposure:1.00,emissive:1.05,line:0xe9f5ff,ball:0xd6f5ff,crate:[0x254366,0xbcf5ff,0xb0caff],motif:'frost'},
  moss:{name:'Jungle Canopy',arena:'Jungle Canopy',sky:0x688e87,horizon:0xbac896,fog:0x859d81,fogNear:51,fogFar:161,
    turf:0x265639,turf2:0x204b34,turfRoughness:.96,rim:0xf4d98d,glow:0x00a8ff,wall:0x182238,stone:0x7c8370,
    fill:[0xdcefd8,0x536350,1.04],key:[0xffe4b1,1.39,-19,31,17],exposure:.98,emissive:.85,line:0xf3fbff,ball:0xe4fbff,crate:[0x223b38,0xb5edb7,0xf3dfa2],motif:'leaf'}
};
const ARENA_NAMES = Object.fromEntries(Object.entries(ARENA_STYLE).map(([id,style])=>[id,style.arena]));
