# EVO SOCCER browser prototype

Run the game from this directory:

```powershell
node server.mjs
```

Then open `http://127.0.0.1:4173` in a current desktop browser. All game code and the 3D engine are included locally. You can also open `index.html` directly; a local server is still preferable for normal development.

Run the gameplay and room checks with `node --test tests/core.test.cjs tests/private-rooms.test.mjs`. No package installation is required.

## Private matches

Choose **Play → Modes → Private match → Rooms**. The host selects **Create room**, then shares the six-character code or invite link. The other player opens the game on the same server and enters the code under **Join room**. An invite link fills in the code. Once both players connect, the host starts the match.

Private matches are unranked 90-second 1v1 games with a system keeper in each goal. Match physics run in the host's browser. Keep the host page open until the match finishes.

For players on the same Wi-Fi or LAN, use the host computer's local network address and port 4173. The invite link uses a detected LAN address when the host opens the game at `localhost` or `127.0.0.1`. For players on different networks, run `server.mjs` on a host both players can reach and share its game URL. `PORT` and `HOST` configure the listener. A reverse proxy must pass through `/api/private` and allow streaming, without buffering, on `/api/private/events`.

## Performance

Auto render scale adapts to sustained frame times during a match. Fixed percentages are available under **Settings → Video**. Stadium shadows and distant animations update at up to 30 Hz. Grass still responds to feet and the ball. Replaying the same venue reuses its existing meshes and shaders, and the engine detaches the inactive arena or locker room from the scene.

## Player and ball setup

This build uses Three.js for rendering and runs its own kinematic players and dynamic ball simulation. One arena unit is treated as one meter. The existing Play button spawns and wires the components automatically.

| Component | Defaults and contact rules |
| --- | --- |
| Player | Grounded kinematic body with a **0.34 m** planar collision radius and **0.65 m** clearance from arena boundaries. Nearby players separate on contact. Movement comes from the active camera's horizontal basis. |
| Ball | Dynamic **0.24 m diameter** sphere with **14.2 m/s²** gravity, turf friction, wall rebound, and a side-spin force. Integration substeps are at most **1/120 s**. The turf, boards, goal mouth, and players supply collision contacts. |
| Reception zones | Normal pickup reaches **0.79 m**. Jockey pickup reaches **1.16 m**. A buffered E trap reaches **1.54 m** horizontally and **1.76 m** vertically and dampens fast incoming velocity. |
| Dribble | A damped spring leads the runner by **0.48 m** at rest and adapts to speed and alternate foot taps. The ball keeps its own velocity. The tether breaks when its reach or height is exceeded. |
| Aerial strikes | `player.isBallInVolleyRange` checks for an available ball between **0.72 m and 2.72 m** above the turf within **1.70 m** horizontally. The contextual strike picks a volley, scissor, bicycle, or header from ball height, direction, and movement. |

| Input | Action |
| --- | --- |
| `WASD` or left stick | Move relative to the camera, including during a kick charge |
| Up/Down or right stick | Aim high or low. Horizontal aim follows the camera. |
| `Shift` | Sprint with regenerating stamina |
| `Q` | Dash on the ball or lunge to press off the ball |
| `Space` or `E` | Directional push touch on the ball. Hold Up for a short hop or Up + Shift for a higher loft. Off the ball, buffer a first touch. |
| `J` | Rainbow flick, or hold A/D to cut. Hold J to jockey off the ball. |
| `K` | Hold close-control stance on the ball, or tap to poke tackle off the ball |
| `I` | Hold and release a shot. Off the ball, slide tackle or strike an available aerial ball. |
| `V` | First-time shot, volley, header, or bicycle kick on a loose ball in range |
| `L` | Driven pass on tap or lob on hold with possession. Backstep off the ball. |
| `Esc` | Pause or resume. Leave match is in the pause menu. |
| `H` | Hide or show the live control keycaps |

