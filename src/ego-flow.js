const DRIVE_COST = Object.freeze({ sprint:15, push:12, cut:18, burst:25, press:20, flick:30,
  poke:7, backstep:9, pass:4, lob:6, shot:8, volley:14, backboardShot:18, backboardVolley:32 });
const EGO_REWARD = 23;

class EgoFlow {
  constructor() { this.reset(); }
  reset() { this.routes = new Map(); this.refractory = new Map(); this.time = this.lockUntil = 0; }

  update(dt,player,ball,opponents,grant = true) {
    this.bypassed = false;
    this.time += dt;
    const carrying = ball.owner === player;
    if (!carrying && (ball.owner || ball.releasedBy !== player || !['push','flick','push-lob'].includes(ball.releaseKind))) {
      this.routes.clear();
      return 0;
    }
    for (const opponent of opponents) {
      if (opponent.team === player.team) continue;
      const dx = opponent.position.x-player.position.x, dz = opponent.position.z-player.position.z;
      const range = Math.hypot(dx,dz);
      const route = this.routes.get(opponent);
      if (route) {
        const ahead = dx*route.x+dz*route.z;
        const towardOriginal = (route.opponentX-player.position.x)*route.x+(route.opponentZ-player.position.z)*route.z;
        const advanced = (player.position.x-route.playerX)*route.x+(player.position.z-route.playerZ)*route.z;
        const ballAdvanced = (ball.position.x-route.opponentX)*route.x+(ball.position.z-route.opponentZ)*route.z;
        const across = Math.abs(dx*route.z-dz*route.x);
        if (route.until < this.time || range > 6 || advanced < -.8) this.routes.delete(opponent);
        else if (carrying && ahead < -.62 && towardOriginal < -.12 && ballAdvanced > -.27 && advanced > 1.2 && across < 2.7) {
          this.routes.delete(opponent);
          if (this.time < this.lockUntil) continue;
          this.lockUntil = this.time+1.65;
          this.refractory.set(opponent,this.time+5.0);
          this.routes.clear();
          this.bypassed = true;
          return grant ? player.movement.restoreDrive(EGO_REWARD) : 0;
        }
        continue;
      }
      if (!carrying || range > 3.5 || this.time < (this.refractory.get(opponent) ?? 0)) continue;
      const velocity = player.velocity;
      const speed = Math.hypot(velocity.x,velocity.z);
      if (speed < 1.3) continue;
      const x = velocity.x/speed, z = velocity.z/speed;
      if (dx*x+dz*z < .9 || Math.abs(dx*z-dz*x) > 2.1) continue;
      this.routes.set(opponent,{x,z,playerX:player.position.x,playerZ:player.position.z,
        opponentX:opponent.position.x,opponentZ:opponent.position.z,until:this.time+2.35});
    }
    return 0;
  }
}
