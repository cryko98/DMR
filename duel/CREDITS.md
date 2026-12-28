# MIND VS HANDS: sources

Everything taken from outside is CC0. Models, map and characters without a source are our own.

## Map "FLATTOP" - sources
Everything on the ship (hull, island, jets, vehicles, containers, crane, signs, lettering) is our own work, modelled by script: `promo/duel-lab/map_kit.py`, `map_props.py`, `map_ship.py` (Blender). Panel lines, nets and the flag are drawn in code (`duel/map.js`).
No downloaded models or textures are used by the map itself. Surface textures come from `duel/mats.js`, see `credits-gfx.md`.

## Credits: guns, hands, robot arm (duel/guns.js, duel/assets/gun_*)

| What | Source | Licence |
|---|---|---|
| Longhorn, DMR, Rattler (meshes, textures, engravings) | own work, modelled and baked by script: `guns_lib.py`, `guns_models.py`, `guns_bake.py`, `guns_build.py` | own |
| Robot cradle, gripper, clamp, small helper arm, armrest | own work: `guns_link.py` | own |
| Robot arm (upper and lower arm) | own model of this site, `texas/assets/arm.glb`, new textures | own |
| Gloved hands and Zach's resting hand | base hand from Quaternius, Universal Base Characters, https://quaternius.com/packs/universalbasecharacters.html, taken from the copy already on this site (`game/assets/man.glb`); glove, sleeve, seams and strap added by script | CC0 1.0 |

No textures or photos from outside are used; all surfaces are procedural and baked in Blender.
Some CC0 gun models on opengameart.org were looked at first and not used (too low detail, or no separate moving parts).

## Credits: characters (duel/avatar.js, duel/assets/char_*)
Everything used is CC0 1.0.

| What | Source | Licence |
|---|---|---|
| Human body, face and skin texture, beard, short hair (Universal Base Characters, by Quaternius) | https://quaternius.com/packs/universalbasecharacters.html · https://quaternius.itch.io/universal-base-characters | CC0 1.0 |
| Step cycles: walk, jog, sprint, crouch walk, idle, crouch idle, jump pose (Universal Animation Library, by Quaternius), sampled into tables by avatar_gait.mjs | https://quaternius.itch.io/universal-animation-library | CC0 1.0 |
| Billy's hair (Universal Base Characters, by Quaternius: Hair_SimpleParted), with loose locks added by script | https://quaternius.itch.io/universal-base-characters | CC0 1.0 |
| Billy: white shirt with the letters, chest strap, wristband, trousers, moustache, graphite and scarlet chair, white and scarlet arm | made for this game with promo/billy/duel/avatar_billy.py (Blender), from the same parts as DeadManRolln's | own work |
| Menu portraits of DeadManRolln and Billy (face_zach.webp, face_billy.webp) | pictures of the game's own models | own work |
| Clothes, vest, helmet, headset, visor, gloves, boots, cap, glasses, sneakers, skull print, wheelchair, thruster pods, robot arm | made for this game with avatar_kit.py, avatar_hands.py, avatar_link.py (Blender) | own work |

The clothes start as copies of the CC0 body surface and get their folds from Blender's cloth simulation.
Not used in the end: the Poly Haven wheelchair of the other games; this chair is a new model.

## Credits: graphics (duel/mats.js, sky.js, fx.js)
All sources are CC0 1.0 (public domain).

| file in duel/assets | source | author | licence |
|---|---|---|---|
| sky_pano.webp | https://polyhaven.com/a/industrial_sunset_puresky | Poly Haven (Sergej Majboroda, Jarod Guest) | CC0 |
| tex_deck.webp | https://polyhaven.com/a/tarred_gravel | Poly Haven | CC0 |
| tex_paint.webp | https://polyhaven.com/a/green_metal_rust | Poly Haven | CC0 |
| tex_rust.webp | https://polyhaven.com/a/rusty_metal_05 | Poly Haven | CC0 |
| tex_rubber.webp | https://polyhaven.com/a/rubberized_track | Poly Haven | CC0 |
| tex_tarp.webp | https://polyhaven.com/a/rough_linen | Poly Haven | CC0 |
| tex_crate.webp | https://polyhaven.com/a/container_side | Poly Haven | CC0 |
| tex_concrete.webp | https://polyhaven.com/a/concrete_floor_worn_001 | Poly Haven | CC0 |
| tex_wood.webp | https://polyhaven.com/a/weathered_brown_planks | Poly Haven | CC0 |
| tex_tread.webp | https://polyhaven.com/a/metal_plate | Poly Haven | CC0 |
| fx_sprites.webp | https://opengameart.org/content/particle-pack-80-sprites and https://opengameart.org/content/smoke-particle-assets | Kenney (kenney.nl) | CC0 |