The shot and pass guides show the initial direction. Holding a shot draws back the kicking leg and lifts the opposite arm. A pass uses a shorter instep wind-up. Both blend with the live stride. Buffered catches pick chest, back-heel or sideways traps based on where the ball arrives. Aim high and release a short charge for a chip, or aim low and release a mid-strength charge for a finesse shot. Turns and lateral momentum can curl regular shots.

A clean slide steal knocks down an unshielded carrier for **1.0 second** and locks movement, tackles, and re-collection. The athlete then gets up with **0.3 seconds** of knockdown grace. Hold **K** with possession to shield against slide tackles. Shielding spends **20 Drive per second** and saves any unused time when released. A **3-second recharge** starts after all **3 seconds** of shield time are spent. Press lunges and poke tackles still use their shorter shielded reach.

## Camera and Locker

The follow camera uses a fixed **6.2 m** distance, **4 m** height, **19°** pitch, **10** follow stiffness, and **6** turn response. Key bindings remain editable. The camera Slerps toward planar velocity while its position follows a critically damped spring. Camera yaw holds at rest and during the start of a backpedal. A small arrow appears at the screen edge when the ball is outside the camera view.

The fixed ball and movement values are **0.48 m** dribble lead, **8.5 m/s** push speed, **2.55 m** rainbow height, **6.8 m/s** rainbow speed, **0.58 s** skill cooldown, and **0.82 s** burst cooldown. The rainbow has a **0.40 s** self-pickup lock. Volleys can still strike the ball during that lock.

Open Locker for the live 3D preview. Drag the athlete to rotate or focus the preview and use Left/Right and Home. **Character → Hair** contains 12 new cuts plus eight classic styles. Pick a primary and secondary color, then choose highlighted tips, a dyed underlayer, or solid color. Long locks and loose spikes use separate springs during strides and aerial moves. Headgear selects roomier fitted hair geometry. **Kit** contains the jersey designer, numbers 0–99, and the compression suit. Squad Kit uses team colors in matches when enabled.

Play, Locker, and Shop share one live 3D locker room. The camera glides between the numbered jersey and rotating equipped ball, the athlete, and the supply locker. **Flow Aura**, **Ball Skins**, **Ball Trails**, **Goal FX**, and **Celebrations** each have an unlocked count and a live preview. **Ball Skins** brings the original stool into focus and previews the selected ball there. Returning to Play restores the equipped skin. Trails loop, Goal FX uses **Preview effect**, and celebrations play on the athlete.

| Aura | Shape and strongest triggers |
| --- | --- |
| EVO Puzzle Aura | Electric-blue puzzle fragments snap outward on cuts and shots. |
| Crimson Monster | Crimson and orange flames flare on charged shots and successful bypasses. |
| Leaf Speed | Leaves peel off and tumble into the slipstream on sprints and dashes. |
| Tidal Flow Aura | Liquid ribbons and droplets spiral around the player. |
| Icebound Aura | Frost crystals circle the player through drifting cold mist. |
| Neon RGB Aura | Segmented lights sweep through cycling neon colors. |

## Local matches and progression

Choose **Modes** above Play. **1v1 vs AI** is a 90-second duel against one outfield bot with an Evo Sentinel in each goal. **Practice** is untimed free play with a Sentinel in the target goal. **Learn the controls** opens the guided drills with the target goalkeeper. Every goalie uses the **Hard** profile. The Sentinels have a separate save tally and do not count toward the roster or MVP. **Opponent difficulty** sets the outfield bot. Fixed opponent presets are exhibitions. Completed AI matches award local XP and coins. Rank-matched fixtures also adjust RP.

At 0:00, Match Summary shows score, MVP, all player stats, rank change, and itemized coin earnings. The payout is saved once and the counters roll up to the awarded totals. Choose Play Again to start a fresh match.