Waves, distant ships, gulls, bullet holes, bullet, cases and cable are our own code.

## Sound credits (/duel)

Everything in `duel/assets/snd` is cut from the recordings below. All are CC0 (public domain dedication); the licence line of every page was checked on 2026-12-25. Freesound material was taken from the high quality preview file of the CC0 sound. Built by `promo/duel-lab/audio-build.mjs`.

## OpenGameArt

| Work | Page | Licence | Files used |
|---|---|---|---|
| The Free Firearm Sound Library (Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney) | https://opengameart.org/content/the-free-firearm-sound-library | CC0 | Tikka/W_29P.wav, Mosin Nagant/M_21P.wav, Tikka/W_24P.wav, AR-15/D_32P.wav, SKS/U_14P.wav, AR-15/D_24P.wav, Walther PPQ/X_39P.wav, Walther PPQ/X_31P.wav, Mosin Nagant/M_26P.wav, 1911/A_34P.wav, CD/H_16P.wav |
| 100 CC0 SFX #2 (rubberduck) | https://opengameart.org/content/100-cc0-sfx-2 | CC0 | v2/sfx100v2_switch_02.ogg, v2/sfx100v2_air_03.ogg, v2/sfx100v2_hit_02.ogg, v2/sfx100v2_hit_01.ogg, v2/sfx100v2_wood_hit_03.ogg, v2/sfx100v2_metal_hit_01.ogg, v2/sfx100v2_wood_hit_02.ogg, v2/sfx100v2_air_01.ogg, v2/sfx100v2_glass_05.ogg, v2/sfx100v2_air_02.ogg, v2/sfx100v2_glass_03.ogg, v2/sfx100v2_switch_01.ogg |
| Metal Impact Sounds (BMacZero) | https://opengameart.org/content/metal-impact-sounds | CC0 | oga/clink3.wav, oga/bong1.wav, oga/bing1.wav, oga/thud2.wav, oga/thud3.wav, oga/clink2.wav |
| Chain/winch sounds | https://opengameart.org/content/chain-winch-sounds | CC0 | winch/winch - Marker #8.wav |
| Ocean splash (Thimras) | https://opengameart.org/content/ocean-splash | CC0 | oga/miss.ogg |
| Übermensch [Main Menu] (Cleyton Kauffman) | https://opengameart.org/content/epic-main-menu-theme-loop | CC0 | oga/menu.wav |
| Cinematic percussion loop (Marwan Antonios) | https://opengameart.org/content/cinematic-percussion-loop | CC0 | oga/perc.wav |

## Freesound

| Sound | Author | Page | Licence |
|---|---|---|---|
| release_air_pffft.wav | reg7783 | https://freesound.org/people/reg7783/sounds/131302/ | CC0 |
| Metal Impact | j1987 | https://freesound.org/people/j1987/sounds/140714/ | CC0 |
| Glass Break | avrahamy | https://freesound.org/people/avrahamy/sounds/141563/ | CC0 |
| FireExtinguisher.wav | Planet-Leader | https://freesound.org/people/Planet-Leader/sounds/155516/ | CC0 |
| Crossbow Shot | LeMudCrab | https://freesound.org/people/LeMudCrab/sounds/163453/ | CC0 |
| Dry Fire | brianhanson2nd | https://freesound.org/people/brianhanson2nd/sounds/171211/ | CC0 |
| robot arms.wav | dwesley14 | https://freesound.org/people/dwesley14/sounds/178147/ | CC0 |
| incoming Ricochets .wav | rakurka | https://freesound.org/people/rakurka/sounds/187533/ | CC0 |
| Servo noises | peridactyloptrix | https://freesound.org/people/peridactyloptrix/sounds/188821/ | CC0 |
| Jet Plane Flyby.flac | qubodup | https://freesound.org/people/qubodup/sounds/189446/ | CC0 |
| Tirolina | crooner | https://freesound.org/people/crooner/sounds/196403/ | CC0 |
| Robotic Arm.aiff | 4ntony | https://freesound.org/people/4ntony/sounds/204801/ | CC0 |
| Brass bullet shell casing drop onto concrete, multiple takes | GrayJoy | https://freesound.org/people/GrayJoy/sounds/210102/ | CC0 |
| 20131210_Shoe sliding on timber floor_ZoomH2nXY.wav | Soundscape_Leuphana | https://freesound.org/people/Soundscape_Leuphana/sounds/210278/ | CC0 |
| Breaking Glass #1.wav | abstraktgeneriert | https://freesound.org/people/abstraktgeneriert/sounds/233607/ | CC0 |
| Crossbow Shot.wav | spookymodem | https://freesound.org/people/spookymodem/sounds/249810/ | CC0 |
| Mosin Nagant Bolt (fast).wav | rammbostein | https://freesound.org/people/rammbostein/sounds/267895/ | CC0 |
| Hollow Metal Pipe Hits | Zott820 | https://freesound.org/people/Zott820/sounds/271170/ | CC0 |
| Large ship engine running recorded in cabin | timsc | https://freesound.org/people/timsc/sounds/274490/ | CC0 |
| Big Splash.wav | Bird_man | https://freesound.org/people/Bird_man/sounds/316744/ | CC0 |
| Bouncing Shell Casings (Various Sizes) | GryffDavid | https://freesound.org/people/GryffDavid/sounds/318964/ | CC0 |
| F15 Eagle flyover.wav | klangfabrik | https://freesound.org/people/klangfabrik/sounds/324370/ | CC0 |
| Electric machine engine large air-conditioner hum noise | kentspublicdomain | https://freesound.org/people/kentspublicdomain/sounds/324665/ | CC0 |
| shoes walking on hard surface floor | Bastard Fish | https://freesound.org/people/Bastard%20Fish/sounds/326987/ | CC0 |
| Seagulls-M.wav | DaveGould | https://freesound.org/people/DaveGould/sounds/32930/ | CC0 |
| whoosh.wav | LloydEvans09 | https://freesound.org/people/LloydEvans09/sounds/332003/ | CC0 |
| String tightens and whips.wav | romeoplank | https://freesound.org/people/romeoplank/sounds/337668/ | CC0 |
| Metal Hit | alegemaate | https://freesound.org/people/alegemaate/sounds/364706/ | CC0 |
| Cello Section - tremolo - F#4 (trem_G3_v2_1.wav) | sgossner | https://freesound.org/people/sgossner/sounds/372865/ | CC0 |
| F Horn - staccato - E#3 (MOHorn_stac_F2_v3_rr2.wav) | sgossner | https://freesound.org/people/sgossner/sounds/373240/ | CC0 |
| F Horn - sustain - D3 (MOHorn_sus_D2_v4_1.wav) | sgossner | https://freesound.org/people/sgossner/sounds/373269/ | CC0 |
| Marimba - F#5 (Marimba_hit_Outrigger_G4_loud_01.wav) | sgossner | https://freesound.org/people/sgossner/sounds/373586/ | CC0 |
| Timpani - E3 (Timpani4_Hit_v4_rr2_Sum.wav) | sgossner | https://freesound.org/people/sgossner/sounds/373935/ | CC0 |
| Tenor Trombone - sustain - E#3 (tenortbn_sus_F2_v3_1.wav) | sgossner | https://freesound.org/people/sgossner/sounds/374031/ | CC0 |
| Trumpet - sustain - F#4 (Sum_SHTrumpet_sus_G3_v3_rr1.wav) | sgossner | https://freesound.org/people/sgossner/sounds/374162/ | CC0 |
| Tuba - sustain - E#3 (Tuba3_sus_F2_v3_rr1_Mid.wav) | sgossner | https://freesound.org/people/sgossner/sounds/374271/ | CC0 |
| Xylophone - F#6 (Xylo_Medium_G6_ff_01_far.wav) | sgossner | https://freesound.org/people/sgossner/sounds/374706/ | CC0 |
| Windchimes (windchimes_random.wav) | sgossner | https://freesound.org/people/sgossner/sounds/375629/ | CC0 |
| AR15 M4 Gun Hardware Magazine Movement Sounds | jackthemurray | https://freesound.org/people/jackthemurray/sounds/393732/ | CC0 |
| Glock 19 Handgun Pistol Slide Cocking Sounds | jackthemurray | https://freesound.org/people/jackthemurray/sounds/393734/ | CC0 |
| 0129_Walking on Metal 2.wav | hello_flowers | https://freesound.org/people/hello_flowers/sounds/39474/ | CC0 |
| 170722_MediumFerry_BelowDeck_R.wav | blaukreuz | https://freesound.org/people/blaukreuz/sounds/398851/ | CC0 |
| Carabiner Attach to Harness | Kinoton | https://freesound.org/people/Kinoton/sounds/399926/ | CC0 |
| Hard Glass Impact | deleted_user_3656686 | https://freesound.org/people/deleted_user_3656686/sounds/418194/ | CC0 |
| 9mm pistol load and chamber | michorvath | https://freesound.org/people/michorvath/sounds/427593/ | CC0 |
| Short Whoosh, 13x | Kinoton | https://freesound.org/people/Kinoton/sounds/427979/ | CC0 |
| Sig Sauer P229 Handgun slide rack.wav | nikkolaus | https://freesound.org/people/nikkolaus/sounds/442560/ | CC0 |
| ratchet pulley winch pull metal plastic junk slide rattle.flac | kyles | https://freesound.org/people/kyles/sounds/454148/ | CC0 |
| 5 meters dive.wav | bruno.auzet | https://freesound.org/people/bruno.auzet/sounds/529794/ | CC0 |
| Debris Falling on Tank 1.wav | Richard27 | https://freesound.org/people/Richard27/sounds/530209/ | CC0 |
| Foley_Cloth_Movement_Jacket_96khz.wav | Nox_Sound | https://freesound.org/people/Nox_Sound/sounds/555307/ | CC0 |
| Metal Hit | NachtmahrTV | https://freesound.org/people/NachtmahrTV/sounds/556708/ | CC0 |
| SILLA RUEDAS.wav | el.kanty | https://freesound.org/people/el.kanty/sounds/626435/ | CC0 |
| Fire Extinguisher | tranzfusion | https://freesound.org/people/tranzfusion/sounds/642961/ | CC0 |
| desert_wind.wav | DarkShroom | https://freesound.org/people/DarkShroom/sounds/645305/ | CC0 |
| AK-47 assault rifle being cocked 3x | serøutōnin--deprivəd | https://freesound.org/people/ser%C3%B8ut%C5%8Dnin--depriv%C9%99d/sounds/675008/ | CC0 |
| S31-15 Shooting gallery; hitting metal targets.wav | craigsmith | https://freesound.org/people/craigsmith/sounds/675951/ | CC0 |
| sneaker_skid.wav | shakaharu | https://freesound.org/people/shakaharu/sounds/68247/ | CC0 |
| SFX Electric Actuator 2.mp3 | mpuffenbarger | https://freesound.org/people/mpuffenbarger/sounds/683807/ | CC0 |
| Footsteps on Metal | IENBA | https://freesound.org/people/IENBA/sounds/698697/ | CC0 |
| Cymbal roll | josh.stovall | https://freesound.org/people/josh.stovall/sounds/711620/ | CC0 |
| whip02.wav | snowflakes | https://freesound.org/people/snowflakes/sounds/72190/ | CC0 |
| whip03.wav | snowflakes | https://freesound.org/people/snowflakes/sounds/72191/ | CC0 |
| An M16 Rifle being reloaded while empty; full sequence | serøutōnin--deprivəd | https://freesound.org/people/ser%C3%B8ut%C5%8Dnin--depriv%C9%99d/sounds/725397/ | CC0 |
| A rifle being dry fired once | serøutōnin--deprivəd | https://freesound.org/people/ser%C3%B8ut%C5%8Dnin--depriv%C9%99d/sounds/725402/ | CC0 |
| back of ferry boat.wav | mrmayo | https://freesound.org/people/mrmayo/sounds/74916/ | CC0 |
| Metal Plate Hit 5 | loganzsound | https://freesound.org/people/loganzsound/sounds/784156/ | CC0 |
| Fly-by whiz SFX (subsonic) | modusmogulus | https://freesound.org/people/modusmogulus/sounds/789222/ | CC0 |
| Mauser 98k - bolt-action mechanism sound | Walking.With.Microphones | https://freesound.org/people/Walking.With.Microphones/sounds/802673/ | CC0 |
| Ocean Waves Crashing on the Coast of Big Lagoon, Redwoods | CVLTIV8R | https://freesound.org/people/CVLTIV8R/sounds/803679/ | CC0 |
| Harness Armour straps - Baldric or military equipment | Vrymaa | https://freesound.org/people/Vrymaa/sounds/805470/ | CC0 |
| ElectricMotor.wav | derjuli | https://freesound.org/people/derjuli/sounds/824119/ | CC0 |
| Bullet casings falling | barryshamir | https://freesound.org/people/barryshamir/sounds/834236/ | CC0 |
| Balloon Pop, 300m Long Steel Tunnel (192khz IR Sample / Impulse Response) | modusmogulus | https://freesound.org/people/modusmogulus/sounds/846029/ | CC0 |
| Rolling Wheels | WolfpackBrickfilms | https://freesound.org/people/WolfpackBrickfilms/sounds/849492/ | CC0 |
| Fumbling to Put Sniper Bullets in a Box Mag | qubodup | https://freesound.org/people/qubodup/sounds/855600/ | CC0 |