Every 350 total XP earns one container opening. Use the arrows beside the case to browse the six arena containers. **Open container** pulls the case forward from its shelf and fades out the equipment manifest. The case shakes until you click or tap to spend earned coins or an earned opening. A 1.85-second themed animation leads into a 40-card reel that spins along the bottom for four seconds. The reel holds on the winning card for 0.8 seconds before delivering the reward and showing **Equip now** and **Continue**. The same case returns to its shelf afterward. If you reload during playback, click the box to replay the same roll without spending again. The featured container rotates each UTC hour. Owned loot is muted and labelled **Owned**, every item retains its published odds, and duplicates return 15 coins.

### Arena and container rotation

Use **Settings → Match → Arena** to select a venue for 1v1, Practice, or Training. The picker shows its associated containers. Open **Preview arena** for a live view that stays open as you switch venues. Neon Night frames the rooftop and streets below. Ocean Arena frames the full cargo ship and its moving wake. **Random** rotates without an immediate repeat.

| Arena | Container | Goal, trail, celebration, aura, and ball |
| --- | --- | --- |
| Neon Night | Neon Crate | Neon Overdrive, Neon Light-Cycle Trail, Egoist Point, Neon RGB Aura, Neon Cyber Core |
| Ocean Arena | Ocean Crate | Tsunami Wave, Flowing Water Stream, Tidal Knee Slide, Tidal Flow Aura, Tidal Orb |
| Pro Stadium | EVO Crate | EVO Grid Surge, EVO Lightning, Acrobatic Backflip, EVO Puzzle Aura, EVO Ball |
| Inferno Forge | Inferno Crate | Solar Eruption, Inferno Ember Trail, Heat Check, Crimson Monster, Magma Core |
| Glacier Dome | Frost Crate | Frost Shatter, Frost Mist, Cold, Icebound Aura, Snowball |
| Jungle Canopy | Jungle Crate | Jungle Overgrowth, Pollen Drift, Sui, Leaf Speed, Canopy Seed Ball |

Choose **Locker → Ball Skins** to preview or equip crate skins. Unequipping a skin restores the standard ball. Selecting a ball in the loot grid opens the same 3D preview. All skins use a shared 0.12 m collision radius. The six crate pools define the cosmetic catalog.

Use **Learn the controls** for the six guided drills. During a match, goals open a short celebration window followed by a replay. The Cold celebration tracks the scorer from the front as they run downfield rubbing their crossed arms. Tidal Knee Slide follows the scorer from above as they take a few running steps, drop to both knees, and salute through the replay cut. The touch key skips replay playback.

### Stadium architecture and lighting

All six arenas have angled, scuffed kickboards, beveled goal frames, nets with a damped impact ripple, and LED score ribbons. Turf uses visible 3D grass near the camera, textured mowing bands, worn goalmouths, and fine paint flecks. Each cleat bends the blades under its heel and toe as they plant. Grass bends outward around the ball at rest and responds to rolls and bounces. The blades spring back after contact. Neon Night and Pro Stadium use shorter synthetic blades. The lighting rig uses four unshadowed spotlights, a directional shadow map, and soft ground shadows beneath larger stadium structures. HUD colors are composited separately. WebGL 2 hardware with floating-point render targets also runs the per-map HDR grading and bloom pass.

The 46 × 26 m pitch is framed by inset trims, maintenance grates, venue wayfinding, and net tension hardware. Worn kickboard panels and shallow stud marks add close-range detail. Larger venues have two seating tiers, steel catwalks, and analyst booths. Solid barriers and repeating fixtures are batched, while the glass panels retain their individual transparency sorting.

| Arena | Exterior landmarks and ambient motion |
| --- | --- |
| Neon Night | Six-story rooftop court, animated condenser fans and ductwork, mixed apartment and office towers, and traffic 17.4 m below the pitch |
| Ocean Arena | Cargo ship with a container-top pitch, deck winches, coiled lines and signal pennants, stern bridge, cargo cranes, bow foam, stern wake, and sea spray |
| Inferno Forge | Hanging chain spans, heated furnace grilles and damper wheels, flywheels, basalt formations, and grated magma channels |
| Glacier Dome | Layered ice spires, wind instruments and insulated weather stations, windblown snow, and low aurora ribbons |
| Pro Stadium | Original EVO Stratum signage, pitchside broadcast cameras and live score monitors, double hex lighting arrays, and tracking broadcast drones |
| Jungle Canopy | Ancient tree trunk and bough supports, timber and rope footbridges, lanterns, carved corner piers, layered forest, hanging vines, sun shafts, and two bird flocks |

| Arena | Lighting and atmosphere | Directional key | Spotlight per fixture | Turf roughness | Bloom strength / cutoff | Exposure |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Neon Night | Cyan and blue shafts, midnight backdrop | 1.40 | 12 | 0.92 | 0.060 / 1.22 | 0.99 |
| Ocean Arena | Warm maritime daylight, moving sea reflections, blue deck lighting | 1.37 | 8.2 | 0.95 | 0.026 / 1.30 | 0.97 |
| Inferno Forge | Amber and crimson lamps, warm haze | 1.45 | 12 | 0.94 | 0.042 / 1.23 | 1.00 |
| Glacier Dome | Blue-white key, cool fog, ice highlights | 1.42 | 9.5 | 0.96 | 0.032 / 1.28 | 1.00 |
| Pro Stadium | Overhead broadcast lights, clean navy haze | 1.48 | 13 | 0.96 | 0.036 / 1.30 | 1.00 |
| Jungle Canopy | Warm dappled sun, electric-blue rails, and misty forest depth | 1.39 | 8.4 | 0.96 | 0.028 / 1.29 | 0.98 |

The spots use a **33° half-angle** and a soft falloff. Each targets a separate pitch quadrant. Bloom uses scene-linear luminance and caps the amount added to nearby pixels.

The equipped goal explosion cues a **4.15-second** arena lighting change. Neon Overdrive runs cyan bands around the cage. Tsunami Wave projects caustics with perimeter spray. Solar Eruption builds an erupting volcano with lava channels and rising heat rings. Frost Shatter draws crystalline edges across the turf and glass with cold mist. EVO Grid Surge sends a holographic gate and scan across the pitch. Jungle Overgrowth grows roots and foliage around the goal and vines up the end wall. The replay reuses the original goal effect and lighting cue before blending back to the arena baseline.

## Drive and Ego Flow

| Ability | Drive |
| --- | ---: |
| Sprint | 15 per second |
| Push touch / step-over / rainbow | 12 / 18 / 30 |
| Dash or slide / press lunge | 25 / 20 |
| Poke / backstep | 7 / 9 |
| Ground pass / lob / shot / aerial strike | 4 / 6 / 8 / 14 |
| Backboard half-volley / backboard aerial strike | 18 / 32 |

An attempt with insufficient Drive leaves the ability inactive. Ego Flow restores up to **23 Drive** when you clear a defender who started within **3.5 m** and carry the ball through or regain it after a knock-on or flick. The Drive bar flashes on a successful refund. Turning away, losing the ball to another player, or repeatedly circling the same defender does not earn repeated refunds.

With the ball, sprint tops out at **7.64 m/s**. Off the ball it reaches **9.1 m/s**. A ground push touch during a sprint delays your next pickup by **0.56 s** and lets you accelerate at full speed while chasing. On a wall rebound, the landing ring turns blue as you enter striking range. **I** attempts a half-volley, scissor, or overhead strike based on the ball's height and your approach to goal.

## Gameplay sound hooks

`src/gameplay-audio.js` synthesizes ball contacts and tackles locally with Web Audio during live play. **Settings → Audio** controls gameplay sound volume. Menus, crate openings, and reward reveals are silent.

| Trigger | Integration |
| --- | --- |
| Ground pass, lob, shot, first-time shot, or aerial strike | `PlayerKicks.commitStrike()` sends the confirmed release speed, charge, and spin to `GameplayAudio.hit()`. |
| Push touch, step-over, or rainbow flick | `ArcadeBallControl.contact()` sends the speed when the skill reaches its contact frame. |
| Running dribble tap | `ArcadeBallControl.applyTether()` applies a lateral impulse and a low hop at each eligible stride contact, then plays the tap. Ball rotation follows its actual travel. |
| Successful poke, slide, or pressing tackle | `Ball.tryTackle()` chooses the sound after the possession change. |
| Turf, boards, frame, body deflections, and goalkeeper saves | `Ball.integrate()`, its collision handlers, and `GoalkeeperBrain.update()` send the measured normal impact speed or save speed. |

- `src/player-movement.js` handles acceleration, pivots, stamina, jockeying, and bursts.
- `src/ball-control.js` contains the sphere simulation, spring dribbling, trap/push, skills, and the free-moving kick controller.
- `src/ball-skins.js` builds the ball meshes and animated surface materials shared by matches and previews.
- `src/sports-camera.js` contains velocity following, aim trim, and the camera's spring arm and wall clearance.
- `src/input.js`, `src/control-hud.js`, and `src/sports-ui.css` define bindings, instant keycap reactions, and the bottom HUD layout.
- `src/rank-profile.js` maps local RP to reaction, vision, skill use, shot precision and spin, stamina reserve, and goalkeeper reaction.
- `src/tactical-ai.js` assigns roles and evaluates runs, pressure, shots, passes, and skills. `src/goalkeeper-ai.js` handles trajectory prediction, standing saves, and distribution. `src/goalkeeper-visual.js` builds the Sentinel rig and projection effects.
- `src/post-goal.js` directs celebrations and captured goal replays. `src/match-extras.js` runs the guided training sequence.
- `src/rewards.js` handles the UTC-hour crate rotation, roulette, odds, and cosmetic inventory. `src/cosmetic-effects.js` runs previews, and `src/cosmetic-signatures.js` builds the shared 3D effects.
- `src/match-summary.js` tracks gameplay events and renders the match result and rewards. `src/arena-themes.js` defines per-venue exposure, atmosphere, and crate finishes. `src/arena-environment.js` builds the turf shaders and themed scenery. `src/arena-details.js` adds nets, frames, deck structures, and procedural surface normals. `src/arena-lighting.js` controls the custom rigs, HDR grading and bloom, and replayable goal lighting.
- `src/ball-vfx.js` handles the ball's visual-only scaling, colored rim and turf rings, wall ripples and sparks, and ricochet forecasts. The physics radius stays at 0.12 m.
- `src/settings.js` handles the tabbed settings screen. Apply commits the draft. Back discards it. Restore to default stages defaults for review before applying.
- `src/player-visual.js` constructs the shared athlete and generates the jersey and number decals. `src/athlete-mesh.js` provides contoured surfaces, joint skinning, and cel materials. `src/athlete-hair.js` builds the hair meshes, dye zones, headgear fit, and spring motion. `src/athlete-flow.js` handles eye streaks and auras.
- `src/lobby-camera.js` glides between the hero locker, athlete and ball previews, supply station, and opening view in `src/lobby-locker-room.js`.
- `src/locker.js` binds the controls in `index.html`, saves selections, and applies materials in the lobby and matches. The Locker theme is in `src/locker.css`.

## Included

- A studio lobby and split Locker with saved facility presets, squad colors, jersey styles, two uniform colors, numbers 1–99, and optional compression layers
- Original stylized human athletes with selectable hair, fitted layers, high socks, and articulated gameplay motion
- Smooth procedural idle, run, turn, kick, and celebration animation
- A keyboard-first velocity camera with aim trim, wall and floor clearance, and an off-screen ball arrow
- Six selectable 46 × 26 enclosed stadiums with rounded corners, themed boards and glass, animated surroundings, and live scoreboards.
- Local 1v1, untimed Practice, guided Training, 90-second AI matches, kickoff resets, goal replays, and a reactive keycap HUD

## Not included yet

Authoritative online matches, ranked 1v1 and 2v2 matchmaking, private rooms with spectators, and online accounts remain open. The [Mega Doc audit](MEGA-DOC-AUDIT.md) distinguishes shipped local features from outstanding requirements.
